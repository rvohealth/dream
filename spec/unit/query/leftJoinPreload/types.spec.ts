import Query from '../../../../src/dream/Query.js'
import ApplicationModel from '../../../../test-app/app/models/ApplicationModel.js'
import BalloonSpotter from '../../../../test-app/app/models/BalloonSpotter.js'
import Rating from '../../../../test-app/app/models/Rating.js'
import User from '../../../../test-app/app/models/User.js'

// type tests intentionally skipped, since they will fail on build instead.
context.skip('type tests', () => {
  it('ensures invalid arguments error', () => {
    User.query()
      // @ts-expect-error intentionally passing invalid arg to test that type protection is working
      .leftJoinPreload('invalid')

    User.leftJoinPreload('allPets', {
      and: {
        // @ts-expect-error intentionally passing invalid arg to test that type protection is working
        invalidArg: 123,
      },
    })
  })

  it('rejects leftJoinPreload after preload, preloadFor, limit or offset', () => {
    // @ts-expect-error leftJoinPreload is incompatible with preload
    User.query().preload('posts').leftJoinPreload('balloons')
    // @ts-expect-error leftJoinPreload is incompatible with preloadFor
    User.query().preloadFor('default').leftJoinPreload('posts')
    // @ts-expect-error leftJoinPreload is incompatible with limit
    User.query().limit(1).leftJoinPreload('posts')
    // @ts-expect-error leftJoinPreload is incompatible with offset
    User.query().offset(1).leftJoinPreload('posts')
  })

  context('on a Query<User, any>', () => {
    it('accepts leftJoinPreload after every method it is compatible with', () => {
      const query: Query<User, any> = User.query()

      query.leftJoinPreload('posts').leftJoinPreload('balloons')
      query.innerJoin('posts').leftJoinPreload('balloons')
      query.leftJoin('posts').leftJoinPreload('balloons')
    })

    it('rejects an unknown association on a second leftJoinPreload', () => {
      const query: Query<User, any> = User.query()

      // @ts-expect-error User has no association named invalid
      query.leftJoinPreload('posts').leftJoinPreload('invalid')
    })

    it('rejects leftJoinPreload after preload, preloadFor, limit or offset', () => {
      const query: Query<User, any> = User.query()

      // @ts-expect-error leftJoinPreload is incompatible with preload
      query.preload('posts').leftJoinPreload('balloons')
      // @ts-expect-error leftJoinPreload is incompatible with preloadFor
      query.preloadFor('default').leftJoinPreload('posts')
      // @ts-expect-error leftJoinPreload is incompatible with limit
      query.limit(1).leftJoinPreload('posts')
      // @ts-expect-error leftJoinPreload is incompatible with offset
      query.offset(1).leftJoinPreload('posts')
    })
  })

  it('forbids a trailing constraint on a non-optional BelongsTo, but allows it elsewhere', () => {
    // forbidden: a constraint on a non-optional (required) BelongsTo would null a
    // value the generated OpenAPI spec declares non-nullable.
    BalloonSpotter.query()
      // @ts-expect-error constraint on a non-optional BelongsTo is forbidden
      .leftJoinPreload('balloonSpotterBalloons', 'balloon', { and: { color: 'blue' } })

    // allowed: constraint on a HasMany
    User.query().leftJoinPreload('balloons', { and: { color: 'red' } })

    // allowed: constraint on a HasOne
    User.query().leftJoinPreload('mainComposition', { and: { content: 'hello' } })

    // allowed: constraint on an optional BelongsTo
    User.query().leftJoinPreload('balloons', 'user', { and: { email: 'hello@world' } })
  })

  it('forbids a condition key other than and, andNot and andAny', () => {
    User.query()
      // @ts-expect-error a condition accepts only and, andNot and andAny
      .leftJoinPreload('posts', { and: { body: 'hello' }, body: 'hello' })

    User.query()
      // @ts-expect-error a condition accepts only and, andNot and andAny
      .leftJoinPreload('posts', { and: { body: 'hello' }, body: 'hello' }, 'comments')

    // the same at the end of a chain of two and of three associations
    User.query()
      // @ts-expect-error a condition accepts only and, andNot and andAny
      .leftJoinPreload('posts', 'comments', { and: { body: 'hello' }, body: 'hello' })

    User.query()
      // @ts-expect-error a condition accepts only and, andNot and andAny
      .leftJoinPreload('balloons', 'user', 'posts', { and: { body: 'hello' }, body: 'hello' })

    // allowed: the same conditions without the stray key
    User.query().leftJoinPreload('posts', 'comments', { and: { body: 'hello' } })
    User.query().leftJoinPreload('balloons', 'user', 'posts', { and: { body: 'hello' } })
  })

  it('forbids joining a polymorphic BelongsTo association, which raises at runtime', () => {
    Rating.query()
      // @ts-expect-error joining a polymorphic BelongsTo raises CannotJoinPolymorphicBelongsToError
      .leftJoinPreload('rateable')

    Rating.query()
      // @ts-expect-error joining a polymorphic BelongsTo raises CannotJoinPolymorphicBelongsToError
      .leftJoinPreload('rateable as r')

    Rating.query()
      // @ts-expect-error joining a polymorphic BelongsTo raises CannotJoinPolymorphicBelongsToError
      .leftJoinPreload('rateable', 'comments')
  })

  it('forbids reusing an association name or alias as a namespace within a single chain', () => {
    // allowed: distinct namespaces
    User.query().leftJoinPreload('posts as p', 'comments')

    User.query()
      // @ts-expect-error the alias 'comments' collides with the later association name 'comments'
      .leftJoinPreload('posts as comments', 'comments')

    User.query()
      // @ts-expect-error the association name 'comments' is used as a namespace twice
      .leftJoinPreload('posts', 'comments', 'post', 'comments')
  })

  it('forbids an array of association names anywhere but the final argument', () => {
    // allowed: an array as the final argument
    User.query().leftJoinPreload('posts', ['comments', 'ratings'])

    User.query()
      // @ts-expect-error an array of association names is only allowed as the final argument
      .leftJoinPreload(['posts'], 'compositions')
  })

  context('in a transaction', () => {
    it('ensures invalid arguments error', async () => {
      await ApplicationModel.transaction(txn => {
        User.query()
          .txn(txn)
          // @ts-expect-error intentionally passing invalid arg to test that type protection is working
          .leftJoinPreload('invalid')

        User.query()
          .txn(txn)
          .leftJoinPreload('allPets', {
            and: {
              // @ts-expect-error intentionally passing invalid arg to test that type protection is working
              invalidArg: 123,
            },
          })

        BalloonSpotter.query()
          .txn(txn)
          // @ts-expect-error constraint on a non-optional BelongsTo is forbidden
          .leftJoinPreload('balloonSpotterBalloons', 'balloon', { and: { color: 'blue' } })

        Rating.query()
          .txn(txn)
          // @ts-expect-error joining a polymorphic BelongsTo raises CannotJoinPolymorphicBelongsToError
          .leftJoinPreload('rateable')

        User.query()
          .txn(txn)
          // @ts-expect-error a condition accepts only and, andNot and andAny
          .leftJoinPreload('posts', { and: { body: 'hello' }, body: 'hello' }, 'comments')
      })
    })
  })
})
