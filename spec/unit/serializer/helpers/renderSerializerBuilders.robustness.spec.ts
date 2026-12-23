import DreamApp from '../../../../src/dream-app/index.js'
import ObjectSerializer from '../../../../src/serializer/ObjectSerializer.js'
import User from '../../../../test-app/app/models/User.js'
import UserSerializer from '../../../../test-app/app/serializers/UserSerializer.js'

const renderedUser = { id: '7', favoriteWord: 'howyadoin', name: 'fredo', birthdate: null }

// a plain object `depth` levels deep, `{ a: { a: ... { a: innermost } } }`
function nested(depth: number, innermost: unknown = {}): Record<string, unknown> {
  let value = innermost as Record<string, unknown>
  for (let level = 0; level < depth; level++) value = { a: value }
  return value
}

// the value `depth` levels down a value built by `nested`
function dig(value: unknown, depth: number) {
  let current = value as Record<string, unknown>
  for (let level = 0; level < depth; level++) current = current.a as Record<string, unknown>
  return current
}

describe('DreamApp.system.renderSerializerBuilders robustness', () => {
  const renderSerializerBuilders = (...args: Parameters<typeof DreamApp.system.renderSerializerBuilders>) =>
    DreamApp.system.renderSerializerBuilders(...args)

  let user: User

  beforeEach(() => {
    user = User.new({ id: '7', name: 'fredo', favoriteWord: 'howyadoin' })
  })

  context('a frozen or sealed plain object holding a serializer builder', () => {
    it('renders the builder in a frozen object', () => {
      const frozen = Object.freeze({ owner: UserSerializer(user), kept: 1 })
      expect(renderSerializerBuilders(frozen)).toEqual({
        data: { owner: renderedUser, kept: 1 },
        unrendered: null,
      })
    })

    it('renders the builder in a sealed object', () => {
      const sealed = Object.seal({ owner: UserSerializer(user) })
      expect(renderSerializerBuilders(sealed).data).toEqual({ owner: renderedUser })
    })

    it('renders the builder in a plain object held by a frozen object', () => {
      const frozen = Object.freeze({ inner: { owner: UserSerializer(user) } })
      expect(renderSerializerBuilders(frozen).data).toEqual({ inner: { owner: renderedUser } })
    })

    it('renders the builder in a frozen object with a null prototype, keeping the null prototype', () => {
      const plain = Object.create(null) as Record<string, unknown>
      plain.owner = UserSerializer(user)
      const data = renderSerializerBuilders(Object.freeze(plain)).data as Record<string, unknown>
      expect(Object.getPrototypeOf(data)).toBeNull()
      expect(data.owner).toEqual(renderedUser)
    })

    it('leaves the frozen object it was given unchanged', () => {
      const builder = UserSerializer(user)
      const frozen = Object.freeze({ owner: builder })
      renderSerializerBuilders(frozen)
      expect(frozen.owner).toBe(builder)
      expect(Object.isFrozen(frozen)).toBe(true)
    })

    it('renders the builder in a frozen object returned by a customAttribute', () => {
      const rendered = ObjectSerializer({ id: '1' })
        .customAttribute('wrapper', () => Object.freeze({ owner: UserSerializer(user) }), {
          openapi: { type: 'object' },
        })
        .render()
      expect(rendered).toEqual({ wrapper: { owner: renderedUser } })
    })
  })

  context('deeply nested plain data', () => {
    const depth = 10_000

    it('renders a 10,000-deep plain JSON attribute', () => {
      const prefs = nested(depth)
      const rendered = ObjectSerializer({ prefs })
        .attribute('prefs', { openapi: { type: 'object' } })
        .render() as { prefs: unknown }
      expect(rendered.prefs === prefs).toBe(true)
    })

    it('renders a 10,000-deep array', () => {
      let deep: unknown[] = []
      for (let level = 0; level < depth; level++) deep = [deep]
      expect(renderSerializerBuilders(deep).data === deep).toBe(true)
    })

    it('renders a serializer builder 10,000 levels down, copying each object on the way to it', () => {
      const data = nested(depth, { owner: UserSerializer(user) })
      const { data: rendered, unrendered } = renderSerializerBuilders(data)
      expect(unrendered).toBeNull()
      // compared with ===, since a failing matcher would recurse through 10,000 levels to print them
      expect(rendered === data).toBe(false)
      expect(dig(rendered, depth)).toEqual({ owner: renderedUser })
      expect(dig(data, depth).owner).not.toEqual(renderedUser)
    })

    it('finds a Dream model 10,000 levels down, with its path cut to 120 characters', () => {
      const { unrendered } = renderSerializerBuilders(nested(depth, { user }))
      expect(unrendered?.value).toBe(user)
      expect(unrendered?.path).toEqual(`${'a.'.repeat(60)}…`)
    })
  })
})
