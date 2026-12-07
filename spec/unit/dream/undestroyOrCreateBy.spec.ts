import Query from '../../../src/dream/Query.js'
import ops from '../../../src/ops/index.js'
import { DateTime } from '../../../src/utils/datetime/DateTime.js'
import CannotCallUndestroyOnANonSoftDeleteModel from '../../../src/errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import ApplicationModel from '../../../test-app/app/models/ApplicationModel.js'
import Collar from '../../../test-app/app/models/Collar.js'
import Pet from '../../../test-app/app/models/Pet.js'
import User from '../../../test-app/app/models/User.js'

describe('Dream.undestroyOrCreateBy', () => {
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

    it('restores the record, saves `with` onto it and returns it, without applying `createWith`', async () => {
      const result = await Pet.undestroyOrCreateBy(
        { uniqueColumn: 'x' },
        { with: { name: 'Bo' }, createWith: { species: 'cat' } }
      )

      expect(result.id).toEqual(pet.id)
      expect(result.deletedAt).toBeNull()
      expect(result.name).toEqual('Bo')
      expect(result.species).toEqual('dog')

      const reloaded = await Pet.findOrFail(pet.id)
      expect(reloaded.name).toEqual('Bo')
      expect(reloaded.species).toEqual('dog')
      expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
    })

    it('restores its dependent: destroy associations', async () => {
      await Pet.undestroyOrCreateBy({ uniqueColumn: 'x' })
      expect(await Collar.all()).toMatchDreamModels([collar1, collar2])
    })

    it('does not restore dependent: destroy associations when cascade: false is passed', async () => {
      await Pet.undestroyOrCreateBy({ uniqueColumn: 'x' }, { cascade: false })
      expect(await Pet.all()).toMatchDreamModels([pet])
      expect(await Collar.all()).toHaveLength(0)
    })

    it('runs update hooks when saving `with`', async () => {
      const result = await Pet.undestroyOrCreateBy({ uniqueColumn: 'x' }, { with: { name: 'change me' } })
      expect(result.name).toEqual('changed by update hook')
    })

    it('skips hooks when skipHooks: true is passed', async () => {
      const result = await Pet.undestroyOrCreateBy(
        { uniqueColumn: 'x' },
        { with: { name: 'change me' }, skipHooks: true }
      )
      expect(result.name).toEqual('change me')
      expect(result.deletedAt).toBeNull()
    })

    context('and another writer restores it between the live and the deleted lookups', () => {
      afterEach(() => {
        vi.restoreAllMocks()
      })

      it('does not run it through undestroy, so the dependents that writer left deleted stay deleted', async () => {
        // eslint-disable-next-line @typescript-eslint/unbound-method
        const originalFirst = Query.prototype.first
        let petLookups = 0

        vi.spyOn(Query.prototype, 'first').mockImplementation(async function (this: Query<any>) {
          const result = await originalFirst.call(this)
          if (this['dreamClass'] === Pet && ++petLookups === 1) {
            // a concurrent writer, on its own connection, restores the pet without its collars and commits
            const deletedPet = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
            await deletedPet.undestroy({ cascade: false })
          }
          return result
        })

        const result = await Pet.undestroyOrCreateBy({ name: 'Aster' }, { createWith: { species: 'cat' } })

        expect(result.id).not.toEqual(pet.id)
        expect(result.species).toEqual('cat')
        expect(await Collar.count()).toEqual(0)
        expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(2)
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

      it('restores the most recently deleted one, leaving the others deleted', async () => {
        const result = await Pet.undestroyOrCreateBy({ name: 'Aster' })

        expect(result.id).toEqual(mostRecentlyDeletedPet.id)
        expect(await Pet.all()).toMatchDreamModels([mostRecentlyDeletedPet])
        expect(
          await Pet.removeDefaultScope('dream:SoftDelete')
            .where({ deletedAt: ops.not.equal(null) })
            .pluck('id')
        ).toEqual(expect.arrayContaining([pet.id, lastCreatedPet.id]))
      })
    })

    context('when a step after the undestroy fails', () => {
      beforeEach(async () => {
        await Pet.create({ name: 'Other', species: 'cat', uniqueColumn: 'taken' })
      })

      it('rolls back the whole call, leaving the record and its associations deleted', async () => {
        await expect(
          Pet.undestroyOrCreateBy({ name: 'Aster' }, { with: { uniqueColumn: 'taken' } })
        ).rejects.toThrow()

        const deletedPet = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
        expect(deletedPet.deletedAt).not.toBeNull()
        expect(deletedPet.uniqueColumn).toEqual('x')
        expect(await Collar.all()).toHaveLength(0)
        expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(2)
      })
    })
  })

  context('when the matching record is live', () => {
    let pet: Pet
    let collar: Collar

    beforeEach(async () => {
      pet = await Pet.create({ name: 'Aster', species: 'dog', uniqueColumn: 'x' })
      collar = await Collar.create({ pet, tagName: 'a' })
      await collar.destroy()
    })

    it('saves `with` onto it and returns it, without applying `createWith`', async () => {
      const result = await Pet.undestroyOrCreateBy(
        { uniqueColumn: 'x' },
        { with: { name: 'Bo' }, createWith: { species: 'cat' } }
      )

      expect(result.id).toEqual(pet.id)
      expect(result.name).toEqual('Bo')
      expect(result.species).toEqual('dog')
      expect((await Pet.findOrFail(pet.id)).name).toEqual('Bo')
      expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
    })

    it('does not undestroy it, so a separately soft-deleted dependent stays deleted', async () => {
      await Pet.undestroyOrCreateBy({ uniqueColumn: 'x' }, { with: { name: 'Bo' } })
      expect(await Collar.all()).toHaveLength(0)
      expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
    })

    context('and a soft-deleted record also matches', () => {
      let deletedPet: Pet

      beforeEach(async () => {
        deletedPet = await Pet.create({ name: 'Aster', species: 'cat' })
        await deletedPet.destroy()
      })

      it('returns the live record, leaving the soft-deleted one deleted', async () => {
        const result = await Pet.undestroyOrCreateBy({ name: 'Aster' }, { with: { uniqueColumn: 'y' } })

        expect(result.id).toEqual(pet.id)
        expect(result.uniqueColumn).toEqual('y')
        expect(await Pet.all()).toMatchDreamModels([pet])
        const stillDeleted = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(deletedPet.id)
        expect(stillDeleted.deletedAt).not.toBeNull()
      })
    })
  })

  context('when no record matches', () => {
    it('creates one from the attributes, `with` and `createWith`', async () => {
      const result = await Pet.undestroyOrCreateBy(
        { uniqueColumn: 'x' },
        { with: { name: 'Bo' }, createWith: { species: 'cat' } }
      )

      expect(result.isPersisted).toBe(true)
      const reloaded = await Pet.findOrFail(result.id)
      expect(reloaded.uniqueColumn).toEqual('x')
      expect(reloaded.name).toEqual('Bo')
      expect(reloaded.species).toEqual('cat')
      expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
    })

    it('runs create hooks', async () => {
      const result = await Pet.undestroyOrCreateBy({ uniqueColumn: 'x' }, { with: { name: 'change me' } })
      expect(result.name).toEqual('changed by create hook')
    })

    it('skips hooks when skipHooks: true is passed', async () => {
      const result = await Pet.undestroyOrCreateBy(
        { uniqueColumn: 'x' },
        { with: { name: 'change me' }, skipHooks: true }
      )
      expect(result.name).toEqual('change me')
    })
  })

  context('when the soft-deleted match is also hidden by another default scope', () => {
    it('does not find it, and creates a new record', async () => {
      const pet = await Pet.create({ name: 'Aster' })
      const hiddenCollar = await Collar.create({ pet, tagName: 'a', hidden: true })
      await hiddenCollar.destroy({ bypassAllDefaultScopes: true })

      const result = await Collar.undestroyOrCreateBy({ pet, tagName: 'a' })

      expect(result.id).not.toEqual(hiddenCollar.id)
      expect(await Collar.removeAllDefaultScopes().find(hiddenCollar.id)).toMatchDreamModel(hiddenCollar)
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
        async txn => await Pet.txn(txn).undestroyOrCreateBy({ uniqueColumn: 'x' }, { with: { name: 'Bo' } })
      )

      expect(result.id).toEqual(pet.id)
      const reloaded = await Pet.findOrFail(pet.id)
      expect(reloaded.name).toEqual('Bo')
      expect(await Collar.count()).toEqual(1)
    })

    it('creates the record when none matches and the transaction commits', async () => {
      const result = await ApplicationModel.transaction(
        async txn => await Pet.txn(txn).undestroyOrCreateBy({ uniqueColumn: 'y' }, { with: { name: 'Bo' } })
      )

      const reloaded = await Pet.findOrFail(result.id)
      expect(reloaded.uniqueColumn).toEqual('y')
      expect(reloaded.name).toEqual('Bo')
    })

    context('when the transaction throws after the call', () => {
      it('leaves a soft-deleted match deleted, `with` unapplied and its dependents deleted', async () => {
        await expect(
          ApplicationModel.transaction(async txn => {
            await Pet.txn(txn).undestroyOrCreateBy({ uniqueColumn: 'x' }, { with: { name: 'Bo' } })
            throw new Error('raised by the callback')
          })
        ).rejects.toThrow('raised by the callback')

        const deletedPet = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
        expect(deletedPet.deletedAt).not.toBeNull()
        expect(deletedPet.name).toEqual('Aster')
        expect(await Collar.count()).toEqual(0)
        expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })

      it('creates no record when none matched', async () => {
        await expect(
          ApplicationModel.transaction(async txn => {
            await Pet.txn(txn).undestroyOrCreateBy({ uniqueColumn: 'y' })
            throw new Error('raised by the callback')
          })
        ).rejects.toThrow('raised by the callback')

        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })
    })
  })

  context('on a model that is not a SoftDelete model', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('raises CannotCallUndestroyOnANonSoftDeleteModel naming the method, before any query', async () => {
      const firstSpy = vi.spyOn(Query.prototype, 'first')
      const transactionSpy = vi.spyOn(User, 'transaction')

      const call = User.undestroyOrCreateBy(
        { email: 'fred@frewd' },
        { createWith: { password: 'howyadoin' } }
      )
      await expect(call).rejects.toThrow(CannotCallUndestroyOnANonSoftDeleteModel)
      await expect(call).rejects.toThrow('Cannot call "undestroyOrCreateBy" on a non-SoftDelete model')

      expect(firstSpy).not.toHaveBeenCalled()
      expect(transactionSpy).not.toHaveBeenCalled()
      expect(await User.count()).toEqual(0)
    })

    context('in a transaction', () => {
      it('raises CannotCallUndestroyOnANonSoftDeleteModel naming the method, before any query', async () => {
        const firstSpy = vi.spyOn(Query.prototype, 'first')
        let error: unknown

        await ApplicationModel.transaction(async txn => {
          try {
            await User.txn(txn).undestroyOrCreateBy(
              { email: 'fred@frewd' },
              { createWith: { password: 'howyadoin' } }
            )
          } catch (err) {
            error = err
          }
        })

        expect(error).toBeInstanceOf(CannotCallUndestroyOnANonSoftDeleteModel)
        expect((error as Error).message).toContain(
          'Cannot call "undestroyOrCreateBy" on a non-SoftDelete model'
        )
        expect(firstSpy).not.toHaveBeenCalled()
        expect(await User.count()).toEqual(0)
      })
    })
  })
})

// type tests intentionally skipped, since they will fail on build instead.
context.skip('type tests', () => {
  it('ensures invalid arguments error', async () => {
    await Pet
      // @ts-expect-error intentionally passing invalid arg to test that type protection is working
      .undestroyOrCreateBy({ invalidArg: 123 })
  })

  it('ensures invalid options error', async () => {
    await Pet.undestroyOrCreateBy(
      { uniqueColumn: 'x' },
      // @ts-expect-error intentionally passing invalid option to test that type protection is working
      { invalidOption: true }
    )
  })

  context('in a transaction', () => {
    it('ensures invalid arguments error', async () => {
      await ApplicationModel.transaction(async txn => {
        await Pet.txn(txn)
          // @ts-expect-error intentionally passing invalid arg to test that type protection is working
          .undestroyOrCreateBy({ invalidArg: 123 })
      })
    })

    it('ensures invalid options error', async () => {
      await ApplicationModel.transaction(async txn => {
        await Pet.txn(txn).undestroyOrCreateBy(
          { uniqueColumn: 'x' },
          // @ts-expect-error intentionally passing invalid option to test that type protection is working
          { invalidOption: true }
        )
      })
    })
  })
})
