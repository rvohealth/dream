import { Client } from 'pg'
import DreamCLI from '../../../../cli/index.js'
import { testDatabaseNameForIndex, testDatabasePoolSize } from '../../../../db/testDatabasePool.js'
import DreamApp from '../../../../dream-app/index.js'
import { DbConnectionType } from '../../../../types/db.js'
import EnvInternal from '../../../../helpers/EnvInternal.js'
import loadPgClient from './loadPgClient.js'

export default async function dropDb(
  connectionName: string,
  connection: DbConnectionType,
  dbName?: string | null
) {
  // this was only ever written to clear the db between tests or in development,
  // so there is no way to drop in production
  if (EnvInternal.isProduction) return false

  const dreamApp = DreamApp.getOrFail()
  const dbConf = dreamApp.dbConnectionConfig(connectionName, connection)

  dbName ||= dbConf.name || null
  if (!dbName)
    throw new Error(
      'Must either pass a dbName to the drop function, or else ensure that DB_NAME is set in the env'
    )

  const client = await loadPgClient({ useSystemDb: true, connectionName })

  await maybeDropDuplicateDatabases(client, dbName)
  await client.query(`DROP DATABASE IF EXISTS ${dbName};`)
}

async function maybeDropDuplicateDatabases(client: Client, dbName: string) {
  const parallelTests = DreamApp.getOrFail().parallelTests
  if (!parallelTests) return

  if (EnvInternal.boolean('DREAM_CORE_DEVELOPMENT')) {
    const replicaTestWorkerDatabaseName = `replica_test_${dbName}`
    DreamCLI.logger.logContinueProgress(
      `dropping fake replica test database ${replicaTestWorkerDatabaseName}`,
      { logPrefix: '  ├ [db]', logPrefixColor: 'greenBright' }
    )
    await client.query(`DROP DATABASE IF EXISTS ${replicaTestWorkerDatabaseName};`)
  }

  const poolSize = testDatabasePoolSize(parallelTests)
  for (let i = 2; i <= poolSize; i++) {
    const workerDatabaseName = testDatabaseNameForIndex(dbName, i)
    DreamCLI.logger.logContinueProgress(`dropping duplicate test database ${workerDatabaseName}`, {
      logPrefix: '  ├ [db]',
      logPrefixColor: 'greenBright',
    })
    await client.query(`DROP DATABASE IF EXISTS ${workerDatabaseName};`)
  }
}
