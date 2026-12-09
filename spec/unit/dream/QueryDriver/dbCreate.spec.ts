import pg from 'pg'
import DreamCLI from '../../../../src/cli/index.js'
import DreamApp from '../../../../src/dream-app/index.js'
import PostgresQueryDriver from '../../../../src/dream/QueryDriver/Postgres.js'

describe('PostgresQueryDriver.dbCreate', () => {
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

  it('creates the configured database', async () => {
    dreamApp.set('parallelTests', 1)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({
      primary: { ...credentials, name: 'short_test' },
    })

    await PostgresQueryDriver.dbCreate('default')

    expect(statements).toEqual(['CREATE DATABASE short_test;'])
  })

  it.each([
    ['a 61-byte name, at the smallest pool', 61, 1],
    ['a 61-byte name whose shortened pool names all differ', 61, 4],
    ['a 60-byte name, at a two-digit pool', 60, 5],
  ])('creates %s', async (_description, bytes, parallelTests) => {
    dreamApp.set('parallelTests', parallelTests)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({
      primary: { ...credentials, name: 'b'.repeat(bytes) },
    })

    await PostgresQueryDriver.dbCreate('default')

    expect(statements).toEqual([`CREATE DATABASE ${'b'.repeat(bytes)};`])
  })

  it.each([
    ['62 bytes', 'b'.repeat(62), 1],
    ['63 bytes', 'b'.repeat(63), 1],
    ['64 bytes', 'b'.repeat(64), 1],
    ['61 characters but 62 bytes', 'b'.repeat(60) + 'è', 1],
    ['61 bytes, at a pool wide enough to collide', 'b'.repeat(61), 5],
  ])('refuses a name of %s, running no statement', async (_description, name, parallelTests) => {
    dreamApp.set('parallelTests', parallelTests)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({ primary: { ...credentials, name } })

    await expect(PostgresQueryDriver.dbCreate('default')).rejects.toThrow('Shorten the database name')

    expect(connect).not.toHaveBeenCalled()
    expect(statements).toEqual([])
  })

  it('names the database, its length in bytes, the limit and the suffixes in the refusal', async () => {
    const name = 'b'.repeat(60) + 'è'
    dreamApp.set('parallelTests', 4)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({ primary: { ...credentials, name } })

    const error: Error = await PostgresQueryDriver.dbCreate('default').then(
      () => new Error('dbCreate was not refused'),
      (err: Error) => err
    )

    expect(error.message).toContain(`"${name}"`)
    expect(error.message).toContain('"default" connection')
    expect(error.message).toContain('is 62 bytes long')
    expect(error.message).toContain('the first 63 bytes')
    expect(error.message).toContain('_2 to _10')
    expect(error.message).toContain('Shorten the database name to 60 bytes or fewer')
  })

  it('creates a database of any name length outside the test environment', async () => {
    dreamApp.set('parallelTests', 4)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({
      primary: { ...credentials, name: 'b'.repeat(70) },
    })
    process.env.NODE_ENV = 'development'

    await PostgresQueryDriver.dbCreate('default')

    expect(statements).toEqual([`CREATE DATABASE ${'b'.repeat(70)};`])
  })
})
