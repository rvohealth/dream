// after building for esm, importing pg using the following:
//
//  import * as pg from 'pg'
//
// will crash. This is difficult to discover, since it only happens
// when being imported from our esm build.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import pg from 'pg'

import { sql, type SelectQueryBuilder } from 'kysely'
import DreamCLI from '../../cli/index.js'
import {
  CHECK_VIOLATION,
  COLUMN_OVERFLOW,
  DEADLOCK_DETECTED,
  INVALID_INPUT_SYNTAX,
  LOCK_NOT_AVAILABLE,
  NOT_NULL_VIOLATION,
  pgErrorType,
  UNIQUE_VIOLATION,
} from '../../db/errors.js'
import DreamApp from '../../dream-app/index.js'
import CheckConstraintViolation from '../../errors/db/CheckConstraintViolation.js'
import ColumnOverflow from '../../errors/db/ColumnOverflow.js'
import DataTypeColumnTypeMismatch from '../../errors/db/DataTypeColumnTypeMismatch.js'
import NotNullViolation from '../../errors/db/NotNullViolation.js'
import SortableScopeLockWaitTimedOut from '../../errors/SortableScopeLockWaitTimedOut.js'
import Dream from '../../Dream.js'
import {
  DbConnectionType,
  IntrospectedDatabase,
  IntrospectedTable,
  IntrospectedValueType,
} from '../../types/db.js'
import {
  findCitextArrayOid,
  findCorrespondingArrayOid,
  findEnumArrayOids,
  parsePostgresBigint,
  parsePostgresDate,
  parsePostgresDatetime,
  parsePostgresDatetimeTz,
  parsePostgresDecimal,
  parsePostgresTime,
  parsePostgresTimeTz,
} from '../../helpers/customPgParsers.js'
import { testDatabaseNameForIndex, testDatabasePoolSize } from '../../db/testDatabasePool.js'
import EnvInternal from '../../helpers/EnvInternal.js'
import createDb from './helpers/pg/createDb.js'
import _dropDb from './helpers/pg/dropDb.js'
import loadPgClient from './helpers/pg/loadPgClient.js'
import {
  refuseCollidingTestDatabaseNames,
  refuseShortenedTestDatabaseName,
} from './helpers/pg/refuseTestDatabaseNames.js'
import DreamTransaction from '../DreamTransaction.js'
import KyselyQueryDriver from './Kysely.js'
import type { TestDatabaseLockSession } from './Base.js'

const pgTypes = pg.types

// Fixed dream-pool namespace constant for the advisory-lock `key1`. Chosen to
// sit high in the int4 range and be recognizable in `pg_locks` (classid/objid)
// when debugging. XORed with a per-namespace hash below so two apps sharing one
// Postgres cluster reserve disjoint index spaces.
const DREAM_TEST_POOL_LOCK_NAMESPACE = 0x44_52_4d_00 | 0 // "DRM\0"

// Aggressive TCP keepalive on the dedicated lock-holding connection. Insurance
// for remote / CI Postgres and abrupt kills where a FIN might be lost: it lets
// Postgres reap the dead backend (and release the lock) even when the OS never
// delivered a clean socket close. For a local kill the lock releases on EOF
// regardless of this.
const LOCK_CONNECTION_KEEPALIVE_INITIAL_DELAY_MS = 1_000

function int32Hash(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (Math.imul(hash, 31) + value.charCodeAt(i)) | 0
  }
  return hash
}

function advisoryLockKey1(namespace: string): number {
  // Stays within int4 via the `| 0` coercions.
  return (DREAM_TEST_POOL_LOCK_NAMESPACE ^ int32Hash(namespace)) | 0
}

export default class PostgresQueryDriver<
  DreamInstance extends Dream,
> extends KyselyQueryDriver<DreamInstance> {
  /**
   * create the database. Must respond to the NODE_ENV value.
   *
   * Throws in the test environment, before connecting, when the configured name
   * is so long that Postgres would shorten two of the test databases' names to
   * the same one.
   */
  public static override async dbCreate(connectionName: string) {
    refuseCollidingTestDatabaseNames(connectionName)

    const dreamApp = DreamApp.getOrFail()
    const primaryDbConf = dreamApp.dbConnectionConfig(connectionName, 'primary')

    DreamCLI.logger.logStartProgress(`creating ${primaryDbConf.name}...`)
    await createDb(connectionName, 'primary')
    DreamCLI.logger.logEndProgress()

    // TODO: add support for creating replicas. Began doing it below, but it is very tricky,
    // and we don't need it at the moment, so kicking off for future development when we have more time
    // to flesh this out.
    // if (connectionRetriever.hasReplicaConfig(connectionName)) {
    //   const replicaDbConf = connectionRetriever.getConnectionConf('replica')
    //   console.log(`creating ${process.env[replicaDbConf.name]}`)
    //   await createDb('replica')
    // }
  }

  /**
   * delete the database. Must respond to the NODE_ENV value.
   *
   * Throws in the test environment, before connecting, when the configured name
   * is longer than the 63 bytes Postgres keeps, since the shortened name may be
   * another database's.
   */
  public static override async dbDrop(connectionName: string) {
    refuseShortenedTestDatabaseName(connectionName)

    const dreamApp = DreamApp.getOrFail()
    const primaryDbConf = dreamApp.dbConnectionConfig(connectionName, 'primary')

    DreamCLI.logger.logStartProgress(`dropping ${primaryDbConf.name}...`)
    await _dropDb(connectionName, 'primary')
    DreamCLI.logger.logEndProgress()

    // TODO: add support for dropping replicas. Began doing it below, but it is very tricky,
    // and we don't need it at the moment, so kicking off for future development when we have more time
    // to flesh this out.
    // if (connectionRetriever.hasReplicaConfig(connectionName)) {
    //   const replicaDbConf = connectionRetriever.getConnectionConf('replica')
    //   console.log(`dropping ${process.env[replicaDbConf.name]}`)
    //   await _dropDb('replica')
    // }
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
  public static override async setDatabaseTypeParsers(connectionName: string) {
    const kyselyDb = this.dbFor(connectionName, 'primary')

    pgTypes.setTypeParser(pgTypes.builtins.DATE, parsePostgresDate)

    pgTypes.setTypeParser(pgTypes.builtins.TIMESTAMP, parsePostgresDatetime)

    pgTypes.setTypeParser(pgTypes.builtins.TIMESTAMPTZ, parsePostgresDatetimeTz)

    pgTypes.setTypeParser(pgTypes.builtins.TIME, parsePostgresTime)

    pgTypes.setTypeParser(pgTypes.builtins.TIMETZ, parsePostgresTimeTz)

    pgTypes.setTypeParser(pgTypes.builtins.NUMERIC, parsePostgresDecimal)

    pgTypes.setTypeParser(pgTypes.builtins.INT8, parsePostgresBigint)

    const textArrayOid = await findCorrespondingArrayOid(kyselyDb, pgTypes.builtins.TEXT)
    if (textArrayOid) {
      let oid: number | undefined

      const textArrayParser = pgTypes.getTypeParser(textArrayOid)

      function transformPostgresArray(
        transformer:
          | typeof parsePostgresDate
          | typeof parsePostgresDatetime
          | typeof parsePostgresTime
          | typeof parsePostgresTimeTz
          | typeof parsePostgresDecimal
          | typeof parsePostgresBigint
      ) {
        return (value: string) => (textArrayParser(value) as string[]).map(str => transformer(str))
      }

      const enumArrayOids = await findEnumArrayOids(kyselyDb)
      enumArrayOids.forEach((enumArrayOid: number) => pgTypes.setTypeParser(enumArrayOid, textArrayParser))

      oid = await findCitextArrayOid(kyselyDb)
      if (oid) pgTypes.setTypeParser(oid, textArrayParser)

      oid = await findCorrespondingArrayOid(kyselyDb, pgTypes.builtins.UUID)
      if (oid) pgTypes.setTypeParser(oid, textArrayParser)

      oid = await findCorrespondingArrayOid(kyselyDb, pgTypes.builtins.DATE)
      if (oid) pgTypes.setTypeParser(oid, transformPostgresArray(parsePostgresDate))

      oid = await findCorrespondingArrayOid(kyselyDb, pgTypes.builtins.TIMESTAMP)
      if (oid) pgTypes.setTypeParser(oid, transformPostgresArray(parsePostgresDatetime))

      oid = await findCorrespondingArrayOid(kyselyDb, pgTypes.builtins.TIMESTAMPTZ)
      if (oid) pgTypes.setTypeParser(oid, transformPostgresArray(parsePostgresDatetime))

      oid = await findCorrespondingArrayOid(kyselyDb, pgTypes.builtins.TIME)
      if (oid) pgTypes.setTypeParser(oid, transformPostgresArray(parsePostgresTime))

      oid = await findCorrespondingArrayOid(kyselyDb, pgTypes.builtins.TIMETZ)
      if (oid) pgTypes.setTypeParser(oid, transformPostgresArray(parsePostgresTimeTz))

      oid = await findCorrespondingArrayOid(kyselyDb, pgTypes.builtins.NUMERIC)
      if (oid) pgTypes.setTypeParser(oid, transformPostgresArray(parsePostgresDecimal))

      oid = await findCorrespondingArrayOid(kyselyDb, pgTypes.builtins.INT8)
      if (oid) pgTypes.setTypeParser(oid, transformPostgresArray(parsePostgresBigint))
    }
  }

  /**
   * Reads the tables, views, materialized views, and partitioned and foreign
   * tables of every schema the connection's user can use, except Postgres's
   * own schemas, tables that inherit from another (partitions included) and
   * Kysely's migration tables. A domain column reads as the type at the
   * bottom of its domains. An enum outside the `public` schema is named
   * `<schema>.<name>`.
   *
   * @param connectionName - the connection to read
   */
  public static override async introspectDatabase(connectionName: string): Promise<IntrospectedDatabase> {
    const db = this.dbFor(connectionName, 'primary')

    const columnRows = (
      await sql<PostgresIntrospectedColumnRow>`
        WITH RECURSIVE domain_base(oid, base, domainnotnull) AS (
          SELECT dom.oid, dom.typbasetype, dom.typnotnull
          FROM pg_catalog.pg_type AS dom
          JOIN pg_catalog.pg_type AS typ ON typ.oid = dom.typbasetype
          WHERE typ.typtype <> 'd'
          UNION ALL
          SELECT dom.oid, parent.base, parent.domainnotnull OR dom.typnotnull
          FROM domain_base AS parent
          JOIN pg_catalog.pg_type AS dom ON dom.typbasetype = parent.oid
        )
        SELECT
          ns.nspname AS schemaname,
          cls.relname AS tablename,
          att.attname AS columnname,
          format_type(val.oid, NULL) || CASE WHEN base.typcategory = 'A' THEN '[]' ELSE '' END AS dbtype,
          base.typcategory = 'A' AS isarray,
          format_type(val.oid, NULL) AS valuedbtype,
          CASE WHEN val.typtype = 'e' THEN
            CASE WHEN valns.nspname = 'public' THEN val.typname ELSE valns.nspname || '.' || val.typname END
          END AS enumname,
          NOT (att.attnotnull OR coalesce(columndomain.domainnotnull, false)) AS nullable,
          (att.atthasdef OR att.attidentity <> '') AS hasdefault
        FROM pg_catalog.pg_class AS cls
        JOIN pg_catalog.pg_namespace AS ns ON ns.oid = cls.relnamespace
        JOIN pg_catalog.pg_attribute AS att ON att.attrelid = cls.oid
        LEFT JOIN domain_base AS columndomain ON columndomain.oid = att.atttypid
        JOIN pg_catalog.pg_type AS base ON base.oid = coalesce(columndomain.base, att.atttypid)
        LEFT JOIN domain_base AS elemdomain ON elemdomain.oid = base.typelem
        JOIN pg_catalog.pg_type AS val
          ON val.oid = CASE WHEN base.typcategory = 'A' THEN coalesce(elemdomain.base, base.typelem) ELSE base.oid END
        JOIN pg_catalog.pg_namespace AS valns ON valns.oid = val.typnamespace
        WHERE cls.relkind IN ('r', 'p', 'v', 'm', 'f')
          AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_inherits AS inh WHERE inh.inhrelid = cls.oid)
          AND ns.nspname !~ '^pg_'
          AND ns.nspname <> 'information_schema'
          AND has_schema_privilege(ns.oid, 'USAGE')
          AND cls.relname NOT IN ('kysely_migration', 'kysely_migration_lock')
          AND att.attnum > 0
          AND NOT att.attisdropped
        ORDER BY ns.nspname, cls.relname, att.attnum
      `.execute(db)
    ).rows

    const enumRows = (
      await sql<{ enumname: string; label: string }>`
        SELECT
          CASE WHEN ns.nspname = 'public' THEN typ.typname ELSE ns.nspname || '.' || typ.typname END AS enumname,
          enm.enumlabel AS label
        FROM pg_catalog.pg_enum AS enm
        JOIN pg_catalog.pg_type AS typ ON typ.oid = enm.enumtypid
        JOIN pg_catalog.pg_namespace AS ns ON ns.oid = typ.typnamespace
      `.execute(db)
    ).rows

    const tables: IntrospectedTable[] = []
    for (const row of columnRows) {
      let table = tables.at(-1)
      if (table?.schema !== row.schemaname || table.name !== row.tablename) {
        table = {
          schema: row.schemaname,
          name: row.tablename,
          inDefaultSchema: row.schemaname === 'public',
          columns: [],
        }
        tables.push(table)
      }

      table.columns.push({
        name: row.columnname,
        dbType: row.dbtype,
        valueType: row.enumname ? 'enum' : (POSTGRES_VALUE_TYPES[row.valuedbtype] ?? 'string'),
        enumName: row.enumname,
        isArray: row.isarray,
        allowNull: row.nullable,
        hasDefault: row.hasdefault,
      })
    }

    const enumValues: Record<string, string[]> = {}
    for (const row of enumRows) (enumValues[row.enumname] ||= []).push(row.label)

    return {
      tables,
      enums: Object.keys(enumValues).map(name => ({ name, values: enumValues[name]! })),
    }
  }

  /**
   * migrate the database. Must respond to the NODE_ENV value.
   *
   * Throws in the test environment, before any migration runs, when the
   * configured name is so long that Postgres would shorten two of the test
   * databases' names to the same one.
   */
  public static override async migrate(connectionName: string) {
    refuseCollidingTestDatabaseNames(connectionName)
    await super.migrate(connectionName)
  }

  /**
   * rollback the database. Must respond to the NODE_ENV value.
   *
   * Throws in the test environment, before any migration is rolled back, when
   * the configured name is so long that Postgres would shorten two of the test
   * databases' names to the same one.
   */
  public static override async rollback(opts: { connectionName: string; steps: number }) {
    refuseCollidingTestDatabaseNames(opts.connectionName || 'default')
    await super.rollback(opts)
  }

  public static override async duplicateDatabase(connectionName: string) {
    const dreamApp = DreamApp.getOrFail()
    const parallelTests = dreamApp.parallelTests
    if (!parallelTests) return

    refuseCollidingTestDatabaseNames(connectionName)

    DreamCLI.logger.logStartProgress(`duplicating db for parallel tests...`)
    const dbConf = dreamApp.dbConnectionConfig(connectionName, 'primary')
    const client = await loadPgClient({ useSystemDb: true, connectionName })

    if (EnvInternal.boolean('DREAM_CORE_DEVELOPMENT')) {
      const replicaTestWorkerDatabaseName = `replica_test_${dbConf.name}`
      DreamCLI.logger.logContinueProgress(
        `creating fake replica test database ${replicaTestWorkerDatabaseName}...`,
        { logPrefix: '  ├ [db]', logPrefixColor: 'greenBright' }
      )
      await client.query(`DROP DATABASE IF EXISTS ${replicaTestWorkerDatabaseName};`)
      await client.query(`CREATE DATABASE ${replicaTestWorkerDatabaseName} TEMPLATE ${dbConf.name};`)
    }

    // The pool spans `<base>` (the migration template, also claimable) plus
    // `<base>_2 .. <base>_K`. Each live test worker claims one member for its
    // lifetime via an advisory lock, so the pool must be wide enough to cover
    // active + still-terminating workers — see src/db/testDatabasePool.ts.
    const poolSize = testDatabasePoolSize(parallelTests)
    for (let i = 2; i <= poolSize; i++) {
      const workerDatabaseName = testDatabaseNameForIndex(dbConf.name, i)

      DreamCLI.logger.logContinueProgress(
        `creating duplicate test database ${workerDatabaseName} for concurrent tests...`,
        { logPrefix: '  ├ [db]', logPrefixColor: 'greenBright' }
      )
      await client.query(`DROP DATABASE IF EXISTS ${workerDatabaseName};`)
      await client.query(`CREATE DATABASE ${workerDatabaseName} TEMPLATE ${dbConf.name};`)
    }
    await client.end()

    DreamCLI.logger.logEndProgress()
  }

  /**
   * @internal
   *
   * Postgres implementation of the row-locking seam: appends
   * `FOR UPDATE OF "<tableAlias>"` to the select, so every row the statement
   * returns is exclusively locked until the enclosing transaction ends.
   *
   * Scoping the lock to the Query's own base table (rather than a bare
   * `FOR UPDATE`) means a query that joins other tables neither locks rows the
   * caller never asked about nor raises Postgres's "FOR UPDATE cannot be
   * applied to the nullable side of an outer join".
   *
   * This is a waiting lock: neither `NOWAIT` nor `SKIP LOCKED` is applied, so a
   * statement that collides with another transaction's lock blocks until that
   * transaction ends. Callers that cannot afford an unbounded wait should set a
   * `lock_timeout` on the connection; see the guarded-destroy notes on
   * `Query#destroy`.
   */
  public override applyRowLock(
    kyselyQuery: SelectQueryBuilder<any, any, any>,
    tableAlias: string
  ): SelectQueryBuilder<any, any, any> {
    return kyselyQuery.forUpdate(tableAlias)
  }

  public static override supportsAdvisoryTransactionLocks = true

  public static override isUniqueConstraintViolation(error: unknown): boolean {
    return pgErrorType(error) === UNIQUE_VIOLATION
  }

  /**
   * @internal
   *
   * Postgres implementation of {@link QueryDriverBase.violatedUniqueIndexColumns}.
   * A unique violation names the index it hit in the error's `constraint`
   * field (a unique constraint's index shares its name), and one catalog query
   * reads that index's key columns. `INCLUDE` columns are not keys and are
   * left out.
   */
  public static override async violatedUniqueIndexColumns(
    connectionName: string,
    error: unknown,
    table: string
  ): Promise<string[] | null> {
    if (!(error instanceof pg.DatabaseError) || pgErrorType(error) !== UNIQUE_VIOLATION) return null
    if (!error.constraint || !error.schema || !error.table) return null

    const tableParts = table.split('.')
    const tableName = tableParts.at(-1)
    const tableSchema = tableParts.length > 1 ? tableParts[0] : undefined
    if (error.table !== tableName || (tableSchema !== undefined && error.schema !== tableSchema)) return null

    // the returned columns are aliased to single words: result keys come back camelized
    const result = await sql<{ plain: boolean; columns: string[] }>`
      SELECT
        (idx.indexprs IS NULL AND idx.indpred IS NULL) AS plain,
        ARRAY(
          SELECT att.attname::text
          FROM unnest(idx.indkey::int2[]) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_catalog.pg_attribute AS att ON att.attrelid = idx.indrelid AND att.attnum = k.attnum
          WHERE k.ord <= idx.indnkeyatts
          ORDER BY k.ord
        ) AS columns
      FROM pg_catalog.pg_index AS idx
      JOIN pg_catalog.pg_class AS cls ON cls.oid = idx.indexrelid
      JOIN pg_catalog.pg_namespace AS ns ON ns.oid = cls.relnamespace
      WHERE ns.nspname = ${error.schema} AND cls.relname = ${error.constraint} AND idx.indisunique
    `.execute(this.dbFor(connectionName, 'primary'))

    const index = result.rows[0]
    if (!index?.plain || !index.columns.length) return null
    return index.columns
  }

  public static override isDeadlock(error: unknown): boolean {
    return pgErrorType(error) === DEADLOCK_DETECTED
  }

  public static override dataIncompatibleWithDatabaseFieldError(error: unknown) {
    // pgErrorType recognizes only a pg DatabaseError, which is an Error
    const databaseError = error as Error

    switch (pgErrorType(error)) {
      case COLUMN_OVERFLOW:
        return new ColumnOverflow(databaseError)
      case INVALID_INPUT_SYNTAX:
        return new DataTypeColumnTypeMismatch(databaseError)
      case NOT_NULL_VIOLATION:
        return new NotNullViolation(databaseError)
      case CHECK_VIOLATION:
        return new CheckConstraintViolation(databaseError)
      default:
        return null
    }
  }

  /**
   * @internal
   *
   * Postgres implementation of {@link QueryDriverBase.rejectsAnyValueForColumnType}.
   * One statement casts every value to its type, so Postgres's own input
   * function for each type is the judge: a cast it rejects raises `22P02` or
   * `22003`. Callers never ask inside a transaction, which a rejected cast
   * would abort.
   */
  public static override async rejectsAnyValueForColumnType(
    connectionName: string,
    dbConnectionType: DbConnectionType,
    values: { value: unknown; dbType: string }[]
  ): Promise<boolean> {
    if (!values.length) return false

    const casts = values.map(({ value, dbType }) => sql`CAST(${value} AS ${sql.raw(dbType)})`)
    try {
      await sql`SELECT ${sql.join(casts)}`.execute(this.dbFor(connectionName, dbConnectionType))
      return false
    } catch (error) {
      const errorType = pgErrorType(error)
      return errorType === INVALID_INPUT_SYNTAX || errorType === COLUMN_OVERFLOW
    }
  }

  /**
   * @internal
   *
   * Postgres implementation of the transaction-scoped advisory lock seam.
   *
   * Uses the single-`bigint` form `pg_advisory_xact_lock(bigint)`, whose lock
   * space is distinct from the two-`int4` form the test-database pool claims
   * with (see {@link openTestDatabaseLockSession}), so an application lock can
   * never collide with a pool claim.
   *
   * Every key is taken in one statement, over `unnest` of the key array: a
   * function scan yields its rows in array order, so the caller's sorted
   * acquisition order — the thing that keeps two operations over the same
   * scopes from deadlocking — is preserved, while a batch that needs one key
   * per candidate record costs one round trip rather than N.
   *
   * The locks are held until the enclosing transaction ends, and are waiting
   * (no `NOWAIT`): a second transaction asking for the same key blocks at that
   * key's row until the holder commits or rolls back. Because they are
   * transaction-scoped there is nothing to release, and re-acquiring a key
   * within one transaction is a no-op rather than an error.
   *
   * The wait is bounded by `lock_timeout`, taken from
   * {@link DreamApp.sortableScopeLockTimeout} and applied to the acquisition
   * statement alone: the prior value is read in the same statement that sets
   * the bound and restored in the next one, so the transaction's row-lock waits
   * keep whatever the application configured. Postgres cancels the statement
   * with `55P03` when the bound elapses, and that is translated here into
   * {@link SortableScopeLockWaitTimedOut} so no Postgres error code escapes the
   * driver.
   *
   * A timeout of `0` means "no bound", which is what `lock_timeout` itself
   * means by it, and is sent as the bound rather than skipped: an application
   * whose connection carries a `lock_timeout` of its own would otherwise have
   * its acquisition cancelled by that bound, which is neither the unbounded
   * wait `0` asks for nor a cancellation this driver could translate.
   */
  public static override async acquireAdvisoryTransactionLocks(
    txn: DreamTransaction<Dream>,
    keys: bigint[]
  ): Promise<void> {
    if (!keys.length) return

    // the keys are passed as text and cast, since a JS bigint is not a value
    // the pg driver can bind directly
    const lockKeys = keys.map(key => key.toString())
    const timeoutMs = DreamApp.getOrFail().sortableScopeLockTimeout

    let priorLockTimeout: string

    try {
      // one statement, three things in a forced order: `bounded` selects from
      // `prior_setting`, so the prior value is read before the bound replaces
      // it, and both are `from` items, so both are scanned before the target
      // list takes a single lock. Merging them costs nothing where separate
      // statements would cost round trips inside the lock window.
      //
      // The returned column is aliased to a single word deliberately: result
      // keys come back camelized, and a one-word alias is the same either way
      const result = await sql<{ prior: string }>`
        with prior_setting as (select current_setting('lock_timeout') as value),
             bounded as (select set_config('lock_timeout', ${timeoutMs.toString()}, true) as value from prior_setting)
        select prior_setting.value as prior, pg_advisory_xact_lock(sortable_lock_keys.lock_key)
        from prior_setting, bounded, unnest(${lockKeys}::bigint[]) as sortable_lock_keys(lock_key)
      `.execute(txn.kyselyTransaction)

      priorLockTimeout = result.rows[0]!.prior
    } catch (error) {
      if (pgErrorType(error) === LOCK_NOT_AVAILABLE) throw new SortableScopeLockWaitTimedOut(timeoutMs)
      throw error
    }

    // `current_setting` returns the value with its unit ('0', '5s', '250ms'),
    // which is a form `set_config` accepts back unchanged
    await sql`select set_config('lock_timeout', ${priorLockTimeout}, true)`.execute(txn.kyselyTransaction)
  }

  public static override supportsParallelTestDatabases = true

  /**
   * @internal
   *
   * Postgres implementation of the per-worker test-database claim seam (see
   * {@link TestDatabaseLockSession} and `src/db/testDatabasePool.ts`).
   *
   * Postgres advisory locks are global to the cluster (not scoped to a single
   * database), so one dedicated connection — to the `postgres` maintenance
   * database — can reserve a pool index for the whole cluster. We use the
   * two-`int4` form `pg_try_advisory_lock(key1, key2)`, whose lock space is
   * distinct from the single-`bigint` form `pg_advisory_lock(bigint)` that
   * application code typically uses, so a claim can never clash with an
   * app-level advisory lock. `key1` folds a hash of the lock namespace (the
   * base database name) into a fixed dream-pool constant; `key2` is the pool
   * index. The lock auto-releases when the connection drops on process exit.
   */
  public static override async openTestDatabaseLockSession(
    connectionName: string
  ): Promise<TestDatabaseLockSession> {
    const dreamApp = DreamApp.getOrFail()
    const creds =
      dreamApp.dbCredentialsFor(connectionName)?.primary ?? dreamApp.dbCredentialsFor(connectionName)?.replica
    if (!creds?.name)
      throw new Error(
        `[dream] cannot open a test-database lock session: the "${connectionName}" connection has no resolvable primary db name`
      )

    const client = new pg.Client({
      host: creds.host || 'localhost',
      port: creds.port,
      // The maintenance database always exists and we never lock it —
      // advisory locks are cluster-wide.
      database: 'postgres',
      user: creds.user,
      password: creds.password,
      keepAlive: true,
      keepAliveInitialDelayMillis: LOCK_CONNECTION_KEEPALIVE_INITIAL_DELAY_MS,
    })
    try {
      await client.connect()
    } catch (err) {
      await client.end().catch(() => undefined)
      throw err
    }

    return {
      async tryAcquire(namespace: string, index: number): Promise<boolean> {
        const result = await client.query('SELECT pg_try_advisory_lock($1::int4, $2::int4) AS locked', [
          advisoryLockKey1(namespace),
          index,
        ])
        return result.rows[0]?.locked === true
      },
      async release(): Promise<void> {
        await client.end().catch(() => undefined)
      },
    }
  }
}

/**
 * The `types/db.ts` type of one value of each Postgres type Dream reads as
 * something other than a string, keyed by the type's name as `format_type`
 * gives it. Every other type, enums aside, reads as a string.
 */
const POSTGRES_VALUE_TYPES: Record<string, IntrospectedValueType> = {
  smallint: 'number',
  integer: 'number',
  real: 'number',
  'double precision': 'number',
  oid: 'number',
  bigint: 'Int8',
  numeric: 'Numeric',
  boolean: 'boolean',
  date: 'Timestamp',
  'timestamp without time zone': 'Timestamp',
  'timestamp with time zone': 'Timestamp',
  'time without time zone': 'ClockTime',
  'time with time zone': 'ClockTimeTz',
  json: 'Json',
  jsonb: 'Json',
  bytea: 'Buffer',
  interval: 'Interval',
  point: 'Point',
  circle: 'Circle',
}

interface PostgresIntrospectedColumnRow {
  schemaname: string
  tablename: string
  columnname: string
  dbtype: string
  isarray: boolean
  valuedbtype: string
  enumname: string | null
  nullable: boolean
  hasdefault: boolean
}
