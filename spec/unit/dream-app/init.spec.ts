import STI from '../../../src/decorators/class/STI.js'
import Decorators from '../../../src/decorators/Decorators.js'
import * as LoadModelsModule from '../../../src/dream-app/helpers/importers/importModels.js'
import {
  getSerializersOrFail,
  setCachedSerializers,
} from '../../../src/dream-app/helpers/importers/importSerializers.js'
import DreamApp from '../../../src/dream-app/index.js'
import Encrypt from '../../../src/encrypt/index.js'
import DreamAppInitInvalidEncryptionKey from '../../../src/errors/dream-app/DreamAppInitInvalidEncryptionKey.js'
import DreamAppInitMissingCallToLoadModels from '../../../src/errors/dream-app/DreamAppInitMissingCallToLoadModels.js'
import DreamAppInitMissingMissingProjectRoot from '../../../src/errors/dream-app/DreamAppInitMissingMissingProjectRoot.js'
import DreamAppInitMissingPackageManager from '../../../src/errors/dream-app/DreamAppInitMissingPackageManager.js'
import InvalidTableName from '../../../src/errors/InvalidTableName.js'
import InvalidRendersDeclaration from '../../../src/errors/serializers/InvalidRendersDeclaration.js'
import DreamSerializer from '../../../src/serializer/DreamSerializer.js'
import { DreamColumn } from '../../../src/types/dream.js'
import dreamConfCb from '../../../test-app/app/conf/dream.js'
import ApplicationModel from '../../../test-app/app/models/ApplicationModel.js'
import Pet from '../../../test-app/app/models/Pet.js'
import Sandbag from '../../../test-app/app/models/Sandbag.js'
import User from '../../../test-app/app/models/User.js'
import srcPath from '../../../test-app/app/system/srcPath.js'
import processDynamicallyDefinedModels from '../../helpers/processDynamicallyDefinedModels.js'

describe('DreamApp#init', () => {
  const dbCredentials = {
    primary: {
      user: process.env.DB_USER!,
      password: process.env.DB_PASSWORD!,
      host: process.env.DB_HOST!,
      name: process.env.DB_NAME!,
      port: parseInt(process.env.DB_PORT!),
      ssl: (process.env.DB_USE_SSL === '1' ? { rejectUnauthorized: false } : false) as
        | { rejectUnauthorized: false }
        | false,
    },
  }

  beforeEach(() => {
    vi.spyOn(LoadModelsModule, 'default').mockResolvedValue({} as any)
  })

  context('with a valid config', () => {
    it('does not raise an exception', async () => {
      const cb = async (app: DreamApp) => {
        app.set('packageManager', 'pnpm')
        app.set('projectRoot', 'how/yadoin')
        app.set('db', dbCredentials)

        await app.load('models', 'how/yadoin', async path => (await import(path)).default)
      }

      await expect(DreamApp.init(cb)).resolves.not.toThrow()
    })
  })

  context('load("serializers") never called', () => {
    let loadedSerializers: ReturnType<typeof getSerializersOrFail>

    beforeEach(() => {
      // The registry is shared by the whole process, and was filled when the test app booted
      loadedSerializers = getSerializersOrFail()
      setCachedSerializers(undefined as any)
    })

    afterEach(() => {
      setCachedSerializers(loadedSerializers)
    })

    it('boots with no registered serializers', async () => {
      const cb = async (app: DreamApp) => {
        app.set('packageManager', 'pnpm')
        app.set('projectRoot', 'how/yadoin')
        app.set('db', dbCredentials)

        await app.load('models', 'how/yadoin', async path => (await import(path)).default)
      }

      const dreamApp = await DreamApp.init(cb)

      expect(dreamApp.serializers).toEqual({})
    })
  })

  context('load("serializers") first called after the configuration callback', () => {
    let loadedSerializers: ReturnType<typeof getSerializersOrFail>

    const cb = async (app: DreamApp) => {
      app.set('packageManager', 'pnpm')
      app.set('projectRoot', 'how/yadoin')
      app.set('db', dbCredentials)

      await app.load('models', 'how/yadoin', async path => (await import(path)).default)
    }

    beforeEach(() => {
      // The registry is shared by the whole process, and was filled when the test app booted
      loadedSerializers = getSerializersOrFail()
      setCachedSerializers(undefined as any)
    })

    afterEach(() => {
      setCachedSerializers(loadedSerializers)
    })

    it('registers the serializers loaded in the deferred callback', async () => {
      const dreamApp = await DreamApp.init(cb, {}, async app => {
        await app.load('serializers', srcPath('app', 'serializers'), async path => await import(path))
      })

      expect(dreamApp.serializers).toEqual(loadedSerializers)
    })

    it('registers the serializers loaded in a plugin', async () => {
      const dreamApp = await DreamApp.init(async app => {
        await cb(app)
        app.plugin(async app => {
          await app.load('serializers', srcPath('app', 'serializers'), async path => await import(path))
        })
      })

      expect(dreamApp.serializers).toEqual(loadedSerializers)
    })

    it('registers the serializers loaded by a later init', async () => {
      await DreamApp.init(cb)

      const dreamApp = await DreamApp.init(dreamConfCb)

      expect(dreamApp.serializers).toEqual(loadedSerializers)
    })

    it('refuses an invalid declaration in a serializer loaded in a plugin', async () => {
      const PetUserSerializer = (data: Pet) =>
        DreamSerializer(Pet, data).rendersMany('user' as any, {} as any)

      await expect(
        DreamApp.init(async app => {
          await cb(app)
          app.plugin(async app => {
            await app.load('serializers', srcPath('app', 'serializers'), path =>
              Promise.resolve(path.includes('/PetSerializer.') ? { PetUserSerializer } : {})
            )
          })
        })
      ).rejects.toThrow("declares .rendersMany('user') on Pet, but 'user' is a BelongsTo association")
    })
  })

  context('a registered serializer that renders a non-association without a serializer', () => {
    const deco = new Decorators<typeof PetWithOwner>()

    class PetWithOwner extends ApplicationModel {
      public override get table() {
        return 'pets' as const
      }

      @deco.BelongsTo('User', { optional: true })
      public user: User | null
      public userId: DreamColumn<PetWithOwner, 'userId'>

      public get owner() {
        return this.user
      }
    }

    const PetOwnerSerializer = (data: PetWithOwner) =>
      DreamSerializer(PetWithOwner, data).rendersOne('owner', {} as any)

    beforeEach(() => {
      processDynamicallyDefinedModels(PetWithOwner)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({ PetWithOwner })
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetOwnerSerializer })
    })

    it('is refused before the deferred callback runs, leaving the cached app in place', async () => {
      const cachedDreamApp = DreamApp.getOrFail()
      const deferCb = vi.fn()

      await expect(DreamApp.init(dreamConfCb, {}, deferCb)).rejects.toThrow(InvalidRendersDeclaration)

      expect(deferCb).not.toHaveBeenCalled()
      expect(DreamApp.getOrFail()).toBe(cachedDreamApp)
    })

    it('is refused under bypassDreamIntegrityChecks', async () => {
      await expect(DreamApp.init(dreamConfCb, { bypassDreamIntegrityChecks: true })).rejects.toThrow(
        InvalidRendersDeclaration
      )
    })

    it('is refused when the models are loaded in a plugin', async () => {
      const cb = (app: DreamApp) => {
        app.set('packageManager', 'pnpm')
        app.set('projectRoot', 'how/yadoin')
        app.set('db', dbCredentials)

        app.plugin(async app => {
          await app.load('models', 'how/yadoin', async path => (await import(path)).default)
        })
      }

      await expect(DreamApp.init(cb)).rejects.toThrow(InvalidRendersDeclaration)
    })

    it('is refused when the name is one every object inherits', async () => {
      const PetConstructorSerializer = (data: PetWithOwner) =>
        DreamSerializer(PetWithOwner, data).rendersOne('constructor' as any, {} as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ PetConstructorSerializer })

      await expect(DreamApp.init(dreamConfCb)).rejects.toThrow(
        "PetConstructorSerializer declares .rendersOne('constructor') on PetWithOwner"
      )
    })

    it('reports the missing call to load models when no models are loaded', async () => {
      const cb = (app: DreamApp) => {
        app.set('packageManager', 'pnpm')
        app.set('projectRoot', 'how/yadoin')
        app.set('db', dbCredentials)
      }

      await expect(DreamApp.init(cb)).rejects.toThrow(DreamAppInitMissingCallToLoadModels)
    })
  })

  context('a registered serializer on a base model that has no table', () => {
    it('does not raise an exception, since its associations are registered only on the models that extend it', async () => {
      const deco = new Decorators<typeof ModelWithoutTable>()

      class ModelWithoutTable extends ApplicationModel {
        @deco.BelongsTo('User', { optional: true })
        public user: User | null
        public userId: string | null
      }

      class ModelWithTable extends ModelWithoutTable {
        public override get table() {
          return 'pets' as const
        }
      }

      processDynamicallyDefinedModels(ModelWithTable)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({ ModelWithTable })

      const BaseSerializer = (data: ModelWithoutTable) =>
        DreamSerializer(ModelWithoutTable, data).rendersOne('user')
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ BaseSerializer })

      await expect(DreamApp.init(dreamConfCb)).resolves.toBeInstanceOf(DreamApp)
    })

    it('is refused when it renders a non-association without a serializer', async () => {
      const deco = new Decorators<typeof ModelWithoutTable>()

      class ModelWithoutTable extends ApplicationModel {
        @deco.BelongsTo('User', { optional: true })
        public user: User | null
        public userId: string | null

        public get owner() {
          return this.user
        }
      }

      class ModelWithTable extends ModelWithoutTable {
        public override get table() {
          return 'pets' as const
        }
      }

      processDynamicallyDefinedModels(ModelWithTable)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({ ModelWithTable })

      const BaseSerializer = (data: ModelWithoutTable) =>
        DreamSerializer(ModelWithoutTable, data).rendersOne('owner')
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ BaseSerializer })

      await expect(DreamApp.init(dreamConfCb)).rejects.toThrow(
        "BaseSerializer declares .rendersOne('owner') on ModelWithoutTable, but no association named 'owner'"
      )
    })

    it('is refused when it renders an association with the method that does not fit it', async () => {
      const deco = new Decorators<typeof ModelWithoutTable>()

      class ModelWithoutTable extends ApplicationModel {
        @deco.BelongsTo('User', { optional: true })
        public user: User | null
        public userId: string | null
      }

      class ModelWithTable extends ModelWithoutTable {
        public override get table() {
          return 'pets' as const
        }
      }

      processDynamicallyDefinedModels(ModelWithTable)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({ ModelWithTable })

      const BaseSerializer = (data: ModelWithoutTable) =>
        DreamSerializer(ModelWithoutTable, data).rendersMany('user' as any, {} as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ BaseSerializer })

      await expect(DreamApp.init(dreamConfCb)).rejects.toThrow(
        "BaseSerializer declares .rendersMany('user') on ModelWithoutTable, but 'user' is a BelongsTo association"
      )
    })

    it('does not raise an exception when the declaration fits one of the models that extend it', async () => {
      class ModelWithoutTable extends ApplicationModel {}

      const petDeco = new Decorators<typeof ModelWithOnePet>()
      const userDeco = new Decorators<typeof ModelWithManyPets>()

      class ModelWithOnePet extends ModelWithoutTable {
        public override get table() {
          return 'collars' as const
        }

        @petDeco.BelongsTo('Pet', { on: 'petId' })
        public related: Pet
        public petId: DreamColumn<ModelWithOnePet, 'petId'>
      }

      class ModelWithManyPets extends ModelWithoutTable {
        public override get table() {
          return 'users' as const
        }

        @userDeco.HasMany('Pet', { on: 'userId' })
        public related: Pet[]

        @userDeco.HasMany('Pet', { on: 'userId' })
        public pets: Pet[]
      }

      processDynamicallyDefinedModels(ModelWithOnePet, ModelWithManyPets)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({ ModelWithOnePet, ModelWithManyPets })

      const RendersOneSerializer = (data: ModelWithoutTable) =>
        DreamSerializer(ModelWithoutTable, data).rendersOne('related' as any, {} as any)
      const RendersManySerializer = (data: ModelWithoutTable) =>
        DreamSerializer(ModelWithoutTable, data)
          .rendersMany('related' as any, {} as any)
          .rendersMany('pets' as any, {} as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({
        RendersOneSerializer,
        RendersManySerializer,
      })

      await expect(DreamApp.init(dreamConfCb)).resolves.toBeInstanceOf(DreamApp)
    })

    it('does not raise an exception when the model it fits extends another copy of that base model', async () => {
      // Two copies of one model, as when Vitest evaluates the model's file twice
      const [ModelWithoutTable, CopyOfModelWithoutTable] = [1, 2].map(
        () => class ModelWithoutTable extends ApplicationModel {}
      ) as [typeof ApplicationModel, typeof ApplicationModel]

      const deco = new Decorators<typeof ModelWithPet>()

      class ModelWithPet extends CopyOfModelWithoutTable {
        public override get table() {
          return 'collars' as const
        }

        @deco.BelongsTo('Pet', { on: 'petId' })
        public pet: Pet
        public petId: DreamColumn<ModelWithPet, 'petId'>
      }

      class ModelWithoutPet extends ModelWithoutTable {
        public override get table() {
          return 'users' as const
        }
      }

      processDynamicallyDefinedModels(ModelWithPet, ModelWithoutPet)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({ ModelWithPet, ModelWithoutPet })

      const BaseSerializer = (data: InstanceType<typeof ModelWithoutTable>) =>
        DreamSerializer(ModelWithoutTable, data).rendersOne('pet' as any, {} as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ BaseSerializer })

      await expect(DreamApp.init(dreamConfCb)).resolves.toBeInstanceOf(DreamApp)
    })
  })

  context('a registered serializer on an STI child', () => {
    // Called twice, it returns two copies of one model, as Vitest does when it evaluates the
    // model's file twice. Only a copy that is registered and instantiated has associations.
    const defineBaseModel = () => {
      const deco = new Decorators<typeof BaseModel>()

      class BaseModel extends ApplicationModel {
        public override get table() {
          return 'beautiful_balloons' as const
        }

        @deco.HasMany('Sandbag', { on: 'balloonId' })
        public sandbags: Sandbag[]

        public get heaviestSandbags() {
          return this.sandbags
        }
      }

      return BaseModel
    }

    it('is refused when it renders a non-association without a serializer', async () => {
      const BaseModel = defineBaseModel()

      @STI(BaseModel)
      class StiChild extends BaseModel {}

      processDynamicallyDefinedModels(BaseModel, StiChild)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({ BaseModel, StiChild })

      const StiChildSerializer = (data: StiChild) =>
        DreamSerializer(StiChild, data)
          .rendersMany('sandbags')
          .rendersMany('heaviestSandbags', {} as any)
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ StiChildSerializer })

      await expect(DreamApp.init(dreamConfCb)).rejects.toThrow(
        "StiChildSerializer declares .rendersMany('heaviestSandbags') on StiChild"
      )
    })

    it('does not raise an exception when the child extends a copy of its base model that is not registered', async () => {
      const BaseModel = defineBaseModel()
      const UnregisteredBaseModel = defineBaseModel()

      @STI(UnregisteredBaseModel)
      class StiChild extends UnregisteredBaseModel {}

      processDynamicallyDefinedModels(BaseModel, StiChild)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({ BaseModel, StiChild })

      const StiChildSerializer = (data: StiChild) => DreamSerializer(StiChild, data).rendersMany('sandbags')
      const BaseSerializer = (data: InstanceType<typeof UnregisteredBaseModel>) =>
        DreamSerializer(UnregisteredBaseModel, data).rendersMany('sandbags')
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({
        StiChildSerializer,
        BaseSerializer,
      })

      await expect(DreamApp.init(dreamConfCb)).resolves.toBeInstanceOf(DreamApp)
    })

    it('does not raise an exception when only a model between the child and its base model extends such a copy', async () => {
      const BaseModel = defineBaseModel()
      const UnregisteredBaseModel = defineBaseModel()

      @STI(UnregisteredBaseModel)
      class StiChild extends UnregisteredBaseModel {}

      @STI(BaseModel)
      class StiGrandchild extends StiChild {}

      processDynamicallyDefinedModels(BaseModel, StiChild, StiGrandchild)
      vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({ BaseModel, StiChild, StiGrandchild })

      const StiGrandchildSerializer = (data: StiGrandchild) =>
        DreamSerializer(StiGrandchild, data).rendersMany('sandbags')
      vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue({ StiGrandchildSerializer })

      await expect(DreamApp.init(dreamConfCb)).resolves.toBeInstanceOf(DreamApp)
    })
  })

  context('packageManager is not set', () => {
    it('throws targeted exception', async () => {
      const cb = async (app: DreamApp) => {
        app.set('projectRoot', 'how/yadoin')
        app.set('db', dbCredentials)

        await app.load('models', 'how/yadoin', async path => (await import(path)).default)
      }

      await expect(DreamApp.init(cb)).rejects.toThrow(DreamAppInitMissingPackageManager)
    })
  })

  context('with an invalid config', () => {
    context('load("models") never called', () => {
      it('throws targeted exception', async () => {
        const cb = (app: DreamApp) => {
          app.set('packageManager', 'pnpm')
          app.set('projectRoot', 'how/yadoin')
          app.set('db', dbCredentials)
        }

        await expect(DreamApp.init(cb)).rejects.toThrow(DreamAppInitMissingCallToLoadModels)
      })
    })

    context('projectRoot not set', () => {
      it('throws targeted exception', async () => {
        const cb = async (app: DreamApp) => {
          app.set('packageManager', 'pnpm')
          app.set('db', dbCredentials)
          await app.load('models', 'how/yadoin', async path => (await import(path)).default)
        }

        await expect(DreamApp.init(cb)).rejects.toThrow(DreamAppInitMissingMissingProjectRoot)
      })
    })

    context('packageManager is set to an unrecognized value', () => {
      it('throws targeted exception', async () => {
        const cb = async (app: DreamApp) => {
          app.set('projectRoot', 'how/yadoin')
          app.set('db', dbCredentials)
          await app.load('models', 'how/yadoin', async path => (await import(path)).default)
        }

        await expect(DreamApp.init(cb)).rejects.toThrow(DreamAppInitMissingPackageManager)
      })
    })

    context('encryption keys', () => {
      const baseCb =
        (encryption: any) =>
        async (app: DreamApp): Promise<void> => {
          app.set('packageManager', 'pnpm')
          app.set('projectRoot', 'how/yadoin')
          app.set('db', dbCredentials)
          app.set('encryption', encryption)

          await app.load('models', 'how/yadoin', async path => (await import(path)).default)
        }

      context('with a valid current key and no legacy key', () => {
        it('does not raise an exception', async () => {
          const cb = baseCb({
            columns: {
              current: { algorithm: 'aes-256-gcm', key: Encrypt.generateKey('aes-256-gcm') },
            },
          })

          await expect(DreamApp.init(cb)).resolves.not.toThrow()
        })
      })

      context('with valid current and legacy keys', () => {
        it('does not raise an exception', async () => {
          const cb = baseCb({
            columns: {
              current: { algorithm: 'aes-256-gcm', key: Encrypt.generateKey('aes-256-gcm') },
              legacy: { algorithm: 'aes-256-gcm', key: Encrypt.generateKey('aes-256-gcm') },
            },
          })

          await expect(DreamApp.init(cb)).resolves.not.toThrow()
        })
      })

      context('with an invalid current key', () => {
        it('throws (fails to boot) rather than warning', async () => {
          const cb = baseCb({
            columns: {
              current: { algorithm: 'aes-256-gcm', key: 'not-a-valid-key' },
            },
          })

          await expect(DreamApp.init(cb)).rejects.toThrow(DreamAppInitInvalidEncryptionKey)
        })
      })

      context('with a valid current key but an invalid legacy key', () => {
        it('throws (fails to boot)', async () => {
          const cb = baseCb({
            columns: {
              current: { algorithm: 'aes-256-gcm', key: Encrypt.generateKey('aes-256-gcm') },
              legacy: { algorithm: 'aes-256-gcm', key: 'not-a-valid-key' },
            },
          })

          await expect(DreamApp.init(cb)).rejects.toThrow(DreamAppInitInvalidEncryptionKey)
        })
      })
    })

    context('model is introduced with invalid table name', () => {
      class HelloWorld extends ApplicationModel {
        public override get table() {
          // intentionally invalid table name
          return 'userz'
        }
      }

      it('throws targeted exception', async () => {
        const cb = async (app: DreamApp) => {
          app.set('packageManager', 'pnpm')
          app.set('projectRoot', 'how/yadoin')
          app.set('db', dbCredentials)

          await app.load('models', 'how/yadoin', async path => (await import(path)).default)
        }

        vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue({
          HelloWorld,
        })

        await expect(DreamApp.init(cb)).rejects.toThrow(InvalidTableName)
      })
    })
  })
})
