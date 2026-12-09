import Query from '../../../src/dream/Query.js'
import PostgresQueryDriver from '../../../src/dream/QueryDriver/Postgres.js'
import CannotCallUndestroyOnANonSoftDeleteModel from '../../../src/errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import CreateOrUpdateByFailedToCreateAndUpdate from '../../../src/errors/CreateOrUpdateByFailedToCreateAndUpdate.js'
import ValidationError from '../../../src/errors/ValidationError.js'
import ops from '../../../src/ops/index.js'
import { DateTime } from '../../../src/utils/datetime/DateTime.js'
import ApplicationModel from '../../../test-app/app/models/ApplicationModel.js'
import Mylar from '../../../test-app/app/models/Balloon/Mylar.js'
import Collar from '../../../test-app/app/models/Collar.js'
import Composition from '../../../test-app/app/models/Composition.js'
import Pet from '../../../test-app/app/models/Pet.js'
import User from '../../../test-app/app/models/User.js'

describe('Dream.createOrUpdateBy', () => {
  context('no underlying conflicts to prevent save', () => {
    it('creates the underlying model in the db', async () => {
      const u = await User.createOrUpdateBy({ email: 'trace@trace' }, { with: { password: 'howyadoin' } })

      const user = await User.find(u.id)
      expect(user!.email).toEqual('trace@trace')
      expect(await user!.checkPassword('howyadoin')).toEqual(true)
    })

    it('respects associations in primary opts with user', async () => {
      const user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
      const composition = await Composition.createOrUpdateBy({ user }, { with: { content: 'howyadoin' } })

      expect(composition.userId).toEqual(user.id)
      expect(composition.content).toEqual('howyadoin')
    })

    it('respects associations in primary opts with userId', async () => {
      const user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
      const composition = await Composition.createOrUpdateBy(
        { userId: user.id },
        { with: { content: 'howyadoin' } }
      )

      expect(composition.userId).toEqual(user.id)
      expect(composition.content).toEqual('howyadoin')
    })

    it('respects associations in secondary opts with user', async () => {
      const user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
      const composition = await Composition.createOrUpdateBy({ content: 'howyadoin' }, { with: { user } })

      expect(composition.userId).toEqual(user.id)
    })

    it('respects associations in secondary opts with userId', async () => {
      const user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
      const composition = await Composition.createOrUpdateBy(
        { content: 'howyadoin' },
        { with: { userId: user.id } }
      )

      expect(composition.userId).toEqual(user.id)
    })

    context('after create lifecycle hooks', () => {
      it('are called when creating', async () => {
        const pet = await Pet.createOrUpdateBy({ species: 'dog' }, { with: { name: 'change me' } })

        expect(pet.name).toEqual('changed by create hook')
        expect(await Pet.count()).toEqual(1)
      })

      it('are NOT called when creating when skipHooks is passed', async () => {
        const pet = await Pet.createOrUpdateBy(
          { species: 'dog' },
          { with: { name: 'change me' }, skipHooks: true }
        )

        expect(pet.name).toEqual('change me')
        expect(await Pet.count()).toEqual(1)
      })
    })
  })

  context('when a conflicting record already exists in the db', () => {
    let user: User

    beforeEach(async () => {
      user = await User.create({ email: 'trace@trace', password: 'howyadoin' })
    })

    it('updates the existing record', async () => {
      const u = await User.createOrUpdateBy({ email: 'trace@trace' }, { with: { password: 'newpassword' } })
      const user = await User.find(u.id)
      expect(user!.email).toEqual('trace@trace')
      expect(await user!.checkPassword('newpassword')).toEqual(true)
    })

    it('returns the existing record if there are no updates to with', async () => {
      const originalPet = await Pet.create({ species: 'dog', name: 'Baron', uniqueColumn: 'barron' })

      const p = await Pet.createOrUpdateBy({
        species: 'dog',
        name: 'Baron',
        uniqueColumn: 'barron',
      })

      expect(p).toMatchDreamModel(originalPet)
      expect(p.getAttributes()).toEqual(originalPet.getAttributes())
    })

    it('respects associations in primary opts with user', async () => {
      await Composition.create({ user, content: 'howyadoin' })
      const composition = await Composition.createOrUpdateBy({ user }, { with: { content: 'newcontent' } })

      expect(composition.userId).toEqual(user.id)
      expect(composition.content).toEqual('newcontent')
    })

    it('respects associations in primary opts with userId', async () => {
      await Composition.create({ user, content: 'howyadoin' })
      const composition = await Composition.createOrUpdateBy(
        { userId: user.id },
        { with: { content: 'newcontent' } }
      )

      expect(composition.userId).toEqual(user.id)
      expect(composition.content).toEqual('newcontent')
    })

    it('respects associations in secondary opts with user', async () => {
      const otherUser = await User.create({ email: 'trace@hi', password: 'notbad' })
      await Composition.create({ content: 'howyadoin', user: otherUser })

      const composition = await Composition.createOrUpdateBy({ content: 'howyadoin' }, { with: { user } })

      expect(composition.userId).toEqual(user.id)
    })

    it('respects associations in secondary opts with userId', async () => {
      const otherUser = await User.create({ email: 'new@trace', password: 'notbad' })
      await Composition.create({ content: 'howyadoin', user: otherUser })

      const composition = await Composition.createOrUpdateBy(
        { content: 'howyadoin' },
        { with: { userId: user.id } }
      )

      expect(composition.userId).toEqual(user.id)
    })

    context('after update lifecycle hooks', () => {
      it('are called when updating', async () => {
        const otherPet = await Pet.create({ species: 'dog', name: 'Snoopy', uniqueColumn: 'dog' })
        const pet = await Pet.createOrUpdateBy(
          { species: 'dog' },
          { with: { name: 'change me', uniqueColumn: 'dog' } }
        )

        expect(pet.name).toEqual('changed by update hook')
        expect(pet).toMatchDreamModel(otherPet)
      })

      it('are NOT called when updating when skipHooks is passed', async () => {
        const originalPet = await Pet.create({ species: 'dog', name: 'Snoopy', uniqueColumn: 'dog' })
        const pet = await Pet.createOrUpdateBy(
          { species: 'dog' },
          { with: { name: 'change me', uniqueColumn: 'dog' }, skipHooks: true }
        )

        expect(pet.name).toEqual('change me')
        expect(pet).toMatchDreamModel(originalPet)
      })
    })
  })

  context(
    'when createOrUpdateBy attribute doesn’t match an existing record, but a `with` field conflicts with an existing record',
    () => {
      beforeEach(async () => {
        await User.create({
          email: 'fred@fred',
          socialSecurityNumber: '1234567890',
          password: 'howyadoin',
        })
      })

      it('throws CreateOrUpdateByFailedToCreateAndUpdate', async () => {
        await expect(
          User.createOrUpdateBy(
            { email: 'howya@doin' },
            { with: { socialSecurityNumber: '1234567890', password: 'nothowyadoin' } }
          )
        ).rejects.toThrow(CreateOrUpdateByFailedToCreateAndUpdate)
      })

      it('names the `with` attribute the violated unique index covers', async () => {
        const promise = User.createOrUpdateBy(
          { email: 'howya@doin' },
          { with: { socialSecurityNumber: '1234567890', password: 'nothowyadoin' } }
        )

        await expect(promise).rejects.toThrow(/covers the `with` attribute socialSecurityNumber/)
        await expect(promise).rejects.not.toThrow(/Possible causes:/)
      })

      it('lists the possible causes when the database does not identify the violated unique index', async () => {
        vi.spyOn(PostgresQueryDriver, 'violatedUniqueIndexColumns').mockResolvedValue(null)

        const promise = User.createOrUpdateBy(
          { email: 'howya@doin' },
          { with: { socialSecurityNumber: '1234567890', password: 'nothowyadoin' } }
        )

        await expect(promise).rejects.toThrow(/Possible causes:/)
        await expect(promise).rejects.toThrow(/a `with` value conflicts/)
        await expect(promise).rejects.toThrow(/a find attribute outside the violated unique index differs/)
        await expect(promise).rejects.toThrow(/a hook changed a find attribute/)
        await expect(promise).rejects.not.toThrow(/hidden by/)
      })
    }
  )

  context('when the conflicting record is hidden by a default scope', () => {
    it('throws CreateOrUpdateByFailedToCreateAndUpdate naming the default scope that hides the record', async () => {
      const pet = await Pet.create({ species: 'cat', name: 'Garfield', uniqueColumn: 'garfield' })
      await pet.destroy()

      const promise = Pet.createOrUpdateBy({ uniqueColumn: 'garfield' }, { with: { name: 'Nermal' } })

      await expect(promise).rejects.toThrow(CreateOrUpdateByFailedToCreateAndUpdate)
      await expect(promise).rejects.toThrow(/likely hidden by the default scope "dream:SoftDelete"/)
      await expect(promise).rejects.not.toThrow(/Possible causes:/)
      expect((await Pet.removeDefaultScope('dream:SoftDelete').find(pet.id))!.name).toEqual('Garfield')
    })

    it('lists every removable default scope as a candidate when the model has several', async () => {
      const pet = await Pet.create({ species: 'dog' })
      const collar = await Collar.create({ pet, hidden: true })

      const promise = Collar.createOrUpdateBy({ id: collar.id }, { with: { pet } })

      await expect(promise).rejects.toThrow(CreateOrUpdateByFailedToCreateAndUpdate)
      await expect(promise).rejects.toThrow(
        /likely hidden by one of the default scopes "dream:SoftDelete", "hideHiddenCollars"/
      )
    })

    it('names the default scope when the violated unique index covers a `with` attribute and every find attribute', async () => {
      vi.spyOn(PostgresQueryDriver, 'violatedUniqueIndexColumns').mockResolvedValue(['unique_column', 'name'])
      const pet = await Pet.create({ species: 'cat', name: 'Nermal', uniqueColumn: 'garfield' })
      await pet.destroy()

      const promise = Pet.createOrUpdateBy({ uniqueColumn: 'garfield' }, { with: { name: 'Nermal' } })

      await expect(promise).rejects.toThrow(/likely hidden by the default scope "dream:SoftDelete"/)
      await expect(promise).rejects.not.toThrow(/`with`/)
    })

    it('lists the hidden record as a possible cause when the database does not identify the violated unique index', async () => {
      vi.spyOn(PostgresQueryDriver, 'violatedUniqueIndexColumns').mockResolvedValue(null)
      const pet = await Pet.create({ species: 'cat', uniqueColumn: 'garfield' })
      await pet.destroy()

      const promise = Pet.createOrUpdateBy({ uniqueColumn: 'garfield' })

      await expect(promise).rejects.toThrow(/Possible causes:/)
      await expect(promise).rejects.toThrow(
        /a record matching the find attributes exists but is hidden by the default scope "dream:SoftDelete"/
      )
      await expect(promise).rejects.not.toThrow(/`with`/)
    })
  })

  context(
    'when a `with` value conflicts with a visible record and a record matching the find attributes is hidden by a default scope',
    () => {
      beforeEach(async () => {
        await Pet.create({ species: 'dog', name: 'Y', uniqueColumn: 'u' })
        const hiddenPet = await Pet.create({ species: 'cat', name: 'X', uniqueColumn: 'other' })
        await hiddenPet.destroy()
      })

      it('names the conflicting `with` attribute rather than blaming the default scope', async () => {
        const promise = Pet.createOrUpdateBy({ name: 'X' }, { with: { uniqueColumn: 'u' } })

        await expect(promise).rejects.toThrow(CreateOrUpdateByFailedToCreateAndUpdate)
        await expect(promise).rejects.toThrow(/covers the `with` attribute uniqueColumn/)
        await expect(promise).rejects.not.toThrow(/hidden by/)
      })
    }
  )

  context(
    'with an array column in the find key, when a unique column conflicts with an existing record',
    () => {
      let existingPet: Pet

      beforeEach(async () => {
        existingPet = await Pet.create({
          species: 'cat',
          name: 'Garfield',
          uniqueColumn: 'garfield',
          favoriteTreats: ['chicken', 'tuna'],
        })
      })

      it('updates the existing record whose array equals the given array', async () => {
        const pet = await Pet.createOrUpdateBy(
          { uniqueColumn: 'garfield', favoriteTreats: ['chicken', 'tuna'] },
          { with: { name: 'Nermal' } }
        )

        expect(pet).toMatchDreamModel(existingPet)
        expect((await Pet.find(existingPet.id))!.name).toEqual('Nermal')
        expect(await Pet.count()).toEqual(1)
      })

      it('throws CreateOrUpdateByFailedToCreateAndUpdate when the given array has the same elements in a different order', async () => {
        await expect(
          Pet.createOrUpdateBy(
            { uniqueColumn: 'garfield', favoriteTreats: ['tuna', 'chicken'] },
            { with: { name: 'Nermal' } }
          )
        ).rejects.toThrow(CreateOrUpdateByFailedToCreateAndUpdate)
        expect((await Pet.find(existingPet.id))!.name).toEqual('Garfield')
      })

      it('throws CreateOrUpdateByFailedToCreateAndUpdate when the given array holds only some of the elements', async () => {
        await expect(
          Pet.createOrUpdateBy(
            { uniqueColumn: 'garfield', favoriteTreats: ['chicken'] },
            { with: { name: 'Nermal' } }
          )
        ).rejects.toThrow(CreateOrUpdateByFailedToCreateAndUpdate)
        expect((await Pet.find(existingPet.id))!.name).toEqual('Garfield')
      })

      it('does not blame a default scope when the conflicting record is visible', async () => {
        await expect(
          Pet.createOrUpdateBy(
            { uniqueColumn: 'garfield', favoriteTreats: ['chicken'] },
            { with: { name: 'Nermal' } }
          )
        ).rejects.not.toThrow(/hidden by/)
      })

      it('updates the existing record whose array is empty when given an empty array', async () => {
        const emptyPet = await Pet.create({
          species: 'cat',
          name: 'Garfield',
          uniqueColumn: 'nermal',
          favoriteTreats: [],
        })

        const pet = await Pet.createOrUpdateBy(
          { uniqueColumn: 'nermal', favoriteTreats: [] },
          { with: { name: 'Nermal' } }
        )

        expect(pet).toMatchDreamModel(emptyPet)
        expect((await Pet.find(emptyPet.id))!.name).toEqual('Nermal')
        expect(await Pet.count()).toEqual(2)
      })

      it('updates the existing record whose array is null when given null', async () => {
        const nullPet = await Pet.create({
          species: 'cat',
          name: 'Garfield',
          uniqueColumn: 'nermal',
          favoriteTreats: null,
        })

        const pet = await Pet.createOrUpdateBy(
          { uniqueColumn: 'nermal', favoriteTreats: null },
          { with: { name: 'Nermal' } }
        )

        expect(pet).toMatchDreamModel(nullPet)
        expect((await Pet.find(nullPet.id))!.name).toEqual('Nermal')
        expect(await Pet.count()).toEqual(2)
      })
    }
  )

  context('with an encrypted column passed to with', () => {
    it('encrypts the value before persisting it', async () => {
      const u = await User.createOrUpdateBy(
        { email: 'fred@frewd' },
        { with: { password: 'howyadoin', secret: 'my secret' } }
      )
      const user = await User.find(u.id)
      expect(user!.secret).toEqual('my secret')
      expect(typeof user!.getAttribute('encryptedSecret')).toEqual('string')
      expect(user!.getAttribute('encryptedSecret')).not.toEqual('my secret')
    })
  })

  context('with undestroy: true', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    context('when the conflicting record is soft-deleted', () => {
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
        const result = await Pet.createOrUpdateBy(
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
          const result = await Pet.createOrUpdateBy(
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
        await Pet.createOrUpdateBy({ uniqueColumn: 'x' }, { with: { species: 'cat' }, undestroy: true })
        expect(await Collar.all()).toMatchDreamModels([collar1, collar2])
      })

      it('runs update hooks when saving with', async () => {
        const result = await Pet.createOrUpdateBy(
          { uniqueColumn: 'x' },
          { with: { name: 'change me' }, undestroy: true }
        )

        expect(result.name).toEqual('changed by update hook')
        expect((await Pet.findOrFail(pet.id)).name).toEqual('changed by update hook')
      })

      it('applies with without running hooks when skipHooks: true is passed', async () => {
        const result = await Pet.createOrUpdateBy(
          { uniqueColumn: 'x' },
          { with: { name: 'change me' }, undestroy: true, skipHooks: true }
        )

        expect(result.id).toEqual(pet.id)
        expect((await Pet.findOrFail(pet.id)).name).toEqual('change me')
        expect(await Collar.count()).toEqual(2)
      })

      it('restores it running the before-update hooks only once when with is omitted', async () => {
        const hookSpy = vi.spyOn(Pet.prototype, 'markRecordUpdated')

        const result = await Pet.createOrUpdateBy({ uniqueColumn: 'x' }, { undestroy: true })

        expect(result.id).toEqual(pet.id)
        expect((await Pet.findOrFail(pet.id)).deletedAt).toBeNull()
        expect(hookSpy).toHaveBeenCalledTimes(1)
      })

      context('and other soft-deleted records also match', () => {
        let mostRecentlyDeletedPet: Pet
        let lastCreatedPet: Pet

        beforeEach(async () => {
          mostRecentlyDeletedPet = await Pet.create({ name: 'Aster', species: 'cat', uniqueColumn: 'y' })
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
          // the insert collides on uniqueColumn 'y'; the lookup is by name, which all three share
          const result = await Pet.createOrUpdateBy(
            { name: 'Aster' },
            { with: { uniqueColumn: 'y', species: 'dog' }, undestroy: true }
          )

          expect(result.id).toEqual(mostRecentlyDeletedPet.id)
          expect(await Pet.all()).toMatchDreamModels([mostRecentlyDeletedPet])
          expect((await Pet.findOrFail(mostRecentlyDeletedPet.id)).species).toEqual('dog')
          expect(
            await Pet.removeDefaultScope('dream:SoftDelete')
              .where({ deletedAt: ops.not.equal(null) })
              .pluck('id')
          ).toEqual(expect.arrayContaining([pet.id, lastCreatedPet.id]))
        })
      })

      context('without the option', () => {
        it('throws naming the default scope "dream:SoftDelete", leaving the record deleted', async () => {
          await expect(
            Pet.createOrUpdateBy({ uniqueColumn: 'x' }, { with: { species: 'cat' } })
          ).rejects.toThrow(/likely hidden by the default scope "dream:SoftDelete"/)

          const stillDeleted = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
          expect(stillDeleted.deletedAt).not.toBeNull()
          expect(stillDeleted.species).toEqual('dog')
        })
      })
    })

    context('when saving with onto the restored record fails validation', () => {
      it('raises ValidationError and leaves the record deleted', async () => {
        const balloon = await Mylar.create({ color: 'red', volume: 10 })
        await balloon.destroy()
        // a stored value the model's validation refuses, written past validation, so the insert
        // (which does not carry it) passes validation and collides, and the save after the restore fails
        await Mylar.removeDefaultScope('dream:SoftDelete')
          .where({ id: balloon.id })
          .update({ volume: 500 }, { skipHooks: true })

        await expect(
          Mylar.createOrUpdateBy({ id: balloon.id }, { with: { color: 'blue' }, undestroy: true })
        ).rejects.toThrow(ValidationError)

        const stillDeleted = await Mylar.removeDefaultScope('dream:SoftDelete').findOrFail(balloon.id)
        expect(stillDeleted.getAttribute('deletedAt')).not.toBeNull()
        expect(stillDeleted.color).toEqual('red')
        expect(await Mylar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })
    })

    context('when the insert does not collide', () => {
      it('creates the record, even when a soft-deleted record matches the find attributes', async () => {
        const deletedPet = await Pet.create({ name: 'Aster', species: 'dog' })
        await deletedPet.destroy()

        const result = await Pet.createOrUpdateBy(
          { name: 'Aster' },
          { with: { species: 'cat' }, undestroy: true }
        )

        expect(result.id).not.toEqual(deletedPet.id)
        expect(result.species).toEqual('cat')
        const stillDeleted = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(deletedPet.id)
        expect(stillDeleted.deletedAt).not.toBeNull()
      })
    })

    context('when the conflicting record is live', () => {
      it('updates it without undestroying it, so a separately soft-deleted dependent stays deleted', async () => {
        const pet = await Pet.create({ name: 'Aster', species: 'dog', uniqueColumn: 'x' })
        const collar = await Collar.create({ pet, tagName: 'a' })
        await collar.destroy()

        const result = await Pet.createOrUpdateBy(
          { uniqueColumn: 'x' },
          { with: { species: 'cat' }, undestroy: true }
        )

        expect(result).toMatchDreamModel(pet)
        expect((await Pet.findOrFail(pet.id)).species).toEqual('cat')
        expect(await Collar.count()).toEqual(0)
        expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })
    })

    context('when the conflicting record is hidden by another default scope', () => {
      it('throws, naming that default scope but never "dream:SoftDelete"', async () => {
        const pet = await Pet.create({ species: 'dog' })
        const collar = await Collar.create({ pet, hidden: true })
        await collar.destroy({ bypassAllDefaultScopes: true })

        const promise = Collar.createOrUpdateBy({ id: collar.id }, { with: { pet }, undestroy: true })

        await expect(promise).rejects.toThrow(CreateOrUpdateByFailedToCreateAndUpdate)
        await expect(promise).rejects.toThrow(/likely hidden by the default scope "hideHiddenCollars"/)
        await expect(promise).rejects.not.toThrow(/dream:SoftDelete/)
        expect(await Collar.removeDefaultScope('hideHiddenCollars').find(collar.id)).toBeNull()
      })

      it('never names "dream:SoftDelete" among the possible causes', async () => {
        vi.spyOn(PostgresQueryDriver, 'violatedUniqueIndexColumns').mockResolvedValue(null)
        const pet = await Pet.create({ species: 'dog' })
        const collar = await Collar.create({ pet, hidden: true })

        const promise = Collar.createOrUpdateBy({ id: collar.id }, { with: { pet }, undestroy: true })

        await expect(promise).rejects.toThrow(/Possible causes:/)
        await expect(promise).rejects.toThrow(/hidden by the default scope "hideHiddenCollars"/)
        await expect(promise).rejects.not.toThrow(/dream:SoftDelete/)
      })
    })

    context('on a model that is not a SoftDelete model', () => {
      it('raises CannotCallUndestroyOnANonSoftDeleteModel naming the method, before the insert', async () => {
        const firstSpy = vi.spyOn(Query.prototype, 'first')
        const transactionSpy = vi.spyOn(ApplicationModel, 'transaction')

        const call = User.createOrUpdateBy(
          { email: 'fred@frewd' },
          { with: { password: 'howyadoin' }, undestroy: true }
        )
        await expect(call).rejects.toThrow(CannotCallUndestroyOnANonSoftDeleteModel)
        await expect(call).rejects.toThrow('Cannot call "createOrUpdateBy" on a non-SoftDelete model')

        expect(firstSpy).not.toHaveBeenCalled()
        expect(transactionSpy).not.toHaveBeenCalled()
        expect(await User.count()).toEqual(0)
      })
    })
  })
})

// type tests intentionally skipped, since they will fail on build instead.
context.skip('type tests', () => {
  it('rejects virtual and encrypted columns in the find key', async () => {
    await User.createOrUpdateBy({
      // @ts-expect-error virtual columns cannot be used as a find key
      password: 'howyadoin',
    })
    await User.createOrUpdateBy({
      // @ts-expect-error encrypted columns cannot be used as a find key
      secret: 'howyadoin',
    })
  })
})
