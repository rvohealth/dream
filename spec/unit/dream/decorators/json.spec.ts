import Decorators from '../../../../src/decorators/Decorators.js'
import DreamApp, { DreamAppInitOptions } from '../../../../src/dream-app/index.js'
import Dream from '../../../../src/Dream.js'
import JSONDecoratorRequiresJsonColumn from '../../../../src/errors/JSONDecoratorRequiresJsonColumn.js'
import JSONDecoratorShapeAdmitsString from '../../../../src/errors/JSONDecoratorShapeAdmitsString.js'
import JSONDecoratorShapeAllowsNull from '../../../../src/errors/JSONDecoratorShapeAllowsNull.js'
import ModelDeclaredShapeContainsReference from '../../../../src/errors/ModelDeclaredShapeContainsReference.js'
import ModelDeclaredShapeIsNotAShape from '../../../../src/errors/ModelDeclaredShapeIsNotAShape.js'
import ModelDeclaredShapeNamesUnrecognizedType from '../../../../src/errors/ModelDeclaredShapeNamesUnrecognizedType.js'
import ValidationError from '../../../../src/errors/ValidationError.js'
import { JSONColumnShape } from '../../../../src/decorators/field/JSON.js'
import { DreamColumn } from '../../../../src/types/dream.js'
import ApplicationModel from '../../../../test-app/app/models/ApplicationModel.js'
import Composition from '../../../../test-app/app/models/Composition.js'
import User from '../../../../test-app/app/models/User.js'
import UserSerializer from '../../../../test-app/app/serializers/UserSerializer.js'
import initializeDreamApp from '../../../../test-app/cli/helpers/initializeDreamApp.js'
import processDynamicallyDefinedModels from '../../../helpers/processDynamicallyDefinedModels.js'

// Loads the model as the app's models load, then boots the app with it among
// the app's models, so DreamApp#init validates it as it validates every model
async function bootWith(modelClass: typeof Dream, opts: DreamAppInitOptions = {}) {
  processDynamicallyDefinedModels(modelClass)
  const models = { ...DreamApp.getOrFail().models, [modelClass.name]: modelClass }
  vi.spyOn(DreamApp.prototype, 'models', 'get').mockReturnValue(models)
  return await initializeDreamApp(opts)
}

describe('@deco.JSON', () => {
  it('registers the declared shape under the class’s jsonColumnShapes', () => {
    expect(Composition['jsonColumnShapes']).toEqual([
      {
        column: 'metadata',
        openapi: {
          type: 'object',
          properties: { version: 'integer', contributors: 'string[]' },
        },
      },
      {
        column: 'metadata3',
        openapi: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              status: { type: 'string', enum: ['draft', 'published'] },
              publishedOn: 'date',
              reviewedOn: { type: 'date' },
              reviewedAt: 'date-time',
            },
            required: ['status'],
            additionalProperties: false,
          },
        },
      },
    ])
  })

  it('leaves the decorated column a real column, not a virtual attribute', () => {
    expect(Composition.isVirtualColumn('metadata')).toBe(false)
    expect(Composition['virtualAttributes'].map(attr => attr.property)).not.toContain('metadata')
    expect(Composition.isColumn('metadata')).toBe(true)
  })

  it('leaves the decorated column saved and loaded as a column', async () => {
    const user = await User.create({ email: 'fred@frewd', password: 'howyadoin', name: 'fred' })
    const composition = await Composition.create({ user, metadata: { version: 2, contributors: ['Ann'] } })

    const reloaded = await Composition.findOrFail(composition.id)
    expect(reloaded.metadata).toEqual({ version: 2, contributors: ['Ann'] })
  })

  it('accepts a primitive shorthand shape', () => {
    const deco = new Decorators<typeof PrimitiveJsonModel>()

    class PrimitiveJsonModel extends ApplicationModel {
      public override get table() {
        return 'model_for_openapi_type_specs' as const
      }

      @deco.JSON('string[]')
      public jsonbData: DreamColumn<PrimitiveJsonModel, 'jsonbData'>
    }

    processDynamicallyDefinedModels(PrimitiveJsonModel)

    expect(PrimitiveJsonModel['jsonColumnShapes']).toEqual([{ column: 'jsonbData', openapi: 'string[]' }])
  })

  context('with an array shape that declares minItems, maxItems or uniqueItems', () => {
    it('refuses to save a value outside the limits', async () => {
      const deco = new Decorators<typeof LimitedArrayModel>()

      class LimitedArrayModel extends ApplicationModel {
        public override get table() {
          return 'compositions' as const
        }

        public id: DreamColumn<LimitedArrayModel, 'id'>
        public userId: DreamColumn<LimitedArrayModel, 'userId'>

        @deco.JSON({ type: 'array', items: { type: 'integer' }, maxItems: 2 })
        public metadata: DreamColumn<LimitedArrayModel, 'metadata'>
      }

      LimitedArrayModel['defineAttributeAccessors']()
      processDynamicallyDefinedModels(LimitedArrayModel)

      const user = await User.create({ email: 'fred@frewd', password: 'howyadoin', name: 'fred' })
      // typed by the test-app column, which declares an object shape
      const model = await LimitedArrayModel.create({ userId: user.id, metadata: [1, 2] as any })

      await expect(model.update({ metadata: [1, 2, 3] as any })).rejects.toThrow(ValidationError)
    })
  })

  context('on a property that is not a json/jsonb column', () => {
    it('throws when the app boots, naming the model and property', async () => {
      const deco = new Decorators<typeof NonJsonColumnModel>()

      class NonJsonColumnModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error @deco.JSON may only decorate a json/jsonb column
        @deco.JSON({ type: 'object', properties: { hello: 'string' } })
        public name: DreamColumn<NonJsonColumnModel, 'name'>
      }

      expect(() => processDynamicallyDefinedModels(NonJsonColumnModel)).not.toThrow()
      await expect(bootWith(NonJsonColumnModel)).rejects.toThrow(JSONDecoratorRequiresJsonColumn)
      await expect(bootWith(NonJsonColumnModel)).rejects.toThrow(
        /NonJsonColumnModel[\s\S]*Property: name, which is a "character varying" column/
      )
    })

    it('throws when the app boots on a property that is not a column at all', async () => {
      const deco = new Decorators<typeof NotAColumnModel>()

      class NotAColumnModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error @deco.JSON may only decorate a json/jsonb column
        @deco.JSON({ type: 'object', properties: { hello: 'string' } })
        public notAColumn: Record<string, string>
      }

      await expect(bootWith(NotAColumnModel)).rejects.toThrow(
        /Property: notAColumn, which is not a column of the "model_for_openapi_type_specs" table/
      )
    })

    // db:migrate, sync and g:migration boot with bypassDreamIntegrityChecks,
    // since the generated schema they boot against may not have the column
    // yet: it is what they regenerate
    it('boots under bypassDreamIntegrityChecks, which the commands that regenerate the schema pass', async () => {
      const deco = new Decorators<typeof NotYetSyncedModel>()

      class NotYetSyncedModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error @deco.JSON may only decorate a json/jsonb column
        @deco.JSON({ type: 'object', properties: { hello: 'string' } })
        public notYetSynced: Record<string, string>
      }

      await expect(bootWith(NotYetSyncedModel, { bypassDreamIntegrityChecks: true })).resolves.toBeInstanceOf(
        DreamApp
      )
      expect(NotYetSyncedModel['jsonColumnShapes']).toEqual([
        { column: 'notYetSynced', openapi: { type: 'object', properties: { hello: 'string' } } },
      ])
      await expect(bootWith(NotYetSyncedModel)).rejects.toThrow(JSONDecoratorRequiresJsonColumn)
    })
  })

  context('with a shape that allows null', () => {
    it('throws when the app boots on a column that is not an array', async () => {
      const deco = new Decorators<typeof NullableShapeModel>()

      class NullableShapeModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: ['object', 'null'], properties: { hello: 'string' } })
        public jsonbData: DreamColumn<NullableShapeModel, 'jsonbData'>
      }

      await expect(bootWith(NullableShapeModel)).rejects.toThrow(JSONDecoratorShapeAllowsNull)
      await expect(bootWith(NullableShapeModel)).rejects.toThrow(/NullableShapeModel#jsonbData allows null/)
    })

    it('boots under bypassDreamIntegrityChecks, since the generated schema may not yet have the column’s new type', async () => {
      const deco = new Decorators<typeof NullableNotYetSyncedModel>()

      class NullableNotYetSyncedModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: ['object', 'null'], properties: { hello: 'string' } })
        public jsonbData: DreamColumn<NullableNotYetSyncedModel, 'jsonbData'>
      }

      await expect(
        bootWith(NullableNotYetSyncedModel, { bypassDreamIntegrityChecks: true })
      ).resolves.toBeInstanceOf(DreamApp)
    })

    it('throws when the app boots on a nullable primitive shorthand', async () => {
      const deco = new Decorators<typeof NullablePrimitiveModel>()

      class NullablePrimitiveModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON(['integer', 'null'])
        public jsonbData: DreamColumn<NullablePrimitiveModel, 'jsonbData'>
      }

      await expect(bootWith(NullablePrimitiveModel)).rejects.toThrow(JSONDecoratorShapeAllowsNull)
    })

    it('throws when the app boots on an anyOf with a null branch', async () => {
      const deco = new Decorators<typeof NullableAnyOfModel>()

      class NullableAnyOfModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ anyOf: [{ type: 'object', properties: { hello: 'string' } }, { type: 'null' }] })
        public jsonbData: DreamColumn<NullableAnyOfModel, 'jsonbData'>
      }

      await expect(bootWith(NullableAnyOfModel)).rejects.toThrow(JSONDecoratorShapeAllowsNull)
    })

    it('throws when the app boots on an allOf whose every branch allows null', async () => {
      const deco = new Decorators<typeof NullableAllOfModel>()

      class NullableAllOfModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ allOf: [{ type: ['string', 'null'] }] })
        public requiredJsonbData: DreamColumn<NullableAllOfModel, 'requiredJsonbData'>
      }

      await expect(bootWith(NullableAllOfModel)).rejects.toThrow(
        /NullableAllOfModel#requiredJsonbData allows null/
      )
    })

    it('throws when the app boots on an allOf that allows null through nested compositions', async () => {
      const deco = new Decorators<typeof NestedNullableAllOfModel>()

      class NestedNullableAllOfModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({
          anyOf: [
            { type: 'integer' },
            {
              allOf: [
                { anyOf: [{ type: 'string' }, { type: 'null' }] },
                { allOf: [{ type: ['string', 'null'] }] },
              ],
            },
          ],
        })
        public requiredJsonbData: DreamColumn<NestedNullableAllOfModel, 'requiredJsonbData'>
      }

      await expect(bootWith(NestedNullableAllOfModel)).rejects.toThrow(JSONDecoratorShapeAllowsNull)
    })

    it('boots on a nullable `type` cast beside an allOf that rejects null, since the expanded shape that is enforced keeps only the allOf', async () => {
      const deco = new Decorators<typeof CastNullableTypeBesideAllOfModel>()

      class CastNullableTypeBesideAllOfModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: ['object', 'null'], allOf: [{ type: 'object' }] } as any)
        public jsonbData: DreamColumn<CastNullableTypeBesideAllOfModel, 'jsonbData'>
      }

      await expect(bootWith(CastNullableTypeBesideAllOfModel)).resolves.toBeInstanceOf(DreamApp)
    })

    it('allows an allOf with a branch that does not allow null, since no null matches every branch', async () => {
      const deco = new Decorators<typeof NonNullAllOfModel>()

      class NonNullAllOfModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({
          allOf: [
            { type: ['object', 'null'], properties: { hello: 'string' } },
            { type: 'object', properties: { goodbye: 'string' } },
          ],
        })
        public requiredJsonbData: DreamColumn<NonNullAllOfModel, 'requiredJsonbData'>
      }

      await expect(bootWith(NonNullAllOfModel)).resolves.toBeInstanceOf(DreamApp)
    })

    it('allows a nullable element shape on a json[]/jsonb[] column', async () => {
      const deco = new Decorators<typeof NullableElementModel>()

      class NullableElementModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: ['object', 'null'], properties: { hello: 'string' } })
        public favoriteJsonbs: DreamColumn<NullableElementModel, 'favoriteJsonbs'>
      }

      await expect(bootWith(NullableElementModel)).resolves.toBeInstanceOf(DreamApp)

      expect(NullableElementModel['jsonColumnShapes']).toEqual([
        {
          column: 'favoriteJsonbs',
          openapi: { type: ['object', 'null'], properties: { hello: 'string' } },
        },
      ])
    })

    it('allows null nested inside the shape', async () => {
      const deco = new Decorators<typeof NestedNullModel>()

      class NestedNullModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: 'object', properties: { hello: ['string', 'null'] } })
        public jsonData: DreamColumn<NestedNullModel, 'jsonData'>
      }

      await expect(bootWith(NestedNullModel)).resolves.toBeInstanceOf(DreamApp)
    })
  })

  // Dream's json setter stores a string as JSON text that is already encoded,
  // so a string value of a json/jsonb column (or of an element of a
  // json[]/jsonb[] column) cannot be saved and read back as that string
  context('with a shape that admits a string', () => {
    it('is a compile error, and throws when the app boots, for a top-level string type', async () => {
      const deco = new Decorators<typeof StringShapeModel>()

      class StringShapeModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error a @deco.JSON shape may not admit a string
        @deco.JSON({ type: 'string' })
        public jsonbData: DreamColumn<StringShapeModel, 'jsonbData'>
      }

      await expect(bootWith(StringShapeModel)).rejects.toThrow(JSONDecoratorShapeAdmitsString)
      await expect(bootWith(StringShapeModel)).rejects.toThrow(
        /StringShapeModel#jsonbData admits a string[\s\S]*already-encoded JSON text[\s\S]*wrap the string in an object/
      )
    })

    it('is a compile error, and throws when the app boots, for a string-valued primitive shorthand', async () => {
      const deco = new Decorators<typeof DateTimeShapeModel>()

      class DateTimeShapeModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error a @deco.JSON shape may not admit a string
        @deco.JSON('date-time')
        public jsonbData: DreamColumn<DateTimeShapeModel, 'jsonbData'>
      }

      await expect(bootWith(DateTimeShapeModel)).rejects.toThrow(JSONDecoratorShapeAdmitsString)
    })

    it('is a compile error, and throws when the app boots, for each shorthand that names a string format', async () => {
      // @ts-expect-error a @deco.JSON shape may not admit a string
      const bigintShape: JSONColumnShape = 'bigint'
      // @ts-expect-error a @deco.JSON shape may not admit a string
      const uuidShape: JSONColumnShape = 'uuid'
      // @ts-expect-error a @deco.JSON shape may not admit a string
      const datetimeShape: JSONColumnShape = 'datetime'
      // @ts-expect-error a @deco.JSON shape may not admit a string
      const timeShape: JSONColumnShape = { type: 'time' }
      // @ts-expect-error a @deco.JSON shape may not admit a string
      const timetzShape: JSONColumnShape = { type: 'timetz' }

      for (const shape of [bigintShape, uuidShape, datetimeShape, timeShape, timetzShape]) {
        const deco = new Decorators<typeof FormattedStringShapeModel>()

        class FormattedStringShapeModel extends ApplicationModel {
          public override get table() {
            return 'model_for_openapi_type_specs' as const
          }

          @deco.JSON(shape)
          public jsonbData: DreamColumn<FormattedStringShapeModel, 'jsonbData'>
        }

        await expect(bootWith(FormattedStringShapeModel)).rejects.toThrow(JSONDecoratorShapeAdmitsString)
      }
    })

    it('accepts an array of a shorthand that names a string format on a json/jsonb column', async () => {
      const deco = new Decorators<typeof FormattedStringArrayModel>()

      class FormattedStringArrayModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON('uuid[]')
        public jsonbData: DreamColumn<FormattedStringArrayModel, 'jsonbData'>
      }

      await expect(bootWith(FormattedStringArrayModel)).resolves.toBeInstanceOf(DreamApp)
    })

    it('throws when the app boots on an anyOf with a string branch', async () => {
      const deco = new Decorators<typeof StringAnyOfModel>()

      class StringAnyOfModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({
          anyOf: [
            { type: 'object', properties: { theme: { type: 'string', enum: ['light', 'dark'] } } },
            { type: 'string' },
          ],
        })
        public jsonbData: DreamColumn<StringAnyOfModel, 'jsonbData'>
      }

      await expect(bootWith(StringAnyOfModel)).rejects.toThrow(/StringAnyOfModel#jsonbData admits a string/)
    })

    it('throws when the app boots on a json[]/jsonb[] column whose elements may be strings', async () => {
      const deco = new Decorators<typeof StringElementModel>()

      class StringElementModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ oneOf: [{ type: 'integer' }, { allOf: [{ type: 'string' }, { type: 'string' }] }] })
        public favoriteJsonbs: DreamColumn<StringElementModel, 'favoriteJsonbs'>
      }

      await expect(bootWith(StringElementModel)).rejects.toThrow(JSONDecoratorShapeAdmitsString)
      await expect(bootWith(StringElementModel)).rejects.toThrow(
        /StringElementModel#favoriteJsonbs, a json\[\]\/jsonb\[\] column, admits a string as an element/
      )
    })

    // the driver sends an array inside the column's array as a further
    // dimension of it, so a string in one is stored as JSON text as well
    it('throws when the app boots on a json[]/jsonb[] column whose elements may be arrays that hold strings', async () => {
      const deco = new Decorators<typeof StringInArrayElementModel>()

      class StringInArrayElementModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({
          anyOf: [
            { type: 'integer' },
            { type: 'array', items: { type: 'array', items: { type: 'string' } } },
          ],
        })
        public favoriteJsonbs: DreamColumn<StringInArrayElementModel, 'favoriteJsonbs'>
      }

      await expect(bootWith(StringInArrayElementModel)).rejects.toThrow(
        /StringInArrayElementModel#favoriteJsonbs, a json\[\]\/jsonb\[\] column, admits a string as an element/
      )
    })

    it('throws when the app boots on a `type` cast beside an anyOf with a string branch, since the expanded shape that is enforced keeps only the anyOf', async () => {
      const deco = new Decorators<typeof CastTypeBesideStringAnyOfModel>()

      class CastTypeBesideStringAnyOfModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: 'integer', anyOf: ['string'] } as any)
        public jsonbData: DreamColumn<CastTypeBesideStringAnyOfModel, 'jsonbData'>
      }

      await expect(bootWith(CastTypeBesideStringAnyOfModel)).rejects.toThrow(
        /CastTypeBesideStringAnyOfModel#jsonbData admits a string/
      )
    })

    it('throws when the app boots on a shape with no type or composition, which admits anything', async () => {
      const deco = new Decorators<typeof UntypedShapeModel>()

      class UntypedShapeModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ description: 'anything' } as any)
        public jsonbData: DreamColumn<UntypedShapeModel, 'jsonbData'>
      }

      await expect(bootWith(UntypedShapeModel)).rejects.toThrow(JSONDecoratorShapeAdmitsString)
    })

    it('boots under bypassDreamIntegrityChecks, which the commands that regenerate the schema pass', async () => {
      const deco = new Decorators<typeof StringNotYetSyncedModel>()

      class StringNotYetSyncedModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ anyOf: [{ type: 'object', properties: { hello: 'string' } }, { type: 'string' }] })
        public jsonbData: DreamColumn<StringNotYetSyncedModel, 'jsonbData'>
      }

      await expect(
        bootWith(StringNotYetSyncedModel, { bypassDreamIntegrityChecks: true })
      ).resolves.toBeInstanceOf(DreamApp)
    })

    it('boots with object, array, number and boolean shapes, strings nested inside them, and an allOf with a branch that admits no string', async () => {
      const deco = new Decorators<typeof NonStringShapesModel>()

      class NonStringShapesModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: 'object', properties: { hello: 'string', when: 'date-time' } })
        public jsonbData: DreamColumn<NonStringShapesModel, 'jsonbData'>

        @deco.JSON({ type: 'array', items: { type: 'string' } })
        public jsonData: DreamColumn<NonStringShapesModel, 'jsonData'>

        @deco.JSON({ allOf: [{ anyOf: [{ type: 'string' }, { type: 'number' }] }, { type: 'number' }] })
        public requiredJsonbData: DreamColumn<NonStringShapesModel, 'requiredJsonbData'>

        @deco.JSON('number')
        public requiredJsonData: DreamColumn<NonStringShapesModel, 'requiredJsonData'>

        @deco.JSON({ anyOf: [{ type: 'boolean' }, { type: 'object', properties: { label: 'string' } }] })
        public favoriteJsonbs: DreamColumn<NonStringShapesModel, 'favoriteJsonbs'>

        // an element that is an array of objects, whose strings are inside the objects
        @deco.JSON({ type: 'array', items: { type: 'object', properties: { label: 'string' } } })
        public favoriteJsons: DreamColumn<NonStringShapesModel, 'favoriteJsons'>
      }

      await expect(bootWith(NonStringShapesModel)).resolves.toBeInstanceOf(DreamApp)
    })
  })

  context('with a shape that contains a reference', () => {
    it('is a compile error, and throws when the models load, for a reference at the top level', () => {
      const deco = new Decorators<typeof TopLevelRefModel>()

      class TopLevelRefModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error a @deco.JSON shape may not contain a reference
        @deco.JSON({ $serializer: UserSerializer })
        public jsonbData: DreamColumn<TopLevelRefModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(TopLevelRefModel)).toThrow(
        ModelDeclaredShapeContainsReference
      )
      expect(() => processDynamicallyDefinedModels(TopLevelRefModel)).toThrow(
        /@deco\.JSON on TopLevelRefModel#jsonbData[\s\S]*`\$serializer` at the top level of the shape[\s\S]*Remove @deco\.JSON from TopLevelRefModel#jsonbData[\s\S]*\{ openapi \}[\s\S]*`combining`/
      )
    })

    it('is a compile error, and throws when the models load, for a reference nested in the shape', () => {
      const deco = new Decorators<typeof NestedRefModel>()

      class NestedRefModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({
          type: 'object',
          properties: {
            // @ts-expect-error a @deco.JSON shape may not contain a reference
            owner: { type: 'array', items: { anyOf: [{ type: 'string' }, { $schema: 'Owner' }] } },
          },
        })
        public jsonbData: DreamColumn<NestedRefModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(NestedRefModel)).toThrow(
        /@deco\.JSON on NestedRefModel#jsonbData[\s\S]*`\$schema` at `properties\.owner\.items\.anyOf\[1\]`/
      )
    })

    it('is a compile error, and throws when the models load, for each kind of reference', () => {
      const deco = new Decorators<typeof EachRefModel>()

      class EachRefModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error a @deco.JSON shape may not contain a reference
        @deco.JSON({ type: 'object', additionalProperties: { $serializable: User } })
        public jsonbData: DreamColumn<EachRefModel, 'jsonbData'>

        // @ts-expect-error a @deco.JSON shape may not contain a reference
        @deco.JSON({ oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/Owner' }] })
        public jsonData: DreamColumn<EachRefModel, 'jsonData'>
      }

      expect(() => processDynamicallyDefinedModels(EachRefModel)).toThrow(
        /`\$serializable` at `additionalProperties`/
      )
    })

    it('throws when the models load for a reference smuggled past the types with a cast', () => {
      const deco = new Decorators<typeof CastRefModel>()

      class CastRefModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: 'object', properties: { owner: { $ref: '#/components/schemas/Owner' } } } as any)
        public jsonbData: DreamColumn<CastRefModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(CastRefModel)).toThrow(
        /@deco\.JSON on CastRefModel#jsonbData[\s\S]*`\$ref` at `properties\.owner`/
      )
    })

    it('is a compile error, and throws when the models load, for a `for:` sentinel, whatever its `combining` holds', () => {
      const deco = new Decorators<typeof ForSentinelModel>()

      class ForSentinelModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({
          // @ts-expect-error a @deco.JSON shape may not contain a `for:` sentinel
          for: Composition,
          only: [],
          combining: { extra: { $ref: '#/components/schemas/Nope' } },
        })
        public requiredJsonbData: DreamColumn<ForSentinelModel, 'requiredJsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(ForSentinelModel)).toThrow(
        ModelDeclaredShapeContainsReference
      )
      expect(() => processDynamicallyDefinedModels(ForSentinelModel)).toThrow(
        /@deco\.JSON on ForSentinelModel#requiredJsonbData[\s\S]*`for:` sentinel at the top level of the shape/
      )
    })

    it('throws when the models load for a `for:` sentinel nested in the shape past the types with a cast', () => {
      const deco = new Decorators<typeof NestedForSentinelModel>()

      class NestedForSentinelModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: 'array', items: { anyOf: [{ type: 'string' }, { for: Composition }] } } as any)
        public jsonbData: DreamColumn<NestedForSentinelModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(NestedForSentinelModel)).toThrow(
        /`for:` sentinel at `items\.anyOf\[1\]`/
      )
    })

    it('throws when the models load for a reference in an `as const` constant, which the types do not catch', () => {
      const shapeWithRef = {
        type: 'object',
        properties: { owner: { type: 'string', $schema: 'Owner' } },
      } as const

      const deco = new Decorators<typeof ConstRefModel>()

      class ConstRefModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON(shapeWithRef)
        public jsonbData: DreamColumn<ConstRefModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(ConstRefModel)).toThrow(
        /`\$schema` at `properties\.owner`/
      )
    })

    it('accepts a property named like a reference keyword, which is not a reference', () => {
      const deco = new Decorators<typeof RefNamedPropertyModel>()

      class RefNamedPropertyModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: 'object', properties: { $ref: 'string' } })
        public jsonbData: DreamColumn<RefNamedPropertyModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(RefNamedPropertyModel)).not.toThrow()
    })
  })

  context('with a shape that names a type Dream does not recognize', () => {
    it('is a compile error, and throws when the models load, for a name in `properties`', () => {
      const deco = new Decorators<typeof PropertyTypoModel>()

      class PropertyTypoModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error a @deco.JSON shape names only Dream's shorthands
        @deco.JSON({ type: 'object', properties: { count: 'interger' } })
        public jsonbData: DreamColumn<PropertyTypoModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(PropertyTypoModel)).toThrow(
        ModelDeclaredShapeNamesUnrecognizedType
      )
      expect(() => processDynamicallyDefinedModels(PropertyTypoModel)).toThrow(
        /@deco\.JSON on PropertyTypoModel#jsonbData names a type\nDream does not recognize: 'interger' at `properties\.count`[\s\S]*Did you mean 'integer'\?/
      )
    })

    it('throws when the models load for a name in `additionalProperties`', () => {
      const deco = new Decorators<typeof AdditionalPropertiesTypoModel>()

      class AdditionalPropertiesTypoModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: 'object', additionalProperties: 'nmber' } as any)
        public jsonbData: DreamColumn<AdditionalPropertiesTypoModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(AdditionalPropertiesTypoModel)).toThrow(
        /'nmber' at `additionalProperties`[\s\S]*Did you mean 'number'\?/
      )
    })

    it('throws when the models load for a name in an `anyOf` branch', () => {
      const deco = new Decorators<typeof AnyOfTypoModel>()

      class AnyOfTypoModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ anyOf: [{ type: 'object' }, 'boolen[]'] } as any)
        public jsonbData: DreamColumn<AnyOfTypoModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(AnyOfTypoModel)).toThrow(
        /'boolen\[\]' at `anyOf\[1\]`[\s\S]*Did you mean 'boolean\[\]'\?/
      )
    })

    it('throws when the models load for a name deep in the shape', () => {
      const deco = new Decorators<typeof DeepTypoModel>()

      class DeepTypoModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error a @deco.JSON shape names only Dream's shorthands
        @deco.JSON({
          type: 'array',
          items: { type: 'object', properties: { tags: { type: 'array', items: { type: 'strin' } } } },
        })
        public jsonbData: DreamColumn<DeepTypoModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(DeepTypoModel)).toThrow(
        /'strin' at `items\.properties\.tags\.items\.type`[\s\S]*Did you mean 'string'\?/
      )
    })

    it('throws when the models load for a name given to a property named `oneOf`, reading it as a property', () => {
      const deco = new Decorators<typeof CombinatorNamedPropertyTypoModel>()

      class CombinatorNamedPropertyTypoModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @deco.JSON({ type: 'object', properties: { oneOf: 'dat' } } as any)
        public jsonbData: DreamColumn<CombinatorNamedPropertyTypoModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(CombinatorNamedPropertyTypoModel)).toThrow(
        /'dat' at `properties\.oneOf`[\s\S]*Did you mean 'date'\?/
      )
    })
  })

  context('with a value that is not a shape', () => {
    it('is a compile error, and throws when the models load, for no shape at all, saying to declare an object shape', () => {
      const deco = new Decorators<typeof NoShapeModel>()

      class NoShapeModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error @deco.JSON requires a shape
        @deco.JSON()
        public jsonbData: DreamColumn<NoShapeModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(NoShapeModel)).toThrow(ModelDeclaredShapeIsNotAShape)
      expect(() => processDynamicallyDefinedModels(NoShapeModel)).toThrow(
        /The shape passed to @deco\.JSON on NoShapeModel#jsonbData is not a shape: it is undefined\.[\s\S]*Declare the column's shape in @deco\.JSON on NoShapeModel#jsonbData as an object shape,\nsuch as `@deco\.JSON\(\{ type: 'object', properties: \{ \.\.\. \} \}\)`\. @deco\.JSON refuses\na shape that admits a string\./
      )
    })

    it('is a compile error, and throws when the models load, for null', () => {
      const deco = new Decorators<typeof NullShapeModel>()

      class NullShapeModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        // @ts-expect-error a @deco.JSON shape may not be null
        @deco.JSON(null)
        public jsonbData: DreamColumn<NullShapeModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(NullShapeModel)).toThrow(
        /@deco\.JSON on NullShapeModel#jsonbData is not a shape: it is null\./
      )
    })

    it('throws when the models load for a number or a boolean passed with a cast', () => {
      const numberDeco = new Decorators<typeof NumberShapeModel>()

      class NumberShapeModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @numberDeco.JSON(0 as any)
        public jsonbData: DreamColumn<NumberShapeModel, 'jsonbData'>
      }

      const booleanDeco = new Decorators<typeof BooleanShapeModel>()

      class BooleanShapeModel extends ApplicationModel {
        public override get table() {
          return 'model_for_openapi_type_specs' as const
        }

        @booleanDeco.JSON(true as any)
        public jsonbData: DreamColumn<BooleanShapeModel, 'jsonbData'>
      }

      expect(() => processDynamicallyDefinedModels(NumberShapeModel)).toThrow(
        /@deco\.JSON on NumberShapeModel#jsonbData is not a shape: it is the number 0\./
      )
      expect(() => processDynamicallyDefinedModels(BooleanShapeModel)).toThrow(
        /@deco\.JSON on BooleanShapeModel#jsonbData is not a shape: it is the boolean true\./
      )
    })
  })

  // type tests are all intentionally skipped. Instead, add @ts-expect-error
  // comments, which will become invalid if the type errors stop raising
  context('type tests', () => {
    it.skip('accepts minItems, maxItems and uniqueItems on every array form, and on no other shape', () => {
      const deco = new Decorators<typeof Composition>()

      deco.JSON({ type: 'array', items: { type: 'integer' }, minItems: 1, maxItems: 3, uniqueItems: true })
      deco.JSON({ type: ['array', 'null'], items: { type: 'integer' }, maxItems: 3 })
      deco.JSON({ type: 'integer[]', minItems: 1, maxItems: 3, uniqueItems: true })
      deco.JSON({ type: ['string[]', 'null'], maxItems: 3 })
      deco.JSON({ type: 'object', properties: { tags: { type: 'string[]', maxItems: 3 } } })

      // @ts-expect-error only an array shape has maxItems
      deco.JSON({ type: 'integer', maxItems: 3 })
      // @ts-expect-error only an array shape has minItems
      deco.JSON({ type: 'boolean', minItems: 1 })
      // @ts-expect-error only an array shape has uniqueItems
      deco.JSON({ type: 'json', uniqueItems: true })
      // @ts-expect-error only an array shape has maxItems
      deco.JSON({ type: 'object', maxItems: 3 })
      // @ts-expect-error only an array shape has maxItems
      deco.JSON({ anyOf: [{ type: 'integer[]' }], maxItems: 3 })
      // @ts-expect-error only an array shape has minItems
      deco.JSON({ allOf: [{ type: 'integer[]' }], minItems: 1 })
      // @ts-expect-error only an array shape has uniqueItems
      deco.JSON({ allOf: [{ type: 'integer[]' }], uniqueItems: true })
      // @ts-expect-error maxItems is a number
      deco.JSON({ type: 'integer[]', maxItems: '3' })
    })
  })
})
