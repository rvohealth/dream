import Query from '../../../src/dream/Query.js'
import DataTypeColumnTypeMismatch from '../../../src/errors/db/DataTypeColumnTypeMismatch.js'
import CannotCallUndestroyOnANonSoftDeleteModel from '../../../src/errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import ValidationError from '../../../src/errors/ValidationError.js'
import ops from '../../../src/ops/index.js'
import { DateTime } from '../../../src/utils/datetime/DateTime.js'
import ApplicationModel from '../../../test-app/app/models/ApplicationModel.js'
import Mylar from '../../../test-app/app/models/Balloon/Mylar.js'
import Collar from '../../../test-app/app/models/Collar.js'
import Composition from '../../../test-app/app/models/Composition.js'
import Pet from '../../../test-app/app/models/Pet.js'
import User from '../../../test-app/app/models/User.js'

describe('Dream.updateOrCreateBy', () => {
  context('no underlying conflicts to prevent save', () => {
    it('creates the underlying model in the db', async () => {
      const u = await User.updateOrCreateBy({ email: 'trace@frewd' }, { with: { password: 'howyadoin' } })

      const user = await User.find(u.id)
      expect(user!.email).toEqual('trace@frewd')
      expect(await user!.checkPassword('howyadoin')).toEqual(true)
    })

    it('respects associations in primary opts with user', async () => {
      const user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
      const composition = await Composition.updateOrCreateBy({ user }, { with: { content: 'howyadoin' } })

      expect(composition.userId).toEqual(user.id)
      expect(composition.content).toEqual('howyadoin')
    })

    it('respects associations in primary opts with userId', async () => {
      const user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
      const composition = await Composition.updateOrCreateBy(
        { userId: user.id },
        { with: { content: 'howyadoin' } }
      )

      expect(composition.userId).toEqual(user.id)
      expect(composition.content).toEqual('howyadoin')
    })

    it('respects associations in secondary opts with user', async () => {
      const user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
      const composition = await Composition.updateOrCreateBy({ content: 'howyadoin' }, { with: { user } })

      expect(composition.userId).toEqual(user.id)
    })

    it('respects associations in secondary opts with userId', async () => {
      const user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
      const composition = await Composition.updateOrCreateBy(
        { content: 'howyadoin' },
        { with: { userId: user.id } }
      )

      expect(composition.userId).toEqual(user.id)
    })

    context('after create lifecycle hooks', () => {
      it('are called when creating', async () => {
        const pet = await Pet.updateOrCreateBy({ species: 'dog' }, { with: { name: 'change me' } })

        expect(pet.name).toEqual('changed by create hook')
        expect(await Pet.count()).toEqual(1)
      })

      it('are NOT called when creating when skipHooks is passed', async () => {
        const pet = await Pet.updateOrCreateBy(
          { species: 'dog' },
          { with: { name: 'change me' }, skipHooks: true }
        )

        expect(pet.name).toEqual('change me')
        expect(await Pet.count()).toEqual(1)
      })
    })

    context('given a transaction', () => {
      it('creates the underlying model in the db', async () => {
        let u: User | null = null

        await ApplicationModel.transaction(async txn => {
          u = await User.txn(txn).updateOrCreateBy(
            { email: 'trace@trace' },
            { with: { password: 'howyadoin' } }
          )
        })

        const user = await User.find(u!.id)
        expect(user!.email).toEqual('trace@trace')
        expect(await user!.checkPassword('howyadoin')).toEqual(true)
      })
    })
  })

  context('when a conflicting record already exists in the db', () => {
    let user: User

    beforeEach(async () => {
      user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
    })

    it('updates the existing record', async () => {
      const u = await User.updateOrCreateBy({ email: 'trace@trace' }, { with: { password: 'newpassword' } })
      const user = await User.find(u.id)
      expect(user!.email).toEqual('trace@trace')
      expect(await user!.checkPassword('newpassword')).toEqual(true)
    })

    it('returns the existing record if there are no updates to with', async () => {
      await user.update({ favoriteWord: 'hi' })
      const u = await User.updateOrCreateBy({ email: 'trace@trace', favoriteWord: 'hi' })

      expect(u.email).toEqual('trace@trace')
      expect(u.favoriteWord).toEqual('hi')
    })

    it('respects associations in primary opts with user', async () => {
      await Composition.create({ user, content: 'howyadoin' })
      const composition = await Composition.updateOrCreateBy({ user }, { with: { content: 'newcontent' } })

      expect(composition.userId).toEqual(user.id)
      expect(composition.content).toEqual('newcontent')
    })

    it('respects associations in primary opts with userId', async () => {
      await Composition.create({ user, content: 'howyadoin' })
      const composition = await Composition.updateOrCreateBy(
        { userId: user.id },
        { with: { content: 'newcontent' } }
      )

      expect(composition.userId).toEqual(user.id)
      expect(composition.content).toEqual('newcontent')
    })

    it('respects associations in secondary opts with user', async () => {
      const otherUser = await User.create({ email: 'trace@hi', password: 'notbad' })
      await Composition.create({ content: 'howyadoin', user: otherUser })

      const composition = await Composition.updateOrCreateBy({ content: 'howyadoin' }, { with: { user } })

      expect(composition.userId).toEqual(user.id)
    })

    it('respects associations in secondary opts with userId', async () => {
      const otherUser = await User.create({ email: 'new@trace', password: 'notbad' })
      await Composition.create({ content: 'howyadoin', user: otherUser })

      const composition = await Composition.updateOrCreateBy(
        { content: 'howyadoin' },
        { with: { userId: user.id } }
      )

      expect(composition.userId).toEqual(user.id)
    })

    context('after update lifecycle hooks', () => {
      it('are called when updating', async () => {
        const originalPet = await Pet.create({ species: 'dog' })
        const pet = await Pet.updateOrCreateBy({ species: 'dog' }, { with: { name: 'change me' } })

        expect(pet.name).toEqual('changed by update hook')
        expect(pet).toMatchDreamModel(originalPet)
      })

      it('are NOT called when updating when skipHooks is passed', async () => {
        const originalPet = await Pet.create({ species: 'dog' })
        const pet = await Pet.updateOrCreateBy(
          { species: 'dog' },
          { with: { name: 'change me' }, skipHooks: true }
        )

        expect(pet.name).toEqual('change me')
        expect(pet).toMatchDreamModel(originalPet)
      })
    })

    context('given a transaction', () => {
      it('creates the underlying model in the db', async () => {
        let u: User | null = null

        await ApplicationModel.transaction(async txn => {
          u = await User.txn(txn).updateOrCreateBy(
            { email: 'trace@trace' },
            { with: { password: 'newpassword' } }
          )
        })

        const user = await User.find(u!.id)
        expect(user!.email).toEqual('trace@trace')
        expect(await user!.checkPassword('newpassword')).toEqual(true)
      })
    })
  })

  context('with an array column in the find key', () => {
    let existingPet: Pet

    beforeEach(async () => {
      existingPet = await Pet.create({
        species: 'cat',
        name: 'Garfield',
        favoriteTreats: ['chicken', 'tuna'],
      })
    })

    it('updates the existing record whose array equals the given array', async () => {
      const pet = await Pet.updateOrCreateBy(
        { favoriteTreats: ['chicken', 'tuna'] },
        { with: { name: 'Nermal' } }
      )

      expect(pet).toMatchDreamModel(existingPet)
      expect((await Pet.find(existingPet.id))!.name).toEqual('Nermal')
      expect(await Pet.count()).toEqual(1)
    })

    it('creates a record when the given array has the same elements in a different order', async () => {
      const pet = await Pet.updateOrCreateBy(
        { favoriteTreats: ['tuna', 'chicken'] },
        { with: { name: 'Nermal' } }
      )

      expect(pet).not.toMatchDreamModel(existingPet)
      expect((await Pet.find(pet.id))!.favoriteTreats).toEqual(['tuna', 'chicken'])
      expect((await Pet.find(existingPet.id))!.name).toEqual('Garfield')
      expect(await Pet.count()).toEqual(2)
    })

    it('creates a record when the given array holds only some of the elements', async () => {
      const pet = await Pet.updateOrCreateBy({ favoriteTreats: ['chicken'] }, { with: { name: 'Nermal' } })

      expect(pet).not.toMatchDreamModel(existingPet)
      expect((await Pet.find(pet.id))!.favoriteTreats).toEqual(['chicken'])
      expect((await Pet.find(existingPet.id))!.name).toEqual('Garfield')
      expect(await Pet.count()).toEqual(2)
    })

    it('updates the existing record whose array is empty when given an empty array', async () => {
      const emptyPet = await Pet.create({ species: 'cat', name: 'Garfield', favoriteTreats: [] })

      const pet = await Pet.updateOrCreateBy({ favoriteTreats: [] }, { with: { name: 'Nermal' } })

      expect(pet).toMatchDreamModel(emptyPet)
      expect((await Pet.find(emptyPet.id))!.name).toEqual('Nermal')
      expect(await Pet.count()).toEqual(2)
    })

    it('updates the existing record whose array is null when given null', async () => {
      const nullPet = await Pet.create({ species: 'cat', name: 'Garfield', favoriteTreats: null })

      const pet = await Pet.updateOrCreateBy({ favoriteTreats: null }, { with: { name: 'Nermal' } })

      expect(pet).toMatchDreamModel(nullPet)
      expect((await Pet.find(nullPet.id))!.name).toEqual('Nermal')
      expect(await Pet.count()).toEqual(2)
    })

    context('given a transaction', () => {
      it('updates the existing record whose array equals the given array', async () => {
        let pet: Pet | null = null

        await ApplicationModel.transaction(async txn => {
          pet = await Pet.txn(txn).updateOrCreateBy(
            { favoriteTreats: ['chicken', 'tuna'] },
            { with: { name: 'Nermal' } }
          )
        })

        expect(pet).toMatchDreamModel(existingPet)
        expect((await Pet.find(existingPet.id))!.name).toEqual('Nermal')
        expect(await Pet.count()).toEqual(1)
      })
    })
  })

  context('with an encrypted column passed to with', () => {
    it('encrypts the value before persisting it', async () => {
      const u = await User.updateOrCreateBy(
        { email: 'fred@frewd' },
        { with: { password: 'howyadoin', secret: 'my secret' } }
      )
      const user = await User.find(u.id)
      expect(user!.secret).toEqual('my secret')
      expect(typeof user!.getAttribute('encryptedSecret')).toEqual('string')
      expect(user!.getAttribute('encryptedSecret')).not.toEqual('my secret')
    })
  })

  context('when a find-key value is one its column cannot hold', () => {
    it('raises DataTypeColumnTypeMismatch without creating a record', async () => {
      await expect(Pet.updateOrCreateBy({ userId: 'abc' }, { with: { name: 'aster' } })).rejects.toThrow(
        DataTypeColumnTypeMismatch
      )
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

      it('restores it and applies with, without inserting a row', async () => {
        const result = await Pet.updateOrCreateBy(
          { uniqueColumn: 'x' },
          { with: { species: 'cat' }, undestroy: true }
        )

        expect(result.id).toEqual(pet.id)
        expect(result.deletedAt).toBeNull()
        expect(result.species).toEqual('cat')

        const reloaded = await Pet.findOrFail(pet.id)
        expect(reloaded.deletedAt).toBeNull()
        expect(reloaded.species).toEqual('cat')
        expect(reloaded.name).toEqual('Aster')
        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })

      it('updates the record when a concurrent writer restores it after the live lookup misses', async () => {
        // the first lookup is the live one, which misses the soft-deleted record; a concurrent writer
        // restores the record right after it, and every later lookup runs as usual
        const firstSpy = vi.spyOn(Query.prototype, 'first').mockImplementationOnce(async () => {
          await Pet.removeDefaultScope('dream:SoftDelete').where({ id: pet.id }).update({ deletedAt: null })
          return null
        })

        try {
          const result = await Pet.updateOrCreateBy(
            { uniqueColumn: 'x' },
            { with: { species: 'cat' }, undestroy: true }
          )

          expect(result.id).toEqual(pet.id)
          expect(result.species).toEqual('cat')
        } finally {
          firstSpy.mockRestore()
        }

        const reloaded = await Pet.findOrFail(pet.id)
        expect(reloaded.deletedAt).toBeNull()
        expect(reloaded.species).toEqual('cat')
        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })

      it('restores its dependent: destroy associations', async () => {
        await Pet.updateOrCreateBy({ uniqueColumn: 'x' }, { with: { species: 'cat' }, undestroy: true })
        expect(await Collar.all()).toMatchDreamModels([collar1, collar2])
      })

      it('runs update hooks when saving with', async () => {
        const result = await Pet.updateOrCreateBy(
          { uniqueColumn: 'x' },
          { with: { name: 'change me' }, undestroy: true }
        )

        expect(result.name).toEqual('changed by update hook')
        expect((await Pet.findOrFail(pet.id)).name).toEqual('changed by update hook')
      })

      it('applies with without running hooks when skipHooks: true is passed', async () => {
        const result = await Pet.updateOrCreateBy(
          { uniqueColumn: 'x' },
          { with: { name: 'change me' }, undestroy: true, skipHooks: true }
        )

        expect(result.id).toEqual(pet.id)
        expect(result.deletedAt).toBeNull()
        expect((await Pet.findOrFail(pet.id)).name).toEqual('change me')
        expect(await Collar.count()).toEqual(2)
      })

      context('when with changes nothing', () => {
        afterEach(() => {
          vi.restoreAllMocks()
        })

        it('restores it, running the before-update hooks only once', async () => {
          const hookSpy = vi.spyOn(Pet.prototype, 'markRecordUpdated')

          const result = await Pet.updateOrCreateBy(
            { uniqueColumn: 'x' },
            { with: { species: 'dog' }, undestroy: true }
          )

          expect(result.id).toEqual(pet.id)
          expect((await Pet.findOrFail(pet.id)).deletedAt).toBeNull()
          expect(hookSpy).toHaveBeenCalledTimes(1)
        })

        it('restores it when with is omitted, running the before-update hooks only once', async () => {
          const hookSpy = vi.spyOn(Pet.prototype, 'markRecordUpdated')

          const result = await Pet.updateOrCreateBy({ uniqueColumn: 'x' }, { undestroy: true })

          expect(result.id).toEqual(pet.id)
          expect((await Pet.findOrFail(pet.id)).deletedAt).toBeNull()
          expect(hookSpy).toHaveBeenCalledTimes(1)
        })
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

        it('restores and updates the most recently deleted one, leaving the others deleted', async () => {
          const result = await Pet.updateOrCreateBy(
            { name: 'Aster' },
            { with: { uniqueColumn: 'y' }, undestroy: true }
          )

          expect(result.id).toEqual(mostRecentlyDeletedPet.id)
          expect(await Pet.all()).toMatchDreamModels([mostRecentlyDeletedPet])
          expect((await Pet.findOrFail(mostRecentlyDeletedPet.id)).uniqueColumn).toEqual('y')
          expect(
            await Pet.removeDefaultScope('dream:SoftDelete')
              .where({ deletedAt: ops.not.equal(null) })
              .pluck('id')
          ).toEqual(expect.arrayContaining([pet.id, lastCreatedPet.id]))
        })
      })

      context('without the option', () => {
        it('does not restore it, and creates a new record beside it', async () => {
          const result = await Pet.updateOrCreateBy({ name: 'Aster' }, { with: { species: 'cat' } })

          expect(result.id).not.toEqual(pet.id)
          expect(result.species).toEqual('cat')
          const stillDeleted = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
          expect(stillDeleted.deletedAt).not.toBeNull()
          expect(await Collar.count()).toEqual(0)
        })
      })
    })

    context('when with fails validation on the restored record', () => {
      let balloon: Mylar

      beforeEach(async () => {
        balloon = await Mylar.create({ color: 'red', volume: 10 })
        await balloon.destroy()
      })

      it('raises ValidationError and leaves the record deleted', async () => {
        await expect(
          Mylar.updateOrCreateBy({ color: 'red' }, { with: { volume: 101 }, undestroy: true })
        ).rejects.toThrow(ValidationError)

        const stillDeleted = await Mylar.removeDefaultScope('dream:SoftDelete').findOrFail(balloon.id)
        expect(stillDeleted.getAttribute('deletedAt')).not.toBeNull()
        expect(stillDeleted.volume).toEqual(10)
        expect(await Mylar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })

      context('in a transaction', () => {
        it('leaves the restore to the caller: caught and committed, the record stays restored without with', async () => {
          let error: unknown

          await ApplicationModel.transaction(async txn => {
            try {
              await Mylar.txn(txn).updateOrCreateBy(
                { color: 'red' },
                { with: { volume: 101 }, undestroy: true }
              )
            } catch (err) {
              error = err
            }
          })

          expect(error).toBeInstanceOf(ValidationError)
          const restored = await Mylar.findOrFail(balloon.id)
          expect(restored.getAttribute('deletedAt')).toBeNull()
          expect(restored.volume).toEqual(10)
        })

        it('leaves the record deleted when the transaction rolls back', async () => {
          await expect(
            ApplicationModel.transaction(async txn => {
              await Mylar.txn(txn).updateOrCreateBy(
                { color: 'red' },
                { with: { volume: 101 }, undestroy: true }
              )
            })
          ).rejects.toThrow(ValidationError)

          const stillDeleted = await Mylar.removeDefaultScope('dream:SoftDelete').findOrFail(balloon.id)
          expect(stillDeleted.getAttribute('deletedAt')).not.toBeNull()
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

      it('updates it without undestroying it, so a separately soft-deleted dependent stays deleted', async () => {
        const result = await Pet.updateOrCreateBy(
          { uniqueColumn: 'x' },
          { with: { species: 'cat' }, undestroy: true }
        )

        expect(result).toMatchDreamModel(pet)
        expect((await Pet.findOrFail(pet.id)).species).toEqual('cat')
        expect(await Collar.count()).toEqual(0)
        expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })

      context('and a soft-deleted record also matches', () => {
        let deletedPet: Pet

        beforeEach(async () => {
          deletedPet = await Pet.create({ name: 'Aster', species: 'cat' })
          await deletedPet.destroy()
        })

        it('updates the live record, leaving the soft-deleted one deleted and unchanged', async () => {
          const result = await Pet.updateOrCreateBy(
            { name: 'Aster' },
            { with: { species: 'frog' }, undestroy: true }
          )

          expect(result).toMatchDreamModel(pet)
          expect(await Pet.all()).toMatchDreamModels([pet])
          expect((await Pet.findOrFail(pet.id)).species).toEqual('frog')
          const stillDeleted = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(deletedPet.id)
          expect(stillDeleted.deletedAt).not.toBeNull()
          expect(stillDeleted.species).toEqual('cat')
        })
      })
    })

    context('when no record matches', () => {
      it('creates one from the attributes and with, running create hooks', async () => {
        const result = await Pet.updateOrCreateBy(
          { uniqueColumn: 'x' },
          { with: { name: 'change me', species: 'cat' }, undestroy: true }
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

        const result = await Collar.updateOrCreateBy(
          { pet, tagName: 'a' },
          { with: { lost: true }, undestroy: true }
        )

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

      it('restores the record and its dependents and applies with when the transaction commits', async () => {
        const result = await ApplicationModel.transaction(
          async txn =>
            await Pet.txn(txn).updateOrCreateBy(
              { uniqueColumn: 'x' },
              { with: { species: 'cat' }, undestroy: true }
            )
        )

        expect(result.id).toEqual(pet.id)
        const reloaded = await Pet.findOrFail(pet.id)
        expect(reloaded.deletedAt).toBeNull()
        expect(reloaded.species).toEqual('cat')
        expect(await Collar.count()).toEqual(1)
      })

      it('leaves the record and its dependents deleted when the transaction rolls back', async () => {
        await expect(
          ApplicationModel.transaction(async txn => {
            await Pet.txn(txn).updateOrCreateBy(
              { uniqueColumn: 'x' },
              { with: { species: 'cat' }, undestroy: true }
            )
            throw new Error('raised by the callback')
          })
        ).rejects.toThrow('raised by the callback')

        const deletedPet = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
        expect(deletedPet.deletedAt).not.toBeNull()
        expect(deletedPet.species).toEqual('dog')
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

        const call = User.updateOrCreateBy(
          { email: 'fred@frewd' },
          { with: { password: 'howyadoin' }, undestroy: true }
        )
        await expect(call).rejects.toThrow(CannotCallUndestroyOnANonSoftDeleteModel)
        await expect(call).rejects.toThrow('Cannot call "updateOrCreateBy" on a non-SoftDelete model')

        expect(firstSpy).not.toHaveBeenCalled()
        expect(await User.count()).toEqual(0)
      })

      it('raises in a transaction too, before any query', async () => {
        const firstSpy = vi.spyOn(Query.prototype, 'first')
        let error: unknown

        await ApplicationModel.transaction(async txn => {
          try {
            await User.txn(txn).updateOrCreateBy(
              { email: 'fred@frewd' },
              { with: { password: 'howyadoin' }, undestroy: true }
            )
          } catch (err) {
            error = err
          }
        })

        expect(error).toBeInstanceOf(CannotCallUndestroyOnANonSoftDeleteModel)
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
      .updateOrCreateBy({ invalidArg: 123 })

    await User.updateOrCreateBy(
      { email: 'a@b.com' },
      {
        with: {
          // @ts-expect-error intentionally passing invalid arg to test that type protection is working
          invalidArg: 123,
        },
      }
    )
  })

  it('rejects virtual and encrypted columns in the find key', async () => {
    await User.updateOrCreateBy({
      // @ts-expect-error virtual columns cannot be used as a find key
      password: 'howyadoin',
    })
    await User.updateOrCreateBy({
      // @ts-expect-error encrypted columns cannot be used as a find key
      secret: 'howyadoin',
    })
  })

  context('in a transaction', () => {
    it('ensures invalid arguments error', async () => {
      await ApplicationModel.transaction(async txn => {
        await User.txn(txn)
          // @ts-expect-error intentionally passing invalid arg to test that type protection is working
          .updateOrCreateBy({ invalidArg: 123 })

        await User.txn(txn).updateOrCreateBy(
          { email: 'a@b.com' },
          {
            with: {
              // @ts-expect-error intentionally passing invalid arg to test that type protection is working
              invalidArg: 123,
            },
          }
        )
      })
    })
  })
})
