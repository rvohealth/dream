import Decorators from '../../../../src/decorators/Decorators.js'
import Dream from '../../../../src/Dream.js'
import DreamApp from '../../../../src/dream-app/index.js'
import DreamSerializer from '../../../../src/serializer/DreamSerializer.js'
import ObjectSerializer from '../../../../src/serializer/ObjectSerializer.js'
import { DreamColumn } from '../../../../src/types/dream.js'
import CalendarDate from '../../../../src/utils/datetime/CalendarDate.js'
import ApplicationModel from '../../../../test-app/app/models/ApplicationModel.js'
import Balloon from '../../../../test-app/app/models/Balloon.js'
import Mylar from '../../../../test-app/app/models/Balloon/Mylar.js'
import Collar from '../../../../test-app/app/models/Collar.js'
import Pet from '../../../../test-app/app/models/Pet.js'
import Rating from '../../../../test-app/app/models/Rating.js'
import User from '../../../../test-app/app/models/User.js'
import UserViewModel from '../../../../test-app/app/view-models/UserViewModel.js'
import initializeDreamApp from '../../../../test-app/cli/helpers/initializeDreamApp.js'
import processDynamicallyDefinedModels from '../../../helpers/processDynamicallyDefinedModels.js'

describe('DreamSerializer#rendersMany', () => {
  it('renders the associated objects', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet1 = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })
    const pet2 = Pet.new({ id: '4', user, name: 'Woodstock', species: 'frog' })
    pet1.ratings = []
    pet2.ratings = []
    user.pets = [pet1, pet2]

    const MySerializer = (data: User) => DreamSerializer(User, data).rendersMany('pets')

    const serializer = MySerializer(user)

    expect(serializer.render()).toEqual({
      pets: [
        {
          id: pet1.id,
          name: 'Snoopy',
          favoriteDaysOfWeek: ['Monday', 'Tuesday'],
          species: 'dog',
          ratings: [],
        },
        {
          id: pet2.id,
          name: 'Woodstock',
          favoriteDaysOfWeek: ['Monday', 'Tuesday'],
          species: 'frog',
          ratings: [],
        },
      ],
    })
  })

  it('supports specifying the serializerKey', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet1 = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog', favoriteTreats: ['chicken'] })
    const pet2 = Pet.new({
      id: '4',
      user,
      name: 'Woodstock',
      species: 'frog',
      favoriteTreats: ['ocean fish'],
    })
    pet1.ratings = []
    pet2.ratings = []
    user.pets = [pet1, pet2]

    const MySerializer = (data: User) =>
      DreamSerializer(User, data).rendersMany('pets', { serializerKey: 'summary' })

    const serializer = MySerializer(user)

    expect(serializer.render()).toEqual({
      pets: [
        {
          id: pet1.id,
          favoriteTreats: ['chicken'],
        },
        {
          id: pet2.id,
          favoriteTreats: ['ocean fish'],
        },
      ],
    })
  })

  it("supports customizing the name of the thing rendered via { as: '...' } (replaces `source: string`)", () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet1 = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })
    const pet2 = Pet.new({ id: '4', user, name: 'Woodstock', species: 'frog' })
    pet1.ratings = []
    pet2.ratings = []
    user.pets = [pet1, pet2]

    const MySerializer = (data: User) => DreamSerializer(User, data).rendersMany('pets', { as: 'pets2' })

    const serializer = MySerializer(user)

    expect(serializer.render()).toEqual({
      pets2: [
        {
          id: pet1.id,
          name: 'Snoopy',
          favoriteDaysOfWeek: ['Monday', 'Tuesday'],
          species: 'dog',
          ratings: [],
        },
        {
          id: pet2.id,
          name: 'Woodstock',
          favoriteDaysOfWeek: ['Monday', 'Tuesday'],
          species: 'frog',
          ratings: [],
        },
      ],
    })
  })

  it('supports supplying a custom DreamSerializer', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet1 = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })
    const pet2 = Pet.new({ id: '4', user, name: 'Woodstock', species: 'frog' })
    pet1.ratings = []
    pet2.ratings = []
    user.pets = [pet1, pet2]

    const CustomSerializer = (data: Pet) => DreamSerializer(Pet, data).attribute('name')
    const MySerializer = (data: User) =>
      DreamSerializer(User, data).rendersMany('pets', { serializer: CustomSerializer })

    const serializer = MySerializer(user)

    expect(serializer.render()).toEqual({
      pets: [
        {
          name: 'Snoopy',
        },
        {
          name: 'Woodstock',
        },
      ],
    })
  })

  it('supports supplying a custom ObjectSerializer', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet1 = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })
    const pet2 = Pet.new({ id: '4', user, name: 'Woodstock', species: 'frog' })
    pet1.ratings = []
    pet2.ratings = []
    user.pets = [pet1, pet2]

    const CustomSerializer = (data: Pet) => ObjectSerializer(data).attribute('name', { openapi: 'string' })
    const MySerializer = (data: User) =>
      DreamSerializer(User, data).rendersMany('pets', { serializer: CustomSerializer })

    const serializer = MySerializer(user)

    expect(serializer.render()).toEqual({
      pets: [
        {
          name: 'Snoopy',
        },
        {
          name: 'Woodstock',
        },
      ],
    })
  })

  it('passes passthrough data', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet1 = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })
    const pet2 = Pet.new({ id: '4', user, name: 'Woodstock', species: 'frog' })
    pet1.ratings = []
    pet2.ratings = []
    user.pets = [pet1, pet2]

    interface PassthroughData {
      locale: 'en-US' | 'es-ES'
    }

    const CustomSerializer = (data: Pet, passthroughData: PassthroughData) =>
      DreamSerializer(Pet, data, passthroughData).customAttribute(
        'title',
        () => `${passthroughData.locale}-${data.name}`,
        { openapi: 'string' }
      )
    ;(CustomSerializer as any)['globalName'] = 'CustomPetSerializer'
    ;(CustomSerializer as any)['openapiName'] = 'CustomPet'
    const MySerializer = (data: User) =>
      DreamSerializer(User, data).rendersMany('pets', { serializer: CustomSerializer })

    const serializer = MySerializer(user)

    expect(serializer.render({ locale: 'en-US' })).toEqual({
      pets: [
        {
          title: 'en-US-Snoopy',
        },
        {
          title: 'en-US-Woodstock',
        },
      ],
    })
  })

  context('with casing specified', () => {
    context('snake casing', () => {
      it('applies snake casing to nested serializer keys', () => {
        const birthdate = CalendarDate.fromISO('1950-10-02')
        const user = User.new({ id: '7', name: 'Charlie', birthdate })
        const pet1 = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })
        const pet2 = Pet.new({ id: '4', user, name: 'Woodstock', species: 'frog' })
        pet1.ratings = []
        pet2.ratings = []
        user.pets = [pet1, pet2]

        const MySerializer = (data: User) => DreamSerializer(User, data).rendersMany('pets')

        const serializer = MySerializer(user)

        expect(serializer.render({}, { casing: 'snake' })).toEqual({
          pets: [
            {
              id: pet1.id,
              name: 'Snoopy',
              favorite_days_of_week: ['Monday', 'Tuesday'],
              species: 'dog',
              ratings: [],
            },
            {
              id: pet2.id,
              name: 'Woodstock',
              favorite_days_of_week: ['Monday', 'Tuesday'],
              species: 'frog',
              ratings: [],
            },
          ],
        })
      })
    })
  })

  context('a property that is not an association, when the app boots', () => {
    const deco = new Decorators<typeof PetWithOwners>()

    class PetWithOwners extends ApplicationModel {
      public override get table() {
        return 'pets' as const
      }

      @deco.BelongsTo('User', { on: 'userId', optional: true })
      public keeper: User | null
      public userId: DreamColumn<PetWithOwners, 'userId'>

      public get owners() {
        return this.keeper ? [this.keeper] : []
      }

      public get collars(): Collar[] {
        return []
      }

      public get ownerViewModels() {
        return this.owners.map(owner => new UserViewModel({ id: owner.id }))
      }
    }

    beforeEach(() => {
      processDynamicallyDefinedModels(PetWithOwners)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({
        ...DreamApp.getOrFail().models,
        PetWithOwners,
      })
    })

    it.each([undefined, {}, { serializerKey: 'summary' }, { as: 'humans' }])(
      'is refused with the options %j, naming the serializer, model, method and property',
      async options => {
        const PetOwnersSerializer = (data: PetWithOwners) =>
          DreamSerializer(PetWithOwners, data).rendersMany('owners', options as any)
        vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnersSerializer })

        await expect(initializeDreamApp()).rejects.toThrow(
          "PetOwnersSerializer declares .rendersMany('owners') on PetWithOwners, but no association named 'owners' is registered on PetWithOwners"
        )
      }
    )

    it('is refused with advice to render the association under another name, or else to pass a serializer', async () => {
      const PetOwnersSerializer = (data: PetWithOwners) =>
        DreamSerializer(PetWithOwners, data).rendersMany('owners', {} as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnersSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(".rendersMany('<association>', { as: 'owners' })")
      await expect(initializeDreamApp()).rejects.toThrow(
        ".rendersMany('owners', { serializer: <serializer> })"
      )
    })

    it('is refused when the name is an association only of another model on the same table', async () => {
      // `collars` is an association of Pet, and the generated schema merges the associations of
      // the models on a table, so this compiles
      const PetOwnersSerializer = (data: PetWithOwners) =>
        DreamSerializer(PetWithOwners, data).rendersMany('collars')
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnersSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(
        "PetOwnersSerializer declares .rendersMany('collars') on PetWithOwners"
      )
    })

    it('is accepted with a serializer', async () => {
      const OwnerSerializer = (data: User) => DreamSerializer(User, data).attribute('name')
      const PetOwnersSerializer = (data: PetWithOwners) =>
        DreamSerializer(PetWithOwners, data).rendersMany('owners', { serializer: OwnerSerializer })
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnersSerializer })

      await expect(initializeDreamApp()).resolves.toBeInstanceOf(DreamApp)
    })

    it('is accepted with a viewModelClass', async () => {
      const PetOwnersSerializer = (data: PetWithOwners) =>
        DreamSerializer(PetWithOwners, data).rendersMany('ownerViewModels', { viewModelClass: UserViewModel })
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnersSerializer })

      await expect(initializeDreamApp()).resolves.toBeInstanceOf(DreamApp)
    })
  })

  context('an association that holds a single model, when the app boots', () => {
    it.each([
      ['no options', undefined],
      ['a serializerKey', { serializerKey: 'summary' }],
      ['a serializer', { serializer: (data: User) => DreamSerializer(User, data) }],
    ])('is refused with %s, naming the serializer, model, method and association', async (_, options) => {
      const PetUsersSerializer = (data: Pet) =>
        DreamSerializer(Pet, data).rendersMany('user' as any, options as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetUsersSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(
        "PetUsersSerializer declares .rendersMany('user') on Pet, but 'user' is a BelongsTo association"
      )
    })

    it.each([
      ['a HasOne', Pet, 'currentCollar', 'HasOne'],
      ['a HasOne through another association', Pet, 'featuredPost', 'HasOne'],
      ['a polymorphic BelongsTo', Rating, 'rateable', 'BelongsTo'],
      ['an association of an STI child', Mylar, 'balloonLine', 'HasOne'],
    ])('is refused for %s', async (_, modelClass, name, associationType) => {
      const SingleModelSerializer = (data: any) =>
        DreamSerializer(modelClass as typeof Dream, data).rendersMany(name as never, {} as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ SingleModelSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(
        `.rendersMany('${name}') on ${modelClass.name}, but '${name}' is a ${associationType} association`
      )
    })

    it('is refused with advice to use rendersOne', async () => {
      const PetUsersSerializer = (data: Pet) => DreamSerializer(Pet, data).rendersMany('user' as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetUsersSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(".rendersOne('user')")
    })
  })

  // type tests are all intentionally skipped. Instead, add @ts-expect-error
  // comments, which will become invalid if the type errors stop raising
  context('type tests', () => {
    it.skip('it prevents invalid arguments', () => {
      // @ts-expect-error this is a type test to ensure that invalid args raise
      DreamSerializer(User, User.new()).rendersMany('pets', { as: 'abc', invalidArg: 123 })
    })

    it.skip('requires a serializer for a property that is not an association', () => {
      class PetWithOwners extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public owners: User[]
        public maybeOwners?: User[]
        public ownerViewModels: UserViewModel[]
        public homes: { address: string }[]
      }

      const serializer = DreamSerializer(PetWithOwners, PetWithOwners.new())
      const OwnerSerializer = (data: User) => DreamSerializer(User, data)
      const HomeSerializer = (data: { address: string }) => ObjectSerializer(data)

      // @ts-expect-error the options are required
      serializer.rendersMany('owners')
      // @ts-expect-error `serializer` is required
      serializer.rendersMany('owners', {})
      // @ts-expect-error `serializer` is required
      serializer.rendersMany('owners', { serializerKey: 'summary' })
      // @ts-expect-error `serializer` is required
      serializer.rendersMany('owners', { as: 'humans' })
      // @ts-expect-error the options are required
      serializer.rendersMany('maybeOwners')
      // @ts-expect-error the options are required
      serializer.rendersMany('ownerViewModels')
      // @ts-expect-error `viewModelClass` or `serializer` is required
      serializer.rendersMany('ownerViewModels', { serializerKey: 'summary' })
      // @ts-expect-error the options are required
      serializer.rendersMany('homes')

      serializer.rendersMany('owners', { serializer: OwnerSerializer })
      serializer.rendersMany('owners', { serializer: OwnerSerializer, as: 'humans' })
      serializer.rendersMany('maybeOwners', { serializer: OwnerSerializer })
      serializer.rendersMany('ownerViewModels', { viewModelClass: UserViewModel })
      serializer.rendersMany('ownerViewModels', { viewModelClass: UserViewModel, serializerKey: 'summary' })
      serializer.rendersMany('homes', { serializer: HomeSerializer })
    })

    it.skip('allows an association without a serializer', () => {
      const serializer = DreamSerializer(User, User.new())

      serializer.rendersMany('pets')
      serializer.rendersMany('pets', undefined)
      serializer.rendersMany('pets', {})
      serializer.rendersMany('pets', { serializerKey: 'summary' })
      serializer.rendersMany('pets', { serializer: (data: Pet) => DreamSerializer(Pet, data) })
      serializer.rendersMany('pets', { as: 'animals' })
      DreamSerializer(Pet, Pet.new()).rendersMany('ratings')
    })

    it.skip('allows an association of a base model without a serializer', () => {
      class ModelWithoutTable extends ApplicationModel {
        public pets: Pet[]
        public nullablePets: Pet[] | null
        public optionalPets?: Pet[]
        public homes: { address: string }[]
      }

      const serializer = DreamSerializer(ModelWithoutTable, null as ModelWithoutTable | null)
      serializer.rendersMany('pets')
      serializer.rendersMany('nullablePets', { serializerKey: 'summary' })
      serializer.rendersMany('optionalPets')
      serializer.rendersMany('optionalPets', { serializerKey: 'summary' })
      // @ts-expect-error the options are required for a property that cannot be an association
      serializer.rendersMany('homes')

      class ModelWithEitherTable extends ApplicationModel {
        public override get table(): 'pets' | 'users' {
          return 'pets'
        }

        public collars: Collar[]
        public pets: Pet[]
        public owners: User[]
      }

      const eitherTableSerializer = DreamSerializer(ModelWithEitherTable, ModelWithEitherTable.new())
      eitherTableSerializer.rendersMany('collars')
      eitherTableSerializer.rendersMany('pets', { serializerKey: 'summary' })
      // @ts-expect-error the options are required
      eitherTableSerializer.rendersMany('owners')
    })

    it.skip('allows an association without a serializer when only the model type argument is given', () => {
      class ModelWithoutTable extends ApplicationModel {
        public pets: Pet[]
        public name: string
      }

      const serializer = DreamSerializer(User, User.new())

      serializer.rendersMany<User>('pets')
      serializer.rendersMany<User>('pets', { serializerKey: 'summary' })
      serializer.rendersMany<User>('pets', { as: 'animals' })
      serializer.rendersMany<User>('pets', { serializer: (data: Pet) => DreamSerializer(Pet, data) })
      serializer.rendersMany<{ pets: Pet[]; name: string }>('pets')
      DreamSerializer(Balloon, null as Balloon | null).rendersMany<Balloon>('heartRatings')
      DreamSerializer(ModelWithoutTable, ModelWithoutTable.new()).rendersMany<ModelWithoutTable>('pets')

      // @ts-expect-error this is a type test to ensure that invalid args raise
      serializer.rendersMany<User>('pets', { as: 'abc', invalidArg: 123 })
      // @ts-expect-error the associated model has no serializer by that key
      serializer.rendersMany<User>('pets', { serializerKey: 'invalidKey' })
    })

    it.skip('requires a serializer for a property that is not an association when only the model type argument is given', () => {
      class PetWithOwners extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public collars: Collar[]
        public owners: User[]
        public ownerViewModels: UserViewModel[]
      }

      const serializer = DreamSerializer(PetWithOwners, PetWithOwners.new())
      const OwnerSerializer = (data: User) => DreamSerializer(User, data)

      // @ts-expect-error the options are required
      serializer.rendersMany<PetWithOwners>('owners')
      // @ts-expect-error `serializer` is required
      serializer.rendersMany<PetWithOwners>('owners', {})
      // @ts-expect-error `serializer` is required
      serializer.rendersMany<PetWithOwners>('owners', { serializerKey: 'summary' })
      // @ts-expect-error the options are required
      serializer.rendersMany<PetWithOwners>('ownerViewModels')

      serializer.rendersMany<PetWithOwners>('collars')
      serializer.rendersMany<PetWithOwners>('owners', { serializer: OwnerSerializer })
      serializer.rendersMany<PetWithOwners>('ownerViewModels', { viewModelClass: UserViewModel })
    })

    it.skip('allows an association of either of two models that share a table without a serializer', () => {
      class OtherPet extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public collars: Collar[]
      }

      DreamSerializer(Pet, Pet.new()).rendersMany('collars')
      DreamSerializer(OtherPet, OtherPet.new()).rendersMany('collars')
    })

    it.skip('refuses a property typed as a single value, whatever its options', () => {
      class PetWithSingleValues extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public owner: User
        public optionalOwner?: User
        public ownerViewModel: UserViewModel | null
        public home: { address: string }
        public nickname: string
      }

      const serializer = DreamSerializer(Pet, Pet.new())
      const singleValuesSerializer = DreamSerializer(PetWithSingleValues, PetWithSingleValues.new())
      const ValueSerializer = (data: any) => ObjectSerializer(data)

      // @ts-expect-error a BelongsTo holds a single model
      serializer.rendersMany('user')
      // @ts-expect-error a BelongsTo holds a single model
      serializer.rendersMany('user', { serializerKey: 'summary' })
      // @ts-expect-error a BelongsTo holds a single model
      serializer.rendersMany('user', { serializer: ValueSerializer })
      // @ts-expect-error a HasOne holds a single model
      serializer.rendersMany('currentCollar')
      // @ts-expect-error a HasOne through another association holds a single model
      serializer.rendersMany('featuredPost')
      // @ts-expect-error a polymorphic BelongsTo holds a single model
      DreamSerializer(Rating, Rating.new()).rendersMany('rateable')
      // @ts-expect-error a HasOne of an STI child holds a single model
      DreamSerializer(Mylar, Mylar.new()).rendersMany('balloonLine')

      // @ts-expect-error a getter returning one model holds a single model
      singleValuesSerializer.rendersMany('owner', { serializer: ValueSerializer })
      // @ts-expect-error an optional model is a single model
      singleValuesSerializer.rendersMany('optionalOwner', { serializer: ValueSerializer })
      // @ts-expect-error one view model is a single value
      singleValuesSerializer.rendersMany('ownerViewModel', { serializer: ValueSerializer })
      // @ts-expect-error a plain object is a single value
      singleValuesSerializer.rendersMany('home', { serializer: ValueSerializer })
      // @ts-expect-error a string is a single value
      singleValuesSerializer.rendersMany('nickname', { serializer: ValueSerializer })

      // the error names what is wrong with the property, not the missing options
      const message: Parameters<typeof singleValuesSerializer.rendersMany<PetWithSingleValues, 'owner'>> = [
        'rendersMany renders an array: render a single value with rendersOne',
      ]
      return message
    })

    it.skip('refuses a property typed as a single value when only the model type argument is given', () => {
      const serializer = DreamSerializer(Pet, Pet.new())
      const ValueSerializer = (data: any) => ObjectSerializer(data)

      // @ts-expect-error a BelongsTo holds a single model
      serializer.rendersMany<Pet>('user')
      // @ts-expect-error a BelongsTo holds a single model
      serializer.rendersMany<Pet>('user', { serializer: ValueSerializer })
      // @ts-expect-error a string is a single value
      serializer.rendersMany<Pet>('name', { serializer: ValueSerializer })
    })

    it.skip('allows a property whose type admits an array', () => {
      class PetWithLooseTypes extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public anything: any
        public something: unknown
        public someObject: object
        public ownerOrOwners: User | User[]
        public readonlyOwners: readonly User[]
      }

      const serializer = DreamSerializer(PetWithLooseTypes, PetWithLooseTypes.new())
      const LooseSerializer = (data: any) => ObjectSerializer(data)

      serializer.rendersMany('anything', { serializer: LooseSerializer })
      serializer.rendersMany('something', { serializer: LooseSerializer })
      serializer.rendersMany('someObject', { serializer: LooseSerializer })
      serializer.rendersMany('ownerOrOwners', { serializer: LooseSerializer })
      serializer.rendersMany('readonlyOwners', { serializer: LooseSerializer })
    })

    it.skip('follows the property of each model when two models share a table', () => {
      // Pet declares `user` as a BelongsTo
      class OtherPet extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public user: User[]
      }

      DreamSerializer(OtherPet, OtherPet.new()).rendersMany('user')
    })
  })
})
