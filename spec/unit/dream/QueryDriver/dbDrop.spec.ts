import pg from 'pg'
import DreamCLI from '../../../../src/cli/index.js'
import DreamApp from '../../../../src/dream-app/index.js'
import PostgresQueryDriver from '../../../../src/dream/QueryDriver/Postgres.js'

describe('PostgresQueryDriver.dbDrop', () => {
  const credentials = { user: 'user', password: 'password', host: '127.0.0.1', port: 1, ssl: false as const }
  const originalNodeEnv = process.env.NODE_ENV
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

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv
  })

  it('drops every test database, then the configured one', async () => {
    dreamApp.set('parallelTests', 1)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({
      primary: { ...credentials, name: 'short_test' },
    })

    await PostgresQueryDriver.dbDrop('default')

    expect(statements).toEqual([
      'DROP DATABASE IF EXISTS replica_test_short_test;',
      'DROP DATABASE IF EXISTS short_test_2;',
      'DROP DATABASE IF EXISTS short_test_3;',
      'DROP DATABASE IF EXISTS short_test_4;',
      'DROP DATABASE IF EXISTS short_test;',
    ])
  })

  it.each([
    ['61 bytes', 'b'.repeat(61)],
    ['62 bytes, whose pool names collide', 'b'.repeat(62)],
    ['63 bytes, whose pool names collide', 'b'.repeat(63)],
    ['62 characters and 63 bytes', 'b'.repeat(61) + 'è'],
  ])('drops the databases of a name of %s', async (_description, name) => {
    dreamApp.set('parallelTests', 1)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({ primary: { ...credentials, name } })

    await PostgresQueryDriver.dbDrop('default')

    expect(statements.at(-1)).toEqual(`DROP DATABASE IF EXISTS ${name};`)
  })

  it.each([
    ['64 bytes', 'b'.repeat(64)],
    ['63 characters but 64 bytes', 'b'.repeat(62) + 'è'],
  ])('refuses a name of %s, running no statement', async (_description, name) => {
    dreamApp.set('parallelTests', 1)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({ primary: { ...credentials, name } })

    await expect(PostgresQueryDriver.dbDrop('default')).rejects.toThrow('is 64 bytes long')

    expect(connect).not.toHaveBeenCalled()
    expect(statements).toEqual([])
  })

  it('drops a database of any name length outside the test environment', async () => {
    dreamApp.set('parallelTests', 1)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({
      primary: { ...credentials, name: 'b'.repeat(70) },
    })
    process.env.NODE_ENV = 'development'

    await PostgresQueryDriver.dbDrop('default')

    expect(statements).toEqual([`DROP DATABASE IF EXISTS ${'b'.repeat(70)};`])
  })
})
