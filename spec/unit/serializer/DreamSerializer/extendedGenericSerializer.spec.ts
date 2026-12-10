import DreamSerializer from '../../../../src/serializer/DreamSerializer.js'
import ObjectSerializer from '../../../../src/serializer/ObjectSerializer.js'
import ApplicationModel from '../../../../test-app/app/models/ApplicationModel.js'
import Balloon from '../../../../test-app/app/models/Balloon.js'
import Mylar from '../../../../test-app/app/models/Balloon/Mylar.js'
import BalloonLine from '../../../../test-app/app/models/BalloonLine.js'
import HeartRating from '../../../../test-app/app/models/ExtraRating/HeartRating.js'
import User from '../../../../test-app/app/models/User.js'

describe('extending a generic DreamSerializer', () => {
  it('enables chaining a descendant model serializer off of a base model', () => {
    const AncestorSerializer = <T extends Balloon>(StiChildClass: typeof Balloon, data: T) =>
      DreamSerializer(StiChildClass ?? Balloon, data)
        .attribute('color')
        .rendersOne<Balloon, 'balloonLine'>('balloonLine', { serializerKey: 'summary' })
        .rendersMany<Balloon, 'heartRatings'>('heartRatings', { serializerKey: 'default' })

    const MySerializer = (data: Mylar) => AncestorSerializer(Mylar, data).attribute('mylarOnlyProperty')

    const balloonLine = BalloonLine.new({ material: 'nylon' })
    const heartRating = HeartRating.new({ id: 333, rating: 7 })
    const balloon = Mylar.new({ color: 'blue', mylarOnlyProperty: 'Howdy' })
    balloon.balloonLine = balloonLine
    balloon.heartRatings = [heartRating]

    const serializer = MySerializer(balloon)

    expect(serializer.render()).toEqual({
      color: 'blue',
      mylarOnlyProperty: 'Howdy',
      balloonLine: {
        material: 'nylon',
      },
      heartRatings: [
        {
          id: 333,
          type: 'HeartRating',
        },
      ],
    })
  })

  context('when the descendant model has properties the base model does not', () => {
    interface Stripe {
      color: string
    }

    interface Knot {
      style: string
    }

    class StripedMylar extends Mylar {
      public stripes: Stripe[]
      public knot: Knot | null
      public spareStripes?: Stripe[] | null
      public spareKnot?: Knot
    }

    const StripeSerializer = (data: Stripe) =>
      ObjectSerializer(data).attribute('color', { openapi: 'string' })

    const KnotSerializer = (data: Knot | null) =>
      ObjectSerializer(data).attribute('style', { openapi: 'string' })

    const BaseSerializer = <T extends Balloon>(StiChildClass: typeof Balloon, data: T) =>
      DreamSerializer(StiChildClass ?? Balloon, data)
        .attribute('color')
        .delegatedAttribute('balloonLine', 'material')
        .rendersOne('balloonLine', { serializerKey: 'summary' })
        .rendersMany('heartRatings')

    it('renders them with rendersMany, rendersOne and delegatedAttribute, without a type argument', () => {
      const MySerializer = (data: StripedMylar) =>
        BaseSerializer(StripedMylar, data)
          .rendersMany('stripes', { serializer: StripeSerializer })
          .rendersOne('knot', { serializer: KnotSerializer })
          .delegatedAttribute('knot', 'style', { as: 'knotStyle', openapi: 'string' })

      const balloon = StripedMylar.new({ color: 'blue' })
      balloon.balloonLine = BalloonLine.new({ material: 'nylon' })
      balloon.heartRatings = []
      balloon.stripes = [{ color: 'red' }, { color: 'green' }]
      balloon.knot = { style: 'bowline' }

      expect(MySerializer(balloon).render()).toEqual({
        color: 'blue',
        material: 'nylon',
        balloonLine: { material: 'nylon' },
        heartRatings: [],
        stripes: [{ color: 'red' }, { color: 'green' }],
        knot: { style: 'bowline' },
        knotStyle: 'bowline',
      })
    })

    // type tests are all intentionally skipped. Instead, add @ts-expect-error
    // comments, which will become invalid if the type errors stop raising
    context('type tests', () => {
      it.skip('still accepts the base model properties, and the model type argument', () => {
        const serializer = BaseSerializer(StripedMylar, StripedMylar.new())

        serializer.rendersMany('heartRatings')
        serializer.rendersMany<StripedMylar>('stripes', { serializer: StripeSerializer })
        serializer.rendersOne('balloonLine')
        serializer.rendersOne<StripedMylar>('knot', { serializer: KnotSerializer })
        serializer.delegatedAttribute('balloonLine', 'material')
        serializer.delegatedAttribute<StripedMylar>('knot', 'style', { openapi: 'string' })
      })

      it.skip('refuses what it refuses for the properties of the base model', () => {
        const serializer = BaseSerializer(StripedMylar, StripedMylar.new())

        // @ts-expect-error neither model has a property by that name
        serializer.rendersMany('invalid', { serializer: StripeSerializer })
        // @ts-expect-error `serializer` is required for a property that is not an association
        serializer.rendersMany('stripes')
        // @ts-expect-error a property typed as a single value
        serializer.rendersMany('knot', { serializer: KnotSerializer })
        // @ts-expect-error the type argument names a model without the property
        serializer.rendersMany<Balloon>('stripes', { serializer: StripeSerializer })

        // @ts-expect-error neither model has a property by that name
        serializer.rendersOne('invalid', { serializer: KnotSerializer })
        // @ts-expect-error `serializer` is required for a property that is not an association
        serializer.rendersOne('knot')
        // @ts-expect-error a property typed as an array
        serializer.rendersOne('stripes', { serializer: StripeSerializer })
        // @ts-expect-error the associated model has no serializer by that key
        serializer.rendersOne('balloonLine', { serializerKey: 'invalidKey' })

        // @ts-expect-error neither model has a property by that name
        serializer.delegatedAttribute('invalid', 'style', { openapi: 'string' })
        // @ts-expect-error the target has no property by that name
        serializer.delegatedAttribute('knot', 'invalid', { openapi: 'string' })
        // @ts-expect-error `openapi` is required when the target is not a model
        serializer.delegatedAttribute('knot', 'style')
      })

      it.skip('accepts only the class properties when the data is typed as any', () => {
        const serializer = DreamSerializer(Balloon, null as any)

        serializer.rendersMany('heartRatings')
        serializer.rendersOne('balloonLine')
        serializer.delegatedAttribute('balloonLine', 'material')

        // @ts-expect-error the class has no property by that name
        serializer.rendersMany('invalid', { serializer: StripeSerializer })
        // @ts-expect-error the class has no property by that name
        serializer.rendersOne('invalid', { serializer: KnotSerializer })
        // @ts-expect-error the class has no property by that name
        serializer.delegatedAttribute('invalid', 'style', { openapi: 'string' })
      })

      it.skip('accepts only the class properties when the data is typed as null', () => {
        const serializer = DreamSerializer(Balloon, null)

        serializer.rendersMany('heartRatings')
        serializer.rendersOne('balloonLine')
        serializer.delegatedAttribute('balloonLine', 'material')

        // @ts-expect-error the class has no property by that name
        serializer.rendersMany('invalid')
        // @ts-expect-error the class has no property by that name
        serializer.rendersMany('invalid', { serializer: StripeSerializer })
        // @ts-expect-error the class has no property by that name
        serializer.rendersOne('invalid')
        // @ts-expect-error the class has no property by that name
        serializer.rendersOne('invalid', { serializer: KnotSerializer })
        // @ts-expect-error the class has no property by that name
        serializer.delegatedAttribute('invalid', 'style', { openapi: 'string' })
      })

      it.skip('accepts only the class properties when the data is a model that does not extend the class', () => {
        const serializer = DreamSerializer(Balloon, User.new())

        serializer.rendersMany('heartRatings')
        serializer.rendersOne('balloonLine')
        serializer.delegatedAttribute('balloonLine', 'material')

        // @ts-expect-error only the data has a property by that name
        serializer.rendersMany('pets')
        // @ts-expect-error only the data has a property by that name
        serializer.rendersOne('mainCompositionAsset')
        // @ts-expect-error only the data has a property by that name
        serializer.delegatedAttribute('mainCompositionAsset', 'name', { as: 'assetName' })
      })

      it.skip('accepts an association without options when the class is typed as any', () => {
        const serializer = DreamSerializer(Balloon as any, Balloon.new())

        serializer.rendersMany('heartRatings')
        serializer.rendersOne('balloonLine')
      })

      it.skip('accepts the descendant properties when they are optional, or the data may be null', () => {
        const serializer = DreamSerializer(Balloon, null as StripedMylar | null)

        serializer.rendersMany('stripes', { serializer: StripeSerializer })
        serializer.rendersMany('spareStripes', { serializer: StripeSerializer })
        serializer.rendersOne('knot', { serializer: KnotSerializer })
        serializer.rendersOne('spareKnot', { serializer: KnotSerializer })
        serializer.delegatedAttribute('knot', 'style', { openapi: 'string' })
        serializer.delegatedAttribute('spareKnot', 'style', { openapi: 'string' })
      })

      it.skip('infers the serializer of an association that only the descendant model declares', () => {
        class BaseModel extends ApplicationModel {
          public override get table() {
            return 'beautiful_balloons' as const
          }
        }

        class ChildModel extends BaseModel {
          public user: User
          public heartRatings: HeartRating[]
          public get owner() {
            return this.user
          }
        }

        const serializer = DreamSerializer(BaseModel, ChildModel.new())

        serializer.rendersMany('heartRatings')
        serializer.rendersOne('user', { serializerKey: 'summary' })
        serializer.delegatedAttribute('user', 'email')

        // @ts-expect-error the associated model has no serializer by that key
        serializer.rendersOne('user', { serializerKey: 'invalidKey' })
        // @ts-expect-error `serializer` is required for a property that is not an association
        serializer.rendersOne('owner')
      })

      it.skip('refuses an unknown name inside a generic base serializer', () => {
        return <T extends Balloon>(data: T) => {
          const serializer = DreamSerializer(Balloon, data)

          // @ts-expect-error the model has no property by that name
          serializer.rendersMany('invalid', { serializer: StripeSerializer })
          // @ts-expect-error the model has no property by that name
          serializer.rendersOne('invalid', { serializer: KnotSerializer })
          // @ts-expect-error the model has no property by that name
          serializer.delegatedAttribute('invalid', 'style', { openapi: 'string' })
        }
      })
    })
  })
})
