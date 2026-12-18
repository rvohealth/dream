import UnrenderedModelInSerializerAttribute from '../../../src/errors/serializers/UnrenderedModelInSerializerAttribute.js'
import DreamSerializer from '../../../src/serializer/DreamSerializer.js'
import ObjectSerializer from '../../../src/serializer/ObjectSerializer.js'
import CalendarDate from '../../../src/utils/datetime/CalendarDate.js'
import { DateTime } from '../../../src/utils/datetime/DateTime.js'
import Collar from '../../../test-app/app/models/Collar.js'
import Pet from '../../../test-app/app/models/Pet.js'
import User from '../../../test-app/app/models/User.js'
import UserSerializer from '../../../test-app/app/serializers/UserSerializer.js'
import PetViewModel from '../../../test-app/app/view-models/PetViewModel.js'

describe('rendering a serializer whose attribute value is, or holds, a model it has not rendered', () => {
  let user: User
  let pet: Pet

  beforeEach(() => {
    user = User.new({ id: '7', name: 'fredo', favoriteWord: 'howyadoin', email: 'a@b.c', password: 'x' })
    pet = Pet.new({ id: '3', name: 'Snoopy', user })
  })

  context('a customAttribute', () => {
    it('refuses a Dream model returned by the callback', () => {
      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).customAttribute('owner', () => data.user, { openapi: 'string' })

      expect(() => MySerializer(pet).render()).toThrow(UnrenderedModelInSerializerAttribute)
      expect(() => MySerializer(pet).render()).toThrow(
        /DreamSerializer of Pet renders customAttribute `owner`, whose value is a Dream model, User,/
      )
      expect(() => MySerializer(pet).render()).toThrow(/\.rendersOne\('<association>'/)
    })

    it('refuses a view model returned by the callback', () => {
      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).customAttribute('summary', () => new PetViewModel({ id: data.id }), {
          openapi: 'string',
        })

      expect(() => MySerializer(pet).render()).toThrow(
        /renders customAttribute `summary`, whose value is a view model, PetViewModel,/
      )
    })

    it('refuses a Dream model nested in a plain object or array returned by the callback, naming its path', () => {
      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).customAttribute(
          'wrapper',
          () => ({ results: [{ ok: true }, { owner: data.user }] }),
          { openapi: 'string' }
        )

      expect(() => MySerializer(pet).render()).toThrow(
        /renders customAttribute `wrapper`, whose value holds a Dream model, User, at `results\[1\]\.owner`/
      )
    })

    it('refuses a Dream model in an array returned by the callback, naming its index', () => {
      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).customAttribute('owners', () => [null, data.user], { openapi: 'string' })

      expect(() => MySerializer(pet).render()).toThrow(/whose value holds a Dream model, User, at `\[1\]`/)
    })

    it('refuses a Dream model returned by a flattened customAttribute', () => {
      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).customAttribute('wrapper', () => ({ owner: data.user }), {
          openapi: { type: 'object', properties: { owner: { type: 'string' } } },
          flatten: true,
        })

      expect(() => MySerializer(pet).render()).toThrow(/whose value holds a Dream model, User, at `owner`/)
    })

    it("renders a serializer builder nested in a plain object or array returned by the callback in the render's casing, leaving the keys the callback wrote as written", () => {
      // The value a customAttribute callback returns keeps the keys the developer wrote, whatever
      // the render's casing (SerializerRenderer leaves nested values as returned), so `users` and
      // `theUser` stay as written. The serializer nested inside that value is rendered in the
      // render's casing, like any other serializer, so its own keys come out snake cased.
      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).customAttribute(
          'wrapper',
          () => ({ users: [{ theUser: UserSerializer(data.user!) }] }),
          { openapi: 'string' }
        )

      expect(MySerializer(pet).render({}, { casing: 'snake' })).toEqual({
        wrapper: {
          users: [{ theUser: { id: '7', favorite_word: 'howyadoin', name: 'fredo', birthdate: null } }],
        },
      })
    })

    it('leaves a DateTime or CalendarDate nested in a plain object returned by the callback as it is', () => {
      const at = DateTime.now()
      const on = CalendarDate.today()
      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).customAttribute('times', () => ({ at, nested: [on] }), {
          openapi: 'string',
        })

      const rendered = MySerializer(pet).render() as { times: { at: DateTime; nested: CalendarDate[] } }
      expect(rendered.times.at).toBe(at)
      expect(rendered.times.nested[0]).toBe(on)
    })

    it('returns a plain object holding nothing to render as it was returned', () => {
      const value = { a: [1, { b: 'c' }] }
      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).customAttribute('plain', () => value, { openapi: 'string' })

      expect((MySerializer(pet).render() as { plain: unknown }).plain).toBe(value)
    })

    it('does not hang on a self-referencing value', () => {
      const cyclic: Record<string, unknown> = { a: 1 }
      cyclic.self = cyclic
      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).customAttribute('cyclic', () => cyclic, { openapi: 'string' })

      expect((MySerializer(pet).render() as { cyclic: unknown }).cyclic).toBe(cyclic)
    })
  })

  context('a delegatedAttribute', () => {
    it('refuses a Dream model as the delegated value', () => {
      const collar = Collar.new({ pet })
      // the types and DreamApp.init refuse this declaration too (refusesAssociationAttributes.spec.ts);
      // the render refuses it as well, for a serializer that gets past both
      const MySerializer = (data: Collar) =>
        // @ts-expect-error an association is rendered with rendersOne or rendersMany, not delegatedAttribute
        DreamSerializer(Collar, data).delegatedAttribute('pet', 'user', { openapi: 'string' })

      expect(() => MySerializer(collar).render()).toThrow(
        /DreamSerializer of Collar renders delegatedAttribute `user`, whose value is a Dream model, User,/
      )
    })
  })

  context('an attribute', () => {
    it('refuses a Dream model as a DreamSerializer attribute value', () => {
      // the types and DreamApp.init refuse this declaration too (refusesAssociationAttributes.spec.ts);
      // the render refuses it as well, for a serializer that gets past both
      const MySerializer = (data: Pet) =>
        // @ts-expect-error an association is rendered with rendersOne or rendersMany, not attribute
        DreamSerializer(Pet, data).attribute('user', { openapi: 'string' })

      expect(() => MySerializer(pet).render()).toThrow(
        /DreamSerializer of Pet renders attribute `user`, whose value is a Dream model, User,/
      )
    })

    it('refuses a Dream model as an ObjectSerializer attribute value', () => {
      const MySerializer = (data: { owner: User }) =>
        ObjectSerializer(data).attribute('owner', { openapi: 'string' })

      expect(() => MySerializer({ owner: user }).render()).toThrow(
        /ObjectSerializer of Object renders attribute `owner`, whose value is a Dream model, User,/
      )
    })

    it('refuses a view model in an array attribute value, naming its index', () => {
      const MySerializer = (data: { pets: PetViewModel[] }) =>
        ObjectSerializer(data).attribute('pets', { openapi: 'string' })

      expect(() => MySerializer({ pets: [new PetViewModel({ id: '1' })] }).render()).toThrow(
        /renders attribute `pets`, whose value holds a view model, PetViewModel, at `\[0\]`/
      )
    })

    it('renders a serializer builder nested in a plain attribute value', () => {
      const MySerializer = (data: { wrapper: object }) =>
        ObjectSerializer(data).attribute('wrapper', { openapi: 'string' })

      expect(MySerializer({ wrapper: { theUser: UserSerializer(user) } }).render()).toEqual({
        wrapper: { theUser: { id: '7', favoriteWord: 'howyadoin', name: 'fredo', birthdate: null } },
      })
    })
  })
})
