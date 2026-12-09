import Decorators from '../../../../src/decorators/Decorators.js'
import DreamApp from '../../../../src/dream-app/index.js'
import DreamSerializer from '../../../../src/serializer/DreamSerializer.js'
import ObjectSerializer from '../../../../src/serializer/ObjectSerializer.js'
import { DreamColumn } from '../../../../src/types/dream.js'
import CalendarDate from '../../../../src/utils/datetime/CalendarDate.js'
import ApplicationModel from '../../../../test-app/app/models/ApplicationModel.js'
import Balloon from '../../../../test-app/app/models/Balloon.js'
import Latex from '../../../../test-app/app/models/Balloon/Latex.js'
import Collar from '../../../../test-app/app/models/Collar.js'
import Pet from '../../../../test-app/app/models/Pet.js'
import PolymorphicTask from '../../../../test-app/app/models/Polymorphic/Task.js'
import Workout from '../../../../test-app/app/models/Polymorphic/Workout.js'
import Rating from '../../../../test-app/app/models/Rating.js'
import User from '../../../../test-app/app/models/User.js'
import UserViewModel from '../../../../test-app/app/view-models/UserViewModel.js'
import initializeDreamApp from '../../../../test-app/cli/helpers/initializeDreamApp.js'
import processDynamicallyDefinedModels from '../../../helpers/processDynamicallyDefinedModels.js'

describe('DreamSerializer#rendersOne', () => {
  it('renders the Dream model’s default serializer and includes the referenced serializer in the returned referencedSerializers array', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

    const MySerializer = (data: Pet) => DreamSerializer(Pet, data).rendersOne('user')

    const serializer = MySerializer(pet)

    expect(serializer.render()).toEqual({
      user: {
        id: user.id,
        name: 'Charlie',
        favoriteWord: null,
        birthdate: birthdate.toISO(),
      },
    })
  })

  context('when there is no associated model', () => {
    it('renders null', () => {
      const pet = Pet.new({ id: '3', name: 'Snoopy', species: 'dog', user: null })

      const MySerializer = (data: Pet) => DreamSerializer(Pet, data).rendersOne('user')

      const serializer = MySerializer(pet)

      expect(serializer.render()).toEqual({
        user: null,
      })
    })
  })

  context('when optional', () => {
    it('renders a present association unchanged (optional is an OpenAPI-only marker)', () => {
      const birthdate = CalendarDate.fromISO('1950-10-02')
      const user = User.new({ id: '7', name: 'Charlie', birthdate })
      const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

      const MySerializer = (data: Pet) => DreamSerializer(Pet, data).rendersOne('user', { optional: true })

      const serializer = MySerializer(pet)

      expect(serializer.render()).toEqual({
        user: {
          id: user.id,
          name: 'Charlie',
          favoriteWord: null,
          birthdate: birthdate.toISO(),
        },
      })
    })
  })

  context('when the associated attributes are null', () => {
    it('renders the flattened attributes as null', () => {
      const user = User.new({ id: '7', name: null, birthdate: null })
      const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

      const MySerializer = (data: Pet) => DreamSerializer(Pet, data).attribute('species').rendersOne('user')

      const serializer = MySerializer(pet)

      expect(serializer.render()).toEqual({
        species: 'dog',
        user: {
          id: user.id,
          name: null,
          favoriteWord: null,
          birthdate: null,
        },
      })
    })
  })

  context('when the associated attributes are undefined', () => {
    it('renders the flattened attributes as null', () => {
      const user = User.new({ id: '7' })
      const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

      const MySerializer = (data: Pet) => DreamSerializer(Pet, data).attribute('species').rendersOne('user')

      const serializer = MySerializer(pet)

      expect(serializer.render()).toEqual({
        species: 'dog',
        user: {
          id: user.id,
          name: null,
          favoriteWord: null,
          birthdate: null,
        },
      })
    })
  })

  context('when the associated model is null', () => {
    it('renders the flattened attributes as null', () => {
      const user = null
      const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

      const MySerializer = (data: Pet) => DreamSerializer(Pet, data).attribute('species').rendersOne('user')

      const serializer = MySerializer(pet)

      expect(serializer.render()).toEqual({
        species: 'dog',
        user: null,
      })
    })
  })

  it('supports specifying a specific serializerKey', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate, favoriteWord: 'hello' })
    const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

    const MySerializer = (data: Pet) =>
      DreamSerializer(Pet, data).rendersOne('user', { serializerKey: 'summary' })

    const serializer = MySerializer(pet)

    expect(serializer.render()).toEqual({
      user: {
        id: user.id,
        favoriteWord: 'hello',
      },
    })
  })

  it("supports customizing the name of the thing rendered via { as: '...' } (replaces `source: string`)", () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

    const MySerializer = (data: Pet) => DreamSerializer(Pet, data).rendersOne('user', { as: 'user2' })

    const serializer = MySerializer(pet)

    expect(serializer.render()).toEqual({
      user2: {
        id: user.id,
        name: 'Charlie',
        favoriteWord: null,
        birthdate: birthdate.toISO(),
      },
    })
  })

  context('flatten', () => {
    it('spreads the rendered association attributes into the parent output', () => {
      const birthdate = CalendarDate.fromISO('1950-10-02')
      const user = User.new({ id: '7', name: 'Charlie', birthdate })
      const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

      const MySerializer = (data: Pet) =>
        DreamSerializer(Pet, data).attribute('species').rendersOne('user', { flatten: true })

      const serializer = MySerializer(pet)

      expect(serializer.render()).toEqual({
        species: 'dog',
        id: user.id,
        name: 'Charlie',
        favoriteWord: null,
        birthdate: birthdate.toISO(),
      })
    })

    context('when optional and flatten', () => {
      it('spreads a present association unchanged (optional is an OpenAPI-only marker)', () => {
        const birthdate = CalendarDate.fromISO('1950-10-02')
        const user = User.new({ id: '7', name: 'Charlie', birthdate })
        const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data)
            .attribute('species')
            .rendersOne('user', { flatten: true, optional: true })

        const serializer = MySerializer(pet)

        expect(serializer.render()).toEqual({
          species: 'dog',
          id: user.id,
          name: 'Charlie',
          favoriteWord: null,
          birthdate: birthdate.toISO(),
        })
      })
    })

    context('when the associated attributes are null', () => {
      it('renders the flattened attributes as null', () => {
        const user = User.new({ id: '7', name: null, birthdate: null })
        const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data).attribute('species').rendersOne('user', { flatten: true })

        const serializer = MySerializer(pet)

        expect(serializer.render()).toEqual({
          species: 'dog',
          id: user.id,
          name: null,
          favoriteWord: null,
          birthdate: null,
        })
      })
    })

    context('when the associated attributes are undefined', () => {
      it('renders the flattened attributes as null', () => {
        const user = User.new({ id: '7' })
        const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data).attribute('species').rendersOne('user', { flatten: true })

        const serializer = MySerializer(pet)

        expect(serializer.render()).toEqual({
          species: 'dog',
          id: user.id,
          name: null,
          favoriteWord: null,
          birthdate: null,
        })
      })
    })

    context('when the parent declares a key the association also renders', () => {
      it('renders the association value when the parent declares the key earlier', () => {
        const user = User.new({ id: '7', name: 'Charlie' })
        const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data).attribute('id').attribute('name').rendersOne('user', { flatten: true })

        expect(MySerializer(pet).render()).toEqual({
          id: '7',
          name: 'Charlie',
          favoriteWord: null,
          birthdate: null,
        })
      })

      it('renders the parent value when the parent declares the key later', () => {
        const user = User.new({ id: '7', name: 'Charlie' })
        const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data).rendersOne('user', { flatten: true }).attribute('id').attribute('name')

        expect(MySerializer(pet).render()).toEqual({
          id: '3',
          name: 'Snoopy',
          favoriteWord: null,
          birthdate: null,
        })
      })
    })

    context('when the associated model is null', () => {
      it('renders the flattened attributes as null', () => {
        const user = null
        const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data).attribute('species').rendersOne('user', { flatten: true })

        const serializer = MySerializer(pet)

        expect(serializer.render()).toEqual({
          species: 'dog',
          id: null,
          name: null,
          favoriteWord: null,
          birthdate: null,
        })
      })

      it('renders null for a key the parent declares earlier', () => {
        const pet = Pet.new({ id: '3', user: null, name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data).attribute('id').rendersOne('user', { flatten: true })

        expect(MySerializer(pet).render()).toEqual({
          id: null,
          name: null,
          favoriteWord: null,
          birthdate: null,
        })
      })

      it('renders the parent value for a key the parent declares later', () => {
        const pet = Pet.new({ id: '3', user: null, name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data).rendersOne('user', { flatten: true }).attribute('id')

        expect(MySerializer(pet).render()).toEqual({
          id: '3',
          name: null,
          favoriteWord: null,
          birthdate: null,
        })
      })

      it('renders null for every key the viewModelClass serializer declares for a property that is not an association', () => {
        interface PetWithOwner {
          owner: UserViewModel | null
        }

        const pet = Pet.new({ id: '3', name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data)
            .attribute('species')
            .rendersOne<PetWithOwner>('owner', { viewModelClass: UserViewModel, flatten: true })

        expect(MySerializer(pet).render()).toEqual({
          species: 'dog',
          id: null,
          favoriteWord: null,
          name: null,
          birthdate: null,
        })
      })

      it('renders null for every key its serializer declares, without running the serializer callbacks', () => {
        const pet = Pet.new({ id: '3', user: null, name: 'Snoopy', species: 'dog' })

        const OwnerSerializer = (user: User) =>
          DreamSerializer(User, user)
            .attribute('id')
            .attribute('favoriteWord', { default: 'none' })
            .customAttribute('nameLength', () => user.name!.length, { openapi: 'integer' })
            .customAttribute('nameParts', () => ({ firstName: user.name!.split(' ')[0] }), {
              flatten: true,
              openapi: {
                type: 'object',
                properties: { firstName: { type: 'string' } },
                required: ['firstName'],
              },
            })
            .delegatedAttribute('userSettings', 'likesChalupas')
            .rendersOne('featuredPost')
            .rendersMany('posts')
            .rendersOne('mainComposition', { flatten: true })

        const MySerializer = (data: Pet) =>
          DreamSerializer(Pet, data)
            .attribute('species')
            .rendersOne('user', { flatten: true, serializer: OwnerSerializer })

        expect(MySerializer(pet).render()).toEqual({
          species: 'dog',
          id: null,
          favoriteWord: null,
          nameLength: null,
          firstName: null,
          likesChalupas: null,
          featuredPost: null,
          posts: null,
          metadata: null,
          compositionAssets: null,
          passthroughCurrentLocalizedText: null,
        })
      })

      it('renders null for every key the serializer of a polymorphic belongs-to target declares', () => {
        const balloon = Latex.new({ color: 'red', shapable: null })

        const MySerializer = (data: Balloon) =>
          DreamSerializer(Balloon, data).attribute('color').rendersOne('shapable', { flatten: true })

        expect(MySerializer(balloon).render()).toEqual({
          color: 'red',
          id: null,
          name: null,
          type: null,
        })
      })

      it('renders null for every key the serializer of any STI child of the associated class declares', () => {
        const collar = Collar.new({ tagName: 'Spot', balloon: null })

        const MySerializer = (data: Collar) =>
          DreamSerializer(Collar, data).attribute('tagName').rendersOne('balloon', { flatten: true })

        // Balloon's STI children sort Animal, Latex, Mylar, and only Mylar's default serializer
        // renders `mylarOnlyProperty`
        expect(MySerializer(collar).render()).toEqual({
          tagName: 'Spot',
          color: null,
          mylarOnlyProperty: null,
        })
      })

      it('renders a key several STI children declare once, alongside the keys only one child declares', () => {
        const collar = Collar.new({ tagName: 'Spot', balloon: null })

        const MySerializer = (data: Collar) =>
          DreamSerializer(Collar, data)
            .attribute('tagName')
            .rendersOne('balloon', { flatten: true, serializerKey: 'stiUnion' })

        // every `stiUnion` serializer renders `color` and `sandbags`; `material` is Animal's alone,
        // `multicolor` and `heartRatings` Latex's, `mylarOnlyProperty` and `balloonLine` Mylar's
        expect(MySerializer(collar).render()).toEqual({
          tagName: 'Spot',
          color: null,
          sandbags: null,
          material: null,
          multicolor: null,
          heartRatings: null,
          mylarOnlyProperty: null,
          balloonLine: null,
        })
      })
    })

    context('when the associated model is present', () => {
      it('renders null for every key another STI child’s serializer declares that the rendered one does not', () => {
        const collar = Collar.new({ tagName: 'Spot', balloon: Latex.new({ color: null }) })

        const MySerializer = (data: Collar) =>
          DreamSerializer(Collar, data).attribute('tagName').rendersOne('balloon', { flatten: true })

        // Latex's default serializer renders `color` (here null, which stays as rendered), and only
        // Mylar's renders `mylarOnlyProperty`
        expect(MySerializer(collar).render()).toEqual({
          tagName: 'Spot',
          color: null,
          mylarOnlyProperty: null,
        })
      })

      it('renders null for a key the rendered STI child’s serializer declares with `required: false` that another child’s serializer requires', () => {
        const LatexWithOptionalMylarKeySerializer = (data: Latex) =>
          DreamSerializer(Latex, data)
            .attribute('color')
            .customAttribute('mylarOnlyProperty', () => undefined, { openapi: 'string', required: false })
        vi.spyOn(Latex.prototype, 'serializers', 'get').mockReturnValue({
          default: LatexWithOptionalMylarKeySerializer,
        } as unknown as Latex['serializers'])

        const collar = Collar.new({ tagName: 'Spot', balloon: Latex.new({ color: 'red' }) })

        const MySerializer = (data: Collar) =>
          DreamSerializer(Collar, data).attribute('tagName').rendersOne('balloon', { flatten: true })

        expect(MySerializer(collar).render()).toEqual({
          tagName: 'Spot',
          color: 'red',
          mylarOnlyProperty: null,
        })
      })

      it('renders null over a parent key declared earlier for a key the rendered STI child’s serializer leaves out and another child’s requires', () => {
        const LatexWithOptionalMylarKeySerializer = (data: Latex) =>
          DreamSerializer(Latex, data)
            .attribute('color')
            .customAttribute('mylarOnlyProperty', () => undefined, { openapi: 'string', required: false })
        vi.spyOn(Latex.prototype, 'serializers', 'get').mockReturnValue({
          default: LatexWithOptionalMylarKeySerializer,
        } as unknown as Latex['serializers'])

        const collar = Collar.new({ tagName: 'Spot', balloon: Latex.new({ color: 'red' }) })

        const MySerializer = (data: Collar) =>
          DreamSerializer(Collar, data)
            .customAttribute('mylarOnlyProperty', () => 'parent', { openapi: 'string' })
            .rendersOne('balloon', { flatten: true })

        expect(MySerializer(collar).render()).toEqual({ mylarOnlyProperty: null, color: 'red' })
      })

      it('renders a parent key declared later over the null of a key the rendered STI child’s serializer leaves out and another child’s requires', () => {
        const LatexWithOptionalMylarKeySerializer = (data: Latex) =>
          DreamSerializer(Latex, data)
            .attribute('color')
            .customAttribute('mylarOnlyProperty', () => undefined, { openapi: 'string', required: false })
        vi.spyOn(Latex.prototype, 'serializers', 'get').mockReturnValue({
          default: LatexWithOptionalMylarKeySerializer,
        } as unknown as Latex['serializers'])

        const collar = Collar.new({ tagName: 'Spot', balloon: Latex.new({ color: 'red' }) })

        const MySerializer = (data: Collar) =>
          DreamSerializer(Collar, data)
            .rendersOne('balloon', { flatten: true })
            .customAttribute('mylarOnlyProperty', () => 'parent', { openapi: 'string' })

        expect(MySerializer(collar).render()).toEqual({ color: 'red', mylarOnlyProperty: 'parent' })
      })

      it('renders null for every key another polymorphic target’s serializer declares that the rendered one does not', () => {
        const task = PolymorphicTask.new({ taskable: Workout.new({ name: 'run', workoutType: null }) })

        const MySerializer = (data: PolymorphicTask) =>
          DreamSerializer(PolymorphicTask, data).rendersOne('taskable', { flatten: true })

        // Workout's serializer renders `name` and `workoutType`; only Chore's renders
        // `cleaningSupplies`
        expect(MySerializer(task).render()).toEqual({
          name: 'run',
          workoutType: null,
          cleaningSupplies: null,
        })
      })

      it('renders null for a key the rendered polymorphic target’s serializer declares with `required: false` that another target’s serializer requires', () => {
        const WorkoutWithOptionalChoreKeySerializer = (data: Workout) =>
          DreamSerializer(Workout, data)
            .attribute('name')
            .customAttribute('cleaningSupplies', () => undefined, { openapi: 'string', required: false })
        vi.spyOn(Workout.prototype, 'serializers', 'get').mockReturnValue({
          default: WorkoutWithOptionalChoreKeySerializer,
        } as unknown as Workout['serializers'])

        const task = PolymorphicTask.new({ taskable: Workout.new({ name: 'run' }) })

        const MySerializer = (data: PolymorphicTask) =>
          DreamSerializer(PolymorphicTask, data).rendersOne('taskable', { flatten: true })

        // only Chore's serializer requires `cleaningSupplies`
        expect(MySerializer(task).render()).toStrictEqual({ name: 'run', cleaningSupplies: null })
      })
    })
  })

  it('supports supplying a custom DreamSerializer', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

    const CustomSerializer = (data: User) => DreamSerializer(User, data).attribute('name')
    const MySerializer = (data: Pet) =>
      DreamSerializer(Pet, data).rendersOne('user', { serializer: CustomSerializer })

    const serializer = MySerializer(pet)

    expect(serializer.render()).toEqual({
      user: {
        name: 'Charlie',
      },
    })
  })

  it('supports supplying a custom ObjectSerializer', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

    const CustomSerializer = (data: User) => ObjectSerializer(data).attribute('name', { openapi: 'string' })
    const MySerializer = (data: Pet) =>
      DreamSerializer(Pet, data).rendersOne('user', { serializer: CustomSerializer })

    const serializer = MySerializer(pet)

    expect(serializer.render()).toEqual({
      user: {
        name: 'Charlie',
      },
    })
  })

  it('passes passthrough data', () => {
    const birthdate = CalendarDate.fromISO('1950-10-02')
    const user = User.new({ id: '7', name: 'Charlie', birthdate })
    const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

    interface PassthroughData {
      locale: 'en-US' | 'es-ES'
    }

    const CustomSerializer = (data: User, passthroughData: PassthroughData) =>
      DreamSerializer(User, data, passthroughData).customAttribute(
        'title',
        () => `${passthroughData.locale}-${data.name}`,
        { openapi: 'string' }
      )
    ;(CustomSerializer as any)['globalName'] = 'CustomUserSerializer'
    ;(CustomSerializer as any)['openapiName'] = 'CustomUser'
    const MySerializer = (data: Pet) =>
      DreamSerializer(Pet, data).rendersOne('user', { serializer: CustomSerializer })

    const serializer = MySerializer(pet)

    expect(serializer.render({ locale: 'en-US' })).toEqual({
      user: {
        title: 'en-US-Charlie',
      },
    })
  })

  context('with casing specified', () => {
    context('snake casing', () => {
      it('applies snake casing to nested serializer keys', () => {
        const birthdate = CalendarDate.fromISO('1950-10-02')
        const user = User.new({ id: '7', name: 'Charlie', birthdate })
        const pet = Pet.new({ id: '3', user, name: 'Snoopy', species: 'dog' })

        const MySerializer = (data: Pet) => DreamSerializer(Pet, data).rendersOne('user')

        const serializer = MySerializer(pet)

        expect(serializer.render({}, { casing: 'snake' })).toEqual({
          user: {
            id: user.id,
            name: 'Charlie',
            favorite_word: null,
            birthdate: birthdate.toISO(),
          },
        })
      })
    })
  })

  context('a property that is not an association, when the app boots', () => {
    const deco = new Decorators<typeof PetWithOwner>()

    class PetWithOwner extends ApplicationModel {
      public override get table() {
        return 'pets' as const
      }

      @deco.BelongsTo('User', { on: 'userId', optional: true })
      public keeper: User | null
      public userId: DreamColumn<PetWithOwner, 'userId'>

      public get owner() {
        return this.keeper
      }

      public get user() {
        return this.keeper
      }

      public get ownerViewModel() {
        return this.keeper && new UserViewModel({ id: this.keeper.id })
      }
    }

    beforeEach(() => {
      processDynamicallyDefinedModels(PetWithOwner)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({
        ...DreamApp.getOrFail().models,
        PetWithOwner,
      })
    })

    it.each([
      undefined,
      {},
      { serializerKey: 'summary' },
      { as: 'human' },
      { flatten: true },
      { optional: true },
    ])('is refused with the options %j, naming the serializer, model, method and property', async options => {
      const PetOwnerSerializer = (data: PetWithOwner) =>
        DreamSerializer(PetWithOwner, data).rendersOne('owner', options as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnerSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(
        "PetOwnerSerializer declares .rendersOne('owner') on PetWithOwner, but no association named 'owner' is registered on PetWithOwner"
      )
    })

    it('is refused with advice to render the association under another name, or else to pass a serializer', async () => {
      const PetOwnerSerializer = (data: PetWithOwner) =>
        DreamSerializer(PetWithOwner, data).rendersOne('owner', {} as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnerSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(".rendersOne('<association>', { as: 'owner' })")
      await expect(initializeDreamApp()).rejects.toThrow(".rendersOne('owner', { serializer: <serializer> })")
    })

    it('is refused when the name is an association only of another model on the same table', async () => {
      // `user` is an association of Pet, and the generated schema merges the associations of
      // the models on a table, so this compiles
      const PetOwnerSerializer = (data: PetWithOwner) =>
        DreamSerializer(PetWithOwner, data).rendersOne('user')
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnerSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(
        "PetOwnerSerializer declares .rendersOne('user') on PetWithOwner"
      )
    })

    it('is accepted with a serializer', async () => {
      const OwnerSerializer = (data: User) => DreamSerializer(User, data).attribute('name')
      const PetOwnerSerializer = (data: PetWithOwner) =>
        DreamSerializer(PetWithOwner, data).rendersOne('owner', { serializer: OwnerSerializer })
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnerSerializer })

      await expect(initializeDreamApp()).resolves.toBeInstanceOf(DreamApp)
    })

    it('is accepted with a viewModelClass', async () => {
      const PetOwnerSerializer = (data: PetWithOwner) =>
        DreamSerializer(PetWithOwner, data).rendersOne('ownerViewModel', { viewModelClass: UserViewModel })
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnerSerializer })

      await expect(initializeDreamApp()).resolves.toBeInstanceOf(DreamApp)
    })
  })

  context('a HasMany association, when the app boots', () => {
    it.each([
      ['no options', undefined],
      ['a serializerKey', { serializerKey: 'default' }],
      ['flatten', { flatten: true }],
      ['a serializer', { serializer: (data: Rating[]) => ObjectSerializer(data) }],
      ['a viewModelClass', { viewModelClass: UserViewModel }],
    ])('is refused with %s, naming the serializer, model, method and association', async (_, options) => {
      const UserRatingsSerializer = (data: User) =>
        DreamSerializer(User, data).rendersOne('ratings' as any, options as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ UserRatingsSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(
        "UserRatingsSerializer declares .rendersOne('ratings') on User, but 'ratings' is a HasMany association"
      )
    })

    it('is refused through another association', async () => {
      const PetRatingsSerializer = (data: Pet) => DreamSerializer(Pet, data).rendersOne('ratings' as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetRatingsSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(
        "PetRatingsSerializer declares .rendersOne('ratings') on Pet, but 'ratings' is a HasMany association"
      )
    })

    it('is refused with advice to use rendersMany, or else a view model whose collection is preloaded separately', async () => {
      const UserRatingsSerializer = (data: User) => DreamSerializer(User, data).rendersOne('ratings' as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ UserRatingsSerializer })

      await expect(initializeDreamApp()).rejects.toThrow(".rendersMany('ratings')")
      await expect(initializeDreamApp()).rejects.toThrow('{ viewModelClass: <view model class> }')
      await expect(initializeDreamApp()).rejects.toThrow(".preload('ratings')")
    })
  })

  // type tests are all intentionally skipped. Instead, add @ts-expect-error
  // comments, which will become invalid if the type errors stop raising
  context('type tests', () => {
    it.skip('it prevents invalid arguments', () => {
      // @ts-expect-error this is a type test to ensure that invalid args raise
      DreamSerializer(Pet, Pet.new()).rendersOne('user', { as: 'abc', abc: 123 })
    })

    it.skip('requires a serializer for a property that is not an association', () => {
      class PetWithOwner extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public name: DreamColumn<PetWithOwner, 'name'>
        public owner: User | null
        public maybeOwner?: User
        public ownerViewModel: UserViewModel | null
        public home: { address: string }
      }

      const serializer = DreamSerializer(PetWithOwner, PetWithOwner.new())
      const OwnerSerializer = (data: User) => DreamSerializer(User, data)
      const HomeSerializer = (data: { address: string }) => ObjectSerializer(data)

      // @ts-expect-error the options are required
      serializer.rendersOne('owner')
      // @ts-expect-error `serializer` is required
      serializer.rendersOne('owner', {})
      // @ts-expect-error `serializer` is required
      serializer.rendersOne('owner', { serializerKey: 'summary' })
      // @ts-expect-error `serializer` is required
      serializer.rendersOne('owner', { as: 'human' })
      // @ts-expect-error `serializer` is required
      serializer.rendersOne('owner', { flatten: true })
      // @ts-expect-error `serializer` is required
      serializer.rendersOne('owner', { optional: true })
      // @ts-expect-error the options are required
      serializer.rendersOne('maybeOwner')
      // @ts-expect-error the options are required
      serializer.rendersOne('ownerViewModel')
      // @ts-expect-error `viewModelClass` or `serializer` is required
      serializer.rendersOne('ownerViewModel', { serializerKey: 'summary' })
      // @ts-expect-error the options are required
      serializer.rendersOne('home')
      // @ts-expect-error the options are required
      serializer.rendersOne('name')

      serializer.rendersOne('owner', { serializer: OwnerSerializer })
      serializer.rendersOne('owner', {
        serializer: OwnerSerializer,
        as: 'human',
        flatten: true,
        optional: true,
      })
      serializer.rendersOne('maybeOwner', { serializer: OwnerSerializer })
      serializer.rendersOne('ownerViewModel', { viewModelClass: UserViewModel })
      serializer.rendersOne('ownerViewModel', { viewModelClass: UserViewModel, serializerKey: 'summary' })
      serializer.rendersOne('home', { serializer: HomeSerializer })
    })

    it.skip('allows an association without a serializer', () => {
      const serializer = DreamSerializer(Pet, Pet.new())

      serializer.rendersOne('user')
      serializer.rendersOne('user', undefined)
      serializer.rendersOne('user', {})
      serializer.rendersOne('user', { serializerKey: 'summary' })
      serializer.rendersOne('user', { serializer: (data: User) => DreamSerializer(User, data) })
      serializer.rendersOne('user', { as: 'human' })
      serializer.rendersOne('user', { flatten: true })
      serializer.rendersOne('user', { optional: true })
      serializer.rendersOne('featuredPost')
      serializer.rendersOne('currentCollar')
    })

    it.skip('allows an association of a base model without a serializer', () => {
      class ModelWithoutTable extends ApplicationModel {
        public user: User
        public nullableUser: User | null
        public optionalUser?: User
        public home: { address: string }
      }

      const serializer = DreamSerializer(ModelWithoutTable, null as ModelWithoutTable | null)
      serializer.rendersOne('user')
      serializer.rendersOne('nullableUser', { serializerKey: 'summary' })
      serializer.rendersOne('optionalUser')
      serializer.rendersOne('optionalUser', { serializerKey: 'summary', flatten: true })
      // @ts-expect-error the options are required for a property that cannot be an association
      serializer.rendersOne('home')

      class ModelWithEitherTable extends ApplicationModel {
        public override get table(): 'pets' | 'collars' {
          return 'pets'
        }

        public user: User
        public pet: Pet
        public owner: User
      }

      const eitherTableSerializer = DreamSerializer(ModelWithEitherTable, ModelWithEitherTable.new())
      eitherTableSerializer.rendersOne('user')
      eitherTableSerializer.rendersOne('pet', { serializerKey: 'summary' })
      // @ts-expect-error the options are required
      eitherTableSerializer.rendersOne('owner')
    })

    it.skip('allows an association without a serializer when only the model type argument is given', () => {
      class ModelWithoutTable extends ApplicationModel {
        public user: User
        public name: string
      }

      const serializer = DreamSerializer(Pet, Pet.new())

      serializer.rendersOne<Pet>('user')
      serializer.rendersOne<Pet>('user', { serializerKey: 'summary' })
      serializer.rendersOne<Pet>('user', { flatten: true })
      serializer.rendersOne<Pet>('user', { serializer: (data: User) => DreamSerializer(User, data) })
      serializer.rendersOne<{ user: User; name: string }>('user')
      DreamSerializer(Balloon, null as Latex | null).rendersOne<Latex>('balloonLine')
      DreamSerializer(ModelWithoutTable, ModelWithoutTable.new()).rendersOne<ModelWithoutTable>('user')

      // @ts-expect-error this is a type test to ensure that invalid args raise
      serializer.rendersOne<Pet>('user', { as: 'abc', invalidArg: 123 })
      // @ts-expect-error the associated model has no serializer by that key
      serializer.rendersOne<Pet>('user', { serializerKey: 'invalidKey' })
    })

    it.skip('requires a serializer for a property that is not an association when only the model type argument is given', () => {
      class PetWithOwner extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public user: User | null
        public ownerViewModel: UserViewModel | null

        public get owner() {
          return this.user
        }
      }

      const serializer = DreamSerializer(PetWithOwner, PetWithOwner.new())
      const OwnerSerializer = (data: User) => DreamSerializer(User, data)

      // @ts-expect-error the options are required
      serializer.rendersOne<PetWithOwner>('owner')
      // @ts-expect-error `serializer` is required
      serializer.rendersOne<PetWithOwner>('owner', {})
      // @ts-expect-error `serializer` is required
      serializer.rendersOne<PetWithOwner>('owner', { serializerKey: 'summary' })
      // @ts-expect-error the options are required
      serializer.rendersOne<PetWithOwner>('ownerViewModel')

      serializer.rendersOne<PetWithOwner>('user')
      serializer.rendersOne<PetWithOwner>('owner', { serializer: OwnerSerializer })
      serializer.rendersOne<PetWithOwner>('ownerViewModel', { viewModelClass: UserViewModel })
    })

    it.skip('allows an association of either of two models that share a table without a serializer', () => {
      class OtherPet extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public user: User | null
      }

      DreamSerializer(Pet, Pet.new()).rendersOne('user')
      DreamSerializer(OtherPet, OtherPet.new()).rendersOne('user')
    })

    it.skip('refuses a property typed as an array, whatever its options', () => {
      class UserWithArrays extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        public nullableRatings: Rating[] | null
        public optionalRatings?: Rating[]
        public readonlyRatings: readonly Rating[]
        public tags: string[]
        public viewModels: UserViewModel[]
      }

      const serializer = DreamSerializer(User, User.new())
      const arraysSerializer = DreamSerializer(UserWithArrays, UserWithArrays.new())
      const ArraySerializer = (data: any) => ObjectSerializer(data)

      // @ts-expect-error a HasMany holds an array
      serializer.rendersOne('ratings')
      // @ts-expect-error a HasMany holds an array
      serializer.rendersOne('ratings', { serializerKey: 'default' })
      // @ts-expect-error a HasMany holds an array
      serializer.rendersOne('ratings', { flatten: true })
      // @ts-expect-error a HasMany holds an array
      serializer.rendersOne('ratings', { serializer: ArraySerializer })
      // @ts-expect-error a HasMany through another association holds an array
      DreamSerializer(Pet, Pet.new()).rendersOne('ratings', { serializer: ArraySerializer })
      // @ts-expect-error a HasMany holds an array
      DreamSerializer(Balloon, null as Balloon | null).rendersOne<Balloon, 'heartRatings'>('heartRatings')

      // @ts-expect-error a nullable array is an array
      arraysSerializer.rendersOne('nullableRatings', { serializer: ArraySerializer })
      // @ts-expect-error an optional array is an array
      arraysSerializer.rendersOne('optionalRatings', { serializer: ArraySerializer })
      // @ts-expect-error a readonly array is an array
      arraysSerializer.rendersOne('readonlyRatings', { serializer: ArraySerializer })
      // @ts-expect-error an array of strings is an array
      arraysSerializer.rendersOne('tags', { serializer: ArraySerializer })
      // @ts-expect-error an array of view models is an array
      arraysSerializer.rendersOne('viewModels', { viewModelClass: UserViewModel })

      // the error names what is wrong with the property, not the missing options
      const message: Parameters<typeof arraysSerializer.rendersOne<UserWithArrays, 'tags'>> = [
        'rendersOne renders a single value: render an array with rendersMany, or something computed from it with a view model (viewModelClass), preloading the association separately',
      ]
      return message
    })

    it.skip('refuses a property typed as an array when only the model type argument is given', () => {
      const ArraySerializer = (data: any) => ObjectSerializer(data)

      // @ts-expect-error a HasMany holds an array
      DreamSerializer(User, User.new()).rendersOne<User>('ratings')
      // @ts-expect-error a HasMany holds an array
      DreamSerializer(User, User.new()).rendersOne<User>('ratings', { serializer: ArraySerializer })
      // @ts-expect-error an array of strings is an array
      DreamSerializer(Pet, Pet.new()).rendersOne<Pet>('favoriteTreats', { serializer: ArraySerializer })
    })

    it.skip('allows a property whose type admits a single value', () => {
      class UserWithLooseTypes extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        public anything: any
        public something: unknown
        public someObject: object
        public petOrPets: Pet | Pet[]
      }

      const serializer = DreamSerializer(UserWithLooseTypes, UserWithLooseTypes.new())
      const LooseSerializer = (data: any) => ObjectSerializer(data)

      serializer.rendersOne('anything', { serializer: LooseSerializer })
      serializer.rendersOne('something', { serializer: LooseSerializer })
      serializer.rendersOne('someObject', { serializer: LooseSerializer })
      serializer.rendersOne('petOrPets', { serializer: LooseSerializer })
    })

    it.skip('follows the property of each model when two models share a table', () => {
      // Pet declares `ratings` as a HasMany
      class OtherPet extends ApplicationModel {
        public override get table() {
          return 'pets' as const
        }

        public ratings: Rating
      }

      DreamSerializer(OtherPet, OtherPet.new()).rendersOne('ratings')
    })
  })
})
