import { testDatabaseNameForIndex, testDatabasePoolSize } from '../../../../db/testDatabasePool.js'
import DreamApp from '../../../../dream-app/index.js'
import PostgresTestDatabaseNameTooLong from '../../../../errors/db/PostgresTestDatabaseNameTooLong.js'

// Postgres keeps this many bytes of an identifier (NAMEDATALEN - 1) and
// discards the rest with only a NOTICE, so two names that share their first 63
// bytes are one database.
const POSTGRES_MAX_IDENTIFIER_BYTES = 63

/**
 * Throws, in the test environment, when Postgres would shorten two names in the
 * connection's test-database pool to the same name. Dropping or creating one of
 * them would then act on the other, the migrated base included, and two spec
 * workers could claim the same database.
 */
export function refuseCollidingTestDatabaseNames(connectionName: string) {
  const { name, poolSize } = testDatabasePool(connectionName)
  if (!name || !poolSize) return

  const storedNames = new Set<string>()
  for (let i = 1; i <= poolSize; i++) storedNames.add(storedName(testDatabaseNameForIndex(name, i)))

  if (storedNames.size < poolSize)
    throw new PostgresTestDatabaseNameTooLong(connectionName, name, poolSize, POSTGRES_MAX_IDENTIFIER_BYTES)
}

/**
 * Throws, in the test environment, when Postgres would shorten the connection's
 * configured database name, since the shortened name may be another database's.
 * A name Postgres keeps whole passes even when its pool names collide, so that
 * such a pool can still be dropped.
 */
export function refuseShortenedTestDatabaseName(connectionName: string) {
  const { name, poolSize } = testDatabasePool(connectionName)
  if (!name || !poolSize) return

  if (Buffer.byteLength(name) > POSTGRES_MAX_IDENTIFIER_BYTES)
    throw new PostgresTestDatabaseNameTooLong(connectionName, name, poolSize, POSTGRES_MAX_IDENTIFIER_BYTES)
}

function testDatabasePool(connectionName: string) {
  const dreamApp = DreamApp.getOrFail()
  const parallelTests = dreamApp.parallelTests

  return {
    name: dreamApp.dbConnectionConfig(connectionName, 'primary').name,
    // there is no pool outside the test environment
    poolSize: parallelTests ? testDatabasePoolSize(parallelTests) : null,
  }
}

function storedName(name: string) {
  // latin1 maps each byte to one character, so a cut inside a multi-byte
  // character still compares byte for byte
  return Buffer.from(name).subarray(0, POSTGRES_MAX_IDENTIFIER_BYTES).toString('latin1')
}
