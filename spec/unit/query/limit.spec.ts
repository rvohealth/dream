import Query from '../../../src/dream/Query.js'
import ops from '../../../src/ops/index.js'
import Composition from '../../../test-app/app/models/Composition.js'
import CompositionAsset from '../../../test-app/app/models/CompositionAsset.js'
import Post from '../../../test-app/app/models/Post.js'
import Rating from '../../../test-app/app/models/Rating.js'
import User from '../../../test-app/app/models/User.js'

describe('Query#limit', () => {
  it('limits number of records returned', async () => {
    const user1 = await User.create({ email: 'fred@frewd', password: 'howyadoin' })
    const user2 = await User.create({ email: 'how@yadoin', password: 'howyadoin' })

    const records = await User.order('id').limit(2).all()
    expect(records[0]!.id).toEqual(user1.id)
    expect(records[1]!.id).toEqual(user2.id)
  })

  context('with a where statement passed', () => {
    context('with a similarity operator passed', () => {
      it('respects the similarity operator', async () => {
        const user = await User.create({ email: 'fred@frewd', password: 'howyadoin', name: 'fred' })
        await Post.create({ user, body: 'universe' })
        const post2 = await Post.create({ user, body: 'world' })
        const post3 = await Post.create({ user, body: 'world' })

        const results = await Post.where({ body: ops.similarity('world') })
          .limit(1)
          .all()

        // post2 and post3 have identical trigram similarity, so which of the two
        // the unordered limit returns is undeclared; either satisfies this spec
        expect(results.length).toEqual(1)
        expect([post2.id, post3.id].includes(results[0]!.id)).toBe(true)
      })
    })
  })

  context('hasMany', () => {
    it('limits results', async () => {
      const user = await User.create({ email: 'fred@frewd', password: 'howyadoin', name: 'fred' })
      const composition = await Composition.create({ user })

      const compositionAsset1 = await CompositionAsset.create({ composition, score: 7 })
      const compositionAsset2 = await CompositionAsset.create({ composition, score: 3 })

      const results = await composition.associationQuery('compositionAssets').limit(1).all()
      expect(results.length).toEqual(1)
      expect([compositionAsset1.id, compositionAsset2.id].includes(results[0]!.id)).toBe(true)
    })

    context('polymorphic hasMany', () => {
      it('limits results', async () => {
        const user = await User.create({ email: 'fred@frewd', password: 'howyadoin', name: 'fred' })

        const post1 = await Post.create({ user })
        const post2 = await Post.create({ user })

        const rating1 = await Rating.create({ user, rateable: post1, rating: 3 })
        await Rating.create({ user, rateable: post1, rating: 4 })
        const rating3 = await Rating.create({ user, rateable: post1, rating: 1 })
        // belongs to a different post, and would sort into the limited window if the polymorphic
        // association filter leaked
        await Rating.create({ user, rateable: post2, rating: 2 })

        const results = await post1.associationQuery('ratings').order('rating').limit(2).all()
        expect(results).toMatchDreamModels([rating3, rating1])
      })
    })

    context('hasMany through', () => {
      it('limits results', async () => {
        const user = await User.create({ email: 'fred@frewd', password: 'howyadoin', name: 'fred' })
        const composition1 = await Composition.create({ user })
        const composition2 = await Composition.create({ user })

        const compositionAsset1 = await CompositionAsset.create({ composition: composition1, score: 7 })
        const compositionAsset2 = await CompositionAsset.create({ composition: composition2, score: 3 })

        const results = await user.associationQuery('compositionAssets').limit(1).all()
        expect(results.length).toEqual(1)
        expect([compositionAsset1.id, compositionAsset2.id].includes(results[0]!.id)).toBe(true)
      })
    })
  })
})

// type tests intentionally skipped, since they will fail on build instead.
context.skip('type tests', () => {
  it('rejects limit after leftJoinPreload', () => {
    // @ts-expect-error limit is incompatible with leftJoinPreload
    User.query().leftJoinPreload('posts').limit(1)
  })

  context('on a Query<User, any>', () => {
    it('accepts limit after every method it is compatible with', () => {
      const query: Query<User, any> = User.query()

      query.offset(1).limit(1)
      query.limit(1).limit(2)
      query.preload('posts').limit(1)
      query.preloadFor('default').limit(1)
      query.innerJoin('posts').limit(1)
      query.leftJoin('posts').limit(1)
    })

    it('rejects limit after leftJoinPreload', () => {
      const query: Query<User, any> = User.query()

      // @ts-expect-error limit is incompatible with leftJoinPreload
      query.leftJoinPreload('posts').limit(1)
    })
  })
})
