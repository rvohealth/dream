import { Kysely } from 'kysely'
import {
  closeAllConnectionsForConnectionName,
  dreamDbConnections,
} from '../../../src/db/DreamDbConnection.js'
import DreamApp from '../../../src/dream-app/index.js'
import ModelForOpenapiTypeSpecs from '../../../test-app/app/models/ModelForOpenapiTypeSpec.js'

describe('closeAllConnectionsForConnectionName', () => {
  const fakeConnectionName = 'fakeConnectionForDestroySpecs'

  afterEach(() => {
    delete dreamDbConnections()[fakeConnectionName]
  })

  context('when destroying a connection rejects', () => {
    it('logs the rejection instead of silently swallowing it', async () => {
      const logSpy = vi.spyOn(DreamApp, 'logWithLevel').mockImplementation(() => {})
      const error = new Error('destroy failure')

      dreamDbConnections()[fakeConnectionName] = {
        primary: { destroy: () => Promise.reject(error) } as unknown as Kysely<any>,
      }

      await closeAllConnectionsForConnectionName(fakeConnectionName)

      expect(logSpy).toHaveBeenCalledWith(
        'error',
        expect.stringContaining(`${fakeConnectionName}:primary`),
        error
      )
    })

    it('still destroys the other connections for the connection name', async () => {
      vi.spyOn(DreamApp, 'logWithLevel').mockImplementation(() => {})
      const destroySpy = vi.fn(() => Promise.resolve())

      dreamDbConnections()[fakeConnectionName] = {
        primary: { destroy: () => Promise.reject(new Error('destroy failure')) } as unknown as Kysely<any>,
        replica: { destroy: destroySpy } as unknown as Kysely<any>,
      }

      await closeAllConnectionsForConnectionName(fakeConnectionName)

      expect(destroySpy).toHaveBeenCalledOnce()
      expect(dreamDbConnections()[fakeConnectionName]).toEqual({})
    })
  })

  context('when destroying connections succeeds', () => {
    it('does not log', async () => {
      const logSpy = vi.spyOn(DreamApp, 'logWithLevel').mockImplementation(() => {})

      dreamDbConnections()[fakeConnectionName] = {
        primary: { destroy: () => Promise.resolve() } as unknown as Kysely<any>,
      }

      await closeAllConnectionsForConnectionName(fakeConnectionName)

      expect(logSpy).not.toHaveBeenCalled()
    })
  })
})

describe('keys inside a json or jsonb value read through a Dream connection', () => {
  it('come back as stored through a model load', async () => {
    const value = { hot_tub: true, nested: [{ room_type: 'suite' }] }
    const record = await ModelForOpenapiTypeSpecs.create({
      email: 'a@b.com',
      passwordDigest: 'abcd',
      jsonData: value,
      jsonbData: value,
      favoriteJsonbs: [value],
    })

    const reloaded = await ModelForOpenapiTypeSpecs.findOrFail(record.id)
    expect(reloaded.jsonData).toEqual({ hot_tub: true, nested: [{ room_type: 'suite' }] })
    expect(reloaded.jsonbData).toEqual({ hot_tub: true, nested: [{ room_type: 'suite' }] })
    expect(reloaded.favoriteJsonbs).toEqual([{ hot_tub: true, nested: [{ room_type: 'suite' }] }])
  })

  it('come back as stored through pluck', async () => {
    const value = { hot_tub: true, nested: [{ room_type: 'suite' }] }
    await ModelForOpenapiTypeSpecs.create({
      email: 'a@b.com',
      passwordDigest: 'abcd',
      jsonData: value,
      jsonbData: value,
    })

    expect(await ModelForOpenapiTypeSpecs.pluck('jsonData', 'jsonbData')).toEqual([
      [
        { hot_tub: true, nested: [{ room_type: 'suite' }] },
        { hot_tub: true, nested: [{ room_type: 'suite' }] },
      ],
    ])
  })

  it('come back as stored through a toKysely query, under camelized column names', async () => {
    const value = { hot_tub: true, nested: [{ room_type: 'suite' }] }
    const record = await ModelForOpenapiTypeSpecs.create({
      email: 'a@b.com',
      passwordDigest: 'abcd',
      jsonbData: value,
      favoriteJsonbs: [value],
    })

    const row = await ModelForOpenapiTypeSpecs.toKysely('select')
      .select(['jsonbData', 'favoriteJsonbs'])
      .where('id', '=', record.id)
      .executeTakeFirstOrThrow()
    expect(row.jsonbData).toEqual({ hot_tub: true, nested: [{ room_type: 'suite' }] })
    expect(row.favoriteJsonbs).toEqual([{ hot_tub: true, nested: [{ room_type: 'suite' }] }])
  })

  context('with camelizeNestedJsonKeys set before the connection opens', () => {
    beforeEach(async () => {
      DreamApp.getOrFail().set('camelizeNestedJsonKeys', true)
      await closeAllConnectionsForConnectionName('default')
    })

    afterEach(async () => {
      await closeAllConnectionsForConnectionName('default')
    })

    it('come back camelized through a model load, pluck and a toKysely query', async () => {
      const value = { hot_tub: true, nested: [{ room_type: 'suite' }] }
      const record = await ModelForOpenapiTypeSpecs.create({
        email: 'a@b.com',
        passwordDigest: 'abcd',
        jsonbData: value,
        favoriteJsonbs: [value],
      })

      const reloaded = await ModelForOpenapiTypeSpecs.findOrFail(record.id)
      expect(reloaded.jsonbData).toEqual({ hotTub: true, nested: [{ roomType: 'suite' }] })
      expect(reloaded.favoriteJsonbs).toEqual([{ hotTub: true, nested: [{ roomType: 'suite' }] }])

      expect(await ModelForOpenapiTypeSpecs.pluck('jsonbData')).toEqual([
        { hotTub: true, nested: [{ roomType: 'suite' }] },
      ])

      const row = await ModelForOpenapiTypeSpecs.toKysely('select')
        .select(['jsonbData'])
        .where('id', '=', record.id)
        .executeTakeFirstOrThrow()
      expect(row.jsonbData).toEqual({ hotTub: true, nested: [{ roomType: 'suite' }] })
    })
  })
})
