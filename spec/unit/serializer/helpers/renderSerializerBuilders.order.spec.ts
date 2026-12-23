import DreamApp from '../../../../src/dream-app/index.js'
import User from '../../../../test-app/app/models/User.js'
import UserSerializer from '../../../../test-app/app/serializers/UserSerializer.js'

describe('DreamApp.system.renderSerializerBuilders, when the data holds a model', () => {
  const renderSerializerBuilders = (...args: Parameters<typeof DreamApp.system.renderSerializerBuilders>) =>
    DreamApp.system.renderSerializerBuilders(...args)

  let user: User

  beforeEach(() => {
    user = User.new({ id: '7', name: 'fredo', favoriteWord: 'howyadoin' })
  })

  it('renders no builder, not even one reached before the model, and reports the model', () => {
    const builder = UserSerializer(user)
    const render = vi.spyOn(builder, 'render')
    const data = { owner: builder, results: [{ user }] }

    const result = renderSerializerBuilders(data)

    expect(render).not.toHaveBeenCalled()
    expect(result.unrendered).toEqual({
      path: 'results[0].user',
      kind: 'a Dream model',
      className: 'User',
      value: user,
    })
    expect(result.data).toBe(data)
  })
})
