import { SOFT_DELETE_SCOPE_NAME } from '../../decorators/class/SoftDelete.js'
import Dream from '../../Dream.js'
import CannotCallUndestroyOnANonSoftDeleteModel from '../../errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import ops from '../../ops/index.js'
import { AllDefaultScopeNames, UpdateablePropertiesForClass } from '../../types/dream.js'
import DreamTransaction from '../DreamTransaction.js'
import { undestroyOptions } from './destroyOptions.js'
import findOrCreateLookupStatement from './findOrCreateLookupStatement.js'
import undestroyDream from './undestroyDream.js'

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
