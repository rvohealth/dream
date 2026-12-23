import DreamApp from '../../../../src/dream-app/index.js'
import DreamSerializer from '../../../../src/serializer/DreamSerializer.js'
import Pet from '../../../../test-app/app/models/Pet.js'
import User from '../../../../test-app/app/models/User.js'
import PetViewModel from '../../../../test-app/app/view-models/PetViewModel.js'

// esbuild gives some classes a leading underscore (see Dream.sanitizedName);
// these are named so to stand for one
class _User extends User {}
class _PetViewModel extends PetViewModel {}

describe('DreamApp.system.renderSerializerBuilders, describing the model it finds', () => {
  const renderSerializerBuilders = (...args: Parameters<typeof DreamApp.system.renderSerializerBuilders>) =>
    DreamApp.system.renderSerializerBuilders(...args)

  let user: User

  beforeEach(() => {
    user = User.new({ id: '7', name: 'fredo', favoriteWord: 'howyadoin' })
  })

  it('describes a Dream model by its kind and class name', () => {
    const { unrendered } = renderSerializerBuilders({ results: [{ user }] })
    expect(unrendered?.kind).toEqual('a Dream model')
    expect(unrendered?.className).toEqual('User')
    expect(unrendered?.path).toEqual('results[0].user')
  })

  it('describes a view model by its kind and class name', () => {
    const { unrendered } = renderSerializerBuilders({ pet: new PetViewModel({ id: '3' }) })
    expect(unrendered?.kind).toEqual('a view model')
    expect(unrendered?.className).toEqual('PetViewModel')
  })

  it('names a Dream model whose class name starts with an underscore without it', () => {
    expect(_User.name).toEqual('_User')
    const { unrendered } = renderSerializerBuilders({ user: _User.new({ id: '8' }) })
    expect(unrendered?.className).toEqual('User')
  })

  it('names a view model whose class name starts with an underscore without it', () => {
    expect(_PetViewModel.name).toEqual('_PetViewModel')
    const { unrendered } = renderSerializerBuilders({ pet: new _PetViewModel({ id: '3' }) })
    expect(unrendered?.className).toEqual('PetViewModel')
  })

  it('cuts a path longer than 120 characters to 120, marking the cut with …', () => {
    const longKey = 'k'.repeat(200)
    const { unrendered } = renderSerializerBuilders({ [longKey]: user })
    expect(unrendered?.path).toEqual(`${'k'.repeat(120)}…`)
  })

  it('cuts a long path given as the starting path as well', () => {
    const { unrendered } = renderSerializerBuilders({ user }, {}, {}, 'p'.repeat(130))
    expect(unrendered?.path).toEqual(`${'p'.repeat(120)}…`)
  })

  it('leaves a path of exactly 120 characters whole', () => {
    const key = 'k'.repeat(120)
    expect(renderSerializerBuilders({ [key]: user }).unrendered?.path).toEqual(key)
  })
})

describe('rendering a serializer whose attribute value is a model whose class name starts with an underscore', () => {
  let pet: Pet

  beforeEach(() => {
    pet = Pet.new({ id: '3', name: 'Snoopy' })
  })

  it('names a Dream model without the underscore', () => {
    const MySerializer = (data: Pet) =>
      DreamSerializer(Pet, data).customAttribute('owner', () => _User.new({ id: '8' }), { openapi: 'string' })

    expect(() => MySerializer(pet).render()).toThrow(
      /customAttribute `owner`, whose value is a Dream model, User,[\s\S]*\(\) => UserSerializer\(user\)/
    )
  })

  it('names a view model without the underscore', () => {
    const MySerializer = (data: Pet) =>
      DreamSerializer(Pet, data).customAttribute('summary', () => new _PetViewModel({ id: data.id }), {
        openapi: 'string',
      })

    expect(() => MySerializer(pet).render()).toThrow(
      /customAttribute `summary`, whose value is a view model, PetViewModel,[\s\S]*\(\) => PetViewModelSerializer\(petViewModel\)/
    )
  })

  it('names a path longer than 120 characters cut to 120, marked with …', () => {
    const longKey = 'k'.repeat(200)
    const owner = User.new({ id: '7' })
    const MySerializer = (data: Pet) =>
      DreamSerializer(Pet, data).customAttribute('wrapper', () => ({ [longKey]: owner }), {
        openapi: 'string',
      })

    expect(() => MySerializer(pet).render()).toThrow(`at \`${'k'.repeat(120)}…\`,`)
  })
})
