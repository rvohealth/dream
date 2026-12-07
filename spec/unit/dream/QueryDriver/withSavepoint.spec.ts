import { sql } from 'kysely'
import heldSortableScopeLockKeys from '../../../../src/decorators/field/sortable/helpers/heldSortableScopeLockKeys.js'
import {
  cacheSortableRowsReadUnderLock,
  takeCachedSortableRow,
} from '../../../../src/decorators/field/sortable/helpers/sortableRowCache.js'
import DreamTransaction from '../../../../src/dream/DreamTransaction.js'
import QueryDriverBase from '../../../../src/dream/QueryDriver/Base.js'
import PostgresQueryDriver from '../../../../src/dream/QueryDriver/Postgres.js'
import MysqlQueryDriver from '../../../../test-app/app/conf/mysql/MysqlQueryDriver.js'
import ApplicationModel from '../../../../test-app/app/models/ApplicationModel.js'
import Composition from '../../../../test-app/app/models/Composition.js'
import MysqlApplicationModel from '../../../../test-app/app/models/MysqlApplicationModel.js'
import MysqlUser from '../../../../test-app/app/models/MysqlUser.js'
import Pet from '../../../../test-app/app/models/Pet.js'
import User from '../../../../test-app/app/models/User.js'

async function caughtError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

describe('QueryDriver withSavepoint', () => {
  it('throws from the base driver, naming the method to implement', async () => {
    await expect(
      QueryDriverBase.withSavepoint(null as unknown as DreamTransaction<any>, () => Promise.resolve())
    ).rejects.toThrow('override withSavepoint in child class')
  })

  context('on Postgres', () => {
    it('recovers from a unique-violating insert inside the savepoint, and the transaction commits', async () => {
      await User.create({ email: 'taken@email', password: 'howyadoin' })
      let violation: unknown

      await ApplicationModel.transaction(async txn => {
        await User.txn(txn).create({ email: 'before@email', password: 'howyadoin' })

        violation = await caughtError(
          PostgresQueryDriver.withSavepoint(txn, async savepointTxn => {
            await User.txn(savepointTxn).create({ email: 'taken@email', password: 'howyadoin' })
          })
        )

        await User.txn(txn).create({ email: 'after@email', password: 'howyadoin' })
      })

      expect(PostgresQueryDriver.isUniqueConstraintViolation(violation)).toBe(true)
      expect((await User.order('email').pluck('email')).sort()).toEqual([
        'after@email',
        'before@email',
        'taken@email',
      ])
    })

    it('drops the commit hooks queued inside a savepoint that is rolled back to, and undoes its writes', async () => {
      const user = await User.create({ email: 'taken@email', password: 'howyadoin' })
      const commitHookSpy = vi.spyOn(Composition.prototype, 'conditionallyChangeContentOnCreateCommit')
      let transaction = null as DreamTransaction<any> | null

      await ApplicationModel.transaction(async txn => {
        transaction = txn

        await expect(
          PostgresQueryDriver.withSavepoint(txn, async savepointTxn => {
            await Composition.txn(savepointTxn).create({ user })
            await User.txn(savepointTxn).create({ email: 'taken@email', password: 'howyadoin' })
          })
        ).rejects.toThrow()
      })

      expect(transaction!.isCommitted).toBe(true)
      expect(await Composition.count()).toEqual(0)
      expect(commitHookSpy).not.toHaveBeenCalled()
    })

    it('on success, keeps the writes made inside the savepoint and runs their commit hooks after COMMIT', async () => {
      const user = await User.create({ email: 'fred@fred', password: 'howyadoin' })
      const commitHookSpy = vi.spyOn(Composition.prototype, 'conditionallyChangeContentOnCreateCommit')

      const result = await ApplicationModel.transaction(async txn => {
        const composition = await PostgresQueryDriver.withSavepoint(txn, async savepointTxn => {
          return await Composition.txn(savepointTxn).create({ user })
        })

        expect(commitHookSpy).not.toHaveBeenCalled()
        return composition
      })

      expect(commitHookSpy).toHaveBeenCalledTimes(1)
      expect(await Composition.pluck('id')).toEqual([result.id])
    })

    it('rethrows a non-unique failure inside the savepoint and leaves the transaction usable', async () => {
      await ApplicationModel.transaction(async txn => {
        await expect(
          PostgresQueryDriver.withSavepoint(txn, async savepointTxn => {
            await sql`select 1 / 0`.execute(savepointTxn.kyselyTransaction)
          })
        ).rejects.toThrow(/division by zero/)

        await User.txn(txn).create({ email: 'after@email', password: 'howyadoin' })
      })

      expect(await User.pluck('email')).toEqual(['after@email'])
    })

    it('gives nested savepoints distinct names, so a rolled-back inner savepoint leaves the outer one intact', async () => {
      await User.create({ email: 'taken@email', password: 'howyadoin' })
      const commitHookSpy = vi.spyOn(Composition.prototype, 'conditionallyChangeContentOnCreateCommit')

      await ApplicationModel.transaction(async txn => {
        await PostgresQueryDriver.withSavepoint(txn, async outerTxn => {
          const outerUser = await User.txn(outerTxn).create({ email: 'outer@email', password: 'howyadoin' })
          await Composition.txn(outerTxn).create({ user: outerUser })

          await expect(
            PostgresQueryDriver.withSavepoint(outerTxn, async innerTxn => {
              await Composition.txn(innerTxn).create({ user: outerUser })
              await User.txn(innerTxn).create({ email: 'taken@email', password: 'howyadoin' })
            })
          ).rejects.toThrow()

          // a second savepoint on the outer transaction after the first was
          // rolled back to: its name must not collide with the outer one's
          await PostgresQueryDriver.withSavepoint(outerTxn, async innerTxn => {
            await User.txn(innerTxn).create({ email: 'inner@email', password: 'howyadoin' })
          })
        })

        // still inside a healthy transaction: rolling back to the inner
        // savepoint did not discard the outer one
        await User.txn(txn).create({ email: 'after@email', password: 'howyadoin' })
      })

      expect((await User.pluck('email')).sort()).toEqual([
        'after@email',
        'inner@email',
        'outer@email',
        'taken@email',
      ])
      expect(await Composition.count()).toEqual(1)
      expect(commitHookSpy).toHaveBeenCalledTimes(1)
    })

    it('rolling back an outer savepoint undoes a released inner one and drops its commit hooks', async () => {
      const user = await User.create({ email: 'fred@fred', password: 'howyadoin' })
      const commitHookSpy = vi.spyOn(Composition.prototype, 'conditionallyChangeContentOnCreateCommit')

      await ApplicationModel.transaction(async txn => {
        await expect(
          PostgresQueryDriver.withSavepoint(txn, async outerTxn => {
            await PostgresQueryDriver.withSavepoint(outerTxn, async innerTxn => {
              await Composition.txn(innerTxn).create({ user })
            })
            throw new Error('raised after the inner savepoint was released')
          })
        ).rejects.toThrow('raised after the inner savepoint was released')
      })

      expect(await Composition.count()).toEqual(0)
      expect(commitHookSpy).not.toHaveBeenCalled()
    })
    context('sortable bookkeeping on the parent transaction', () => {
      it('discards the sortable rows the parent cached once a released savepoint has moved positions', async () => {
        const existingPet = await Pet.create({ species: 'dog', name: 'Aster' })

        await ApplicationModel.transaction(async txn => {
          cacheSortableRowsReadUnderLock(txn, 'pets', 'id', [
            { id: existingPet.id, positionWithinSpecies: 1, species: 'dog' },
          ])

          await PostgresQueryDriver.withSavepoint(txn, async savepointTxn => {
            await Pet.txn(savepointTxn).create({ species: 'dog', name: 'Birch', positionWithinSpecies: 1 })
          })

          // the insert at position 1 shifted the existing pet to position 2,
          // so the row the parent cached at position 1 must not be handed out
          expect(takeCachedSortableRow(txn, 'pets', existingPet.id)).toBeUndefined()
        })

        await existingPet.reload()
        expect(existingPet.positionWithinSpecies).toEqual(2)
      })

      it('adds the sortable scope locks taken inside a released savepoint to the parent ledger', async () => {
        await ApplicationModel.transaction(async txn => {
          let savepointKeys: bigint[] = []

          await PostgresQueryDriver.withSavepoint(txn, async savepointTxn => {
            await Pet.txn(savepointTxn).create({ species: 'dog', name: 'Birch' })
            savepointKeys = [...heldSortableScopeLockKeys(savepointTxn)]
          })

          expect(savepointKeys.length).toBeGreaterThan(0)
          expect([...heldSortableScopeLockKeys(txn)]).toEqual(expect.arrayContaining(savepointKeys))
        })
      })

      it('leaves the parent ledger without the scope locks of a savepoint that is rolled back to', async () => {
        await ApplicationModel.transaction(async txn => {
          await expect(
            PostgresQueryDriver.withSavepoint(txn, async savepointTxn => {
              await Pet.txn(savepointTxn).create({ species: 'dog', name: 'Birch' })
              throw new Error('raised inside the savepoint')
            })
          ).rejects.toThrow('raised inside the savepoint')

          expect(heldSortableScopeLockKeys(txn).size).toEqual(0)
        })
      })
    })
  })

  context('on MySQL', () => {
    it('rolls back the writes inside a failed savepoint and keeps the rest of the transaction', async () => {
      let transaction = null as DreamTransaction<any> | null
      let kept = null as MysqlUser | null
      let undone = null as MysqlUser | null
      let released = null as MysqlUser | null

      await MysqlApplicationModel.transaction(async txn => {
        transaction = txn
        kept = await MysqlUser.txn(txn).create({ email: 'kept@mysql', name: 'kept' })

        await expect(
          MysqlQueryDriver.withSavepoint(txn, async savepointTxn => {
            undone = await MysqlUser.txn(savepointTxn).create({ email: 'undone@mysql', name: 'undone' })
            throw new Error('raised inside the savepoint')
          })
        ).rejects.toThrow('raised inside the savepoint')

        released = await MysqlQueryDriver.withSavepoint(txn, async savepointTxn => {
          return await MysqlUser.txn(savepointTxn).create({ email: 'released@mysql', name: 'released' })
        })
      })

      // MySQL tables are not truncated between specs, so look the rows up by id
      expect(transaction!.isCommitted).toBe(true)
      expect(await MysqlUser.where({ id: kept!.id }).count()).toEqual(1)
      expect(await MysqlUser.where({ id: undone!.id }).count()).toEqual(0)
      expect(await MysqlUser.where({ id: released!.id }).count()).toEqual(1)
    })
  })
})
