import Query from '../../../src/dream/Query.js'
import CannotPaginateWithLeftJoinPreload from '../../../src/errors/pagination/CannotPaginateWithLeftJoinPreload.js'
import CannotPaginateWithLimit from '../../../src/errors/pagination/CannotPaginateWithLimit.js'
import CannotPaginateWithOffset from '../../../src/errors/pagination/CannotPaginateWithOffset.js'
import ops from '../../../src/ops/index.js'
import { CursorPaginatedDreamQueryResult } from '../../../src/types/query.js'
import { DateTime } from '../../../src/utils/datetime/DateTime.js'
import Collar from '../../../test-app/app/models/Collar.js'
import Composition from '../../../test-app/app/models/Composition.js'
import CompositionAsset from '../../../test-app/app/models/CompositionAsset.js'
import Pet from '../../../test-app/app/models/Pet.js'
import Post from '../../../test-app/app/models/Post.js'
import User from '../../../test-app/app/models/User.js'

describe('Query#scrollPaginate', () => {
  let snoopy: Pet
  let woodstock: Pet
  let aster: Pet

  beforeEach(async () => {
    snoopy = await Pet.create({ name: 'Snoopy' })
    woodstock = await Pet.create({ name: 'Woodstock' })
    aster = await Pet.create({ name: 'Aster' })
  })

  it('returns a single page of results, ordered by primary key', async () => {
    const results = await Pet.query().scrollPaginate({ pageSize: 2, cursor: undefined })
    expect(results).toEqual({
      cursor: woodstock.id,
      results: [expect.toMatchDreamModel(snoopy), expect.toMatchDreamModel(woodstock)],
    })
  })

  context('soft-deleted records', () => {
    it('are omitted from the results', async () => {
      await woodstock.destroy()
      const results = await Pet.query().scrollPaginate({ pageSize: 2, cursor: undefined })
      expect(results).toEqual({
        cursor: aster.id,
        results: [expect.toMatchDreamModel(snoopy), expect.toMatchDreamModel(aster)],
      })
    })
  })

  context('passed cursor that is the primary key of a record', () => {
    it('includes records higher in the sort order than that record', async () => {
      const results = await Pet.query().scrollPaginate({ pageSize: 2, cursor: snoopy.id })
      expect(results).toEqual({
        cursor: aster.id,
        results: [expect.toMatchDreamModel(woodstock), expect.toMatchDreamModel(aster)],
      })
    })

    context('when the record corresponding to the cursor has been soft-deleted', () => {
      it('includes records higher in the sort order than that record', async () => {
        await snoopy.destroy()
        const results = await Pet.query().scrollPaginate({ pageSize: 2, cursor: snoopy.id })
        expect(results).toEqual({
          cursor: aster.id,
          results: [expect.toMatchDreamModel(woodstock), expect.toMatchDreamModel(aster)],
        })
      })
    })
  })

  context('when the results are fewer than a page size', () => {
    it('cursor is null', async () => {
      const results = await Pet.query().scrollPaginate({ pageSize: 2, cursor: woodstock.id })
      expect(results).toEqual({
        cursor: null,
        results: [expect.toMatchDreamModel(aster)],
      })
    })
  })

  context('a query ordered—ascending—by a non-primary key field', () => {
    it('cursor and results respect the order', async () => {
      const results = await Pet.query().order('name').scrollPaginate({ pageSize: 2, cursor: undefined })
      expect(results).toEqual({
        cursor: snoopy.id,
        results: [expect.toMatchDreamModel(aster), expect.toMatchDreamModel(snoopy)],
      })
    })

    context('passed cursor that is the primary key of a record', () => {
      it('includes records higher in the sort order than that record', async () => {
        const results = await Pet.query().order('name').scrollPaginate({ pageSize: 2, cursor: snoopy.id })
        expect(results).toEqual({
          cursor: null,
          results: [expect.toMatchDreamModel(woodstock)],
        })
      })

      context('when the record corresponding to the cursor has been soft-deleted', () => {
        it('includes records higher in the sort order than that record', async () => {
          await snoopy.destroy()
          const results = await Pet.query().order('name').scrollPaginate({ pageSize: 2, cursor: snoopy.id })
          expect(results).toEqual({
            cursor: null,
            results: [expect.toMatchDreamModel(woodstock)],
          })
        })
      })

      context('when the record corresponding to the cursor has been deleted', () => {
        it('treats it as if the cursor were undefined', async () => {
          await snoopy.reallyDestroy()
          const results = await Pet.query().order('name').scrollPaginate({ pageSize: 2, cursor: snoopy.id })
          expect(results).toEqual({
            cursor: woodstock.id,
            results: [expect.toMatchDreamModel(aster), expect.toMatchDreamModel(woodstock)],
          })
        })
      })
    })

    context('when the field is not unique', () => {
      it('includes the primary key as a fallback sort so that no records are missed and no records are repeated', async () => {
        const snoopy2 = await Pet.create({ name: 'Snoopy' })

        const results = await Pet.query()
          .order({ name: 'asc' })
          .scrollPaginate({ pageSize: 2, cursor: undefined })
        expect(results).toEqual({
          cursor: snoopy.id,
          results: [expect.toMatchDreamModel(aster), expect.toMatchDreamModel(snoopy)],
        })

        const results2 = await Pet.query()
          .order({ name: 'asc' })
          .scrollPaginate({ pageSize: 2, cursor: snoopy.id })
        expect(results2).toEqual({
          cursor: woodstock.id,
          results: [expect.toMatchDreamModel(snoopy2), expect.toMatchDreamModel(woodstock)],
        })
      })
    })

    context('when the field is the primary key of a joined association', () => {
      it('includes the primary key of the model being paginated as a fallback sort so that no records are missed and no records are repeated', async () => {
        const snoopy2 = await Pet.create({ name: 'Snoopy' })

        const user = await User.create({ email: 'a@b.com', password: 's3cr3t' })
        await aster.update({ user })
        await snoopy.update({ user })
        await snoopy2.update({ user })
        await woodstock.update({ user })

        const results = await Pet.query()
          .leftJoin('user')
          .order({ 'pets.name': 'asc', 'user.id': 'asc' })
          .scrollPaginate({ pageSize: 2, cursor: undefined })
        expect(results).toEqual({
          cursor: snoopy.id,
          results: [expect.toMatchDreamModel(aster), expect.toMatchDreamModel(snoopy)],
        })

        const results2 = await Pet.query()
          .leftJoin('user')
          .order({ 'pets.name': 'asc', 'user.id': 'asc' })
          .scrollPaginate({ pageSize: 2, cursor: snoopy.id })
        expect(results2).toEqual({
          cursor: woodstock.id,
          results: [expect.toMatchDreamModel(snoopy2), expect.toMatchDreamModel(woodstock)],
        })
      })
    })
  })

  context('a query ordered—descending—by a non-primary key field', () => {
    it('cursor and results respect the order', async () => {
      const results = await Pet.query()
        .order({ name: 'desc' })
        .scrollPaginate({ pageSize: 2, cursor: undefined })
      expect(results).toEqual({
        cursor: snoopy.id,
        results: [expect.toMatchDreamModel(woodstock), expect.toMatchDreamModel(snoopy)],
      })
    })

    context('passed cursor that is the primary key of a record', () => {
      it('includes records higher in the sort order than that record', async () => {
        const results = await Pet.query()
          .order({ name: 'desc' })
          .scrollPaginate({ pageSize: 2, cursor: snoopy.id })
        expect(results).toEqual({
          cursor: null,
          results: [expect.toMatchDreamModel(aster)],
        })
      })
    })

    context('when the field is not unique', () => {
      it('includes the primary key as a fallback sort so that no records are missed and no records are repeated', async () => {
        const snoopy2 = await Pet.create({ name: 'Snoopy' })

        const results = await Pet.query()
          .order({ name: 'desc' })
          .scrollPaginate({ pageSize: 2, cursor: undefined })
        expect(results).toEqual({
          cursor: snoopy.id,
          results: [expect.toMatchDreamModel(woodstock), expect.toMatchDreamModel(snoopy)],
        })

        const results2 = await Pet.query()
          .order({ name: 'desc' })
          .scrollPaginate({ pageSize: 2, cursor: snoopy.id })
        expect(results2).toEqual({
          cursor: aster.id,
          results: [expect.toMatchDreamModel(snoopy2), expect.toMatchDreamModel(aster)],
        })
      })
    })

    context('when the field holds NULL', () => {
      it('pages the NULL records last, reaching every record exactly once', async () => {
        const unnamed1 = await Pet.create({ name: null })
        const unnamed2 = await Pet.create({ name: null })

        const page1 = await Pet.query()
          .order({ name: 'desc' })
          .scrollPaginate({ pageSize: 2, cursor: undefined })
        expect(page1).toEqual({
          cursor: snoopy.id,
          results: [expect.toMatchDreamModel(woodstock), expect.toMatchDreamModel(snoopy)],
        })

        const page2 = await Pet.query()
          .order({ name: 'desc' })
          .scrollPaginate({ pageSize: 2, cursor: page1.cursor })
        expect(page2).toEqual({
          cursor: unnamed1.id,
          results: [expect.toMatchDreamModel(aster), expect.toMatchDreamModel(unnamed1)],
        })

        const page3 = await Pet.query()
          .order({ name: 'desc' })
          .scrollPaginate({ pageSize: 2, cursor: page2.cursor })
        expect(page3).toEqual({
          cursor: null,
          results: [expect.toMatchDreamModel(unnamed2)],
        })
      })
    })
  })

  context('paginating an association with an order defined on the association', () => {
    it('actually does order by column defined on the association', async () => {
      const user = await User.create({ email: 'fred@fred', password: 'howyadoin' })
      const composition1 = await Composition.create({ user, content: 'a' })
      const composition3 = await Composition.create({ user, content: 'a' })
      const composition4 = await Composition.create({ user, content: 'b' })
      const composition2 = await Composition.create({ user, content: 'b' })

      const { results } = await user
        .associationQuery('sortedCompositions')
        .scrollPaginate({ cursor: undefined })

      expect(results[0]).toMatchDreamModel(composition3)
      expect(results[1]).toMatchDreamModel(composition1)
      expect(results[2]).toMatchDreamModel(composition2)
      expect(results[3]).toMatchDreamModel(composition4)
    })

    it('follows that order onto later pages, reaching every record exactly once', async () => {
      const user = await User.create({ email: 'fred@fred', password: 'howyadoin' })
      const composition1 = await Composition.create({ user, content: 'a' })
      const composition3 = await Composition.create({ user, content: 'a' })
      const composition4 = await Composition.create({ user, content: 'b' })
      const composition2 = await Composition.create({ user, content: 'b' })

      const page1 = await user
        .associationQuery('sortedCompositions')
        .scrollPaginate({ pageSize: 2, cursor: undefined })
      expect(page1).toEqual({
        cursor: composition1.id,
        results: [expect.toMatchDreamModel(composition3), expect.toMatchDreamModel(composition1)],
      })

      const page2 = await user
        .associationQuery('sortedCompositions')
        .scrollPaginate({ pageSize: 2, cursor: page1.cursor })
      expect(page2).toEqual({
        cursor: composition4.id,
        results: [expect.toMatchDreamModel(composition2), expect.toMatchDreamModel(composition4)],
      })
    })

    context('when the ordered column holds NULL', () => {
      it('pages the NULL records first, then the rest, reaching every record exactly once', async () => {
        const user = await User.create({ email: 'fred@fred', password: 'howyadoin' })
        const composition1 = await Composition.create({ user })
        const composition2 = await Composition.create({ user })
        const composition3 = await Composition.create({ user })
        // creating a Composition fills in blank content, so clear it on the three created so far
        await Composition.where({ user }).update({ content: null })
        const composition4 = await Composition.create({ user, content: 'a' })
        const composition5 = await Composition.create({ user, content: 'b' })

        const page1 = await user
          .associationQuery('sortedCompositions')
          .scrollPaginate({ pageSize: 2, cursor: undefined })
        expect(page1).toEqual({
          cursor: composition2.id,
          results: [expect.toMatchDreamModel(composition3), expect.toMatchDreamModel(composition2)],
        })

        const page2 = await user
          .associationQuery('sortedCompositions')
          .scrollPaginate({ pageSize: 2, cursor: page1.cursor })
        expect(page2).toEqual({
          cursor: composition4.id,
          results: [expect.toMatchDreamModel(composition1), expect.toMatchDreamModel(composition4)],
        })

        const page3 = await user
          .associationQuery('sortedCompositions')
          .scrollPaginate({ pageSize: 2, cursor: page2.cursor })
        expect(page3).toEqual({
          cursor: null,
          results: [expect.toMatchDreamModel(composition5)],
        })
      })
    })
  })

  context('a query joining an ordered HasMany association that matches several records to one record', () => {
    it('returns the record once for each record it joins, in the association’s order, ending with a null cursor', async () => {
      const user1 = await User.create({ email: 'fred@fred', password: 'howyadoin' })
      const user2 = await User.create({ email: 'fred@fred2', password: 'howyadoin' })
      // orderedPosts orders by position, which numbers each user's posts from 1
      await Post.create({ user: user1 })
      await Post.create({ user: user1 })
      await Post.create({ user: user2 })
      await Post.create({ user: user2 })
      await Post.create({ user: user2 })

      const results: User[] = []
      let cursor: string | null | undefined = undefined
      for (let pageCount = 0; pageCount < 10 && cursor !== null; pageCount++) {
        const page: CursorPaginatedDreamQueryResult<User> = await User.innerJoin(
          'orderedPosts'
        ).scrollPaginate({ pageSize: 2, cursor })
        results.push(...page.results)
        cursor = page.cursor
      }

      expect(cursor).toBeNull()
      // positions 1, 1, 2, 2, 3, ties broken by ascending user primary key
      expect(results).toMatchDreamModels([user1, user2, user1, user2, user2])
    })
  })

  context('a query joining a HasMany association and ordered by a column of the joined records', () => {
    it('returns cursors that carry none of the joined records’ sort values, reaching every row once', async () => {
      const user = await User.create({ email: 'fred@fred', password: 'howyadoin' })
      await Post.create({ user, body: 'secret draft 1' })
      await Post.create({ user, body: 'secret draft 2' })

      const results: User[] = []
      const cursors: string[] = []
      let cursor: string | null | undefined = undefined
      for (let pageCount = 0; pageCount < 10 && cursor !== null; pageCount++) {
        const page: CursorPaginatedDreamQueryResult<User> = await User.innerJoin('posts')
          .order({ 'posts.body': 'asc' })
          .scrollPaginate({ pageSize: 1, cursor })
        results.push(...page.results)
        cursor = page.cursor
        if (cursor) cursors.push(cursor)
      }

      expect(cursor).toBeNull()
      expect(results).toMatchDreamModels([user, user])
      // the cursor is opaque but not encrypted, so whoever holds it can decode it
      const decodedCursors = cursors.map(cursor =>
        Buffer.from(cursor.slice(cursor.indexOf('.') + 1), 'base64url').toString('utf8')
      )
      expect(decodedCursors).toHaveLength(2)
      expect(decodedCursors.join()).not.toContain('secret draft')
    })
  })

  context('a query joining a HasMany association and ordered by a jsonb column', () => {
    it('reaches every row across pages, ending with a null cursor', async () => {
      const user = await User.create({ email: 'fred@fred', password: 'howyadoin' })
      const composition1 = await Composition.create({ user, metadata: { a: 1 } })
      const composition2 = await Composition.create({ user, metadata: { a: 2 } })
      await CompositionAsset.create({ composition: composition1 })
      await CompositionAsset.create({ composition: composition1 })
      await CompositionAsset.create({ composition: composition2 })

      const results: Composition[] = []
      let cursor: string | null | undefined = undefined
      for (let pageCount = 0; pageCount < 10 && cursor !== null; pageCount++) {
        const page: CursorPaginatedDreamQueryResult<Composition> = await Composition.innerJoin(
          'compositionAssets'
        )
          .order('metadata')
          .scrollPaginate({ pageSize: 1, cursor })
        results.push(...page.results)
        cursor = page.cursor
      }

      expect(cursor).toBeNull()
      expect(results).toMatchDreamModels([composition1, composition1, composition2])
    })
  })

  context('a query joining a HasMany association that also calls distinct', () => {
    it('returns each record once across pages, ending with a null cursor', async () => {
      const user1 = await User.create({ email: 'fred@fred', password: 'howyadoin' })
      const user2 = await User.create({ email: 'fred@fred2', password: 'howyadoin' })
      await Post.create({ user: user1 })
      await Post.create({ user: user1 })
      await Post.create({ user: user1 })
      await Post.create({ user: user2 })
      await Post.create({ user: user2 })

      const results: User[] = []
      let cursor: string | null | undefined = undefined
      for (let pageCount = 0; pageCount < 10 && cursor !== null; pageCount++) {
        const page: CursorPaginatedDreamQueryResult<User> = await User.innerJoin('posts')
          .distinct()
          .scrollPaginate({ pageSize: 1, cursor })
        results.push(...page.results)
        cursor = page.cursor
      }

      expect(cursor).toBeNull()
      expect(results).toMatchDreamModels([user1, user2])
    })

    context('ordered by a joined column after the primary key', () => {
      it('returns each record once across pages, ending with a null cursor', async () => {
        const user1 = await User.create({ email: 'fred@fred', password: 'howyadoin' })
        const user2 = await User.create({ email: 'fred@fred2', password: 'howyadoin' })
        await Post.create({ user: user1, body: 'a' })
        await Post.create({ user: user1, body: 'b' })
        await Post.create({ user: user2, body: 'c' })

        const results: User[] = []
        let cursor: string | null | undefined = undefined
        for (let pageCount = 0; pageCount < 10 && cursor !== null; pageCount++) {
          const page: CursorPaginatedDreamQueryResult<User> = await User.innerJoin('posts')
            .distinct()
            .order({ id: 'desc', 'posts.body': 'asc' })
            .scrollPaginate({ pageSize: 1, cursor })
          results.push(...page.results)
          cursor = page.cursor
        }

        expect(cursor).toBeNull()
        expect(results).toMatchDreamModels([user2, user1])
      })
    })
  })

  context('a query calling distinct on a column other than the primary key', () => {
    it('returns only the records all() returns, ending with a null cursor', async () => {
      await Pet.create({ name: 'Snoopy', createdAt: snoopy.createdAt.minus({ day: 1 }) })
      const query = Pet.distinct('name').order({ name: 'asc', createdAt: 'desc' })

      const results: Pet[] = []
      let cursor: string | null | undefined = undefined
      for (let pageCount = 0; pageCount < 10 && cursor !== null; pageCount++) {
        const page: CursorPaginatedDreamQueryResult<Pet> = await query.scrollPaginate({ pageSize: 1, cursor })
        results.push(...page.results)
        cursor = page.cursor
      }

      expect(cursor).toBeNull()
      expect(await query.all()).toMatchDreamModels([aster, snoopy, woodstock])
      expect(results).toMatchDreamModels([aster, snoopy, woodstock])
    })
  })

  context('paginating an association with distinct and an order led by the distinct column', () => {
    it('returns only the records the association returns, ending with a null cursor', async () => {
      const pet = await Pet.create()
      const now = DateTime.now()
      const newestA = await pet.createAssociation('collars', { tagName: 'a', createdAt: now })
      await pet.createAssociation('collars', { tagName: 'a', createdAt: now.minus({ day: 1 }) })
      const newestB = await pet.createAssociation('collars', { tagName: 'b', createdAt: now })

      const results: Collar[] = []
      let cursor: string | null | undefined = undefined
      for (let pageCount = 0; pageCount < 10 && cursor !== null; pageCount++) {
        const page: CursorPaginatedDreamQueryResult<Collar> = await pet
          .associationQuery('newestCollarPerTagName')
          .scrollPaginate({ pageSize: 1, cursor })
        results.push(...page.results)
        cursor = page.cursor
      }

      expect(cursor).toBeNull()
      expect(results).toMatchDreamModels([newestA, newestB])
    })
  })

  context('a query joining an association with distinct and an order led by the distinct column', () => {
    it('returns only the rows the join returns, ending with a null cursor', async () => {
      const now = DateTime.now()
      const pet1 = await Pet.create()
      // its collar is not the newest with its tag name, so the join does not return it
      const pet2 = await Pet.create()
      await pet1.createAssociation('collars', { tagName: 'a', createdAt: now })
      await pet1.createAssociation('collars', { tagName: 'b', createdAt: now })
      await pet2.createAssociation('collars', { tagName: 'a', createdAt: now.minus({ day: 1 }) })

      const results: Pet[] = []
      let cursor: string | null | undefined = undefined
      for (let pageCount = 0; pageCount < 10 && cursor !== null; pageCount++) {
        const page: CursorPaginatedDreamQueryResult<Pet> = await Pet.innerJoin(
          'newestCollarPerTagName'
        ).scrollPaginate({ pageSize: 1, cursor })
        results.push(...page.results)
        cursor = page.cursor
      }

      expect(cursor).toBeNull()
      // one row for each tag name, in tag name order
      expect(results).toMatchDreamModels([pet1, pet1])
    })
  })

  context('with a similarity condition', () => {
    it('pages in ascending primary key order rather than by rank, reaching every match exactly once', async () => {
      // "chalupazz" passes the similarity threshold for "chalupa" but ranks below
      // an exact "chalupa", so the lowest primary keys rank last
      const user1 = await User.create({ email: 'a@a.com', password: 'howyadoin', name: 'chalupazz' })
      const user2 = await User.create({ email: 'b@b.com', password: 'howyadoin', name: 'chalupazz' })
      const user3 = await User.create({ email: 'c@c.com', password: 'howyadoin', name: 'chalupa' })
      const user4 = await User.create({ email: 'd@d.com', password: 'howyadoin', name: 'chalupa' })
      await User.create({ email: 'e@e.com', password: 'howyadoin', name: 'calvin' })

      const page1 = await User.where({ name: ops.similarity('chalupa') }).scrollPaginate({
        pageSize: 2,
        cursor: undefined,
      })
      expect(page1).toEqual({
        cursor: user2.id,
        results: [expect.toMatchDreamModel(user1), expect.toMatchDreamModel(user2)],
      })

      const page2 = await User.where({ name: ops.similarity('chalupa') }).scrollPaginate({
        pageSize: 2,
        cursor: page1.cursor,
      })
      expect(page2).toEqual({
        cursor: user4.id,
        results: [expect.toMatchDreamModel(user3), expect.toMatchDreamModel(user4)],
      })
    })
  })

  context('when a limit is applied to the query', () => {
    it('throws an exception', async () => {
      await expect(async () => {
        await User.limit(100).scrollPaginate({ pageSize: 2, cursor: undefined } as any)
      }).rejects.toThrow(CannotPaginateWithLimit)
    })
  })

  context('when an offset is applied to the query', () => {
    it('throws an exception', async () => {
      await expect(async () => {
        await User.offset(100).scrollPaginate({ pageSize: 2, cursor: undefined } as any)
      }).rejects.toThrow(CannotPaginateWithOffset)
    })
  })

  context('when a leftJoinPreload is applied to the query', () => {
    it('throws an exception', async () => {
      await expect(async () => {
        await User.leftJoinPreload('pets').scrollPaginate({ pageSize: 2, cursor: undefined } as any)
      }).rejects.toThrow(CannotPaginateWithLeftJoinPreload)
    })
  })
})

// type tests intentionally skipped, since they will fail on build instead.
context.skip('type tests', () => {
  it('rejects scrollPaginate after limit, offset or leftJoinPreload', async () => {
    // @ts-expect-error scrollPaginate is incompatible with limit
    await User.query().limit(1).scrollPaginate({ cursor: undefined })
    // @ts-expect-error scrollPaginate is incompatible with offset
    await User.query().offset(1).scrollPaginate({ cursor: undefined })
    // @ts-expect-error scrollPaginate is incompatible with leftJoinPreload
    await User.query().leftJoinPreload('posts').scrollPaginate({ cursor: undefined })
  })

  context('on a Query<User, any>', () => {
    it('accepts scrollPaginate after every method it is compatible with', async () => {
      const query: Query<User, any> = User.query()

      await query.preload('posts').scrollPaginate({ cursor: undefined })
      await query.preloadFor('default').scrollPaginate({ cursor: undefined })
      await query.innerJoin('posts').scrollPaginate({ cursor: undefined })
      await query.leftJoin('posts').scrollPaginate({ cursor: undefined })
    })

    it('rejects scrollPaginate after limit, offset or leftJoinPreload', async () => {
      const query: Query<User, any> = User.query()

      // @ts-expect-error scrollPaginate is incompatible with limit
      await query.limit(1).scrollPaginate({ cursor: undefined })
      // @ts-expect-error scrollPaginate is incompatible with offset
      await query.offset(1).scrollPaginate({ cursor: undefined })
      // @ts-expect-error scrollPaginate is incompatible with leftJoinPreload
      await query.leftJoinPreload('posts').scrollPaginate({ cursor: undefined })
    })
  })
})
