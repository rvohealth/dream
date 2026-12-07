import { SOFT_DELETE_SCOPE_NAME } from '../../decorators/class/SoftDelete.js'
import DreamApp from '../../dream-app/index.js'
import Dream from '../../Dream.js'
import CannotCallUndestroyOnANonSoftDeleteModel from '../../errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import CreateOrUndestroyByFailedToCreateAndUndestroy from '../../errors/CreateOrUndestroyByFailedToCreateAndUndestroy.js'
import { UndestroyOrCreateByExtraOpts, UpdateablePropertiesForClass } from '../../types/dream.js'
import DreamTransaction from '../DreamTransaction.js'
import findOrCreateLookupStatement from './findOrCreateLookupStatement.js'
import { undestroyOrUpdateMatch } from './undestroyOrCreateBy.js'
import withConcurrentWriterRetry from './withConcurrentWriterRetry.js'

/**
 * @internal
 *
 * Creates a record from `attributes`, `with` and `createWith`. When the insert
 * violates a unique constraint, finds the record matching `attributes`
 * instead, including a soft-deleted one, and saves `with` onto it, first
 * restoring it (with its `dependent: 'destroy'` associations) when deleted.
 * When nothing matches, `CreateOrUndestroyByFailedToCreateAndUndestroy` is
 * raised.
 *
 * The whole flow runs in one transaction, with the insert inside a savepoint
 * so that a failed insert leaves the transaction usable for the lookup. When a
 * transaction is passed, it runs inside it. Otherwise it runs in a transaction
 * of its own, which is run again if it is undone by a concurrent writer, as a
 * standalone undestroy is (see `withConcurrentWriterRetry`).
 */
export default async function createOrUndestroyBy<T extends typeof Dream>(
  dreamClass: T,
  txn: DreamTransaction<InstanceType<T>> | null = null,
  attributes: UpdateablePropertiesForClass<T>,
  extraOpts: UndestroyOrCreateByExtraOpts<T> = {}
): Promise<InstanceType<T>> {
  if (!dreamClass['softDelete'])
    throw new CannotCallUndestroyOnANonSoftDeleteModel(dreamClass, 'createOrUndestroyBy')

  if (txn) return await createOrUndestroyByWithTransaction(dreamClass, txn, attributes, extraOpts)

  return await withConcurrentWriterRetry(
    dreamClass,
    async txn => await createOrUndestroyByWithTransaction(dreamClass, txn, attributes, extraOpts)
  )
}

async function createOrUndestroyByWithTransaction<T extends typeof Dream>(
  dreamClass: T,
  txn: DreamTransaction<InstanceType<T>>,
  attributes: UpdateablePropertiesForClass<T>,
  extraOpts: UndestroyOrCreateByExtraOpts<T>
): Promise<InstanceType<T>> {
  const { with: attrs, createWith, skipHooks } = extraOpts
  const queryDriverClass = DreamApp.getOrFail().dbConnectionQueryDriverClass(
    dreamClass.prototype.connectionName
  )

  try {
    // every statement of the insert, its hooks' included, runs on the
    // savepoint's transaction, so a rollback to the savepoint also drops the
    // commit hooks they queued
    return await queryDriverClass.withSavepoint(
      txn,
      async savepointTxn =>
        await dreamClass.txn(savepointTxn as DreamTransaction<InstanceType<T>>).create(
          {
            ...attributes,
            ...attrs,
            ...createWith,
          },
          skipHooks ? { skipHooks } : undefined
        )
    )
  } catch (err) {
    // a violation on another table, such as one raised by a create hook's
    // write, is not the insert colliding with a record to recover
    if (!queryDriverClass.isUniqueConstraintViolation(err, dreamClass.table)) throw err

    const existingRecord = await undestroyOrUpdateMatch(dreamClass, txn, attributes, extraOpts)
    if (existingRecord) return existingRecord

    // A spurious error, when a concurrent writer deletes or restores the
    // conflicting row between the failed insert and the lookups, is an
    // acceptable tradeoff for not locking or re-running the lookups, as
    // createOrFindBy does not either.
    const lookup = findOrCreateLookupStatement(dreamClass, attributes)
    throw new CreateOrUndestroyByFailedToCreateAndUndestroy(
      dreamClass,
      await dreamClass['createOrFindFailureCause'](
        err,
        lookup,
        { ...attrs, ...createWith },
        { txn, unreportedDefaultScopes: [SOFT_DELETE_SCOPE_NAME] }
      )
    )
  }
}
