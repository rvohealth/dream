import pg from 'pg'
import DreamCLI from '../../../../src/cli/index.js'
import DreamApp from '../../../../src/dream-app/index.js'
import KyselyQueryDriver from '../../../../src/dream/QueryDriver/Kysely.js'
import PostgresQueryDriver from '../../../../src/dream/QueryDriver/Postgres.js'

describe('PostgresQueryDriver.rollback', () => {
  const credentials = { user: 'user', password: 'password', host: '127.0.0.1', port: 1, ssl: false as const }
  const originalNodeEnv = process.env.NODE_ENV
  let rollback: ReturnType<typeof vi.spyOn>
  let dreamApp: DreamApp
  let connect: ReturnType<typeof vi.spyOn>
  let query: ReturnType<typeof vi.spyOn>

  // The driver method that runs the migrations and every Postgres client are
  // stubbed, and the credentials name a port nothing listens on, so no example
  // can reach a server.
  beforeEach(() => {
    dreamApp = DreamApp.getOrFail()
    rollback = vi.spyOn(KyselyQueryDriver, 'rollback').mockResolvedValue(undefined)
    connect = vi.spyOn(pg.Client.prototype, 'connect').mockResolvedValue()
    query = vi.spyOn(pg.Client.prototype, 'query').mockResolvedValue({ rows: [] } as never)
    vi.spyOn(DreamCLI.logger, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv
  })

  it.each([
    ['62 bytes', 'b'.repeat(62), 1],
    ['63 bytes', 'b'.repeat(63), 1],
    ['64 bytes', 'b'.repeat(64), 1],
    ['61 characters but 62 bytes', 'b'.repeat(60) + 'è', 1],
    ['61 bytes, at a pool wide enough to collide', 'b'.repeat(61), 5],
  ])(
    'refuses a name of %s before any migration is rolled back',
    async (_description, name, parallelTests) => {
      dreamApp.set('parallelTests', parallelTests)
      vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({ primary: { ...credentials, name } })

      await expect(PostgresQueryDriver.rollback({ connectionName: 'default', steps: 1 })).rejects.toThrow(
        'Shorten the database name'
      )

      expect(rollback).not.toHaveBeenCalled()
      expect(connect).not.toHaveBeenCalled()
      expect(query).not.toHaveBeenCalled()
    }
  )

  it('rolls back a 61-byte name whose shortened pool names all differ', async () => {
    dreamApp.set('parallelTests', 4)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({
      primary: { ...credentials, name: 'b'.repeat(61) },
    })

    await PostgresQueryDriver.rollback({ connectionName: 'default', steps: 1 })

    expect(rollback).toHaveBeenCalledExactlyOnceWith({ connectionName: 'default', steps: 1 })
  })

  it('rolls back a database of any name length outside the test environment', async () => {
    dreamApp.set('parallelTests', 4)
    vi.spyOn(dreamApp, 'dbCredentialsFor').mockReturnValue({
      primary: { ...credentials, name: 'b'.repeat(70) },
    })
    process.env.NODE_ENV = 'development'

    await PostgresQueryDriver.rollback({ connectionName: 'default', steps: 1 })

    expect(rollback).toHaveBeenCalledExactlyOnceWith({ connectionName: 'default', steps: 1 })
  })
})
