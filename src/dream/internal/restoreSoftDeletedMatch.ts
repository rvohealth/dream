import { SOFT_DELETE_SCOPE_NAME } from '../../decorators/class/SoftDelete.js'
import Dream from '../../Dream.js'
import CannotCallUndestroyOnANonSoftDeleteModel from '../../errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import ops from '../../ops/index.js'
import { AllDefaultScopeNames, UpdateablePropertiesForClass } from '../../types/dream.js'
import DreamTransaction from '../DreamTransaction.js'
import { undestroyOptions } from './destroyOptions.js'
import findOrCreateLookupStatement from './findOrCreateLookupStatement.js'
import saveDream from './saveDream.js'
import undestroyDream from './undestroyDream.js'
import withConcurrentWriterRetry from './withConcurrentWriterRetry.js'

/**
 * @internal
 *
 * Refuses the `undestroy` option of a find/create/update-or-create method on a
 * model that is not a SoftDelete model, before the method runs any query.
 */
export function ensureUndestroyableModel(dreamClass: typeof Dream, methodName: string) {
  if (!dreamClass['softDelete']) throw new CannotCallUndestroyOnANonSoftDeleteModel(dreamClass, methodName)
}

/**
 * @internal
 *
 * Finds the most recently soft-deleted record matching `attributes`. Call it
 * only after a live lookup (every default scope applied) has missed, so that a
 * deleted row is never restored beside a live one.
 *
 * Only the SoftDelete scope is removed, as `Query#undestroy` does, so a record
 * hidden by any other default scope is not found.
 *
 * "Is it soft-deleted?" is read from the deletedAt column rather than from the
 * live lookup having missed it: a row a concurrent writer restored between the
 * two lookups is then not found, rather than being run through undestroy's
 * cascade. When several deleted rows match, the most recently deleted wins.
 */
export async function findNewestSoftDeletedMatch<T extends typeof Dream>(
  dreamClass: T,
  txn: DreamTransaction<InstanceType<T>> | null,
  attributes: UpdateablePropertiesForClass<T>
): Promise<InstanceType<T> | null> {
  const deletedAtField = dreamClass.prototype['_deletedAtField']

  // where().first() rather than findBy: a value the database rejects is raised, never read as no match
  return await dreamClass
    .txn(txn)
    .removeDefaultScope(SOFT_DELETE_SCOPE_NAME as AllDefaultScopeNames<InstanceType<T>>)
    .where(findOrCreateLookupStatement(dreamClass, attributes))
    .where({ [deletedAtField]: ops.not.equal(null) } as any)
    .order({ [deletedAtField]: 'desc' } as any)
    .first()
}

/**
 * @internal
 *
 * Restores the most recently soft-deleted record matching `attributes`, with
 * its `dependent: 'destroy'` associations, and returns it reloaded, or returns
 * null when no soft-deleted record matches. Call it only after a live lookup
 * has missed (see `findNewestSoftDeletedMatch`).
 *
 * When a transaction is passed, the lookup and the restore run inside it.
 * Otherwise the restore runs in a transaction of its own, which is run again if
 * it is undone by a concurrent writer (see `undestroyDream`).
 */
export async function restoreNewestSoftDeletedMatch<T extends typeof Dream>(
  dreamClass: T,
  txn: DreamTransaction<InstanceType<T>> | null,
  attributes: UpdateablePropertiesForClass<T>,
  { skipHooks }: { skipHooks?: boolean | undefined } = {}
): Promise<InstanceType<T> | null> {
  const deletedRecord = await findNewestSoftDeletedMatch(dreamClass, txn, attributes)
  if (!deletedRecord) return null

  // Two simultaneous calls that find the same soft-deleted record both restore it, so the second runs the
  // before-update hooks and the child restore again and, for updateOrCreateBy and createOrUpdateBy, its
  // `with` values overwrite the first call's. This matches two overlapping `undestroy()` calls, or two
  // overlapping updateOrCreateBy calls on a live record, today. It is an acceptable tradeoff for avoiding a
  // row lock: an undestroy is safe to repeat, because the record's own restore matches only a row that is
  // still deleted and each child restore decides against its own row.
  return await undestroyDream(deletedRecord, txn, undestroyOptions<InstanceType<T>>({ skipHooks }))
}

/**
 * @internal
 *
 * Restores the most recently soft-deleted record matching `attributes` (see
 * `restoreNewestSoftDeletedMatch`), then assigns `with` to it and saves it,
 * returning the saved record, or returns null when no soft-deleted record
 * matches. Call it only after a live lookup has missed. When the deleted
 * lookup misses, the live lookup is run again in the same transaction, and a
 * live match (one a concurrent writer restored in between) is assigned `with`
 * and saved, as the live-match path does, rather than returning null.
 *
 * The lookup, the restore and the save run in one transaction, so a save that
 * fails (a validation error, a hook that throws) undoes the restore. When a
 * transaction is passed, they run inside it, and undoing the restore is the
 * caller's. A caller who catches an error and commits keeps the record
 * restored without `with` after a validation error or an error thrown by a
 * before-save or before-update hook in the `with` save, and restored with
 * `with` after an error thrown by an after-save or after-update hook in that
 * save, since those run after the UPDATE. In the restore itself, a throwing
 * before-update hook leaves the record deleted and a throwing after-update
 * hook leaves it restored without `with`. A database-raised error aborts the
 * caller's transaction on Postgres, so nothing commits. Otherwise they run in a transaction of their own,
 * which is run again if it is undone by a concurrent writer, as a standalone
 * undestroy is (see `withConcurrentWriterRetry`); each run looks the record up
 * afresh.
 *
 * The save is skipped when `with` changes nothing, since a save runs the
 * before-update hooks before it checks for changes and the restore has already
 * run them.
 */
export async function restoreAndUpdateNewestSoftDeletedMatch<T extends typeof Dream>(
  dreamClass: T,
  txn: DreamTransaction<InstanceType<T>> | null,
  attributes: UpdateablePropertiesForClass<T>,
  {
    with: attrs,
    skipHooks,
  }: { with?: UpdateablePropertiesForClass<T> | undefined; skipHooks?: boolean | undefined } = {}
): Promise<InstanceType<T> | null> {
  const restoreAndUpdate = async (txn: DreamTransaction<InstanceType<T>>) => {
    const restoredRecord = await restoreNewestSoftDeletedMatch(dreamClass, txn, attributes, { skipHooks })
    if (!restoredRecord) {
      // A concurrent writer may have restored the record after the caller's live lookup missed it, so the
      // deleted lookup misses too. Look for a live match again and update it, as the live-match path does,
      // rather than falling through to a create that would collide with it.
      const liveRecord = await dreamClass
        .txn(txn)
        .where(findOrCreateLookupStatement(dreamClass, attributes))
        .first()
      if (!liveRecord) return null

      liveRecord.assignAttributes(attrs ?? {})
      return await saveDream(liveRecord, txn, skipHooks ? { skipHooks } : undefined)
    }

    // undestroy reloads the record, so `with` is assigned after it
    restoredRecord.assignAttributes(attrs ?? {})
    if (!restoredRecord.isDirty) return restoredRecord

    return await saveDream(restoredRecord, txn, skipHooks ? { skipHooks } : undefined)
  }

  if (txn) return await restoreAndUpdate(txn)
  return await withConcurrentWriterRetry(dreamClass, restoreAndUpdate)
}
