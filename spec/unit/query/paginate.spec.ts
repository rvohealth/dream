import DreamApp from '../../../src/dream-app/index.js'
import Query from '../../../src/dream/Query.js'
import CannotPaginateWithLeftJoinPreload from '../../../src/errors/pagination/CannotPaginateWithLeftJoinPreload.js'
import CannotPaginateWithLimit from '../../../src/errors/pagination/CannotPaginateWithLimit.js'
import CannotPaginateWithOffset from '../../../src/errors/pagination/CannotPaginateWithOffset.js'
import ops from '../../../src/ops/index.js'
import User from '../../../test-app/app/models/User.js'

describe('Query#paginate', () => {
  let user1: User
  let user2: User
  let user3: User
  let user4: User

  beforeEach(async () => {
    user2 = await User.create({
      email: 'b@bbbb',
      password: 'howyadoin',
    })
    user3 = await User.create({
      email: 'c@cccc',
      password: 'howyadoin',
    })
    user4 = await User.create({
      email: 'd@dddd',
      password: 'howyadoin',
    })
    user1 = await User.create({
      email: 'a@aaaa',
      password: 'howyadoin',
    })
  })

  context('without an explicit order', () => {
    it('reverse-orders by primary key', async () => {
      const results = await User.query().paginate({ pageSize: 2, page: 1 })

      expect(results).toEqual({
        recordCount: 4,
        pageCount: 2,
        currentPage: 1,
        results: [expect.toMatchDreamModel(user1), expect.toMatchDreamModel(user4)],
      })
    })
  })

  context('with an explicit order', () => {
    it('paginates the records by the explicit order', async () => {
      const results = await User.order({ email: 'asc' }).paginate({ pageSize: 2, page: 1 })

      expect(results).toEqual({
        recordCount: 4,
        pageCount: 2,
        currentPage: 1,
        results: [expect.toMatchDreamModel(user1), expect.toMatchDreamModel(user2)],
      })
    })
  })

  context('with distinct', () => {
    it('counts the records and pages the distinct query returns', async () => {
      const results = await User.distinct().paginate({ pageSize: 3, page: 1 })

      expect(results).toEqual({
        recordCount: 4,
        pageCount: 2,
        currentPage: 1,
        results: [
          expect.toMatchDreamModel(user1),
          expect.toMatchDreamModel(user4),
          expect.toMatchDreamModel(user3),
        ],
      })
    })
  })

  context('with a similarity condition', () => {
    it('pages best match first, returning every match exactly once across pages', async () => {
      // for "chalupa", "chalupa chalupa" ranks highest and "chalupazz" lowest;
      // matches of equal rank follow in descending primary key order
      const weakMatch1 = await User.create({ email: 'e@eeee', password: 'howyadoin', name: 'chalupazz' })
      const strongMatch1 = await User.create({
        email: 'f@ffff',
        password: 'howyadoin',
        name: 'chalupa chalupa',
      })
      const match = await User.create({ email: 'g@gggg', password: 'howyadoin', name: 'chalupa' })
      const weakMatch2 = await User.create({ email: 'h@hhhh', password: 'howyadoin', name: 'chalupazz' })
      const strongMatch2 = await User.create({
        email: 'i@iiii',
        password: 'howyadoin',
        name: 'chalupa chalupa',
      })

      const query = User.where({ name: ops.similarity('chalupa') })
      const page1 = await query.paginate({ pageSize: 2, page: 1 })
      const page2 = await query.paginate({ pageSize: 2, page: 2 })
      const page3 = await query.paginate({ pageSize: 2, page: 3 })

      expect(page1.recordCount).toEqual(5)
      expect(page1.pageCount).toEqual(3)
      expect([...page1.results, ...page2.results, ...page3.results].map(r => r.id)).toEqual([
        strongMatch2.id,
        strongMatch1.id,
        match.id,
        weakMatch2.id,
        weakMatch1.id,
      ])
    })
  })

  context('page', () => {
    context('page 2', () => {
      it('delivers page 2 results', async () => {
        const results = await User.order('email').paginate({ pageSize: 2, page: 2 })
        expect(results).toEqual({
          recordCount: 4,
          pageCount: 2,
          currentPage: 2,
          results: [expect.toMatchDreamModel(user3), expect.toMatchDreamModel(user4)],
        })
      })
    })

    context('page 0', () => {
      it('delivers page 1 results', async () => {
        const results = await User.order('email').paginate({ pageSize: 2, page: 0 })
        expect(results).toEqual({
          recordCount: 4,
          pageCount: 2,
          currentPage: 1,
          results: [expect.toMatchDreamModel(user1), expect.toMatchDreamModel(user2)],
        })
      })
    })

    context('page null', () => {
      it('delivers page 1 results', async () => {
        const results = await User.order('email').paginate({ pageSize: 2, page: null })
        expect(results).toEqual({
          recordCount: 4,
          pageCount: 2,
          currentPage: 1,
          results: [expect.toMatchDreamModel(user1), expect.toMatchDreamModel(user2)],
        })
      })
    })

    context('page undefined', () => {
      it('delivers page 1 results', async () => {
        const results = await User.order('email').paginate({ pageSize: 2, page: undefined })
        expect(results).toEqual({
          recordCount: 4,
          pageCount: 2,
          currentPage: 1,
          results: [expect.toMatchDreamModel(user1), expect.toMatchDreamModel(user2)],
        })
      })
    })
  })

  context('when a limit is applied to the query', () => {
    it('throws an exception', async () => {
      await expect(async () => {
        await User.limit(100).paginate({ pageSize: 2, page: 1 } as any)
      }).rejects.toThrow(CannotPaginateWithLimit)
    })
  })

  context('when an offset is applied to the query', () => {
    it('throws an exception', async () => {
      await expect(async () => {
        await User.offset(100).paginate({ pageSize: 2, page: 1 } as any)
      }).rejects.toThrow(CannotPaginateWithOffset)
    })
  })

  context('when a leftJoinPreload is applied to the query', () => {
    it('throws an exception', async () => {
      await expect(async () => {
        await User.leftJoinPreload('pets').paginate({ pageSize: 2, page: 1 } as any)
      }).rejects.toThrow(CannotPaginateWithLeftJoinPreload)
    })
  })

  context('pageSize', () => {
    it('delivers result count based on pageSize', async () => {
      const results = await User.order('email').paginate({ pageSize: 4, page: 1 })
      expect(results).toEqual({
        recordCount: 4,
        pageCount: 1,
        currentPage: 1,
        results: [
          expect.toMatchDreamModel(user1),
          expect.toMatchDreamModel(user2),
          expect.toMatchDreamModel(user3),
          expect.toMatchDreamModel(user4),
        ],
      })
    })

    context('when pageSize unevenly divides records', () => {
      it('returns remaining records in final page', async () => {
        const page1Results = await User.order('email').paginate({ pageSize: 3, page: 1 })
        expect(page1Results).toEqual({
          recordCount: 4,
          pageCount: 2,
          currentPage: 1,
          results: [
            expect.toMatchDreamModel(user1),
            expect.toMatchDreamModel(user2),
            expect.toMatchDreamModel(user3),
          ],
        })

        const page2Results = await User.order('email').paginate({ pageSize: 3, page: 2 })
        expect(page2Results).toEqual({
          recordCount: 4,
          pageCount: 2,
          currentPage: 2,
          results: [expect.toMatchDreamModel(user4)],
        })
      })
    })

    context('when pageSize is not specified', () => {
      beforeEach(async () => {
        await Promise.all(
          [...Array(25).keys()].map((_, i) =>
            User.create({ email: `anotheremail${i}@a`, password: 'howyadoin' })
          )
        )
      })

      it('defaults to the default page size', async () => {
        const page1Results = await User.order('email').paginate({ page: 1 })
        expect(page1Results.recordCount).toEqual(29)
        expect(page1Results.currentPage).toEqual(1)
        expect(page1Results.pageCount).toEqual(2)
        expect(page1Results.results.length).toEqual(25)
      })

      context('when the user overrides the default page size', () => {
        let originalPageSize: number
        beforeEach(() => {
          const dreamApp = DreamApp.getOrFail()
          originalPageSize = dreamApp.paginationPageSize
          dreamApp.set('paginationPageSize', 5)
        })

        afterEach(() => {
          const dreamApp = DreamApp.getOrFail()
          dreamApp.set('paginationPageSize', originalPageSize)
        })

        it('factors in the custom default', async () => {
          const page1Results = await User.order('email').paginate({ page: 1 })
          expect(page1Results.recordCount).toEqual(29)
          expect(page1Results.currentPage).toEqual(1)
          expect(page1Results.pageCount).toEqual(6)
          expect(page1Results.results.length).toEqual(5)
        })
      })
    })
  })
})

// type tests intentionally skipped, since they will fail on build instead.
context.skip('type tests', () => {
  it('rejects paginate on a Query carrying a limit, offset or leftJoinPreload', async () => {
    // @ts-expect-error paginate is incompatible with limit
    await User.query().limit(1).paginate({ pageSize: 2, page: 1 })
    // @ts-expect-error paginate is incompatible with offset
    await User.query().offset(1).paginate({ pageSize: 2, page: 1 })
    // @ts-expect-error paginate is incompatible with leftJoinPreload
    await User.query().leftJoinPreload('posts').paginate({ pageSize: 2, page: 1 })
    // without any of them, paginate accepts its options
    await User.query().paginate({ pageSize: 2, page: 1 })
  })

  context('on a Query<User, any>', () => {
    it('accepts paginate after every method it is compatible with', async () => {
      const query: Query<User, any> = User.query()

      await query.preload('posts').paginate({ page: 1 })
      await query.preloadFor('default').paginate({ page: 1 })
      await query.innerJoin('posts').paginate({ page: 1 })
      await query.leftJoin('posts').paginate({ page: 1 })
    })

    it('rejects paginate after limit, offset or leftJoinPreload', async () => {
      const query: Query<User, any> = User.query()

      // @ts-expect-error paginate is incompatible with limit
      await query.limit(1).paginate({ page: 1 })
      // @ts-expect-error paginate is incompatible with offset
      await query.offset(1).paginate({ page: 1 })
      // @ts-expect-error paginate is incompatible with leftJoinPreload
      await query.leftJoinPreload('posts').paginate({ page: 1 })
    })
  })
})
