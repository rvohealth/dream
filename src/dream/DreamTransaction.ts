import { Transaction } from 'kysely'
import heldSortableScopeLockKeys from '../decorators/field/sortable/helpers/heldSortableScopeLockKeys.js'
import { invalidateSortableRowCache } from '../decorators/field/sortable/helpers/sortableRowCache.js'
import Dream from '../Dream.js'
import { HookStatement } from '../types/lifecycle.js'
import { runCommitHook } from './internal/runHooksFor.js'

export interface TransactionCommitHookStatement {
  hookStatement: HookStatement
  dreamInstance: Dream
}

// though this class is called `DreamTransaction`, it is not itself
// a transaction class, as much as a collector for various callbacks
// that must be run after the underlying transaction is commited (i.e.
// AfterCreateCommit, AfterUpdateCommit, etc...).
export default class DreamTransaction<T extends Dream, DB extends T['DB'] = T['DB']> {
  private _kyselyTransaction: Transaction<DB>
  private commitHooks: TransactionCommitHookStatement[] = []

  // Shared by a transaction and every savepoint transaction opened from it,
  // so each savepoint on one database transaction gets a distinct name.
  private savepointCounter: { next: number } = { next: 0 }

  // Set when the query driver starts the commit hooks, which it does only once
  // the transaction has committed. Read through `isCommitted`.
  private committed = false

  /**
   * Whether this transaction's COMMIT succeeded.
   *
   * Commit hooks (AfterCreateCommit, AfterUpdateCommit, AfterSaveCommit,
   * AfterDestroyCommit) run after COMMIT, so when one throws,
   * `ApplicationModel.transaction` rejects with that hook's error even though
   * the transaction's writes are already in the database. Keep the
   * transaction in an outer variable to tell the two apart after the
   * rejection:
   *
   * ```ts
   * let transaction = null as DreamTransaction<ApplicationModel> | null
   *
   * try {
   *   await ApplicationModel.transaction(async txn => {
   *     transaction = txn
   *     await User.txn(txn).create({ email: 'how@yadoin' })
   *   })
   * } catch (error) {
   *   if (transaction?.isCommitted) {
   *     // the user was created; a commit hook threw afterward
   *   }
   *   throw error
   * }
   * ```
   *
   * `true` means COMMIT succeeded; a commit hook may have thrown since.
   *
   * `false` means COMMIT has not succeeded as far as Dream knows: the
   * transaction is still open, its callback threw, the database aborted it
   * after a failed statement, or the database refused the COMMIT. It does not
   * prove the transaction was rolled back, since a connection lost during
   * COMMIT can leave the outcome unknown.
   *
   * On Postgres, a failed statement aborts the transaction even when the
   * callback catches its error, so such a transaction never commits:
   * `ApplicationModel.transaction` rejects with Postgres's "current
   * transaction is aborted" error, its commit hooks do not run, and
   * `isCommitted` stays `false`.
   */
  public get isCommitted(): boolean {
    return this.committed
  }

  public get kyselyTransaction() {
    return this._kyselyTransaction
  }

  public set kyselyTransaction(txn: Transaction<DB>) {
    this._kyselyTransaction = txn
  }

  public addCommitHook(hookStatement: HookStatement, dreamInstance: Dream) {
    this.commitHooks.push({ dreamInstance, hookStatement })
  }

  /**
   * @internal
   *
   * Opens the bookkeeping for a savepoint on this transaction: a name no other
   * savepoint on the same database transaction uses, and a child
   * `DreamTransaction` that runs its statements on this one's Kysely
   * transaction but queues commit hooks of its own. A query driver's
   * `withSavepoint` calls this and hands the child to its callback.
   *
   * The child is a separate object so that anything keyed by the
   * `DreamTransaction` (the commit hooks here, the sortable scope-lock ledger
   * and row cache) starts empty inside the savepoint, and so is never left
   * remembering work that a rollback to the savepoint has undone. When the
   * savepoint is released, {@link adoptSavepointTransaction} moves the
   * child's commit hooks and held scope locks onto this transaction and
   * discards this transaction's cached sortable rows; when it is rolled back
   * to, the child is dropped and its commit hooks with it.
   */
  public openSavepointTransaction(): {
    savepointName: string
    savepointTransaction: DreamTransaction<T, DB>
  } {
    const savepointTransaction = new DreamTransaction<T, DB>()
    savepointTransaction.kyselyTransaction = this.kyselyTransaction
    savepointTransaction.savepointCounter = this.savepointCounter

    const savepointName = `dream_savepoint_${++this.savepointCounter.next}`

    return { savepointName, savepointTransaction }
  }

  /**
   * @internal
   *
   * Called by a query driver once the savepoint
   * {@link openSavepointTransaction} opened has been released: the commit
   * hooks queued inside it now belong to this transaction, and run after its
   * COMMIT in the order they were queued.
   *
   * The sortable bookkeeping keyed by this transaction is brought up to date
   * too. The scope locks taken inside the savepoint are still held, since
   * releasing a savepoint releases no lock, so they join this transaction's
   * ledger. And the rows this transaction cached may describe positions a
   * write inside the savepoint has since moved, so they are discarded, as a
   * position write on this transaction itself would discard them.
   */
  public adoptSavepointTransaction(savepointTransaction: DreamTransaction<T, DB>) {
    this.commitHooks.push(...savepointTransaction.commitHooks)

    const heldKeys = heldSortableScopeLockKeys(this)
    for (const key of heldSortableScopeLockKeys(savepointTransaction)) heldKeys.add(key)

    invalidateSortableRowCache(this)
  }

  /**
   * Runs the commit hooks queued during the transaction, in the order they
   * were queued. A query driver calls this once the transaction has
   * committed. Each hook is called with no argument, since the transaction
   * it would otherwise receive can no longer run queries.
   */
  public async runAfterCommitHooks() {
    this.committed = true

    for (const hook of this.commitHooks) {
      await runCommitHook(hook.hookStatement, hook.dreamInstance)
    }
  }
}
