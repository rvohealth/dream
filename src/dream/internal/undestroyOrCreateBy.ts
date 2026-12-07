import { SOFT_DELETE_SCOPE_NAME } from '../../decorators/class/SoftDelete.js'
import Dream from '../../Dream.js'
import CannotCallUndestroyOnANonSoftDeleteModel from '../../errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import ops from '../../ops/index.js'
import {
  AllDefaultScopeNames,
  UndestroyOrCreateByExtraOpts,
  UpdateablePropertiesForClass,
} from '../../types/dream.js'
import DreamTransaction from '../DreamTransaction.js'
import { undestroyOptions } from './destroyOptions.js'
import findOrCreateLookupStatement from './findOrCreateLookupStatement.js'
import saveDream from './saveDream.js'
import undestroyDream from './undestroyDream.js'
import withConcurrentWriterRetry from './withConcurrentWriterRetry.js'

/**
 * @internal
 *
 * Finds the record matching `attributes`, including a soft-deleted one, and
 * restores it (with its `dependent: 'destroy'` associations) when deleted,
 * then saves `with` onto it. Creates a record from `attributes`, `with` and
 * `createWith` when none matches.
 *
 * The whole flow runs in one transaction. When a transaction is passed, it
 * runs inside it. Otherwise it runs in a transaction of its own, which is run
 * again if it is undone by a concurrent writer, as a standalone undestroy is
 * (see `withConcurrentWriterRetry`).
 */
export default async function undestroyOrCreateBy<T extends typeof Dream>(
  dreamClass: T,
  txn: DreamTransaction<InstanceType<T>> | null = null,
  attributes: UpdateablePropertiesForClass<T>,
  extraOpts: UndestroyOrCreateByExtraOpts<T> = {}
): Promise<InstanceType<T>> {
  if (!dreamClass['softDelete'])
    throw new CannotCallUndestroyOnANonSoftDeleteModel(dreamClass, 'undestroyOrCreateBy')

  if (txn) return await undestroyOrCreateByWithTransaction(dreamClass, txn, attributes, extraOpts)

  return await withConcurrentWriterRetry(
    dreamClass,
    async txn => await undestroyOrCreateByWithTransaction(dreamClass, txn, attributes, extraOpts)
  )
}

async function undestroyOrCreateByWithTransaction<T extends typeof Dream>(
  dreamClass: T,
  txn: DreamTransaction<InstanceType<T>>,
  attributes: UpdateablePropertiesForClass<T>,
  extraOpts: UndestroyOrCreateByExtraOpts<T>
): Promise<InstanceType<T>> {
  const existingRecord = await undestroyOrUpdateMatch(dreamClass, txn, attributes, extraOpts)
  if (existingRecord) return existingRecord

  const { with: attrs, createWith, skipHooks } = extraOpts

  // A rare unique-violation error, raised when two calls with the same lookup
  // values both find no record and both insert, is an acceptable tradeoff for
  // avoiding a retry of the whole transaction on a statement-level unique violation.
  return await dreamClass.txn(txn).create(
    {
      ...attributes,
      ...attrs,
      ...createWith,
    },
    skipHooks ? { skipHooks } : undefined
  )
}

/**
 * @internal
 *
 * Finds the record matching `attributes`, preferring a live match over a
 * soft-deleted one, and saves `with` onto it, first restoring it (with its
 * `dependent: 'destroy'` associations, unless `cascade` is false) when it is
 * soft-deleted. Returns null, having written nothing, when none matches.
 *
 * `undestroyOrCreateBy` creates a record when this returns null;
 * `createOrUndestroyBy` calls it after its insert violated a unique
 * constraint, to find the record that blocked the insert.
 */
export async function undestroyOrUpdateMatch<T extends typeof Dream>(
  dreamClass: T,
  txn: DreamTransaction<InstanceType<T>>,
  attributes: UpdateablePropertiesForClass<T>,
  extraOpts: UndestroyOrCreateByExtraOpts<T>
): Promise<InstanceType<T> | null> {
  const { with: attrs, skipHooks, cascade } = extraOpts
  const saveOptions = skipHooks ? { skipHooks } : undefined

  const lookup = findOrCreateLookupStatement(dreamClass, attributes)

  // A live match is looked up first, with every default scope applied, so that
  // a deleted row matching the same attributes is never restored beside it. A
  // live match is not undestroyed: undestroy still runs the dependent cascade
  // on a live record, which would restore separately deleted children.
  //
  // where().first() rather than findBy: a value the database rejects is raised, never read as no match,
  // so it cannot lead to creating a record that already exists
  const liveRecord = await dreamClass.txn(txn).where(lookup).first()

  if (liveRecord) {
    liveRecord.assignAttributes(attrs ?? {})
    return await saveDream(liveRecord, txn, saveOptions)
  }

  // Only the SoftDelete scope is removed, as `Query#undestroy` does, so a
  // record hidden by any other default scope is not found.
  //
  // The deleted lookup reads "is it soft-deleted?" from the deletedAt column
  // rather than from the live lookup having missed it: a row a concurrent
  // writer restored between the two lookups is then not found, and a record is
  // created instead, rather than the live row being run through undestroy's
  // cascade. When several deleted rows match, the most recently deleted wins.
  const deletedAtField = dreamClass.prototype['_deletedAtField']
  const deletedRecord = await dreamClass
    .txn(txn)
    .removeDefaultScope(SOFT_DELETE_SCOPE_NAME as AllDefaultScopeNames<InstanceType<T>>)
    .where(lookup)
    .where({ [deletedAtField]: ops.not.equal(null) } as any)
    .order({ [deletedAtField]: 'desc' } as any)
    .first()

  if (deletedRecord) {
    // undestroy reloads the record, so `with` is assigned and saved after it
    await undestroyDream(deletedRecord, txn, undestroyOptions<InstanceType<T>>({ cascade, skipHooks }))
    deletedRecord.assignAttributes(attrs ?? {})
    return await saveDream(deletedRecord, txn, saveOptions)
  }

  return null
}
