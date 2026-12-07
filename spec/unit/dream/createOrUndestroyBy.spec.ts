import { Kysely } from 'kysely'
import DreamMigrationHelpers from '../../../src/db/migration-helpers/DreamMigrationHelpers.js'
import Dream from '../../../src/Dream.js'
import DreamTransaction from '../../../src/dream/DreamTransaction.js'
import createOrUndestroyBy from '../../../src/dream/internal/createOrUndestroyBy.js'
import Query from '../../../src/dream/Query.js'
import PostgresQueryDriver from '../../../src/dream/QueryDriver/Postgres.js'
import CannotCallUndestroyOnANonSoftDeleteModel from '../../../src/errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import CreateOrUndestroyByFailedToCreateAndUndestroy from '../../../src/errors/CreateOrUndestroyByFailedToCreateAndUndestroy.js'
import DataTypeColumnTypeMismatch from '../../../src/errors/db/DataTypeColumnTypeMismatch.js'
import ops from '../../../src/ops/index.js'
import { DateTime } from '../../../src/utils/datetime/DateTime.js'
import ApplicationModel from '../../../test-app/app/models/ApplicationModel.js'
import Collar from '../../../test-app/app/models/Collar.js'
import Pet from '../../../test-app/app/models/Pet.js'
import User from '../../../test-app/app/models/User.js'
import db from '../../../test-app/db/index.js'

describe('Dream.createOrUndestroyBy', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  context('when no record conflicts with the insert', () => {
    it('creates one from the attributes, `with` and `createWith`', async () => {
      const result = await Pet.createOrUndestroyBy(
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
      const result = await Pet.createOrUndestroyBy({ uniqueColumn: 'x' }, { with: { name: 'change me' } })
      expect(result.name).toEqual('changed by create hook')
    })

    it('skips hooks when skipHooks: true is passed', async () => {
      const result = await Pet.createOrUndestroyBy(
        { uniqueColumn: 'x' },
        { with: { name: 'change me' }, skipHooks: true }
      )
      expect(result.name).toEqual('change me')
    })
  })

  context('when the insert conflicts with a live record', () => {
    let pet: Pet
    let collar: Collar

    beforeEach(async () => {
      pet = await Pet.create({ name: 'Aster', species: 'dog', uniqueColumn: 'x' })
      collar = await Collar.create({ pet, tagName: 'a' })
      await collar.destroy()
    })

    it('saves `with` onto it and returns it, without applying `createWith`', async () => {
      const result = await Pet.createOrUndestroyBy(
        { uniqueColumn: 'x' },
        { with: { name: 'Bo' }, createWith: { species: 'cat' } }
      )

      expect(result.id).toEqual(pet.id)
      expect(result.name).toEqual('Bo')
      expect(result.species).toEqual('dog')
      const reloaded = await Pet.findOrFail(pet.id)
      expect(reloaded.name).toEqual('Bo')
      expect(reloaded.species).toEqual('dog')
      expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
    })

    it('does not undestroy it, so a separately soft-deleted dependent stays deleted', async () => {
      await Pet.createOrUndestroyBy({ uniqueColumn: 'x' }, { with: { name: 'Bo' } })
      expect(await Collar.all()).toHaveLength(0)
      expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
    })

    it('runs update hooks when saving `with`', async () => {
      const result = await Pet.createOrUndestroyBy({ uniqueColumn: 'x' }, { with: { name: 'change me' } })
      expect(result.name).toEqual('changed by update hook')
    })
  })

  context('when the insert conflicts with a soft-deleted record', () => {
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
      const result = await Pet.createOrUndestroyBy(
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
      await Pet.createOrUndestroyBy({ uniqueColumn: 'x' })
      expect(await Collar.all()).toMatchDreamModels([collar1, collar2])
    })

    it('does not restore dependent: destroy associations when cascade: false is passed', async () => {
      await Pet.createOrUndestroyBy({ uniqueColumn: 'x' }, { cascade: false })
      expect(await Pet.all()).toMatchDreamModels([pet])
      expect(await Collar.all()).toHaveLength(0)
    })

    it('runs update hooks when saving `with`', async () => {
      const result = await Pet.createOrUndestroyBy({ uniqueColumn: 'x' }, { with: { name: 'change me' } })
      expect(result.name).toEqual('changed by update hook')
    })

    it('skips hooks when skipHooks: true is passed', async () => {
      const result = await Pet.createOrUndestroyBy(
        { uniqueColumn: 'x' },
        { with: { name: 'change me' }, skipHooks: true }
      )
      expect(result.name).toEqual('change me')
      expect(result.deletedAt).toBeNull()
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
        // the insert conflicts on the `createWith` uniqueColumn; the record is looked up by name
        const result = await Pet.createOrUndestroyBy({ name: 'Aster' }, { createWith: { uniqueColumn: 'x' } })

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
          Pet.createOrUndestroyBy({ name: 'Aster' }, { with: { uniqueColumn: 'taken' } })
        ).rejects.toThrow()

        const deletedPet = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
        expect(deletedPet.deletedAt).not.toBeNull()
        expect(deletedPet.uniqueColumn).toEqual('x')
        expect(await Collar.all()).toHaveLength(0)
        expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(2)
        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(2)
      })
    })
  })

  context('when the insert conflicts and no record is found', () => {
    context('because a `createWith` value conflicts with a different record', () => {
      beforeEach(async () => {
        await Pet.create({ name: 'Other', species: 'cat', uniqueColumn: 'taken' })
      })

      it('raises CreateOrUndestroyByFailedToCreateAndUndestroy naming the conflicting attribute', async () => {
        const promise = Pet.createOrUndestroyBy({ name: 'Nobody' }, { createWith: { uniqueColumn: 'taken' } })

        await expect(promise).rejects.toThrow(CreateOrUndestroyByFailedToCreateAndUndestroy)
        await expect(promise).rejects.toThrow(/covers the `with`\/`createWith` attribute uniqueColumn/)
        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })
    })

    context('because the conflicting record is hidden by a default scope other than SoftDelete', () => {
      it('names that default scope, and not SoftDelete', async () => {
        const pet = await Pet.create({ species: 'dog' })
        const collar = await Collar.create({ pet, hidden: true })
        await collar.destroy({ bypassAllDefaultScopes: true })

        const promise = Collar.createOrUndestroyBy({ id: collar.id }, { createWith: { pet } })

        await expect(promise).rejects.toThrow(CreateOrUndestroyByFailedToCreateAndUndestroy)
        await expect(promise).rejects.toThrow(/likely hidden by the default scope "hideHiddenCollars"/)
        await expect(promise).rejects.not.toThrow(/dream:SoftDelete/)
      })
    })

    context(
      'on a model whose only default scope is SoftDelete, when recovery misses a soft-deleted match',
      () => {
        it('never names SoftDelete as a hiding scope', async () => {
          const pet = await Pet.create({ species: 'cat', uniqueColumn: 'garfield' })
          await pet.destroy()

          // a concurrent writer is simulated by the recovery lookups finding nothing
          // eslint-disable-next-line @typescript-eslint/unbound-method
          const originalFirst = Query.prototype.first
          vi.spyOn(Query.prototype, 'first').mockImplementation(async function (this: Query<any>) {
            if (this['dreamClass'] === Pet) return null
            return await originalFirst.call(this)
          })

          const promise = Pet.createOrUndestroyBy({ uniqueColumn: 'garfield' })

          await expect(promise).rejects.toThrow(CreateOrUndestroyByFailedToCreateAndUndestroy)
          await expect(promise).rejects.not.toThrow(/dream:SoftDelete/)
          await expect(promise).rejects.not.toThrow(/hidden by/)
        })

        it('never names SoftDelete when the database does not identify the violated unique index', async () => {
          vi.spyOn(PostgresQueryDriver, 'violatedUniqueIndexColumns').mockResolvedValue(null)
          const pet = await Pet.create({ species: 'cat', uniqueColumn: 'garfield' })
          await pet.destroy()

          // eslint-disable-next-line @typescript-eslint/unbound-method
          const originalFirst = Query.prototype.first
          vi.spyOn(Query.prototype, 'first').mockImplementation(async function (this: Query<any>) {
            if (this['dreamClass'] === Pet) return null
            return await originalFirst.call(this)
          })

          const promise = Pet.createOrUndestroyBy({ uniqueColumn: 'garfield' })

          await expect(promise).rejects.toThrow(/Possible causes:/)
          await expect(promise).rejects.not.toThrow(/dream:SoftDelete/)
          await expect(promise).rejects.not.toThrow(/hidden by/)
        })
      }
    )

    context('inside a caller transaction', () => {
      it('diagnoses on that transaction, seeing a record the caller wrote earlier in it', async () => {
        let error: unknown

        await ApplicationModel.transaction(async txn => {
          const pet = await Pet.txn(txn).create({ species: 'dog' })
          const collar = await Collar.txn(txn).create({ pet, hidden: true })

          try {
            await createOrUndestroyBy(Collar, txn, { id: collar.id }, { createWith: { pet } })
          } catch (err) {
            error = err
          }

          // the failed insert was rolled back to its savepoint, so the transaction is still usable
          expect(await Collar.txn(txn).removeAllDefaultScopes().count()).toEqual(1)
        })

        expect(error).toBeInstanceOf(CreateOrUndestroyByFailedToCreateAndUndestroy)
        expect((error as Error).message).toMatch(/likely hidden by the default scope "hideHiddenCollars"/)
        expect(await Collar.removeAllDefaultScopes().count()).toEqual(1)
      })
    })
  })

  context('when the insert fails with an error other than a unique violation', () => {
    it('rethrows it without looking a record up', async () => {
      const firstSpy = vi.spyOn(Query.prototype, 'first')

      await expect(
        Pet.createOrUndestroyBy({ uniqueColumn: 'x' }, { createWith: { species: 'not a species' as any } })
      ).rejects.toThrow(DataTypeColumnTypeMismatch)
      expect(firstSpy).not.toHaveBeenCalled()
      expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(0)
    })
  })

  context('when a create hook violates a unique constraint on another table', () => {
    let pet: Pet

    beforeEach(async () => {
      await User.create({ email: 'taken@x.com', password: 'howyadoin' })
      pet = await Pet.create({ name: 'Aster', species: 'dog' })
      vi.spyOn(Pet.prototype, 'markRecordCreated').mockImplementation(async function (
        txn: DreamTransaction<any> | null
      ) {
        await User.txn(txn).create({ email: 'taken@x.com', password: 'howyadoin' })
      } as any)
    })

    it('rethrows the hook’s error without updating a matching record', async () => {
      await expect(Pet.createOrUndestroyBy({ name: 'Aster' }, { with: { species: 'cat' } })).rejects.toThrow(
        /duplicate key value violates unique constraint/
      )
      expect((await Pet.findOrFail(pet.id)).species).toEqual('dog')
    })

    context('in a caller transaction', () => {
      it('rethrows the hook’s error without updating a matching record', async () => {
        await expect(
          ApplicationModel.transaction(
            async txn =>
              await Pet.txn(txn).createOrUndestroyBy({ name: 'Aster' }, { with: { species: 'cat' } })
          )
        ).rejects.toThrow(/duplicate key value violates unique constraint/)
        expect((await Pet.findOrFail(pet.id)).species).toEqual('dog')
      })
    })
  })

  context('in a caller transaction', () => {
    context('when the insert conflicts with a soft-deleted record', () => {
      let pet: Pet

      beforeEach(async () => {
        pet = await Pet.create({ name: 'Aster', species: 'dog', uniqueColumn: 'x' })
        await Collar.create({ pet, tagName: 'a' })
        await pet.destroy()
      })

      it('restores the record and its dependents, keeps earlier writes, and the transaction commits', async () => {
        const result = await ApplicationModel.transaction(async txn => {
          await Pet.txn(txn).create({ name: 'Earlier', species: 'cat' })
          return await Pet.txn(txn).createOrUndestroyBy(
            { uniqueColumn: 'x' },
            { with: { name: 'Bo' }, createWith: { species: 'cat' } }
          )
        })

        expect(result.id).toEqual(pet.id)
        const reloaded = await Pet.findOrFail(pet.id)
        expect(reloaded.name).toEqual('Bo')
        expect(reloaded.species).toEqual('dog')
        expect(await Collar.count()).toEqual(1)
        expect(await Pet.where({ name: 'Earlier' }).count()).toEqual(1)
      })

      it('does not restore dependents when cascade: false is passed', async () => {
        await ApplicationModel.transaction(
          async txn => await Pet.txn(txn).createOrUndestroyBy({ uniqueColumn: 'x' }, { cascade: false })
        )

        expect(await Pet.all()).toMatchDreamModels([pet])
        expect(await Collar.count()).toEqual(0)
      })

      context('when the transaction throws after the call', () => {
        it('leaves the match deleted, `with` unapplied and its dependents deleted', async () => {
          await expect(
            ApplicationModel.transaction(async txn => {
              await Pet.txn(txn).createOrUndestroyBy({ uniqueColumn: 'x' }, { with: { name: 'Bo' } })
              throw new Error('raised by the callback')
            })
          ).rejects.toThrow('raised by the callback')

          const deletedPet = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
          expect(deletedPet.deletedAt).not.toBeNull()
          expect(deletedPet.name).toEqual('Aster')
          expect(await Collar.count()).toEqual(0)
          expect(await Collar.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
        })
      })
    })

    context('when the insert conflicts with a live record', () => {
      let pet: Pet

      beforeEach(async () => {
        pet = await Pet.create({ name: 'Aster', species: 'dog', uniqueColumn: 'x' })
      })

      it('saves `with` onto it without applying `createWith`, and the transaction commits', async () => {
        const result = await ApplicationModel.transaction(
          async txn =>
            await Pet.txn(txn).createOrUndestroyBy(
              { uniqueColumn: 'x' },
              { with: { name: 'Bo' }, createWith: { species: 'cat' } }
            )
        )

        expect(result.id).toEqual(pet.id)
        const reloaded = await Pet.findOrFail(pet.id)
        expect(reloaded.name).toEqual('Bo')
        expect(reloaded.species).toEqual('dog')
        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })

      context('when the transaction throws after the call', () => {
        it('leaves `with` unapplied', async () => {
          await expect(
            ApplicationModel.transaction(async txn => {
              await Pet.txn(txn).createOrUndestroyBy({ uniqueColumn: 'x' }, { with: { name: 'Bo' } })
              throw new Error('raised by the callback')
            })
          ).rejects.toThrow('raised by the callback')

          expect((await Pet.findOrFail(pet.id)).name).toEqual('Aster')
        })
      })
    })

    context('when no record conflicts with the insert', () => {
      it('creates the record when the transaction commits', async () => {
        const result = await ApplicationModel.transaction(
          async txn => await Pet.txn(txn).createOrUndestroyBy({ uniqueColumn: 'y' }, { with: { name: 'Bo' } })
        )

        const reloaded = await Pet.findOrFail(result.id)
        expect(reloaded.uniqueColumn).toEqual('y')
        expect(reloaded.name).toEqual('Bo')
      })

      it('creates no record when the transaction throws after the call', async () => {
        await expect(
          ApplicationModel.transaction(async txn => {
            await Pet.txn(txn).createOrUndestroyBy({ uniqueColumn: 'y' })
            throw new Error('raised by the callback')
          })
        ).rejects.toThrow('raised by the callback')

        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(0)
      })
    })

    context('when called twice for the same attributes', () => {
      it('returns the record the first call created the second time', async () => {
        const [first, second] = await ApplicationModel.transaction(async txn => {
          const first = await Pet.txn(txn).createOrUndestroyBy({ uniqueColumn: 'x' }, { with: { name: 'A' } })
          const second = await Pet.txn(txn).createOrUndestroyBy(
            { uniqueColumn: 'x' },
            { with: { name: 'B' } }
          )
          return [first, second] as const
        })

        expect(second.id).toEqual(first.id)
        expect((await Pet.findOrFail(first.id)).name).toEqual('B')
        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })
    })

    context('when the insert fails with an error other than a unique violation', () => {
      it('rethrows it, leaving the transaction usable', async () => {
        let error: unknown

        await ApplicationModel.transaction(async txn => {
          try {
            await Pet.txn(txn).createOrUndestroyBy(
              { uniqueColumn: 'x' },
              { createWith: { species: 'not a species' as any } }
            )
          } catch (err) {
            error = err
          }
          await Pet.txn(txn).create({ name: 'After', species: 'cat' })
        })

        expect(error).toBeInstanceOf(DataTypeColumnTypeMismatch)
        expect(await Pet.pluck('name')).toEqual(['After'])
      })
    })

    context('when the transaction is null', () => {
      it('runs in a transaction of its own', async () => {
        const result = await Pet.txn(null).createOrUndestroyBy({ uniqueColumn: 'y' })
        expect(await Pet.findOrFail(result.id)).toMatchDreamModel(result)
      })
    })
  })

  context('when the uniqueness constraint is DEFERRABLE INITIALLY DEFERRED', () => {
    let _db: Kysely<any>
    let pet: Pet

    beforeEach(async () => {
      _db = db('default', 'primary')
      await DreamMigrationHelpers.addDeferrableUniqueConstraint(_db, 'pets_name_deferred_unique', {
        table: 'pets',
        columns: ['name'],
      })
      pet = await Pet.create({ name: 'Aster', species: 'dog' })
      await pet.destroy()
    })

    afterEach(async () => {
      await DreamMigrationHelpers.dropConstraint(_db, 'pets_name_deferred_unique', { table: 'pets' })
    })

    it('does not detect the conflict and raises the unique-violation error', async () => {
      await expect(Pet.createOrUndestroyBy({ name: 'Aster' })).rejects.toThrow(
        /duplicate key value violates unique constraint "pets_name_deferred_unique"/
      )

      const reloaded = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
      expect(reloaded.deletedAt).not.toBeNull()
      expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
    })

    context('in a caller transaction', () => {
      it('returns a new record and the unique-violation error is raised at COMMIT', async () => {
        let result: Pet | undefined

        await expect(
          ApplicationModel.transaction(async txn => {
            result = await Pet.txn(txn).createOrUndestroyBy({ name: 'Aster' })
          })
        ).rejects.toThrow(/duplicate key value violates unique constraint "pets_name_deferred_unique"/)

        expect(result!.id).not.toEqual(pet.id)
        const reloaded = await Pet.removeDefaultScope('dream:SoftDelete').findOrFail(pet.id)
        expect(reloaded.deletedAt).not.toBeNull()
        expect(await Pet.removeDefaultScope('dream:SoftDelete').count()).toEqual(1)
      })
    })
  })

  context('on a model that is not a SoftDelete model', () => {
    it('raises CannotCallUndestroyOnANonSoftDeleteModel naming the method, before any query', async () => {
      const firstSpy = vi.spyOn(Query.prototype, 'first')
      const transactionSpy = vi.spyOn(User, 'transaction')
      const saveSpy = vi.spyOn(Dream.prototype, 'save')

      const call = User.createOrUndestroyBy(
        { email: 'fred@frewd' },
        { createWith: { password: 'howyadoin' } }
      )
      await expect(call).rejects.toThrow(CannotCallUndestroyOnANonSoftDeleteModel)
      await expect(call).rejects.toThrow('Cannot call "createOrUndestroyBy" on a non-SoftDelete model')

      expect(firstSpy).not.toHaveBeenCalled()
      expect(transactionSpy).not.toHaveBeenCalled()
      expect(saveSpy).not.toHaveBeenCalled()
      expect(await User.count()).toEqual(0)
    })

    context('in a transaction', () => {
      it('raises CannotCallUndestroyOnANonSoftDeleteModel naming the method, before any query', async () => {
        const firstSpy = vi.spyOn(Query.prototype, 'first')
        const saveSpy = vi.spyOn(Dream.prototype, 'save')
        let error: unknown

        await ApplicationModel.transaction(async txn => {
          try {
            await User.txn(txn).createOrUndestroyBy(
              { email: 'fred@frewd' },
              { createWith: { password: 'howyadoin' } }
            )
          } catch (err) {
            error = err
          }
        })

        expect(error).toBeInstanceOf(CannotCallUndestroyOnANonSoftDeleteModel)
        expect((error as Error).message).toContain(
          'Cannot call "createOrUndestroyBy" on a non-SoftDelete model'
        )
        expect(firstSpy).not.toHaveBeenCalled()
        expect(saveSpy).not.toHaveBeenCalled()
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
      .createOrUndestroyBy({ invalidArg: 123 })
  })

  it('ensures invalid options error', async () => {
    await Pet.createOrUndestroyBy(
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
          .createOrUndestroyBy({ invalidArg: 123 })
      })
    })

    it('ensures invalid options error', async () => {
      await ApplicationModel.transaction(async txn => {
        await Pet.txn(txn).createOrUndestroyBy(
          { uniqueColumn: 'x' },
          // @ts-expect-error intentionally passing invalid option to test that type protection is working
          { invalidOption: true }
        )
      })
    })
  })
})
