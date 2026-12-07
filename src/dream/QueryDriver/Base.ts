import { CompiledQuery, DeleteQueryBuilder, SelectQueryBuilder, UpdateQueryBuilder } from 'kysely'
import Dream from '../../Dream.js'
import DataIncompatibleWithDatabaseField from '../../errors/db/DataIncompatibleWithDatabaseField.js'
import { AssociationStatement, OrderQueryStatement } from '../../types/associations/shared.js'
import { DbConnectionType, IntrospectedDatabase, LegacyCompatiblePrimaryKeyType } from '../../types/db.js'
import { DreamColumnNames, DreamConstructorType, DreamTableSchema } from '../../types/dream.js'
import {
  PreloadedDreamsAndWhatTheyPointTo,
  QueryToKyselyDBType,
  QueryToKyselyTableNamesType,
} from '../../types/query.js'
import DreamTransaction from '../DreamTransaction.js'
import Query from '../Query.js'

export default class QueryDriverBase<DreamInstance extends Dream> {
  protected readonly dreamClass: DreamConstructorType<DreamInstance>
  protected readonly dreamInstance: DreamInstance
  protected dreamTransaction: DreamTransaction<Dream> | null = null
  protected connectionOverride: DbConnectionType | undefined

  /**
   * @internal
   *
   * stores the Dream models joined in this Query instance
   */
  protected readonly innerJoinDreamClasses: readonly (typeof Dream)[] = Object.freeze([])

  constructor(public query: Query<DreamInstance, any>) {
    this.dreamInstance = query.dreamInstance
    this.dreamClass = query.dreamInstance.constructor as DreamConstructorType<DreamInstance>
    this.dreamTransaction = query['originalOpts'].transaction || null
    this.connectionOverride = query['originalOpts'].connection
    this.innerJoinDreamClasses = Object.freeze(query['originalOpts'].innerJoinDreamClasses || [])
  }

  /**
   * @internal
   *
   * Prevents mutation paths that discard an association query's ownership constraint.
   */
  protected assertMutationPreservesAssociationQuery() {
    this.query['assertMutationPreservesAssociationQuery']()
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  public static async ensureAllMigrationsHaveBeenRun(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    connectionName: string
  ) {
    throw new Error('override ensureAllMigrationsHaveBeenRun in child class')
  }

  /**
   * migrate the database. Must respond to the NODE_ENV value.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async migrate(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    connectionName: string
  ) {
    throw new Error('override migrate in child class')
  }

  /**
   * rollback the database. Must respond to the NODE_ENV value.
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public static async rollback(_: { connectionName: string; steps: number }) {
    throw new Error('override rollback in child class')
  }

  /**
   * create the database. Must respond to the NODE_ENV value.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async dbCreate(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    connectionName: string
  ) {
    throw new Error('override dbCreate on child class')
  }

  /**
   * delete the database. Must respond to the NODE_ENV value.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async dbDrop(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    connectionName: string
  ) {
    throw new Error('override dbDrop on child class')
  }

  /**
   * This should build a new migration file in the migrations folder
   * of your application. This will then need to be read and run
   * whenever the `migrate` method is called. The filename should
   * contain a timestamp at the front of the filename, so that it
   * is sorted by date in the file tree, and, more importantly, so
   * they can be run in order by your migration runner.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async generateMigration(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    connectionName: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    migrationName: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    columnsWithTypes: string[]
  ) {
    throw new Error('override generateMigration in child class')
  }

  /**
   * defines the syncing behavior for dream and psychic,
   * which is run whenever the `sync` command is called.
   * This is an important step, and will be incredibly
   * comlpex to override. You will need to do the following
   * when overriding this method:
   *
   * 1. generate a types/db.ts file in the same shape as the existing one.
   *    KyselyQueryDriver does this with the ASTDbTypesBuilder, which writes
   *    it from {@link introspectDatabase}.
   * 2. generate a types/dream.ts file in the same shape as the existing
   *    one. KyselyQueryDriver does this with the ASTSchemaBuilder, which
   *    also reads the connection through {@link introspectDatabase}.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async sync(
    connectionName: string,
    _: () => Promise<void> | void,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    options: { schemaOnly?: boolean } = {}
  ) {
    throw new Error('override sync on child class')
  }

  /**
   * Converts the given dream class into a Kysely query, enabling
   * you to build custom queries using the Kysely API
   *
   * ```ts
   * await User.query().toKysely('select').where('email', '=', 'how@yadoin').execute()
   * ```
   *
   * @param type - the type of Kysely query builder instance you would like to obtain
   * @returns A Kysely query. Depending on the type passed, it will return either a SelectQueryBuilder, DeleteQueryBuilder, or an UpdateQueryBuilder
   */
  public toKysely<
    QueryType extends 'select' | 'delete' | 'update',
    DbType = QueryToKyselyDBType<Query<DreamInstance>>,
    TableNames = QueryToKyselyTableNamesType<Query<DreamInstance>>,
    ToKyselyReturnType = QueryType extends 'select'
      ? SelectQueryBuilder<DbType, TableNames & keyof DbType, unknown>
      : QueryType extends 'delete'
        ? DeleteQueryBuilder<DbType, TableNames & keyof DbType, unknown>
        : QueryType extends 'update'
          ? UpdateQueryBuilder<DbType, TableNames & keyof DbType, TableNames & keyof DbType, unknown>
          : never,
  >(type: QueryType): ToKyselyReturnType {
    if (type !== 'select') this.assertMutationPreservesAssociationQuery()
    throw new Error('implement toKysely in child class (if it makes sense)')
  }

  /**
   * Builds a new DreamTransaction instance, provides
   * the instance to the provided callback.
   *
   * ```ts
   * await ApplicationModel.transaction(async txn => {
   *   const user = await User.txn(txn).create({ email: 'how@yadoin' })
   *   await Pet.txn(txn).create({ user })
   * })
   * ```
   *
   * @param callback - A callback function to call. The transaction provided to the callback can be passed to subsequent database calls within the transaction callback
   * @returns The value the callback resolves to
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async transaction<
    DreamInstance extends Dream,
    CB extends (txn: DreamTransaction<DreamInstance>) => unknown,
    RetType extends ReturnType<CB>,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  >(dreamInstance: DreamInstance, callback: CB): Promise<RetType> {
    throw new Error('implement transaction in child class')
  }

  /**
   * @internal
   *
   * returns the foreign key type based on the primary key received.
   * gives the driver the opportunity to switch i.e. bigserial to bigint.
   */
  public static foreignKeyTypeFromPrimaryKey(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    primaryKey: LegacyCompatiblePrimaryKeyType
  ): LegacyCompatiblePrimaryKeyType {
    throw new Error('implement foreignKeyTypeFromPrimaryKey in child class')
  }

  /**
   * @internal
   *
   * used to return the computed primary key type based
   * on the primaryKeyType set in the DreamApp class.
   */
  public static primaryKeyType() {
    throw new Error('implement primaryKeyType in child class')
  }

  /**
   * @internal
   *
   * this method is called when dream is initializing, and is used
   * to configure the database to utilize custom type parsers for
   * a variety of data types.
   *
   * @param connectionName - the name of the connection you are doing this for
   * @returns void
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static async setDatabaseTypeParsers(connectionName: string) {}

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static async duplicateDatabase(connectionName: string) {}

  /**
   * @internal
   *
   * Whether this driver implements the per-worker test-database claim seam
   * ({@link openTestDatabaseLockSession}). Adapters that can hold a
   * process-lifetime, auto-releasing lock to reserve one database from the
   * test pool override this to `true`. It defaults to `false` so that a new
   * adapter fails loud under vitest rather than silently sharing a single
   * database across overlapping workers — see `src/db/testDatabasePool.ts`.
   */
  public static supportsParallelTestDatabases = false

  /**
   * @internal
   *
   * Open a dedicated, process-lifetime lock session used to claim one database
   * from the per-worker test pool. Only ever called when
   * {@link supportsParallelTestDatabases} is `true`; the base default throws.
   *
   * The returned session wraps a single dedicated connection: the orchestrator
   * (`src/db/testDatabasePool.ts`) probes many pool indexes on the one session
   * via `tryAcquire` and keeps whichever it acquires, holding it for the
   * worker's lifetime.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async openTestDatabaseLockSession(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    connectionName: string
  ): Promise<TestDatabaseLockSession> {
    throw new Error('override openTestDatabaseLockSession in child class')
  }

  /**
   * @internal
   *
   * Whether this driver implements the transaction-scoped advisory lock seam
   * ({@link acquireAdvisoryTransactionLocks}). Adapters that can hold a
   * key-addressed lock for the life of a transaction override this to `true`.
   * It defaults to `false` so that a driver without the primitive fails loud
   * for features that depend on it (today, the `Sortable` decorator) rather
   * than silently racing on position values.
   */
  public static supportsAdvisoryTransactionLocks = false

  /**
   * @internal
   *
   * Whether `error` is the database refusing a write for violating a unique
   * constraint. `withConcurrentWriterRetry` asks this of an error raised at
   * COMMIT, which is where a `DEFERRABLE INITIALLY DEFERRED` constraint — the
   * one `DreamMigrationHelpers.addDeferrableUniqueConstraint` declares — reports
   * a collision. A driver that does not recognize one reports false, and nothing
   * is retried. `createOrUndestroyBy` asks it of an error raised by its insert
   * inside {@link withSavepoint}, to tell a collision it recovers from by
   * finding the conflicting record from any other failure, which it rethrows.
   * It passes `table`, so that a violation on another table, such as one
   * raised by a create hook's write, is not taken for the insert colliding.
   *
   * @param error - the error to check
   * @param table - when given, report true only for a violation on this
   * table; a driver that cannot tell the table ignores it
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static isUniqueConstraintViolation(error: unknown, table?: string): boolean {
    return false
  }

  /**
   * @internal
   *
   * The columns of the unique index whose violation `error` reports, in index
   * order, when that index is on `table` and is a plain one: every key is a
   * column and it has no predicate. `createOrFindBy`, `createOrUpdateBy` and
   * `createOrUndestroyBy` ask this after a failed insert to tell which of
   * their attributes conflicted. Returns null when the driver cannot tell, when the index is
   * on another table, or when it is an expression or partial index; the
   * default returns null.
   *
   * @param connectionName - the connection the insert ran on
   * @param error - the error the insert raised
   * @param table - the table the insert wrote to
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async violatedUniqueIndexColumns(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    connectionName: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    error: unknown,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    table: string
  ): Promise<string[] | null> {
    return null
  }

  /**
   * @internal
   *
   * Whether `error` is the database aborting a transaction to break a deadlock
   * with another. `withConcurrentWriterRetry` reruns a transaction of Dream's
   * own that was aborted this way. A driver that does not recognize one reports
   * false, and nothing is retried.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static isDeadlock(error: unknown): boolean {
    return false
  }

  /**
   * @internal
   *
   * The Dream error to raise in place of `error` when `error` is the database
   * rejecting a value for the column it is written to or compared with: a value
   * the column's type cannot represent, a null in a NOT NULL column, or a CHECK
   * constraint violation. Saves and reads (selects, aggregates, plucks and
   * preloads) raise the returned error; bulk `Query#update` and `Query#delete`
   * do not consult this. A driver that does not recognize the error returns
   * null, and the original error propagates unchanged.
   */
  public static dataIncompatibleWithDatabaseFieldError(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    error: unknown
  ): DataIncompatibleWithDatabaseField | null {
    return null
  }

  /**
   * @internal
   *
   * Whether the database rejects any of `values` as input for its `dbType`
   * (the column type in the model's schema), judged by the database's own
   * input rules. `find` and `findBy` ask this, outside a transaction, after
   * the database rejected their statement, passing the values their lookup
   * compares for equality: when one of those is rejected, no record can match
   * the lookup, which then returns null; otherwise the rejected value was
   * elsewhere in the Query, and the statement's error is raised. A driver that
   * cannot tell returns false; the default does.
   *
   * @param connectionName - the connection the lookup ran on
   * @param dbConnectionType - the connection type to ask on
   * @param values - each value as sent to the database, with its column's type
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async rejectsAnyValueForColumnType(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    connectionName: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    dbConnectionType: DbConnectionType,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    values: { value: unknown; dbType: string }[]
  ): Promise<boolean> {
    return false
  }

  /**
   * @internal
   *
   * Acquire exclusive, transaction-scoped locks on arbitrary keys, waiting
   * until any other transaction holding one of them finishes. The locks are
   * released when the enclosing transaction commits or rolls back — never by an
   * explicit unlock — so callers only ever have to acquire (Postgres:
   * `pg_advisory_xact_lock(bigint)`).
   *
   * Unlike {@link applyRowLock}, this does not depend on rows existing: it is
   * the only way to serialize writers that are about to insert into the same
   * logical group. The `Sortable` decorator uses it to make each sort scope's
   * position computation exclusive, keyed on the physical database, table,
   * position field and scope values.
   *
   * The seam takes the whole key set rather than one key at a time so that a
   * driver able to express it can take them in a single round trip — the
   * batched, row-locking query APIs can need one key per candidate record per
   * sortable field. **Keys must be acquired in the order given**: callers sort
   * them, and that shared order is what keeps two operations over the same
   * scopes from deadlocking. A driver that has no bulk form implements this by
   * looping over the keys in order.
   *
   * **The wait must be bounded.** A caller that finds a key held waits for the
   * holder's transaction, and an implementation that waits forever turns an
   * ordinary mistake — a sortable operation issued without the enclosing
   * transaction, so that it waits on a key that transaction itself holds — into
   * a permanently wedged connection that no deadlock detector can see, because
   * only one side is waiting. So an implementation applies the
   * `sortableScopeLockTimeout` DreamApp option (milliseconds) to the
   * acquisition and raises `SortableScopeLockWaitTimedOut` when it elapses. A
   * configured `0` means no bound, and is applied just as literally: the
   * acquisition waits without bound even where the connection carries a
   * wait bound of its own. The bound belongs to
   * the acquisition alone: whatever lock-wait behavior the connection was
   * configured with has to be in force again by the time this returns, so that
   * the row locks {@link applyRowLock} takes are unaffected.
   *
   * Only ever called when {@link supportsAdvisoryTransactionLocks} is `true`;
   * the base default throws.
   *
   * @param txn - the transaction the locks are scoped to
   * @param keys - the 64-bit signed lock keys, in acquisition order
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async acquireAdvisoryTransactionLocks(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    txn: DreamTransaction<Dream>,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    keys: bigint[]
  ): Promise<void> {
    throw new Error('override acquireAdvisoryTransactionLocks in child class')
  }

  /**
   * @internal
   *
   * Runs `callback` inside a savepoint on `txn`, so that a statement failing
   * inside it can be recovered from without losing the rest of the
   * transaction. On Postgres, a failed statement otherwise aborts the whole
   * transaction even when its error is caught, so nothing after it can run
   * and the transaction cannot commit.
   *
   * `callback` receives a savepoint transaction (see
   * `DreamTransaction#openSavepointTransaction`): it runs its statements on
   * `txn`'s database transaction, and every statement inside the savepoint
   * must go through it rather than through `txn`, so that the commit hooks
   * those statements queue are dropped if the savepoint is rolled back to.
   *
   * When `callback` resolves, the savepoint is released, the commit hooks
   * queued inside it move onto `txn`, and its value is returned. When
   * `callback` rejects, the transaction is rolled back to the savepoint (so it
   * is usable again and holds none of the savepoint's writes or locks), the
   * commit hooks queued inside it are dropped, and the error is rethrown.
   *
   * Calls on one transaction must be awaited one at a time, nested calls
   * included: rolling back to a savepoint also discards every savepoint
   * opened after it.
   *
   * The base default throws, so a driver without savepoints fails loud rather
   * than running `callback` unprotected.
   *
   * @param txn - the transaction to open the savepoint on
   * @param callback - the work to run inside the savepoint
   * @returns the value `callback` resolves to
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async withSavepoint<RetType>(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    txn: DreamTransaction<Dream>,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    callback: (savepointTransaction: DreamTransaction<Dream>) => Promise<RetType>
  ): Promise<RetType> {
    throw new Error('override withSavepoint in child class')
  }

  /**
   * Reads the tables, columns and enums of the connection's database, from
   * which `sync` writes the connection's `types/db.ts` and `types/dream.ts`.
   * It returns every table the connection can read, sorted by schema and
   * name; `sync` applies `tableIncludePattern` and `tableExcludePattern`
   * itself.
   *
   * @param connectionName - the connection to read
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async introspectDatabase(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    connectionName: string
  ): Promise<IntrospectedDatabase> {
    throw new Error('implement introspectDatabase in child class')
  }

  /**
   * @internal
   *
   * This method is used internally by a Query driver to
   * take the result of a single row in a database, and
   * turn that row into the provided dream instance.
   *
   * If needed, the return type can be overriden to
   * explicitly define the resulting dream instance,
   * in cases where a proper type for the dream class
   * cannot be inferred, i.e.
   *
   * ```ts
   * this.dbResultToDreamInstance<typeof Dream, DreamInstance>(result, this.dreamClass)
   * ```
   */
  public dbResultToDreamInstance<DreamClass extends typeof Dream, RetType = InstanceType<DreamClass>>(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    result: any,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    dreamClass: typeof Dream
  ): RetType {
    throw new Error('Implement this in your child driver class')
  }

  /**
   * @internal
   *
   * Used for applying first and last queries
   *
   * @returns A dream instance or null
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public async takeOne(this: QueryDriverBase<DreamInstance>): Promise<DreamInstance | null> {
    throw new Error('implement takeOne in child class')
  }

  /**
   * Retrieves an array containing all records matching the Query.
   * Be careful using this, since it will attempt to pull every
   * record into memory at once. When querying might return a large
   * number of records, consider using `.findEach`, which will pull
   * the records in batches.
   *
   * ```ts
   * await User.query().all()
   * ```
   *
   * @returns an array of dreams
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public async takeAll(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    options: {
      columns?: DreamColumnNames<DreamInstance>[]
      lock?: boolean
    } = {}
  ): Promise<DreamInstance[]> {
    throw new Error('implement takeAll in child class')
  }

  /**
   * @internal
   *
   * Adapter seam for exclusive row locking. Given the select statement about to
   * be executed, return a statement that additionally acquires an exclusive
   * lock on each row it returns, held until the enclosing transaction commits
   * or rolls back (Postgres: `SELECT ... FOR UPDATE OF <table>`).
   *
   * This is only ever reached when a caller opts into a locked read (today,
   * `Query#destroy({ lock: true })`), and only from inside a transaction. The
   * base implementation throws so that an adapter which has not implemented row
   * locking fails loud rather than silently performing an unlocked read and
   * quietly dropping the compare-and-set guarantee the caller asked for.
   *
   * @param kyselyQuery - the select statement to lock
   * @param tableAlias - the alias of the Query's base table; only rows of that
   * table are locked, so a joined query does not lock unrelated rows and does
   * not fail on the nullable side of an outer join
   */
  public applyRowLock(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    kyselyQuery: SelectQueryBuilder<any, any, any>,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    tableAlias: string
  ): SelectQueryBuilder<any, any, any> {
    throw new Error('implement applyRowLock in child class')
  }

  /**
   * Retrieves the max value of the specified column
   * for this Query
   *
   * ```ts
   * await User.query().max('id')
   * // 99
   * ```
   *
   * @param columnName - a column name on the model
   * @returns the max value of the specified column for this Query
   *
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async max(columnName: string): Promise<any> {
    throw new Error('implement max in child class')
  }

  /**
   * Retrieves the max value of the specified column within each group,
   * keyed by the value of the provided group column.
   *
   * ```ts
   * await CompositionAsset.query().maxBy('name', 'score')
   * // Map(2) { 'primary' => 9, 'secondary' => 4 }
   * ```
   *
   * @param groupColumn - the column to group by
   * @param aggregatedColumn - the column to take the max of within each group
   * @returns A Map from each present group value to the max of the aggregated column in that group
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async maxBy(groupColumn: string, aggregatedColumn: string): Promise<Map<any, any>> {
    throw new Error('implement maxBy in child class')
  }

  /**
   * Retrieves the min value of the specified column
   * for this Query
   *
   * ```ts
   * await User.query().min('id')
   * // 1
   * ```
   *
   * @param columnName - a column name on the model
   * @returns the min value of the specified column for this Query
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async min(columnName: string): Promise<any> {
    throw new Error('implement min in child class')
  }

  /**
   * Retrieves the min value of the specified column within each group,
   * keyed by the value of the provided group column.
   *
   * ```ts
   * await CompositionAsset.query().minBy('name', 'score')
   * // Map(2) { 'primary' => 1, 'secondary' => 4 }
   * ```
   *
   * @param groupColumn - the column to group by
   * @param aggregatedColumn - the column to take the min of within each group
   * @returns A Map from each present group value to the min of the aggregated column in that group
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async minBy(groupColumn: string, aggregatedColumn: string): Promise<Map<any, any>> {
    throw new Error('implement minBy in child class')
  }

  /**
   * Retrieves the sum value of the specified column
   * for this Query
   *
   * ```ts
   * await Game.query().sum('score')
   * // 1
   * ```
   *
   * @param columnName - a column name on the model
   * @returns the sum of the values of the specified column for this Query
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async sum(columnName: string): Promise<any> {
    throw new Error('implement sum in child class')
  }

  /**
   * Retrieves the sum of the specified column within each group,
   * keyed by the value of the provided group column.
   *
   * ```ts
   * await CompositionAsset.query().sumBy('name', 'score')
   * // Map(2) { 'primary' => 10, 'secondary' => 4 }
   * ```
   *
   * @param groupColumn - the column to group by
   * @param aggregatedColumn - the column to sum within each group
   * @returns A Map from each present group value to the sum of the aggregated column in that group
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async sumBy(groupColumn: string, aggregatedColumn: string): Promise<Map<any, any>> {
    throw new Error('implement sumBy in child class')
  }

  /**
   * Retrieves the average value of the specified column
   * for this Query
   *
   * ```ts
   * await Game.query().avg('score')
   * // 1
   * ```
   *
   * @param columnName - a column name on the model
   * @returns the average of the values of the specified column for this Query
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async avg(columnName: string): Promise<any> {
    throw new Error('implement avg in child class')
  }

  /**
   * Retrieves the average of the specified column within each group,
   * keyed by the value of the provided group column.
   *
   * ```ts
   * await CompositionAsset.query().avgBy('name', 'score')
   * // Map(2) { 'primary' => 5, 'secondary' => 4 }
   * ```
   *
   * @param groupColumn - the column to group by
   * @param aggregatedColumn - the column to average within each group
   * @returns A Map from each present group value to the average of the aggregated column in that group
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async avgBy(groupColumn: string, aggregatedColumn: string): Promise<Map<any, any>> {
    throw new Error('implement avgBy in child class')
  }

  /**
   * Returns true if a record matches the Query, false otherwise
   *
   * ```ts
   * await User.where({ email: 'how@yadoin' }).exists()
   * ```
   *
   * @returns true if any records match the Query, false otherwise
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public async exists(): Promise<boolean> {
    throw new Error('implement exists in child class')
  }

  /**
   * Retrieves the number of records in the database
   *
   * ```ts
   * await User.query().count()
   * ```
   *
   * @returns The number of records in the database
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public async count(): Promise<number> {
    throw new Error('implement count in child class')
  }

  /**
   * Retrieves the number of records in each group, keyed by the
   * value of the provided group column.
   *
   * ```ts
   * await User.query().countBy('name')
   * // Map(2) { 'fred' => 2, 'zed' => 1 }
   * ```
   *
   * @param groupColumn - the column to group by
   * @returns A Map from each present group value to the number of records in that group
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async countBy(groupColumn: string): Promise<Map<any, number>> {
    throw new Error('implement countBy in child class')
  }

  /**
   * @internal
   *
   * Runs the query and extracts plucked values
   *
   * @returns An array of plucked values
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async pluck(...fields: DreamColumnNames<DreamInstance>[]): Promise<any[]> {
    throw new Error('implement pluck in child class')
  }

  /**
   * @internal
   *
   * The order statements that the declared `order` of the associations the
   * Query is built on or joins contributes to its ORDER BY, in the order they
   * sort, each column namespaced by the alias it is read from. Cursor
   * pagination folds these into its cursor.
   *
   * @returns An array of namespaced order statements
   */
  public associationOrderStatements(): OrderQueryStatement<string>[] {
    throw new Error('implement associationOrderStatements in child class')
  }

  /**
   * @internal
   *
   * The primary key of each table the Query reaches through a HasOne or
   * HasMany association (one it joins, one an association it joins goes
   * through, or one its association query is built on), namespaced by the
   * alias it is read from, in join order. Such a join can return a row of the
   * Query's table once for each row it matches, and these keys, with the
   * Query's own primary key, tell those rows apart. Cursor pagination pages by
   * them after the Query's own primary key.
   *
   * @returns An array of namespaced primary key columns
   */
  public joinedRowKeyColumns(): string[] {
    throw new Error('implement joinedRowKeyColumns in child class')
  }

  /**
   * @internal
   *
   * A page of a select that keeps one row of each group (DISTINCT ON, as a
   * Query that calls `distinct`, or an association that declares `distinct`,
   * produces), or null for any other select, whose pages cursor pagination
   * reads as it reads any select's.
   *
   * The page is the values of the Query's order statement columns for each
   * row the select returns that matches any of `rowsAfter` (every row when it
   * is null), sorted by the Query's order statements and limited by its
   * limit. The select chooses each group's row before `rowsAfter` narrows the
   * rows, so that the page holds only rows the select returns.
   *
   * A driver whose selects never keep one row of each group returns null.
   *
   * @param rowsAfter - where statements, any of which a row of the page matches
   * @returns The page's rows, each an array of its order statement columns' values, or null
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async pluckDistinctOnPage(rowsAfter: Record<string, unknown>[] | null): Promise<unknown[][] | null> {
    return null
  }

  /**
   * @internal
   *
   * For a select that keeps one row of each group (DISTINCT ON, as a Query
   * that calls `distinct`, or an association that declares `distinct`,
   * produces), the values of `rowKeyColumns` for every row it returns, sorted
   * by those columns, ascending; null for any other select. `findEach` and
   * `pluckEach` read a select that keeps one row of each group from these
   * keys rather than by a cursor, which would narrow the select before it
   * chooses each group's row.
   *
   * A driver whose selects never keep one row of each group returns null.
   *
   * @param rowKeyColumns - the namespaced columns that tell the select's rows apart
   * @returns The rows' values of `rowKeyColumns`, or null
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async pluckDistinctOnRowKeys(rowKeyColumns: string[]): Promise<unknown[][] | null> {
    return null
  }

  /**
   * Returns a new Kysely SelectQueryBuilder instance to be used
   * in a sub Query
   *
   * ```ts
   * const records = await User.where({
   *   id: Post.query().nestedSelect('userId'),
   * }).all()
   * // [User{id: 1}, ...]
   * ```
   *
   * @param selection - the column to use for your nested Query
   * @returns A Kysely SelectQueryBuilder instance
   */
  public nestedSelect<SimpleFieldType extends keyof DreamColumnNames<DreamInstance>, PluckThroughFieldType>(
    this: QueryDriverBase<DreamInstance>,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    selection: SimpleFieldType | PluckThroughFieldType
  ): SelectQueryBuilder<any, any, any> {
    throw new Error('implement nestedSelect in child class')
  }

  /**
   * executes provided query instance as a deletion query.
   * @returns the number of deleted rows
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public async delete(): Promise<number> {
    this.assertMutationPreservesAssociationQuery()
    throw new Error('implement delete in child class')
  }

  /**
   * executes provided query instance as an update query.
   * @returns the number of updated rows
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async update(attributes: DreamTableSchema<DreamInstance>): Promise<number> {
    this.assertMutationPreservesAssociationQuery()
    throw new Error('implement update in child class')
  }

  /**
   * persists any unsaved changes to the database. If a transaction
   * is provided as a second argument, it will use that transaction
   * to encapsulate the persisting of the dream, as well as any
   * subsequent model hooks that are fired.
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public static async saveDream(dream: Dream, txn: DreamTransaction<Dream> | null = null): Promise<any> {
    throw new Error('implement saveDream in child class')
  }

  /**
   * destroys a dream, possibly implementing soft delete if reallyDestroy is false
   * and the record being deleted implements soft delete.
   *
   * @param dream - the dream instance you wish to destroy
   * @param txn - a transaction to encapsulate, consistently provided by underlying dream mechanisms
   * @param reallyDestroy - whether or not to reallyDestroy. If false, soft delete will be attempted when relevant
   * @returns the number of rows this call removed (or soft deleted). Zero means
   *   the row was already gone, or that a `preventDeletion` veto stopped the
   *   write — callers distinguish the two by the veto flag, and use the count to
   *   decide whether there is anything for the after-destroy hooks to act on.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  public static async destroyDream(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    dream: Dream,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    txn: DreamTransaction<Dream>,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    reallyDestroy: boolean
  ): Promise<number> {
    throw new Error('implement destroyDream in child class')
  }

  /**
   * Returns the sql that would be executed by this Query
   *
   * ```ts
   * User.where({ email: 'how@yadoin' }).sql()
   * // {
   * //  query: {
   * //    kind: 'SelectQueryNode',
   * //    from: { kind: 'FromNode', froms: [Array] },
   * //    selections: [ [Object] ],
   * //    distinctOn: undefined,
   * //    joins: undefined,
   * //    groupBy: undefined,
   * //    orderBy: undefined,
   * //    where: { kind: 'WhereNode', where: [Object] },
   * //    frontModifiers: undefined,
   * //    endModifiers: undefined,
   * //    limit: undefined,
   * //    offset: undefined,
   * //    with: undefined,
   * //    having: undefined,
   * //    explain: undefined,
   * //    setOperations: undefined
   * //  },
   * //  sql: 'select "users".* from "users" where ("users"."email" = $1 and "users"."deleted_at" is null)',
   * //  parameters: [ 'how@yadoin' ]
   * //}
   * ```
   *
   * @returns An object representing the underlying sql statement
   *
   */
  public sql(): CompiledQuery<object> {
    throw new Error('implement sql in child class')
  }

  /**
   * @internal
   *
   * Used to hydrate dreams with the provided associations
   */
  public hydrateAssociation(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    dreams: Dream[],
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    association: AssociationStatement,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    preloadedDreamsAndWhatTheyPointTo: PreloadedDreamsAndWhatTheyPointTo[]
  ) {
    throw new Error('define hydrateAssociation on child class')
  }

  /**
   * @internal
   *
   * Used by loadBuider
   */
  // eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-unused-vars
  public async hydratePreload(this: QueryDriverBase<DreamInstance>, dream: Dream) {
    throw new Error('define hydratePreload on child class')
  }
}

export type GenericDbType = 'datetime' | 'date'

/**
 * One dedicated lock session backing the per-worker test-database claim. The
 * orchestrator (`src/db/testDatabasePool.ts`) opens one session per worker,
 * probes pool indexes with {@link tryAcquire}, and keeps the first index it
 * wins for the worker's lifetime.
 *
 * The session intentionally carries no adapter-specific lock-key type:
 * `tryAcquire` takes a semantic `(namespace, index)` pair and each driver maps
 * it to its own primitive (Postgres `pg_try_advisory_lock(int4, int4)`, MySQL
 * `GET_LOCK`), so no Postgres int-pair leaks into the shared contract.
 */
export interface TestDatabaseLockSession {
  /**
   * Try to acquire the lock for `(namespace, index)` without blocking. Returns
   * `true` if this session now holds it, `false` if another live session does.
   * Must not wait — the orchestrator drives its own probe / wait-for-free loop.
   */
  tryAcquire(namespace: string, index: number): Promise<boolean>

  /**
   * Close the underlying connection, releasing any lock it holds.
   */
  release(): Promise<void>
}
