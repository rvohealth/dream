import STI from '../../../../src/decorators/class/STI.js'
import Decorators from '../../../../src/decorators/Decorators.js'
import ModelDeclaredShapeContainsReference from '../../../../src/errors/ModelDeclaredShapeContainsReference.js'
import ModelDeclaredShapeIsNotAShape from '../../../../src/errors/ModelDeclaredShapeIsNotAShape.js'
import ModelDeclaredShapeNamesUnrecognizedType from '../../../../src/errors/ModelDeclaredShapeNamesUnrecognizedType.js'
import { DreamColumn } from '../../../../src/types/dream.js'
import ApplicationModel from '../../../../test-app/app/models/ApplicationModel.js'
import User from '../../../../test-app/app/models/User.js'
import UserSerializer from '../../../../test-app/app/serializers/UserSerializer.js'
import processDynamicallyDefinedModels from '../../../helpers/processDynamicallyDefinedModels.js'

describe('@deco.Virtual', () => {
  it('adds the decorated property to the defaultParamSafeColumns', () => {
    expect(User['defaultParamSafeColumns']()).toEqual(expect.arrayContaining(['password']))
  })

  it('adds the virtual columns to the Dream class’s virtualAttributes', () => {
    expect(User['virtualAttributes']).toEqual(
      expect.arrayContaining([{ property: 'password', type: 'string' }])
    )
  })

  it('allows the decorated property to be passed into #new as if it were a column on the database', () => {
    const user = User.new({ password: 's3cr3t!' })
    expect(user.password).toEqual('s3cr3t!')
  })

  it('allows properties with no getter-setter pattern to behave', () => {
    const user = User.new({ randoVirtual: 'abc' })
    expect(user.randoVirtual).toEqual('abc')
  })

  it('can decorate getter properties', () => {
    const user = User.new({ lbs: 180.1 })
    expect(user.lbs).toEqual(180.1)
    expect(user.getAttribute('grams')).toEqual(81693)
  })

  it('can decorate setter properties', () => {
    const user = User.new({ kilograms: 90.2 })
    expect(user.kilograms).toEqual(90.2)
    expect(user.getAttribute('grams')).toEqual(90200)
  })

  context('on an STI base', () => {
    it('lists each inherited virtual attribute once on a child initialized after its base', () => {
      const deco = new Decorators<typeof NicknamedBase>()

      class NicknamedBase extends ApplicationModel {
        public override get table() {
          return 'sti_bases' as const
        }

        public id: DreamColumn<NicknamedBase, 'id'>

        @deco.Virtual('string')
        public nickname: string
      }

      @STI(NicknamedBase)
      class NicknamedChild extends NicknamedBase {}

      processDynamicallyDefinedModels(NicknamedBase, NicknamedChild)

      expect(NicknamedChild['virtualAttributes']).toEqual([{ property: 'nickname', type: 'string' }])
      expect(NicknamedBase['virtualAttributes']).toEqual([{ property: 'nickname', type: 'string' }])
    })

    it('lists each inherited virtual attribute once on a child initialized before its base', () => {
      const deco = new Decorators<typeof NicknamedBase>()

      class NicknamedBase extends ApplicationModel {
        public override get table() {
          return 'sti_bases' as const
        }

        public id: DreamColumn<NicknamedBase, 'id'>

        @deco.Virtual('string')
        public nickname: string
      }

      @STI(NicknamedBase)
      class NicknamedChild extends NicknamedBase {}

      processDynamicallyDefinedModels(NicknamedChild, NicknamedBase)

      expect(NicknamedChild['virtualAttributes']).toEqual([{ property: 'nickname', type: 'string' }])
      expect(NicknamedBase['virtualAttributes']).toEqual([{ property: 'nickname', type: 'string' }])
    })

    it('lists each inherited virtual attribute once on a child initialized a second time', () => {
      const deco = new Decorators<typeof NicknamedBase>()

      class NicknamedBase extends ApplicationModel {
        public override get table() {
          return 'sti_bases' as const
        }

        public id: DreamColumn<NicknamedBase, 'id'>

        @deco.Virtual('string')
        public nickname: string
      }

      @STI(NicknamedBase)
      class NicknamedChild extends NicknamedBase {}

      processDynamicallyDefinedModels(NicknamedChild, NicknamedBase)
      processDynamicallyDefinedModels(NicknamedChild)

      expect(NicknamedChild['virtualAttributes']).toEqual([{ property: 'nickname', type: 'string' }])
    })
  })

  context('with a shape that contains a reference', () => {
    it('is a compile error, and throws when the models load, for a reference at the top level', () => {
      const deco = new Decorators<typeof TopLevelRefModel>()

      class TopLevelRefModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a @deco.Virtual shape may not contain a reference
        @deco.Virtual({ $serializer: UserSerializer })
        public owner: unknown
      }

      expect(() => processDynamicallyDefinedModels(TopLevelRefModel)).toThrow(
        ModelDeclaredShapeContainsReference
      )
      expect(() => processDynamicallyDefinedModels(TopLevelRefModel)).toThrow(
        /@deco\.Virtual on TopLevelRefModel#owner[\s\S]*`\$serializer` at the top level of the shape[\s\S]*without a reference[\s\S]*\{ openapi \}[\s\S]*`combining`/
      )
    })

    it('is a compile error, and throws when the models load, for a reference nested in the shape of a getter', () => {
      const deco = new Decorators<typeof NestedRefModel>()

      class NestedRefModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Virtual({
          type: 'object',
          // @ts-expect-error a @deco.Virtual shape may not contain a reference
          properties: { owners: { type: 'array', items: { $serializable: User } } },
        })
        public get owners() {
          return []
        }
      }

      expect(() => processDynamicallyDefinedModels(NestedRefModel)).toThrow(
        /@deco\.Virtual on NestedRefModel#owners[\s\S]*`\$serializable` at `properties\.owners\.items`/
      )
    })

    it('throws when the models load for a reference smuggled past the types with a cast', () => {
      const deco = new Decorators<typeof CastRefModel>()

      class CastRefModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Virtual({ anyOf: [{ type: 'null' }, { $ref: '#/components/schemas/Owner' }] } as any)
        public owner: unknown
      }

      expect(() => processDynamicallyDefinedModels(CastRefModel)).toThrow(/`\$ref` at `anyOf\[1\]`/)
    })

    it('is a compile error, and throws when the models load, for a `for:` sentinel', () => {
      const deco = new Decorators<typeof ForSentinelModel>()

      class ForSentinelModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Virtual({
          type: 'object',
          // @ts-expect-error a @deco.Virtual shape may not contain a `for:` sentinel
          properties: { owner: { for: User, only: ['email'] } },
        })
        public owner: unknown
      }

      expect(() => processDynamicallyDefinedModels(ForSentinelModel)).toThrow(
        ModelDeclaredShapeContainsReference
      )
      expect(() => processDynamicallyDefinedModels(ForSentinelModel)).toThrow(
        /@deco\.Virtual on ForSentinelModel#owner[\s\S]*`for:` sentinel at `properties\.owner`/
      )
    })

    it('throws when the models load for a reference in an `as const` constant, which the types do not catch', () => {
      const shapeWithRef = { type: 'object', properties: {}, $schema: 'Owner' } as const

      const deco = new Decorators<typeof ConstRefModel>()

      class ConstRefModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Virtual(shapeWithRef)
        public owner: unknown
      }

      expect(() => processDynamicallyDefinedModels(ConstRefModel)).toThrow(
        /`\$schema` at the top level of the shape/
      )
    })
  })

  context('with a shape that names a type Dream does not recognize', () => {
    it('is a compile error, and throws when the models load, naming the closest shorthand and listing them all', () => {
      const deco = new Decorators<typeof TopLevelTypoModel>()

      class TopLevelTypoModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a @deco.Virtual shape names only Dream's shorthands
        @deco.Virtual('intergrrr')
        public count: number
      }

      expect(() => processDynamicallyDefinedModels(TopLevelTypoModel)).toThrow(
        ModelDeclaredShapeNamesUnrecognizedType
      )
      expect(() => processDynamicallyDefinedModels(TopLevelTypoModel)).toThrow(
        /@deco\.Virtual on TopLevelTypoModel#count names a type\nDream does not recognize: 'intergrrr' at the top level of the shape[\s\S]*'boolean',[\s\S]*'uuid\[\]'[\s\S]*Did you mean 'integer'\? Declare it in place of 'intergrrr'/
      )
    })

    it('throws when the models load for a name in `items`', () => {
      const deco = new Decorators<typeof ItemsTypoModel>()

      class ItemsTypoModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a @deco.Virtual shape names only Dream's shorthands
        @deco.Virtual({ type: 'array', items: 'uuids' })
        public ids: string[]
      }

      expect(() => processDynamicallyDefinedModels(ItemsTypoModel)).toThrow(
        /@deco\.Virtual on ItemsTypoModel#ids[\s\S]*'uuids' at `items`[\s\S]*Did you mean 'uuid'\?/
      )
    })

    it('throws when the models load for a name in an object shape’s `type` array', () => {
      const deco = new Decorators<typeof TypeArrayTypoModel>()

      class TypeArrayTypoModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a @deco.Virtual shape names only Dream's shorthands
        @deco.Virtual({ type: ['intger', 'null'] })
        public count: number | null
      }

      expect(() => processDynamicallyDefinedModels(TypeArrayTypoModel)).toThrow(
        /'intger' at `type`[\s\S]*Did you mean 'integer'\?/
      )
    })

    it('throws when the models load for a name in a `oneOf` branch', () => {
      const deco = new Decorators<typeof OneOfTypoModel>()

      class OneOfTypoModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Virtual({ oneOf: [{ type: 'object' }, 'bigint'] as any })
        public value: unknown

        @deco.Virtual({ oneOf: [{ type: 'object' }, 'bigintt'] as any })
        public otherValue: unknown
      }

      expect(() => processDynamicallyDefinedModels(OneOfTypoModel)).toThrow(
        /OneOfTypoModel#otherValue[\s\S]*'bigintt' at `oneOf\[1\]`[\s\S]*Did you mean 'bigint'\?/
      )
    })

    it('is a compile error, and throws when the models load, for a bare `object` or `array`, saying what to declare instead', () => {
      const objectDeco = new Decorators<typeof BareObjectModel>()

      class BareObjectModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a bare 'object' is not a shorthand
        @objectDeco.Virtual('object')
        public settings: object
      }

      const arrayDeco = new Decorators<typeof BareArrayModel>()

      class BareArrayModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a bare 'array' is not a shorthand
        @arrayDeco.Virtual('array')
        public tags: string[]
      }

      expect(() => processDynamicallyDefinedModels(BareObjectModel)).toThrow(
        /'object' at the top level of the shape[\s\S]*Declare `\{ type: 'object' \}` \(with its `properties`\), or 'json' for any object,\nin place of 'object' in @deco\.Virtual on BareObjectModel#settings/
      )
      expect(() => processDynamicallyDefinedModels(BareArrayModel)).toThrow(
        /'array' at the top level of the shape[\s\S]*Declare `\{ type: 'array', items: <shape> \}`, or an array shorthand such as\n'string\[\]', in place of 'array' in @deco\.Virtual on BareArrayModel#tags/
      )
    })

    it('names no shorthand when none is near the unrecognized name', () => {
      const deco = new Decorators<typeof FarTypoModel>()

      class FarTypoModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Virtual('xyzzy' as any)
        public value: unknown
      }

      let thrownError: unknown
      try {
        processDynamicallyDefinedModels(FarTypoModel)
      } catch (err) {
        thrownError = err
      }

      expect(thrownError).toBeInstanceOf(ModelDeclaredShapeNamesUnrecognizedType)
      const message = (thrownError as Error).message
      expect(message).not.toContain('Did you mean')
      expect(message).toContain(
        "Declare one of the names above, or a full OpenAPI shape, in place of\n'xyzzy' in @deco.Virtual on FarTypoModel#value."
      )
    })
  })

  context('with a value that is not a shape', () => {
    it('is a compile error, and throws when the models load, for no shape at all, saying to declare one', () => {
      const deco = new Decorators<typeof NoShapeModel>()

      class NoShapeModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error @deco.Virtual requires a shape
        @deco.Virtual()
        public nickname: string
      }

      expect(() => processDynamicallyDefinedModels(NoShapeModel)).toThrow(ModelDeclaredShapeIsNotAShape)
      expect(() => processDynamicallyDefinedModels(NoShapeModel)).toThrow(
        /The shape passed to @deco\.Virtual on NoShapeModel#nickname is not a shape: it is undefined\.[\s\S]*Declare the property's shape in @deco\.Virtual on NoShapeModel#nickname, such as\n`@deco\.Virtual\('string'\)`/
      )
    })

    it('throws when the models load for a shape of undefined passed with a cast', () => {
      const deco = new Decorators<typeof UndefinedShapeModel>()

      class UndefinedShapeModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @deco.Virtual(undefined as any)
        public nickname: string
      }

      expect(() => processDynamicallyDefinedModels(UndefinedShapeModel)).toThrow(
        /@deco\.Virtual on UndefinedShapeModel#nickname is not a shape: it is undefined/
      )
    })

    it('is a compile error, and throws when the models load, for null', () => {
      const deco = new Decorators<typeof NullShapeModel>()

      class NullShapeModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        // @ts-expect-error a @deco.Virtual shape may not be null
        @deco.Virtual(null)
        public nickname: string
      }

      expect(() => processDynamicallyDefinedModels(NullShapeModel)).toThrow(ModelDeclaredShapeIsNotAShape)
      expect(() => processDynamicallyDefinedModels(NullShapeModel)).toThrow(
        /@deco\.Virtual on NullShapeModel#nickname is not a shape: it is null\./
      )
    })

    it('throws when the models load for a number or a boolean passed with a cast', () => {
      const numberDeco = new Decorators<typeof NumberShapeModel>()

      class NumberShapeModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @numberDeco.Virtual(42 as any)
        public count: number
      }

      const booleanDeco = new Decorators<typeof BooleanShapeModel>()

      class BooleanShapeModel extends ApplicationModel {
        public override get table() {
          return 'users' as const
        }

        @booleanDeco.Virtual(false as any)
        public flag: boolean
      }

      expect(() => processDynamicallyDefinedModels(NumberShapeModel)).toThrow(
        /@deco\.Virtual on NumberShapeModel#count is not a shape: it is the number 42\./
      )
      expect(() => processDynamicallyDefinedModels(BooleanShapeModel)).toThrow(
        /@deco\.Virtual on BooleanShapeModel#flag is not a shape: it is the boolean false\./
      )
    })
  })

  // type tests are all intentionally skipped. Instead, add @ts-expect-error
  // comments, which will become invalid if the type errors stop raising
  context('type tests', () => {
    it.skip('accepts minItems, maxItems and uniqueItems on every array form, and on no other shape', () => {
      const deco = new Decorators<typeof User>()

      deco.Virtual({ type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 3, uniqueItems: true })
      deco.Virtual({ type: ['array', 'null'], items: { type: 'string' }, maxItems: 3 })
      deco.Virtual({ type: 'string[]', minItems: 1, maxItems: 3, uniqueItems: true })
      deco.Virtual({ type: ['string[]', 'null'], maxItems: 3 })
      deco.Virtual({ type: 'object', properties: { tags: { type: 'string[]', maxItems: 3 } } })

      // @ts-expect-error only an array shape has maxItems
      deco.Virtual({ type: 'string', maxItems: 3 })
      // @ts-expect-error only an array shape has minItems
      deco.Virtual({ type: 'date', minItems: 1 })
      // @ts-expect-error only an array shape has uniqueItems
      deco.Virtual({ type: ['integer', 'null'], uniqueItems: true })
      // @ts-expect-error only an array shape has maxItems
      deco.Virtual({ type: 'object', maxItems: 3 })
      // @ts-expect-error only an array shape has maxItems
      deco.Virtual({ allOf: [{ type: 'string[]' }], maxItems: 3 })
    })
  })
})
