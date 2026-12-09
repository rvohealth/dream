import Query from '../../../src/dream/Query.js'
import DataTypeColumnTypeMismatch from '../../../src/errors/db/DataTypeColumnTypeMismatch.js'
import CannotCallUndestroyOnANonSoftDeleteModel from '../../../src/errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import ops from '../../../src/ops/index.js'
import { DateTime } from '../../../src/utils/datetime/DateTime.js'
import ApplicationModel from '../../../test-app/app/models/ApplicationModel.js'
import CalendarDate from '../../../src/utils/datetime/CalendarDate.js'
import Collar from '../../../test-app/app/models/Collar.js'
import Composition from '../../../test-app/app/models/Composition.js'
import Pet from '../../../test-app/app/models/Pet.js'
import User from '../../../test-app/app/models/User.js'

describe('Dream.findOrCreateBy', () => {
  context('no underlying conflicts to prevent save', () => {
    it('creates the underlying model in the db', async () => {
      const u = await User.findOrCreateBy({ email: 'fred@frewd' }, { createWith: { password: 'howyadoin' } })
      const user = await User.find(u.id)
      expect(user!.email).toEqual('fred@frewd')
      expect(await user!.checkPassword('howyadoin')).toEqual(true)
    })
  })

  context('when a conflicting record already exists in the db', () => {
    beforeEach(async () => {
      await User.create({ email: 'fred@fred', password: 'howyadoin' })
    })

    it('returns the existing record, leaving existing attributes untouched', async () => {
      const u = await User.findOrCreateBy(
        { email: 'fred@fred' },
        { createWith: { password: 'nothowyadoin' } }
      )
      const user = await User.find(u.id)
      expect(user!.email).toEqual('fred@fred')
      expect(await user!.checkPassword('howyadoin')).toEqual(true)
    })
  })

  context('after create lifecycle hooks', () => {
    it('are called when creating', async () => {
      const pet = await Pet.findOrCreateBy({ species: 'dog' }, { createWith: { name: 'change me' } })

      expect(pet.name).toEqual('changed by create hook')
    })

    it('are not called when finding', async () => {
      const existingPet = await Pet.create({ species: 'dog', name: 'Snoopy', uniqueColumn: 'Snoopy' })
      const pet = await Pet.findOrCreateBy(
        { species: 'dog' },
        { createWith: { name: 'change me', uniqueColumn: 'Snoopy' } }
      )

      expect(pet).toMatchDreamModel(existingPet)
      expect(pet.name).toEqual('Snoopy')
    })

    it('are NOT called when creating when skipHooks is passed', async () => {
      const pet = await Pet.findOrCreateBy(
        { species: 'dog' },
        { createWith: { name: 'change me' }, skipHooks: true }
      )

      expect(pet.name).toEqual('change me')
    })
  })

  context('when provided an association', () => {
    it('is able to locate records in the database by the provided instance', async () => {
      const user = await User.create({ email: 'fred@frewd', password: 'howyadoin' })
      const pet = await Pet.create({ user })

      expect(await Pet.findOrCreateBy({ user })).toMatchDreamModel(pet)
    })
  })

  it('respects associations in primary opts', async () => {
    const user = await User.create({ email: 'fred@fred.fred', password: 'howyadoin' })
    const composition = await Composition.findOrCreateBy({ user }, { createWith: { content: 'howyadoin' } })
    expect(composition.userId).toEqual(user.id)
  })

  it('respects associations in secondary opts', async () => {
    const user = await User.create({ email: 'fred@fred.fred', password: 'howyadoin' })
    const composition = await Composition.findOrCreateBy({ content: 'howyadoin' }, { createWith: { user } })
    expect(composition.userId).toEqual(user.id)
  })

  it('respects associations in secondary opts with userId', async () => {
    const user = await User.create({ email: 'fred@fred.fred', password: 'howyadoin' })
    const composition = await Composition.findOrCreateBy(
      { content: 'howyadoin' },
      { createWith: { userId: user.id } }
    )
    expect(composition.userId).toEqual(user.id)
  })

  context('given a transaction', () => {
    it('creates the underlying model in the db', async () => {
      let u: User | null = null

      await ApplicationModel.transaction(async txn => {
        u = await User.txn(txn).findOrCreateBy(
          { email: 'fred@frewd' },
          { createWith: { password: 'howyadoin' } }
        )
      })

      const user = await User.find(u!.id)
      expect(user!.email).toEqual('fred@frewd')
      expect(await user!.checkPassword('howyadoin')).toEqual(true)
    })
  })

  context('with an array column in the find key', () => {
    let existingPet: Pet

    beforeEach(async () => {
      existingPet = await Pet.create({ species: 'cat', favoriteTreats: ['chicken', 'tuna'] })
    })

    it('returns the existing record whose array equals the given array', async () => {
      const pet = await Pet.findOrCreateBy({ favoriteTreats: ['chicken', 'tuna'] })

      expect(pet).toMatchDreamModel(existingPet)
      expect(await Pet.count()).toEqual(1)
    })

    it('creates a record when the given array has the same elements in a different order', async () => {
      const pet = await Pet.findOrCreateBy({ favoriteTreats: ['tuna', 'chicken'] })

      expect(pet).not.toMatchDreamModel(existingPet)
      expect((await Pet.find(pet.id))!.favoriteTreats).toEqual(['tuna', 'chicken'])
      expect(await Pet.count()).toEqual(2)
    })

    it('creates a record when the given array holds only some of the elements', async () => {
      const pet = await Pet.findOrCreateBy({ favoriteTreats: ['chicken'] })

      expect(pet).not.toMatchDreamModel(existingPet)
      expect((await Pet.find(pet.id))!.favoriteTreats).toEqual(['chicken'])
      expect(await Pet.count()).toEqual(2)
    })

    it('returns the existing record whose array is empty when given an empty array', async () => {
      const emptyPet = await Pet.create({ species: 'cat', favoriteTreats: [] })

      expect(await Pet.findOrCreateBy({ favoriteTreats: [] })).toMatchDreamModel(emptyPet)
      expect(await Pet.count()).toEqual(2)
    })

    it('returns the existing record whose array is null when given null', async () => {
      const nullPet = await Pet.create({ species: 'cat', favoriteTreats: null })

      expect(await Pet.findOrCreateBy({ favoriteTreats: null })).toMatchDreamModel(nullPet)
      expect(await Pet.count()).toEqual(2)
    })

    it('returns the existing record when the array is combined with a scalar column', async () => {
      const pet = await Pet.findOrCreateBy({ species: 'cat', favoriteTreats: ['chicken', 'tuna'] })

      expect(pet).toMatchDreamModel(existingPet)
      expect(await Pet.count()).toEqual(1)
    })

    context('given a transaction', () => {
      it('returns the existing record whose array equals the given array', async () => {
        let pet: Pet | null = null

        await ApplicationModel.transaction(async txn => {
          pet = await Pet.txn(txn).findOrCreateBy({ favoriteTreats: ['chicken', 'tuna'] })
        })

        expect(pet).toMatchDreamModel(existingPet)
        expect(await Pet.count()).toEqual(1)
      })
    })
  })

  context('with a date array column in the find key', () => {
    it('returns the existing record whose dates equal the given dates', async () => {
      const existingUser = await User.create({
        email: 'fred@fred',
        password: 'howyadoin',
        favoriteDates: [CalendarDate.fromISO('1987-07-22'), CalendarDate.fromISO('1990-01-15')],
      })

      const user = await User.findOrCreateBy(
        { favoriteDates: [CalendarDate.fromISO('1987-07-22'), CalendarDate.fromISO('1990-01-15')] },
        { createWith: { email: 'other@fred', password: 'howyadoin' } }
      )

      expect(user).toMatchDreamModel(existingUser)
      expect(await User.count()).toEqual(1)
    })
  })

  context('with an encrypted column passed to createWith', () => {
    it('encrypts the value before persisting it', async () => {
      const u = await User.findOrCreateBy(
        { email: 'fred@frewd' },
        { createWith: { password: 'howyadoin', secret: 'my secret' } }
      )
      const user = await User.find(u.id)
      expect(user!.secret).toEqual('my secret')
      expect(typeof user!.getAttribute('encryptedSecret')).toEqual('string')
      expect(user!.getAttribute('encryptedSecret')).not.toEqual('my secret')
    })
  })

  context('when a find-key value is one its column cannot hold', () => {
    it('raises DataTypeColumnTypeMismatch without creating a record', async () => {
      await expect(Pet.findOrCreateBy({ userId: 'abc' })).rejects.toThrow(DataTypeColumnTypeMismatch)
      expect(await Pet.count()).toEqual(0)
    })
  })

  context('with undestroy: true', () => {
    context('when the matching record is soft-deleted', () => {
      let pet: Pet
      let collar1: Collar
      let collar2: Collar

      beforeEach(async () => {
        pet = await Pet.create({ name: 'Aster', species: 'dog', uniqueColumn: 'x' })
        collar1 = await Collar.create({ pet, tagName: 'a' })
        collar2 = await Collar.create({ pet, tagName: 'b' })
        await pet.destroy()
      })

      it('restores and returns it, without applying createWith or inserting a row', async () => {
        const result = await Pet.findOrCreateBy(
          { uniqueColumn: 'x' },
          { createWith: { species: 'cat', name: 'Bo' }, undestroy: true }
        )

        expect(result.id).toEqual(pet.id)
        expect(result.deletedAt).toBeNull()
        expect(result.species).toEqual('dog')
        expect(result.name).toEqual('Aster')

        const reloaded = await Pet.findOrFail(pet.id)
        expect(reloaded.deletedAt).toBeNull()
        expect(reloaded.species).toEqual('dog')
        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })

      it('restores its dependent: destroy associations', async () => {
        await Pet.findOrCreateBy({ uniqueColumn: 'x' }, { undestroy: true })
        expect(await Collar.all()).toMatchDreamModels([collar1, collar2])
      })

      it('restores it when skipHooks: true is passed', async () => {
        const result = await Pet.findOrCreateBy({ uniqueColumn: 'x' }, { undestroy: true, skipHooks: true })

        expect(result.id).toEqual(pet.id)
        expect(result.deletedAt).toBeNull()
        expect(await Collar.count()).toEqual(2)
      })

      context('and other soft-deleted records also match', () => {
        let mostRecentlyDeletedPet: Pet
        let lastCreatedPet: Pet

        beforeEach(async () => {
          mostRecentlyDeletedPet = await Pet.create({ name: 'Aster', species: 'cat' })
          lastCreatedPet = await Pet.create({ name: 'Aster', species: 'frog' })
          await mostRecentlyDeletedPet.destroy()
          await lastCreatedPet.destroy()

          // neither the lowest nor the highest primary key is the most recently deleted
          const deletedAtById = [
            [pet.id, DateTime.now().minus({ days: 3 })],
            [mostRecentlyDeletedPet.id, DateTime.now().minus({ days: 1 })],
            [lastCreatedPet.id, DateTime.now().minus({ days: 2 })],
          ] as const
          for (const [id, deletedAt] of deletedAtById) {
            await Pet.removeDefaultScope('dream:SoftDelete')
              .where({ id })
              .update({ deletedAt }, { skipHooks: true })
          }
        })

        it('restores the most recently deleted one, leaving the others deleted', async () => {
          const result = await Pet.findOrCreateBy({ name: 'Aster' }, { undestroy: true })

          expect(result.id).toEqual(mostRecentlyDeletedPet.id)
          expect(await Pet.all()).toMatchDreamModels([mostRecentlyDeletedPet])
          expect(
            await Pet.removeDefaultScope('dream:SoftDelete')
              .where({ deletedAt: ops.not.equal(null) })
              .pluck('id')
          ).toEqual(expect.arrayContaining([pet.id, lastCreatedPet.id]))
        })
      })

      context('without the option', () => {
        it('does not restore it, and creates a new record beside it', async () => {
          const result = await Pet.findOrCreateBy({ name: 'Aster' }, { createWith: { species: 'cat' } })

          expect(result.id).not.toEqual(pet.id)
          expect(result.species).toEqual('cat')
          const stillDeleted = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
          expect(stillDeleted.deletedAt).not.toBeNull()
          expect(await Collar.count()).toEqual(0)
        })
      })
    })

    context('when the matching record is live', () => {
      let pet: Pet

      beforeEach(async () => {
        pet = await Pet.create({ name: 'Aster', species: 'dog', uniqueColumn: 'x' })
        const collar = await Collar.create({ pet, tagName: 'a' })
        await collar.destroy()
      })

      it('returns it without undestroying it, so a separately soft-deleted dependent stays deleted', async () => {
        const result = await Pet.findOrCreateBy({ uniqueColumn: 'x' }, { undestroy: true })

        expect(result).toMatchDreamModel(pet)
        expect(await Collar.count()).toEqual(0)
        expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })

      context('and a soft-deleted record also matches', () => {
        let deletedPet: Pet

        beforeEach(async () => {
          deletedPet = await Pet.create({ name: 'Aster', species: 'cat' })
          await deletedPet.destroy()
        })

        it('returns the live record, leaving the soft-deleted one deleted', async () => {
          const result = await Pet.findOrCreateBy({ name: 'Aster' }, { undestroy: true })

          expect(result).toMatchDreamModel(pet)
          expect(await Pet.all()).toMatchDreamModels([pet])
          const stillDeleted = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(deletedPet.id)
          expect(stillDeleted.deletedAt).not.toBeNull()
        })
      })
    })

    context('when no record matches', () => {
      it('creates one from the attributes and createWith, running create hooks', async () => {
        const result = await Pet.findOrCreateBy(
          { uniqueColumn: 'x' },
          { createWith: { name: 'change me', species: 'cat' }, undestroy: true }
        )

        const reloaded = await Pet.findOrFail(result.id)
        expect(reloaded.uniqueColumn).toEqual('x')
        expect(reloaded.species).toEqual('cat')
        expect(reloaded.name).toEqual('changed by create hook')
        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })
    })

    context('when the soft-deleted match is also hidden by another default scope', () => {
      it('does not restore it, and creates a new record', async () => {
        const pet = await Pet.create({ name: 'Aster' })
        const hiddenCollar = await Collar.create({ pet, tagName: 'a', hidden: true })
        await hiddenCollar.destroy({ bypassAllDefaultScopes: true })

        const result = await Collar.findOrCreateBy({ pet, tagName: 'a' }, { undestroy: true })

        expect(result.id).not.toEqual(hiddenCollar.id)
        // still soft-deleted: not found once only the SoftDelete scope applies
        expect(await Collar.removeDefaultScope('hideHiddenCollars').find(hiddenCollar.id)).toBeNull()
      })
    })

    context('in a transaction', () => {
      let pet: Pet

      beforeEach(async () => {
        pet = await Pet.create({ name: 'Aster', species: 'dog', uniqueColumn: 'x' })
        await Collar.create({ pet, tagName: 'a' })
        await pet.destroy()
      })

      it('restores the record and its dependents when the transaction commits', async () => {
        const result = await ApplicationModel.transaction(
          async txn => await Pet.txn(txn).findOrCreateBy({ uniqueColumn: 'x' }, { undestroy: true })
        )

        expect(result.id).toEqual(pet.id)
        expect((await Pet.findOrFail(pet.id)).deletedAt).toBeNull()
        expect(await Collar.count()).toEqual(1)
      })

      it('leaves the record and its dependents deleted when the transaction rolls back', async () => {
        await expect(
          ApplicationModel.transaction(async txn => {
            await Pet.txn(txn).findOrCreateBy({ uniqueColumn: 'x' }, { undestroy: true })
            throw new Error('raised by the callback')
          })
        ).rejects.toThrow('raised by the callback')

        const deletedPet = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
        expect(deletedPet.deletedAt).not.toBeNull()
        expect(await Collar.count()).toEqual(0)
        expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })
    })

    context('on a model that is not a SoftDelete model', () => {
      afterEach(() => {
        vi.restoreAllMocks()
      })

      it('raises CannotCallUndestroyOnANonSoftDeleteModel naming the method, before any query', async () => {
        const firstSpy = vi.spyOn(Query.prototype, 'first')

        const call = User.findOrCreateBy(
          { email: 'fred@frewd' },
          { createWith: { password: 'howyadoin' }, undestroy: true }
        )
        await expect(call).rejects.toThrow(CannotCallUndestroyOnANonSoftDeleteModel)
        await expect(call).rejects.toThrow('Cannot call "findOrCreateBy" on a non-SoftDelete model')

        expect(firstSpy).not.toHaveBeenCalled()
        expect(await User.count()).toEqual(0)
      })

      it('raises in a transaction too, before any query', async () => {
        const firstSpy = vi.spyOn(Query.prototype, 'first')
        let error: unknown

        await ApplicationModel.transaction(async txn => {
          try {
            await User.txn(txn).findOrCreateBy(
              { email: 'fred@frewd' },
              { createWith: { password: 'howyadoin' }, undestroy: true }
            )
          } catch (err) {
            error = err
          }
        })

        expect(error).toBeInstanceOf(CannotCallUndestroyOnANonSoftDeleteModel)
        expect((error as Error).message).toContain('Cannot call "findOrCreateBy" on a non-SoftDelete model')
        expect(firstSpy).not.toHaveBeenCalled()
        expect(await User.count()).toEqual(0)
      })
    })
  })
})

// type tests intentionally skipped, since they will fail on build instead.
context.skip('type tests', () => {
  it('ensures invalid arguments error', async () => {
    await User
      // @ts-expect-error intentionally passing invalid arg to test that type protection is working
      .findOrCreateBy({ invalidArg: 123 })
  })

  it('rejects virtual and encrypted columns in the find key', async () => {
    await User.findOrCreateBy({
      // @ts-expect-error virtual columns cannot be used as a find key
      password: 'howyadoin',
    })
    await User.findOrCreateBy({
      // @ts-expect-error encrypted columns cannot be used as a find key
      secret: 'howyadoin',
    })
  })

  it('rejects an array of belongs to association instances (arrays are only valid in where-statements)', async () => {
    await Pet.findOrCreateBy({
      // @ts-expect-error an array of associated models cannot be used as a find key
      user: [User.new(), User.new()],
    })
  })

  context('in a transaction', () => {
    it('ensures invalid arguments error', async () => {
      await ApplicationModel.transaction(async txn => {
        await User.txn(txn)
          // @ts-expect-error intentionally passing invalid arg to test that type protection is working
          .findOrCreateBy({ invalidArg: 123 })
      })
    })
  })
})
