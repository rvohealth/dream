import pg from 'pg'
import DreamCLI from '../../../../src/cli/index.js'
import DreamApp from '../../../../src/dream-app/index.js'
import PostgresQueryDriver from '../../../../src/dream/QueryDriver/Postgres.js'

describe('PostgresQueryDriver.duplicateDatabase', () => {
  const credentials = { user: 'user', password: 'password', host: '127.0.0.1', port: 1, ssl: false as const }
  let statements: string[]
  let dreamApp: DreamApp
  let connect: ReturnType<typeof vi.spyOn>

  // Every Postgres client is stubbed, and the credentials name a port nothing
  // listens on, so no example can reach a server.
  beforeEach(() => {
    dreamApp = DreamApp.getOrFail()
    statements = []
    connect = vi.spyOn(pg.Client.prototype, 'connect').mockResolvedValue()
    vi.spyOn(pg.Client.prototype, 'end').mockResolvedValue()
    vi.spyOn(pg.Client.prototype, 'query').mockImplementation(((statement: string) => {
      statements.push(statement)
      return Promise.resolve({ rows: [] })
    }) as never)
    vi.spyOn(DreamCLI.logger, 'log').mockImplementation(() => {})
  })

  it('recreates each test database as a copy of the configured one', async () => {
    dreamApp.set('parallelTests', 1)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({
      primary: { ...credentials, name: 'short_test' },
    })

    await PostgresQueryDriver.duplicateDatabase('default')

    expect(statements).toEqual([
      'DROP DATABASE IF EXISTS replica_test_short_test;',
      'CREATE DATABASE replica_test_short_test TEMPLATE short_test;',
      'DROP DATABASE IF EXISTS short_test_2;',
      'CREATE DATABASE short_test_2 TEMPLATE short_test;',
      'DROP DATABASE IF EXISTS short_test_3;',
      'CREATE DATABASE short_test_3 TEMPLATE short_test;',
      'DROP DATABASE IF EXISTS short_test_4;',
      'CREATE DATABASE short_test_4 TEMPLATE short_test;',
    ])
  })

  it('copies a 61-byte name whose shortened pool names all differ', async () => {
    const name = 'b'.repeat(61)
    dreamApp.set('parallelTests', 4)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({ primary: { ...credentials, name } })

    await PostgresQueryDriver.duplicateDatabase('default')

    expect(statements.at(-1)).toEqual(`CREATE DATABASE ${name}_10 TEMPLATE ${name};`)
  })

  it.each([[62], [63], [64]])('refuses a %i-byte name, running no statement', async bytes => {
    dreamApp.set('parallelTests', 1)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({
      primary: { ...credentials, name: 'b'.repeat(bytes) },
    })

    await expect(PostgresQueryDriver.duplicateDatabase('default')).rejects.toThrow(
      'Shorten the database name'
    )

    expect(connect).not.toHaveBeenCalled()
    expect(statements).toEqual([])
  })
})
