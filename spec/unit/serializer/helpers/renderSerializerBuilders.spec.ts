import DreamApp from '../../../../src/dream-app/index.js'
import BaseClockTime from '../../../../src/utils/datetime/BaseClockTime.js'
import CalendarDate from '../../../../src/utils/datetime/CalendarDate.js'
import ClockTime from '../../../../src/utils/datetime/ClockTime.js'
import { DateTime } from '../../../../src/utils/datetime/DateTime.js'
import User from '../../../../test-app/app/models/User.js'
import UserSerializer from '../../../../test-app/app/serializers/UserSerializer.js'
import PetSerializer from '../../../../test-app/app/serializers/view-model/PetSerializer.js'
import PetViewModel from '../../../../test-app/app/view-models/PetViewModel.js'

class UserResult {
  constructor(public user: unknown) {}
}

describe('DreamApp.system.renderSerializerBuilders', () => {
  const renderSerializerBuilders = (...args: Parameters<typeof DreamApp.system.renderSerializerBuilders>) =>
    DreamApp.system.renderSerializerBuilders(...args)

  let user: User

  beforeEach(() => {
    user = User.new({ id: '7', name: 'fredo', favoriteWord: 'howyadoin' })
  })

  it('renders a serializer builder given as the data', () => {
    expect(renderSerializerBuilders(UserSerializer(user))).toEqual({
      data: { id: '7', favoriteWord: 'howyadoin', name: 'fredo', birthdate: null },
      unrendered: null,
    })
  })

  it('renders serializer builders nested in plain objects and arrays, with the passthrough and render options', () => {
    const pet = new PetViewModel({ id: '3', name: 'Snoopy', species: 'dog' })
    const { data, unrendered } = renderSerializerBuilders(
      { a: [{ b: PetSerializer(pet, {}) }] },
      {},
      { casing: 'snake' }
    )
    expect(unrendered).toBeNull()
    expect(data).toEqual({
      a: [
        {
          b: {
            id: '3',
            favorite_treats: [],
            name: 'Snoopy',
            favorite_days_of_week: ['Monday', 'Tuesday'],
            species: 'dog',
          },
        },
      ],
    })
  })

  it('renders a serializer builder nested in a plain object with a null prototype', () => {
    const plain = Object.create(null) as Record<string, unknown>
    plain.user = UserSerializer(user)
    expect((renderSerializerBuilders(plain).data as Record<string, unknown>).user).toEqual({
      id: '7',
      favoriteWord: 'howyadoin',
      name: 'fredo',
      birthdate: null,
    })
  })

  it('does not change the data it was given', () => {
    const builder = UserSerializer(user)
    const original = { users: [builder] }
    renderSerializerBuilders(original)
    expect(original.users[0]).toBe(builder)
  })

  it('returns plain data holding nothing to render as it was given', () => {
    const plain = { a: [1, 'two', { three: null }] }
    expect(renderSerializerBuilders(plain).data).toBe(plain)
  })

  it('copies only the plain objects and arrays on the way to a rendered builder', () => {
    const untouched = { x: 1 }
    const plain = { untouched, path: [{ user: UserSerializer(user) }] }
    const { data } = renderSerializerBuilders(plain)
    expect(data).not.toBe(plain)
    expect((data as typeof plain).untouched).toBe(untouched)
  })

  it('passes dates, times and other class instances untouched, without descending them', () => {
    const at = DateTime.now()
    const on = CalendarDate.today()
    const clock: BaseClockTime = ClockTime.now()
    const date = new Date()
    const map = new Map([['user', user]])
    const holder = new UserResult(user)
    const plain = { at, on, clock, date, map, holder }

    const { data, unrendered } = renderSerializerBuilders(plain)
    expect(unrendered).toBeNull()
    expect(data).toBe(plain)
  })

  it('finds a Dream model nested in plain data, with its path', () => {
    const { unrendered } = renderSerializerBuilders({ results: [{ ok: true }, { 'odd key': user }] })
    expect(unrendered?.path).toEqual('results[1]["odd key"]')
    expect(unrendered?.value).toBe(user)
  })

  it('escapes line and paragraph separators, C1 controls and bidirectional controls in a quoted key', () => {
    const { unrendered } = renderSerializerBuilders({ 'a\u2028b\u202ec\u0085': user })
    expect(unrendered?.path).toEqual('["a\\u2028b\\u202ec\\u0085"]')
  })

  it('starts the path from the path given', () => {
    const { unrendered } = renderSerializerBuilders({ user }, {}, {}, 'results[2]')
    expect(unrendered?.path).toEqual('results[2].user')
  })

  it('finds a Dream model given as the data itself, with an empty path', () => {
    expect(renderSerializerBuilders(user).unrendered).toEqual({
      path: '',
      kind: 'a Dream model',
      className: 'User',
      value: user,
    })
  })

  it('finds a view model nested in plain data', () => {
    const viewModel = new PetViewModel({ id: '3' })
    expect(renderSerializerBuilders({ viewModel }).unrendered).toEqual({
      path: 'viewModel',
      kind: 'a view model',
      className: 'PetViewModel',
      value: viewModel,
    })
  })

  it('descends a plain object with a serializers key, which is not a view model', () => {
    const { unrendered } = renderSerializerBuilders({ serializers: { default: 'x' }, nested: { user } })
    expect(unrendered?.path).toEqual('nested.user')
  })

  it('does not hang on a self-referencing plain object', () => {
    const cyclic: Record<string, unknown> = { a: 1 }
    cyclic.self = cyclic
    cyclic.list = [cyclic]

    const { data, unrendered } = renderSerializerBuilders(cyclic)
    expect(unrendered).toBeNull()
    expect(data).toBe(cyclic)
  })

  it('finds a model reachable through a cycle', () => {
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    cyclic.user = user

    expect(renderSerializerBuilders(cyclic).unrendered?.path).toEqual('user')
  })

  it('renders a builder reached twice through a shared reference once, giving both places its output', () => {
    const shared = { user: UserSerializer(user) }
    const { data } = renderSerializerBuilders({ a: shared, b: [shared] })
    const rendered = data as { a: unknown; b: unknown[] }
    expect(rendered.a).toEqual({
      user: { id: '7', favoriteWord: 'howyadoin', name: 'fredo', birthdate: null },
    })
    expect(rendered.b[0]).toBe(rendered.a)
  })

  it('keeps a key named __proto__ a key of the copy, leaving its prototype alone', () => {
    const plain = {} as Record<string, unknown>
    Object.defineProperty(plain, '__proto__', {
      value: { user: UserSerializer(user) },
      enumerable: true,
      writable: true,
      configurable: true,
    })
    const data = renderSerializerBuilders(plain).data as Record<string, unknown>
    expect(Object.getPrototypeOf(data)).toBe(Object.prototype)
    expect(Object.getOwnPropertyDescriptor(data, '__proto__')?.value).toEqual({
      user: { id: '7', favoriteWord: 'howyadoin', name: 'fredo', birthdate: null },
    })
  })
})
