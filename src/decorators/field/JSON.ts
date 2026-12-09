import Dream from '../../Dream.js'
import JSONDecoratorRequiresJsonColumn from '../../errors/JSONDecoratorRequiresJsonColumn.js'
import JSONDecoratorShapeAdmitsString from '../../errors/JSONDecoratorShapeAdmitsString.js'
import JSONDecoratorShapeAllowsNull from '../../errors/JSONDecoratorShapeAllowsNull.js'
import ModelDeclaredShapeContainsReference from '../../errors/ModelDeclaredShapeContainsReference.js'
import ModelDeclaredShapeIsNotAShape, {
  isDeclarableShape,
} from '../../errors/ModelDeclaredShapeIsNotAShape.js'
import ModelDeclaredShapeNamesUnrecognizedType from '../../errors/ModelDeclaredShapeNamesUnrecognizedType.js'
import expandOpenapiShorthand from '../../openapi/expandOpenapiShorthand.js'
import {
  OpenapiSchemaBodyShorthandWithoutRefs,
  OpenapiSchemaCommonFields,
  OpenapiSchemaInteger,
  OpenapiSchemaNull,
  OpenapiSchemaNumber,
  OpenapiSchemaShorthandPrimitiveArray,
  OpenapiSchemaShorthandPrimitiveGeneric,
  OpenapiShorthandPrimitiveBaseTypes,
} from '../../types/openapi.js'
import { DecoratorContext } from '../DecoratorContextType.js'
import { markDeclarationInMetadata } from '../helpers/declarationMetadata.js'
import findOpenapiShapeReference from '../helpers/findOpenapiShapeReference.js'
import findUnrecognizedOpenapiTypeName from '../helpers/findUnrecognizedOpenapiTypeName.js'
import registerOnce from '../helpers/registerOnce.js'
import { validatesImplementation } from './validation/Validates.js'

const JSON_DB_TYPES = ['json', 'jsonb', 'json[]', 'jsonb[]']

/**
 * The decorator metadata key under which `@deco.JSON` records the columns a
 * class declares itself, read by `STI()` to refuse `@deco.JSON` on an STI
 * child.
 */
export const JSON_DECLARATION_METADATA_KEY = Symbol('dream:jsonDeclarationNames')

/**
 * The implementation behind `@deco.JSON`, documented on `Decorators#JSON`.
 *
 * Registers the declared shape under `jsonColumnShapes` (never
 * `virtualAttributes`: the decorated property is a real column, so readers
 * keep applying the column's nullability and array-ness), registers the
 * `declaredShape` validation that checks the column's value against it on
 * every save, and refuses, when
 * models are initialized at boot, a value that is not a shape, a shape that
 * contains a reference, or a shape that names a type Dream does not recognize
 * (each one that got past the types). It also marks the declaration on the class's decorator
 * metadata, so `STI()` refuses it on an STI child when the child class is
 * defined.
 *
 * The refusals that read the generated schema (a property that is not a
 * json/jsonb column, a shape that declares null for a non-array column, a
 * shape that admits a string) are not made here but by
 * `validateJsonColumnShapes`, which `DreamApp#init` runs with its other
 * checks of the models against the schema.
 */
export default function JSONDecorator(shape: JSONColumnShape): any {
  return function (_: undefined, context: DecoratorContext) {
    const key = context.name

    markDeclarationInMetadata(context, JSON_DECLARATION_METADATA_KEY)

    context.addInitializer(function (this: Dream) {
      const dreamClass: typeof Dream = this.constructor as typeof Dream
      if (!dreamClass['globallyInitializingDecorators']) return

      if (!isDeclarableShape(shape))
        throw new ModelDeclaredShapeIsNotAShape(dreamClass, '@deco.JSON', key, shape)

      const reference = findOpenapiShapeReference(shape)
      if (reference)
        throw new ModelDeclaredShapeContainsReference(
          dreamClass,
          '@deco.JSON',
          key,
          reference.key,
          reference.path
        )

      const unrecognized = findUnrecognizedOpenapiTypeName(shape)
      if (unrecognized)
        throw new ModelDeclaredShapeNamesUnrecognizedType(
          dreamClass,
          '@deco.JSON',
          key,
          unrecognized.typeName,
          unrecognized.path,
          unrecognized.inTypeKeyword,
          unrecognized.closestRecognizedName
        )

      registerOnce(
        dreamClass,
        'jsonColumnShapes',
        { column: key, openapi: shape } satisfies JSONColumnShapeStatement,
        (existing, entry) => existing.column === entry.column
      )

      // every class, an STI child included (whose initialization runs this
      // initializer of its base), registers the check of the column's value
      // against the shape on its own `validations`, so the check runs on
      // every save of the base and of each child
      validatesImplementation(this, key, 'declaredShape')
    })
  }
}

/**
 * Refuses each `@deco.JSON` on `dreamClass` whose property is not a json/jsonb
 * column, whose shape declares null for a column that is not an array, or
 * whose shape admits a string (for a json[]/jsonb[] column, as an element, or
 * inside an element that is an array).
 *
 * A string is refused because Dream stores a string given for a json/jsonb
 * value as already-encoded JSON text, so a string value cannot round-trip:
 * `'{"admin":true}'` is saved and read back as an object, and `'hello'` is
 * not JSON and fails the `declaredShape` validation when it is saved. A shape
 * that admits a string would let a client store any JSON value by sending it
 * encoded, past the shape.
 *
 * These refusals read the generated schema, so `DreamApp#init` runs this with
 * its other checks of the models against the schema, which the commands that
 * regenerate the schema (`sync`, `db:migrate`, `g:migration`) bypass with
 * `bypassDreamIntegrityChecks`: until they regenerate it, the schema they boot
 * against need not have a column that was just added or changed.
 */
export function validateJsonColumnShapes(dreamClass: typeof Dream) {
  // an STI child's shapes are its base's (`@deco.JSON` on an STI child is
  // refused), so they are checked, and named, on the base
  if (dreamClass['isSTIChild']) return

  const columns = dreamClass.prototype.schema[dreamClass.table]?.['columns'] as
    | Record<string, { dbType: string; isArray: boolean } | undefined>
    | undefined

  for (const { column, openapi } of dreamClass['jsonColumnShapes']) {
    const columnMetadata = columns?.[column]

    if (!columnMetadata || !JSON_DB_TYPES.includes(columnMetadata.dbType))
      throw new JSONDecoratorRequiresJsonColumn(dreamClass, column, columnMetadata?.dbType ?? null)

    // on a json[]/jsonb[] column the shape describes each element, and an
    // element may be null whether or not the column is
    if (!columnMetadata.isArray && shapeAllowsNull(openapi))
      throw new JSONDecoratorShapeAllowsNull(dreamClass, column)

    // on a json[]/jsonb[] column the shape describes each element, which is
    // stored the same way, so it is refused there too, at any depth of arrays
    // (see schemaAdmitsStringElement)
    const schema = expandOpenapiShorthand(openapi)
    if (columnMetadata.isArray ? schemaAdmitsStringElement(schema) : schemaAdmitsString(schema))
      throw new JSONDecoratorShapeAdmitsString(dreamClass, column, columnMetadata.isArray)
  }
}

/**
 * Whether the shape itself admits a string, by JSON Schema, read from the
 * shape as expanded (the schema that is enforced and rendered): a string must
 * get past every keyword the expanded shape has, so its `type` must admit one,
 * its `enum` list one, every `allOf` branch admit one and some `anyOf` and
 * `oneOf` branch admit one. A shape with none of these admits anything. As in
 * `shapeAllowsNull`, `properties` and `items` are never read: a string inside
 * the shape is not a string value of the column.
 */
function schemaAdmitsString(schema: unknown): boolean {
  if (!schema || typeof schema !== 'object') return false

  const {
    type,
    enum: enumValues,
    allOf,
    anyOf,
    oneOf,
  } = schema as {
    type?: unknown
    enum?: unknown
    allOf?: unknown
    anyOf?: unknown
    oneOf?: unknown
  }

  if (type !== undefined && !(type === 'string' || (Array.isArray(type) && type.includes('string'))))
    return false
  if (Array.isArray(enumValues) && !enumValues.some(value => typeof value === 'string')) return false
  if (Array.isArray(allOf) && !allOf.every(schemaAdmitsString)) return false

  return [anyOf, oneOf].every(branches => !Array.isArray(branches) || branches.some(schemaAdmitsString))
}

/**
 * Whether the schema of a json[]/jsonb[] column's element admits a string as
 * an element of the column: itself, or inside an element that is an array, at
 * any depth. The driver sends an array inside the column's array as a further
 * dimension of it, not as a JSON array, so a string in one is stored as
 * already-encoded JSON text too. Where a shape may be an array is not worked
 * out: any `items`, and any `allOf`, `anyOf` or `oneOf` branch, is searched.
 */
function schemaAdmitsStringElement(schema: unknown): boolean {
  if (!schema || typeof schema !== 'object') return false
  if (schemaAdmitsString(schema)) return true

  const { items, allOf, anyOf, oneOf } = schema as {
    items?: unknown
    allOf?: unknown
    anyOf?: unknown
    oneOf?: unknown
  }

  return (
    schemaAdmitsStringElement(items) ||
    [allOf, anyOf, oneOf].some(
      branches => Array.isArray(branches) && branches.some(schemaAdmitsStringElement)
    )
  )
}

/**
 * Whether the shape itself admits null, read from the shape as expanded (the
 * schema that is enforced and rendered). Only the expanded shape's own `type`
 * and compositions are read, never its `properties` or `items`: a nullable
 * property or element inside the shape is not a null value of the column.
 */
function shapeAllowsNull(shape: JSONColumnShape): boolean {
  return schemaAllowsNull(expandOpenapiShorthand(shape))
}

function schemaAllowsNull(schema: unknown): boolean {
  if (!schema || typeof schema !== 'object') return false

  const { type, allOf, anyOf, oneOf } = schema as {
    type?: unknown
    allOf?: unknown
    anyOf?: unknown
    oneOf?: unknown
  }

  if (type === 'null' || (Array.isArray(type) && type.includes('null'))) return true

  // a value matches an allOf only when it matches every branch, so null
  // passes one only when every branch admits it
  if (Array.isArray(allOf) && allOf.length > 0 && allOf.every(schemaAllowsNull)) return true

  return [anyOf, oneOf].some(branches => Array.isArray(branches) && branches.some(schemaAllowsNull))
}

// the shorthand types that expand to `type: 'string'` ('decimal' expands to a
// number and 'json' to an object), which the types refuse for `@deco.JSON`
type StringShorthandType =
  | 'string'
  | 'date'
  | 'date-time'
  | 'datetime'
  | 'time'
  | 'timetz'
  | 'bigint'
  | 'uuid'
type NonStringShorthandBaseType = Exclude<OpenapiShorthandPrimitiveBaseTypes, StringShorthandType>
type NonStringShorthandType =
  | NonStringShorthandBaseType
  | [NonStringShorthandBaseType, 'null']
  | ['null', NonStringShorthandBaseType]

/**
 * The shape `@deco.JSON` accepts: any shape without a reference, except one
 * whose own type is a string (`'string'`, a shorthand that expands to one,
 * such as `'date'` or `'uuid'`, or `{ type: 'string' }`), which
 * `validateJsonColumnShapes` refuses at boot. A
 * string reached through a composition (an `anyOf` or `oneOf` branch) is not a
 * compile error, only refused at boot. `Exclude` takes out every member whose
 * `type` is a primitive (string, integer, number, null, the generic shorthand
 * and the array shorthands); the non-string ones, every array shorthand among
 * them, are added back.
 */
export type JSONColumnShape =
  | NonStringShorthandType
  | Exclude<OpenapiSchemaBodyShorthandWithoutRefs, OpenapiSchemaShorthandPrimitiveGeneric>
  | OpenapiSchemaInteger
  | OpenapiSchemaNumber
  | OpenapiSchemaNull
  | OpenapiSchemaCommonFields<{ type: NonStringShorthandType }>
  | OpenapiSchemaShorthandPrimitiveArray

/**
 * The decorator returned by `deco.JSON(shape)`. It accepts only a class field
 * named after one of the model's json/jsonb columns, so decorating any other
 * property is a compile error.
 */
export type JSONColumnDecorator<ColumnName extends string> = (
  value: undefined,
  context: ClassFieldDecoratorContext<any, any> & { name: ColumnName }
) => void

export interface JSONColumnShapeStatement {
  column: string
  openapi: JSONColumnShape
}
