import STI from '../../../../src/decorators/class/STI.js'
import Decorators from '../../../../src/decorators/Decorators.js'
import DreamApp, { EncryptionLegacyKeyUsedEvent } from '../../../../src/dream-app/index.js'
import Encrypt from '../../../../src/encrypt/index.js'
import ModelDeclaredShapeContainsReference from '../../../../src/errors/ModelDeclaredShapeContainsReference.js'
import ModelDeclaredShapeIsNotAShape from '../../../../src/errors/ModelDeclaredShapeIsNotAShape.js'
import ModelDeclaredShapeNamesUnrecognizedType from '../../../../src/errors/ModelDeclaredShapeNamesUnrecognizedType.js'
import { declaredShapeSchema, validateDeclaredShape } from '../../../../src/openapi/declaredShape.js'
import { DreamColumn } from '../../../../src/types/dream.js'
import { DateTime } from '../../../../src/utils/datetime/DateTime.js'
import ApplicationModel from '../../../../test-app/app/models/ApplicationModel.js'
import User from '../../../../test-app/app/models/User.js'
import UserSerializer from '../../../../test-app/app/serializers/UserSerializer.js'
import processDynamicallyDefinedModels from '../../../helpers/processDynamicallyDefinedModels.js'

describe('@Encrypted', () => {
  it('adds the decorated property to the defaultParamSafeColumns', () => {
    expect(User['defaultParamSafeColumns']()).toEqual(expect.arrayContaining(['secret', 'otherSecret']))
  })

  it('omits the corresponding column from the defaultParamSafeColumns', () => {
    expect(User['defaultParamSafeColumns']()).not.toEqual(
      expect.arrayContaining(['encryptedSecret', 'myOtherEncryptedSecret'])
    )
  })

  it('persists to and restores the encrypted value from the database, leaving the attribute corresponding to the decorated property name undefined', async () => {
    const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
    const reloadedUser = await User.findOrFail(user.id)
    expect(reloadedUser.secret).toEqual('Howdy world')

    const attributes = user.getAttributes()
    expect(attributes['secret' as keyof typeof attributes]).toBeUndefined()
  })

  it("adds the encrypted columns to the Dream class's virtualAttributes with nullability based on the backing column", () => {
    expect(User['virtualAttributes']).toEqual(
      expect.arrayContaining([{ property: 'secret', type: ['string', 'null'] }])
    )
  })

  it("adds a declared openapi shape to the Dream class's virtualAttributes in place of the string default", () => {
    expect(User['virtualAttributes']).toEqual(
      expect.arrayContaining([
        {
          property: 'otherSecret',
          type: {
            type: ['object', 'null'],
            properties: { token: 'string', issuedOn: 'date' },
            required: ['token'],
          },
        },
      ])
    )
  })

  it("adds each backing column to the Dream class's encryptedAttributes", () => {
    expect(User['encryptedAttributes']).toEqual(
      expect.arrayContaining([
        { property: 'secret', encryptedColumnName: 'encryptedSecret', shapeDeclared: false },
        { property: 'otherSecret', encryptedColumnName: 'myOtherEncryptedSecret', shapeDeclared: true },
      ])
    )
  })

  context('reading a value that only the legacy column key opens', () => {
    it('fires encryption:legacy-key-used with the record, the property and its backing column', async () => {
      const oldKey = Encrypt.generateKey('aes-256-gcm')
      const newKey = Encrypt.generateKey('aes-256-gcm')
      const dreamApp = DreamApp.getOrFail()
      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: oldKey } } })
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      dreamApp.set('encryption', {
        columns: {
          current: { algorithm: 'aes-256-gcm', key: newKey },
          legacy: { algorithm: 'aes-256-gcm', key: oldKey },
        },
      })
      const listener = vi.fn()
      dreamApp.on('encryption:legacy-key-used', listener)

      const reloadedUser = await User.findOrFail(user.id)
      expect(listener).not.toHaveBeenCalled()

      expect(reloadedUser.secret).toEqual('Howdy world')
      expect(listener).toHaveBeenCalledTimes(1)
      expect(listener).toHaveBeenCalledWith({
        dream: reloadedUser,
        property: 'secret',
        encryptedColumnName: 'encryptedSecret',
      })
    })

    it('fires again on every later read of the property', async () => {
      const oldKey = Encrypt.generateKey('aes-256-gcm')
      const newKey = Encrypt.generateKey('aes-256-gcm')
      const dreamApp = DreamApp.getOrFail()
      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: oldKey } } })
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      dreamApp.set('encryption', {
        columns: {
          current: { algorithm: 'aes-256-gcm', key: newKey },
          legacy: { algorithm: 'aes-256-gcm', key: oldKey },
        },
      })
      const listener = vi.fn()
      dreamApp.on('encryption:legacy-key-used', listener)

      expect(user.secret).toEqual('Howdy world')
      expect(user.secret).toEqual('Howdy world')
      expect(listener).toHaveBeenCalledTimes(2)
    })

    it('returns the value to a listener that reassigns the property, without firing again, and the reassignment re-encrypts it under the current key', async () => {
      const oldKey = Encrypt.generateKey('aes-256-gcm')
      const newKey = Encrypt.generateKey('aes-256-gcm')
      const dreamApp = DreamApp.getOrFail()
      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: oldKey } } })
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      dreamApp.set('encryption', {
        columns: {
          current: { algorithm: 'aes-256-gcm', key: newKey },
          legacy: { algorithm: 'aes-256-gcm', key: oldKey },
        },
      })
      const listener = vi.fn(({ dream, property }: EncryptionLegacyKeyUsedEvent) => {
        const record = dream as unknown as Record<string, unknown>
        const value = record[property]
        record[property] = value
      })
      dreamApp.on('encryption:legacy-key-used', listener)

      const reloadedUser = await User.findOrFail(user.id)
      expect(reloadedUser.secret).toEqual('Howdy world')
      expect(listener).toHaveBeenCalledTimes(1)

      expect(reloadedUser.secret).toEqual('Howdy world')
      expect(listener).toHaveBeenCalledTimes(1)
    })

    it('fires again for a listener that reads the property after an await, since the guard covers only its synchronous run', async () => {
      const oldKey = Encrypt.generateKey('aes-256-gcm')
      const newKey = Encrypt.generateKey('aes-256-gcm')
      const dreamApp = DreamApp.getOrFail()
      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: oldKey } } })
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      dreamApp.set('encryption', {
        columns: {
          current: { algorithm: 'aes-256-gcm', key: newKey },
          legacy: { algorithm: 'aes-256-gcm', key: oldKey },
        },
      })
      let readsAfterAwait = 0
      const listener = vi.fn(async ({ dream, property }: EncryptionLegacyKeyUsedEvent) => {
        await Promise.resolve()
        // each read here fires the event again, so the reads are bounded
        if (readsAfterAwait++ < 2) void (dream as unknown as Record<string, unknown>)[property]
      })
      dreamApp.on('encryption:legacy-key-used', listener)

      expect(user.secret).toEqual('Howdy world')
      expect(listener).toHaveBeenCalledTimes(1)

      await new Promise(resolve => setTimeout(resolve, 0))
      expect(listener).toHaveBeenCalledTimes(3)
    })

    it('fires for another record whose property a listener reads', async () => {
      const oldKey = Encrypt.generateKey('aes-256-gcm')
      const newKey = Encrypt.generateKey('aes-256-gcm')
      const dreamApp = DreamApp.getOrFail()
      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: oldKey } } })
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      const otherUser = await User.create({ secret: 'Howdy moon', email: 'c@d.com', password: 's3cr3t!' })
      dreamApp.set('encryption', {
        columns: {
          current: { algorithm: 'aes-256-gcm', key: newKey },
          legacy: { algorithm: 'aes-256-gcm', key: oldKey },
        },
      })
      const readValues: unknown[] = []
      const listener = vi.fn(({ dream }: EncryptionLegacyKeyUsedEvent) => {
        if (dream === user) readValues.push(otherUser.secret)
      })
      dreamApp.on('encryption:legacy-key-used', listener)

      expect(user.secret).toEqual('Howdy world')
      expect(readValues).toEqual(['Howdy moon'])
      expect(listener.mock.calls.map(([event]) => event.dream)).toEqual([user, otherUser])
    })

    it('fires again on a later read after a listener throws', async () => {
      const oldKey = Encrypt.generateKey('aes-256-gcm')
      const newKey = Encrypt.generateKey('aes-256-gcm')
      const dreamApp = DreamApp.getOrFail()
      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: oldKey } } })
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      dreamApp.set('encryption', {
        columns: {
          current: { algorithm: 'aes-256-gcm', key: newKey },
          legacy: { algorithm: 'aes-256-gcm', key: oldKey },
        },
      })
      const listener = vi.fn().mockImplementationOnce(() => {
        throw new Error('legacy key used')
      })
      dreamApp.on('encryption:legacy-key-used', listener)

      expect(() => user.secret).toThrow('legacy key used')
      expect(user.secret).toEqual('Howdy world')
      expect(listener).toHaveBeenCalledTimes(2)
    })

    it('leaves the record dirty when the value is assigned back, and saving rewrites it under the current key', async () => {
      const oldKey = Encrypt.generateKey('aes-256-gcm')
      const newKey = Encrypt.generateKey('aes-256-gcm')
      const dreamApp = DreamApp.getOrFail()
      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: oldKey } } })
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      dreamApp.set('encryption', {
        columns: {
          current: { algorithm: 'aes-256-gcm', key: newKey },
          legacy: { algorithm: 'aes-256-gcm', key: oldKey },
        },
      })

      const reloadedUser = await User.findOrFail(user.id)
      const secret = reloadedUser.secret
      reloadedUser.secret = secret
      expect(reloadedUser.isDirty).toBe(true)
      expect(Object.keys(reloadedUser.dirtyAttributes())).toEqual(['encryptedSecret'])
      await reloadedUser.save()

      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: newKey } } })
      expect((await User.findOrFail(user.id)).secret).toEqual('Howdy world')
    })

    it('leaves the record dirty when a listener assigns the value back, and saving rewrites it under the current key', async () => {
      const oldKey = Encrypt.generateKey('aes-256-gcm')
      const newKey = Encrypt.generateKey('aes-256-gcm')
      const dreamApp = DreamApp.getOrFail()
      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: oldKey } } })
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      dreamApp.set('encryption', {
        columns: {
          current: { algorithm: 'aes-256-gcm', key: newKey },
          legacy: { algorithm: 'aes-256-gcm', key: oldKey },
        },
      })
      dreamApp.on('encryption:legacy-key-used', ({ dream, property }: EncryptionLegacyKeyUsedEvent) => {
        const record = dream as unknown as Record<string, unknown>
        const value = record[property]
        record[property] = value
      })

      const reloadedUser = await User.findOrFail(user.id)
      expect(reloadedUser.secret).toEqual('Howdy world')
      expect(reloadedUser.isDirty).toBe(true)
      await reloadedUser.save()

      dreamApp.set('encryption', { columns: { current: { algorithm: 'aes-256-gcm', key: newKey } } })
      expect((await User.findOrFail(user.id)).secret).toEqual('Howdy world')
    })
  })

  context('reading a value that the current column key opens', () => {
    it('does not fire encryption:legacy-key-used', async () => {
      const dreamApp = DreamApp.getOrFail()
      dreamApp.set('encryption', {
        columns: {
          current: { algorithm: 'aes-256-gcm', key: Encrypt.generateKey('aes-256-gcm') },
          legacy: { algorithm: 'aes-256-gcm', key: Encrypt.generateKey('aes-256-gcm') },
        },
      })
      const listener = vi.fn()
      dreamApp.on('encryption:legacy-key-used', listener)
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })

      const reloadedUser = await User.findOrFail(user.id)
      expect(reloadedUser.secret).toEqual('Howdy world')
      expect(listener).not.toHaveBeenCalled()
    })
  })

  context('assigning a persisted record the plaintext its encrypted property already holds', () => {
    it('leaves a loaded record clean, and saving it neither writes the row nor records a saved change', async () => {
      const updatedAt = DateTime.now().minus({ day: 1 })
      const user = await User.create({
        secret: 'Howdy world',
        email: 'a@b.com',
        password: 's3cr3t!',
        updatedAt,
      })
      const reloadedUser = await User.findOrFail(user.id)
      const storedCiphertext = reloadedUser.getAttribute('encryptedSecret')

      reloadedUser.secret = 'Howdy world'
      expect(reloadedUser.isDirty).toBe(false)
      expect(reloadedUser.dirtyAttributes()).toEqual({})
      expect(reloadedUser.changes()).toEqual({})

      await reloadedUser.save()
      expect(reloadedUser.savedChangeToAttribute('encryptedSecret')).toBe(false)
      const userAfterSave = await User.findOrFail(user.id)
      expect(userAfterSave.getAttribute('encryptedSecret')).toEqual(storedCiphertext)
      expect(userAfterSave.updatedAt.toISO()).toEqual(updatedAt.toISO())
    })

    it('leaves a record clean after the create that saved the value, and the save that follows keeps reporting the create as the saved change', async () => {
      const updatedAt = DateTime.now().minus({ day: 1 })
      const user = await User.create({
        secret: 'Howdy world',
        email: 'a@b.com',
        password: 's3cr3t!',
        updatedAt,
      })
      const storedCiphertext = user.getAttribute('encryptedSecret')

      user.secret = 'Howdy world'
      expect(user.isDirty).toBe(false)
      expect(user.dirtyAttributes()).toEqual({})
      expect(user.changes().encryptedSecret).toEqual({ was: undefined, now: storedCiphertext })

      await user.save()
      expect(user.savedChangeToAttribute('encryptedSecret')).toBe(true)
      const userAfterSave = await User.findOrFail(user.id)
      expect(userAfterSave.getAttribute('encryptedSecret')).toEqual(storedCiphertext)
      expect(userAfterSave.updatedAt.toISO()).toEqual(updatedAt.toISO())
    })

    it('leaves the record clean when the property is assigned a different plaintext and then its original one', async () => {
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      const reloadedUser = await User.findOrFail(user.id)
      const storedCiphertext = reloadedUser.getAttribute('encryptedSecret')

      reloadedUser.secret = 'Howdy moon'
      expect(reloadedUser.isDirty).toBe(true)
      reloadedUser.secret = 'Howdy world'
      expect(reloadedUser.isDirty).toBe(false)
      expect(reloadedUser.getAttribute('encryptedSecret')).toEqual(storedCiphertext)
    })

    it('runs no after-save, after-update, commit, or ifChanging/ifChanged hooks when the record is saved', async () => {
      const hooksRun: string[] = []
      const deco = new Decorators<typeof UserWithSecretHooks>()
      class UserWithSecretHooks extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Encrypted()
        public secret: string

        @deco.BeforeUpdate({ ifChanging: ['encryptedSecret'] })
        public beforeUpdateIfChanging() {
          hooksRun.push('beforeUpdateIfChanging')
        }

        @deco.AfterSave()
        public afterSave() {
          hooksRun.push('afterSave')
        }

        @deco.AfterUpdate()
        public afterUpdate() {
          hooksRun.push('afterUpdate')
        }

        @deco.AfterUpdate({ ifChanged: ['encryptedSecret'] })
        public afterUpdateIfChanged() {
          hooksRun.push('afterUpdateIfChanged')
        }

        @deco.AfterSaveCommit()
        public afterSaveCommit() {
          hooksRun.push('afterSaveCommit')
        }

        @deco.AfterUpdateCommit()
        public afterUpdateCommit() {
          hooksRun.push('afterUpdateCommit')
        }
      }
      UserWithSecretHooks['defineAttributeAccessors']()
      processDynamicallyDefinedModels(UserWithSecretHooks)
      const user = await User.create({ secret: 'Howdy world', email: 'a@b.com', password: 's3cr3t!' })
      const userWithSecretHooks = await UserWithSecretHooks.findOrFail(user.id)

      userWithSecretHooks.secret = 'Howdy world'
      await userWithSecretHooks.save()
      expect(hooksRun).toEqual([])

      userWithSecretHooks.secret = 'Howdy moon'
      await userWithSecretHooks.save()
      expect(hooksRun.sort()).toEqual(
        [
          'afterSave',
          'afterSaveCommit',
          'afterUpdate',
          'afterUpdateCommit',
          'afterUpdateIfChanged',
          'beforeUpdateIfChanging',
        ].sort()
      )
    })
  })

  context('assigning a persisted record a different plaintext', () => {
    it('marks the record dirty and saves the new value, including an array that differs only in a falsy element', async () => {
      const deco = new Decorators<typeof UserWithJsonSecret>()
      class UserWithJsonSecret extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // the shape admits each value the spec stores, since every save checks
        // the value against it
        @deco.Encrypted({
          openapi: {
            anyOf: [
              { type: 'array', items: { anyOf: [{ type: 'integer' }, { type: 'boolean' }] } },
              { type: 'string' },
            ],
          },
        })
        public secret: unknown
      }
      UserWithJsonSecret['defineAttributeAccessors']()
      processDynamicallyDefinedModels(UserWithJsonSecret)
      const user = await User.create({ email: 'a@b.com', password: 's3cr3t!' })

      for (const [original, changed] of [
        [[0], [1]],
        [[false], [true]],
        ['Howdy world', 'Howdy moon'],
      ]) {
        const userWithJsonSecret = await UserWithJsonSecret.findOrFail(user.id)
        // the generated schema types the users table's `secret` by User's
        // declaration (a string), not by this model's
        await userWithJsonSecret.update({ secret: original as any })

        const reloadedUser = await UserWithJsonSecret.findOrFail(user.id)
        reloadedUser.secret = changed
        expect(reloadedUser.isDirty).toBe(true)
        expect(Object.keys(reloadedUser.dirtyAttributes())).toEqual(['encryptedSecret'])
        await reloadedUser.save()

        expect((await UserWithJsonSecret.findOrFail(user.id)).secret).toEqual(changed)
      }
    })
  })

  context('with no arguments', () => {
    it('uses the word "encrypted" in front of the pascalized method name', () => {
      const user = User.new()
      user.secret = 'shh!'
      expect(user.secret).toEqual('shh!')
      expect(user.getAttribute('encryptedSecret')).not.toEqual('shh!')
      expect(typeof user.getAttribute('encryptedSecret')).toEqual('string')
    })
  })

  context('with a column provided in the options', () => {
    it('uses the provided column as the encryptedColumnName', () => {
      const user = User.new()
      user.otherSecret = { token: 'SHH!' }
      expect(user.otherSecret).toEqual({ token: 'SHH!' })
      expect(user.getAttribute('myOtherEncryptedSecret')).not.toEqual({ token: 'SHH!' })
      expect(typeof user.getAttribute('myOtherEncryptedSecret')).toEqual('string')
    })
  })

  context('with a column name string', () => {
    it('uses the provided column as the encryptedColumnName and registers the property as a string', () => {
      const deco = new Decorators<typeof UserWithColumnNameString>()
      class UserWithColumnNameString extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Encrypted('myOtherEncryptedSecret')
        public otherSecret: string
      }
      processDynamicallyDefinedModels(UserWithColumnNameString)

      expect(UserWithColumnNameString['encryptedAttributes']).toEqual([
        { property: 'otherSecret', encryptedColumnName: 'myOtherEncryptedSecret', shapeDeclared: false },
      ])
      expect(UserWithColumnNameString['virtualAttributes']).toEqual([
        { property: 'otherSecret', type: ['string', 'null'] },
      ])

      const user = UserWithColumnNameString.new()
      user.otherSecret = 'shh!'
      expect(user.otherSecret).toEqual('shh!')
      expect(user.getAttribute('myOtherEncryptedSecret')).not.toEqual('shh!')
      expect(typeof user.getAttribute('myOtherEncryptedSecret')).toEqual('string')
    })
  })

  context('with an openapi shape and no column', () => {
    it('uses the word "encrypted" in front of the pascalized method name, and checks and renders the shape with null added from the nullable backing column', () => {
      const deco = new Decorators<typeof UserWithJsonSecret>()
      class UserWithJsonSecret extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // on the nullable `encrypted_secret` column
        @deco.Encrypted({ openapi: 'json' })
        public secret: unknown
      }
      processDynamicallyDefinedModels(UserWithJsonSecret)

      expect(UserWithJsonSecret['encryptedAttributes']).toEqual([
        { property: 'secret', encryptedColumnName: 'encryptedSecret', shapeDeclared: true },
      ])
      expect(UserWithJsonSecret['virtualAttributes']).toEqual([{ property: 'secret', type: 'json' }])

      // the schema a save checks the value against, and Psychic renders
      expect(declaredShapeSchema(UserWithJsonSecret, 'secret')).toEqual({ type: ['object', 'null'] })
      expect(validateDeclaredShape(UserWithJsonSecret, 'secret', null)).toEqual({ isValid: true })
      expect(validateDeclaredShape(UserWithJsonSecret, 'secret', {})).toEqual({ isValid: true })
      expect(validateDeclaredShape(UserWithJsonSecret, 'secret', [0]).isValid).toBe(false)
    })
  })

  context('on an STI base', () => {
    it('lists each inherited encrypted attribute once on a child initialized after its base', () => {
      const deco = new Decorators<typeof SecretiveBase>()

      class SecretiveBase extends ApplicationModel {
        public override get table() {
          return 'sti_bases' as const
        }

        public id: DreamColumn<SecretiveBase, 'id'>

        @deco.Encrypted()
        public secret: string
      }

      @STI(SecretiveBase)
      class SecretiveChild extends SecretiveBase {}

      processDynamicallyDefinedModels(SecretiveBase, SecretiveChild)

      expect(SecretiveChild['encryptedAttributes']).toEqual([
        { property: 'secret', encryptedColumnName: 'encryptedSecret', shapeDeclared: false },
      ])
      expect(SecretiveChild['virtualAttributes']).toEqual([{ property: 'secret', type: ['string', 'null'] }])
      expect(SecretiveChild['explicitUnsafeParamColumns']).toEqual(['encryptedSecret'])

      const child = SecretiveChild.new()
      child.secret = 'shh!'
      expect(child.secret).toEqual('shh!')
      expect(typeof child.getAttribute('encryptedSecret')).toEqual('string')
    })

    it('lists each inherited encrypted attribute once on a child initialized before its base', () => {
      const deco = new Decorators<typeof SecretiveBase>()

      class SecretiveBase extends ApplicationModel {
        public override get table() {
          return 'sti_bases' as const
        }

        public id: DreamColumn<SecretiveBase, 'id'>

        @deco.Encrypted()
        public secret: string
      }

      @STI(SecretiveBase)
      class SecretiveChild extends SecretiveBase {}

      processDynamicallyDefinedModels(SecretiveChild, SecretiveBase)

      expect(SecretiveChild['encryptedAttributes']).toEqual([
        { property: 'secret', encryptedColumnName: 'encryptedSecret', shapeDeclared: false },
      ])
      expect(SecretiveChild['virtualAttributes']).toEqual([{ property: 'secret', type: ['string', 'null'] }])
      expect(SecretiveChild['explicitUnsafeParamColumns']).toEqual(['encryptedSecret'])
    })
  })

  context('with an openapi shape that contains a reference', () => {
    it('is a compile error, and throws when the models load, for a reference at the top level', () => {
      const deco = new Decorators<typeof TopLevelRefModel>()

      class TopLevelRefModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a @deco.Encrypted shape may not contain a reference
        @deco.Encrypted({ openapi: { $serializer: UserSerializer } })
        public secret: unknown
      }

      expect(() => processDynamicallyDefinedModels(TopLevelRefModel)).toThrow(
        ModelDeclaredShapeContainsReference
      )
      expect(() => processDynamicallyDefinedModels(TopLevelRefModel)).toThrow(
        /@deco\.Encrypted on TopLevelRefModel#secret[\s\S]*`\$serializer` at the top level of the shape[\s\S]*without a reference[\s\S]*\{ openapi \}[\s\S]*`combining`/
      )
    })

    it('is a compile error, and throws when the models load, for a reference nested in the shape', () => {
      const deco = new Decorators<typeof NestedRefModel>()

      class NestedRefModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Encrypted({
          openapi: {
            type: ['object', 'null'],
            // @ts-expect-error a @deco.Encrypted shape may not contain a reference
            properties: { token: { allOf: [{ $ref: '#/components/schemas/Token' }] } },
          },
        })
        public secret: unknown
      }

      expect(() => processDynamicallyDefinedModels(NestedRefModel)).toThrow(
        /@deco\.Encrypted on NestedRefModel#secret[\s\S]*`\$ref` at `properties\.token\.allOf\[0\]`/
      )
    })

    it('throws when the models load for a reference smuggled past the types with a cast', () => {
      const deco = new Decorators<typeof CastRefModel>()

      class CastRefModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Encrypted({ openapi: { type: 'array', items: { $serializable: User } } as any })
        public secret: unknown
      }

      expect(() => processDynamicallyDefinedModels(CastRefModel)).toThrow(/`\$serializable` at `items`/)
    })

    it('throws when the models load for a `for:` sentinel smuggled past the types with a cast', () => {
      const deco = new Decorators<typeof ForSentinelModel>()

      class ForSentinelModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Encrypted({ openapi: { for: User, combining: { note: 'string' } } as any })
        public secret: unknown
      }

      expect(() => processDynamicallyDefinedModels(ForSentinelModel)).toThrow(
        ModelDeclaredShapeContainsReference
      )
      expect(() => processDynamicallyDefinedModels(ForSentinelModel)).toThrow(
        /@deco\.Encrypted on ForSentinelModel#secret[\s\S]*`for:` sentinel at the top level of the shape/
      )
    })

    it('throws when the models load for a reference in an `as const` constant, which the types do not catch', () => {
      const shapeWithRef = {
        type: 'object',
        properties: { token: { type: 'string', $schema: 'Token' } },
      } as const

      const deco = new Decorators<typeof ConstRefModel>()

      class ConstRefModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Encrypted({ openapi: shapeWithRef })
        public secret: unknown
      }

      expect(() => processDynamicallyDefinedModels(ConstRefModel)).toThrow(
        /`\$schema` at `properties\.token`/
      )
    })
  })

  context('with an openapi shape that names a type Dream does not recognize', () => {
    it('is a compile error, and throws when the models load, for a name in a nullable shorthand', () => {
      const deco = new Decorators<typeof NullableTypoModel>()

      class NullableTypoModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a @deco.Encrypted shape names only Dream's shorthands
        @deco.Encrypted({ openapi: ['strng', 'null'] })
        public secret: string | null
      }

      expect(() => processDynamicallyDefinedModels(NullableTypoModel)).toThrow(
        ModelDeclaredShapeNamesUnrecognizedType
      )
      expect(() => processDynamicallyDefinedModels(NullableTypoModel)).toThrow(
        /@deco\.Encrypted on NullableTypoModel#secret names a type\nDream does not recognize: 'strng' at the top level of the shape[\s\S]*Did you mean 'string'\?/
      )
    })

    it('throws when the models load for an object shape’s `type`, suggesting `object`, which only a `type` may name', () => {
      const deco = new Decorators<typeof ObjectTypeTypoModel>()

      class ObjectTypeTypoModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Encrypted({ openapi: { type: 'objct', properties: { token: 'string' } } as any })
        public secret: unknown
      }

      expect(() => processDynamicallyDefinedModels(ObjectTypeTypoModel)).toThrow(
        /@deco\.Encrypted on ObjectTypeTypoModel#secret[\s\S]*'objct' at `type`[\s\S]*Did you mean 'object'\?/
      )
    })

    it('throws when the models load for a name in an `allOf` branch', () => {
      const deco = new Decorators<typeof AllOfTypoModel>()

      class AllOfTypoModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Encrypted({
          openapi: { allOf: [{ type: 'object', properties: { at: { type: 'datetime' } } }, 'timez'] } as any,
        })
        public secret: unknown
      }

      expect(() => processDynamicallyDefinedModels(AllOfTypoModel)).toThrow(
        /'timez' at `allOf\[1\]`[\s\S]*Did you mean 'time'\?/
      )
    })
  })

  context('with an `openapi` option that is not a shape', () => {
    it('is a compile error, and throws when the models load, for null, saying to declare a shape or omit `openapi`', () => {
      const deco = new Decorators<typeof NullOpenapiModel>()

      class NullOpenapiModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a @deco.Encrypted `openapi` may not be null
        @deco.Encrypted({ openapi: null })
        public secret: string | null
      }

      expect(() => processDynamicallyDefinedModels(NullOpenapiModel)).toThrow(ModelDeclaredShapeIsNotAShape)
      expect(() => processDynamicallyDefinedModels(NullOpenapiModel)).toThrow(
        /The `openapi` option passed to @deco\.Encrypted on NullOpenapiModel#secret is not a shape: it is null\.[\s\S]*Declare a shape in the `openapi` option of @deco\.Encrypted on NullOpenapiModel#secret,\nsuch as `\{ openapi: 'string' \}`, or omit `openapi` to declare a string\./
      )
    })

    it('throws when the models load for a number or a boolean passed with a cast', () => {
      const numberDeco = new Decorators<typeof NumberOpenapiModel>()

      class NumberOpenapiModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @numberDeco.Encrypted({ openapi: 0 as any })
        public secret: unknown
      }

      const booleanDeco = new Decorators<typeof BooleanOpenapiModel>()

      class BooleanOpenapiModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @booleanDeco.Encrypted({ openapi: true as any })
        public secret: unknown
      }

      expect(() => processDynamicallyDefinedModels(NumberOpenapiModel)).toThrow(
        /@deco\.Encrypted on NumberOpenapiModel#secret is not a shape: it is the number 0\./
      )
      expect(() => processDynamicallyDefinedModels(BooleanOpenapiModel)).toThrow(
        /@deco\.Encrypted on BooleanOpenapiModel#secret is not a shape: it is the boolean true\./
      )
    })

    it('registers the inferred string when `openapi` is omitted, empty or undefined', () => {
      const deco = new Decorators<typeof InferredStringModel>()

      class InferredStringModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // each on a nullable backing column
        @deco.Encrypted()
        public secret: string | null

        @deco.Encrypted({ column: 'myOtherEncryptedSecret', openapi: undefined as any })
        public otherSecret: string | null
      }

      const emptyOptionsDeco = new Decorators<typeof EmptyOptionsModel>()

      class EmptyOptionsModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @emptyOptionsDeco.Encrypted({})
        public secret: string | null
      }

      processDynamicallyDefinedModels(InferredStringModel, EmptyOptionsModel)

      expect(InferredStringModel['virtualAttributes']).toEqual([
        { property: 'secret', type: ['string', 'null'] },
        { property: 'otherSecret', type: ['string', 'null'] },
      ])
      expect(InferredStringModel['encryptedAttributes']).toEqual([
        { property: 'secret', encryptedColumnName: 'encryptedSecret', shapeDeclared: false },
        { property: 'otherSecret', encryptedColumnName: 'myOtherEncryptedSecret', shapeDeclared: false },
      ])
      expect(EmptyOptionsModel['virtualAttributes']).toEqual([
        { property: 'secret', type: ['string', 'null'] },
      ])
      expect(EmptyOptionsModel['encryptedAttributes']).toEqual([
        { property: 'secret', encryptedColumnName: 'encryptedSecret', shapeDeclared: false },
      ])
    })
  })
})
