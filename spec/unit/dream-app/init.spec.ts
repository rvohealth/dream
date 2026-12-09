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
import User from '../../../test-app/app/models/User.js'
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
