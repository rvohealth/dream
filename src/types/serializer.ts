import Dream from '../Dream.js'
import { RoundingPrecision } from '../helpers/round.js'
import DreamSerializerBuilder from '../serializer/builders/DreamSerializerBuilder.js'
import ObjectSerializerBuilder from '../serializer/builders/ObjectSerializerBuilder.js'
import {
  DreamJSONDecoratedColumns,
  DreamOrViewModelSerializerKey,
  DreamSerializable,
  DreamSerializableArray,
  DreamVirtualColumns,
  NonJsonDreamColumnNames,
  ViewModel,
  ViewModelClass,
} from './dream.js'
import { OpenapiDescription, OpenapiSchemaBodyShorthand, OpenapiShorthandPrimitiveTypes } from './openapi.js'

export type SerializerCasing = 'camel' | 'snake'
export type DreamsOrSerializersOrViewModels = DreamSerializable | DreamSerializableArray

export interface InternalAnyTypedSerializerAttribute {
  type: 'attribute'
  name: string
  options: Partial<NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption>
}

export interface InternalAnyTypedSerializerDelegatedAttribute {
  type: 'delegatedAttribute'
  targetName: string
  name: string
  options: {
    as?: string
    default?: any
    openapi?: OpenapiSchemaBodyShorthand | OpenapiShorthandPrimitiveTypes
    required?: false
    precision?: RoundingPrecision
    optional?: boolean
  }
}

export interface InternalAnyTypedSerializerCustomAttribute {
  type: 'customAttribute'
  name: string
  fn: (x?: any, y?: any) => any
  options: {
    openapi: CustomAttributeOpenapi
    required?: false
    flatten?: boolean
  }
}

export interface InternalAnyRendersOneOrManyOpts {
  as?: string
  dreamClass?: typeof Dream
  viewModelClass?: ViewModelClass
  serializer?: DreamModelSerializerType | SimpleObjectSerializerType
  serializerKey?: string
}

/**
 * @internal
 *
 * How serializer resolution arrived at the class it is resolving against, threaded down to the
 * errors raised when that resolution fails so the message can say *how* it got there rather than
 * only which class it landed on.
 *
 * Every field is optional because the paths that resolve serializers do not all know the same
 * things, and a message prints only what its own path has: the three root entry points
 * (`Dream.serializationMap`, `Dream.displaySerialization`, `buildSerializerPreloadPaths`) resolve
 * with no edge at all, `SerializerRenderer` has no serializer object in scope to name as the
 * declarer, and an STI base is only recorded where expanding one produced the class the error
 * names. The serializer key is not here because it is already an argument of resolution, so every
 * error that renders this context has it in hand.
 */
export interface SerializerResolutionContext {
  edge?: SerializerResolutionEdge
  /**
   * The STI base whose expansion produced the class the error names. Absent when the class was
   * resolved directly rather than reached through `expandStiClasses`.
   */
  stiBase?: string
}

/**
 * @internal
 *
 * The `rendersOne`/`rendersMany` that led resolution to the failing class.
 */
export interface SerializerResolutionEdge {
  type: 'rendersOne' | 'rendersMany'
  associationName: string
  /**
   * The global name of the serializer that declares the edge. In scope while preload paths and
   * serialization maps are built, and absent at render time, where the renderer holds the rendered
   * attribute but not the serializer that declared it.
   */
  declaredBy?: string | undefined
}

export interface InternalAnyTypedSerializerRendersOne<
  DataType,
  AttributeName extends keyof DataType & string = keyof DataType & string,
> {
  type: 'rendersOne'
  name: AttributeName
  options: InternalAnyRendersOneOrManyOpts & {
    flatten?: boolean
    optional?: boolean
  }
}

export interface InternalAnyTypedSerializerRendersMany<
  DataType,
  AttributeName extends keyof DataType & string = keyof DataType & string,
> {
  type: 'rendersMany'
  name: AttributeName
  options: InternalAnyRendersOneOrManyOpts
}

export type AutomaticSerializerAttributeOptions = {
  as?: string
  default?: any
  openapi?: OpenapiDescription
  precision?: RoundingPrecision
  required?: false
}

export type AutomaticSerializerAttributeOptionsForType = {
  as?: string
  openapi?: OpenapiDescription & {
    type?: 'string'
    enum?: string[] | Readonly<string[]>
  }
}

export type SerializerAttributeOptionsForVirtualColumn = {
  as?: string
  default?: any
  openapi?: OpenapiDescription | OpenapiSchemaBodyShorthand | OpenapiShorthandPrimitiveTypes
  required?: false
}

/**
 * The options of `attribute` and `delegatedAttribute` on a json/jsonb column whose shape
 * is declared with `@deco.JSON`: the shape comes from the model, so `openapi` takes only
 * a description.
 */
export type SerializerAttributeOptionsForJSONDecoratedColumn = {
  as?: string
  default?: any
  openapi?: OpenapiDescription
  required?: false
}

export type NonAutomaticSerializerAttributeOptions = {
  as?: string
  default?: any
  openapi: OpenapiSchemaBodyShorthand | OpenapiShorthandPrimitiveTypes
  required?: false
}

export type NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption =
  NonAutomaticSerializerAttributeOptions & {
    // I tried a lot to get this type to disallow precision unless openapi were decimal/decimal[], but
    // it always allowed decimal even with { openapi: 'string', precision: 7 },
    // so I'm keeping it simple (some of what I tried removed decimal/decimal[] as a suggested type for
    // openapi, which is undesirable)
    precision?: RoundingPrecision
  }

/**
 * The options argument of `DreamSerializer#delegatedAttribute`. A Dream model's non-json
 * column infers its OpenAPI shape, and a json/jsonb column declared with `@deco.JSON`
 * takes its shape from that declaration, so for either the `openapi` takes only a
 * description and the argument may be left out. Any other json/jsonb column, or a
 * non-Dream target, has no shape to infer, so the argument is required and its `openapi`
 * takes a full shape.
 */
export type DelegatedAttributeOptionsArgs<AssociatedModelType, TargetAttributeName> =
  DelegatedAttributeOptions<AssociatedModelType, TargetAttributeName> extends infer Options
    ? Partial<Options> extends Options
      ? [options?: Options]
      : [options: Options]
    : never

type DelegatedAttributeOptions<AssociatedModelType, TargetAttributeName> = AssociatedModelType extends Dream
  ? TargetAttributeName extends NonJsonDreamColumnNames<AssociatedModelType> &
      keyof AssociatedModelType &
      'type'
    ? AutomaticSerializerAttributeOptionsForType & {
        optional?: boolean
        required?: false
      }
    : TargetAttributeName extends DreamVirtualColumns<AssociatedModelType>[number]
      ? SerializerAttributeOptionsForVirtualColumn & { optional?: boolean }
      : TargetAttributeName extends DreamJSONDecoratedColumns<AssociatedModelType>[number]
        ? SerializerAttributeOptionsForJSONDecoratedColumn & { optional?: boolean }
        : TargetAttributeName extends NonJsonDreamColumnNames<AssociatedModelType> &
              keyof AssociatedModelType &
              string
          ? AutomaticSerializerAttributeOptions & { optional?: boolean }
          : NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption & {
              optional?: boolean
            }
  : NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption & { optional?: boolean }

/**
 * Whether the property a `DreamSerializer#rendersOne` or `DreamSerializer#rendersMany` names
 * may be an association, whose serializer Dream infers from the associated model. Any other
 * property needs a `serializer` (or a `viewModelClass`).
 *
 * The associations of a base model with no table are known only on the models that extend it,
 * and those of a hand-written data type not at all, so there any property holding a model may
 * be one.
 */
type MayBeAssociation<DataType, AttributeName, AssociatedModelType> = [DataType] extends [Dream]
  ? string extends DataType['table']
    ? HoldsModel<AssociatedModelType>
    : [AttributeName] extends [AssociationNamesOfTables<DataType['schema'], DataType['table']>]
      ? true
      : false
  : HoldsModel<AssociatedModelType>

type HoldsModel<AssociatedModelType> = [AssociatedModelType] extends [Dream] ? true : false

// distributes over `TableName`, since the `table` of a base model may be a union of its
// children's tables
type AssociationNamesOfTables<Schema, TableName> = TableName extends keyof Schema
  ? keyof Schema[TableName]['associations' & keyof Schema[TableName]]
  : never

/**
 * Whether a property's type holds an array in every case, as a `HasMany` does, so that
 * `rendersOne` cannot render it. A type that admits a single value too, such as `any`, `object`
 * or `Pet | Pet[]`, does not.
 */
type HoldsOnlyArray<PropertyType> = [OneOrMany<NonNullable<PropertyType>>] extends ['many'] ? true : false

/**
 * Whether a property's type holds a single value in every case, as a `BelongsTo` and a `HasOne`
 * do, so that `rendersMany` cannot render it. A type that admits an array too, such as `any`,
 * `object` or `Pet | Pet[]`, does not.
 */
type HoldsOnlyOne<PropertyType> = [OneOrMany<NonNullable<PropertyType>>] extends ['one'] ? true : false

// distributes over the members of a union, so one that holds both resolves to both
type OneOrMany<PropertyType> = [PropertyType] extends [never]
  ? 'one' | 'many'
  : PropertyType extends readonly unknown[]
    ? 'many'
    : unknown[] extends PropertyType
      ? 'one' | 'many'
      : 'one'

/**
 * The arguments of `DreamSerializer#rendersOne`: a union with one `[name, options]` for each
 * property `AttributeName` names, except one that holds only arrays. When a call gives only the
 * model type argument, `AttributeName` is every property of the model, and the union is what
 * holds the call to the options of the property it names.
 */
export type RendersOneArgs<DataType, AttributeName extends keyof DataType> = ArgsOrMessage<
  AttributeName extends unknown
    ? HoldsOnlyArray<DataType[AttributeName]> extends true
      ? never
      : RendersArgs<DataType, AttributeName, NonNullable<DataType[AttributeName]>, RendersOneOptions>
    : never,
  'rendersOne renders a single value: render an array with rendersMany, or something computed from it with a view model (viewModelClass), preloading the association separately'
>

/**
 * The arguments of `DreamSerializer#rendersMany`: like `RendersOneArgs`, a union with one
 * `[name, options]` for each property `AttributeName` names, except one that holds only a single
 * value.
 */
export type RendersManyArgs<DataType, AttributeName extends keyof DataType> = ArgsOrMessage<
  AttributeName extends unknown
    ? HoldsOnlyOne<DataType[AttributeName]> extends true
      ? never
      : RendersArgs<DataType, AttributeName, ElementModel<DataType[AttributeName]>, RendersManyOptions>
    : never,
  'rendersMany renders an array: render a single value with rendersOne'
>

// when the method can render none of the properties named, the message takes the place of the
// name, so that the compile error is the one on the name and says what is wrong with the property
type ArgsOrMessage<Args, Message> = [Args] extends [never] ? [name: Message, options?: unknown] : Args

type ElementModel<PropertyType> =
  NonNullable<PropertyType> extends (Dream | ViewModel)[]
    ? NonNullable<PropertyType> extends (infer U)[]
      ? U
      : object
    : object

// the options may be left out only for a property that may be an association
type RendersArgs<DataType, AttributeName, AssociatedModelType, BaseOptions> =
  MayBeAssociation<DataType, AttributeName, AssociatedModelType> extends true
    ? [
        name: AttributeName,
        options?: (BaseOptions & SerializerOptions<AssociatedModelType, true>) | undefined,
      ]
    : [name: AttributeName, options: BaseOptions & SerializerOptions<AssociatedModelType, false>]

type SerializerOptions<AssociatedModelType, IsAssociation> = AssociatedModelType extends Dream
  ? IsAssociation extends true
    ? { serializerKey?: DreamOrViewModelSerializerKey<AssociatedModelType> } | { serializer?: SerializerType }
    : { serializer: SerializerType }
  : AssociatedModelType extends ViewModel
    ?
        | {
            viewModelClass: ViewModelClass
            serializerKey?: DreamOrViewModelSerializerKey<AssociatedModelType>
          }
        | { serializer: SerializerType }
    : { serializer: SerializerType }

interface RendersOneOptions {
  /**
   * Rename the association key in the serialized output.
   */
  as?: string

  /**
   * If `true`, the rendered association's attributes are merged directly into
   * the parent object instead of being nested under the association key. A key
   * the parent shares with the association takes the value of whichever is
   * declared later, or keeps the earlier value when the later declaration leaves
   * it unrendered, and each key its serializer requires renders, as `null`
   * wherever the association does not supply it. See the `flatten` option of
   * `rendersOne`.
   */
  flatten?: boolean

  /**
   * If `true`, the association is treated as nullable in the OpenAPI spec,
   * allowing `null` when the association doesn't resolve. By default,
   * `rendersOne` expects the association to be present. Set this to `true`
   * for associations that may not exist, such as passthrough-conditional
   * HasOne associations.
   *
   * ```ts
   * .rendersOne('currentUserFavorite', { optional: true })
   * ```
   */
  optional?: boolean
}

interface RendersManyOptions {
  /**
   * Rename the association key in the serialized output.
   */
  as?: string
}

type CustomAttributeOpenapi = OpenapiSchemaBodyShorthand | OpenapiShorthandPrimitiveTypes

/**
 * The options of `customAttribute`. The callback's return value renders as is, so there is
 * no `as`, `default` or `precision`. With `flatten: true`, `openapi` may be anything but a
 * serializer ref with `many: true`: flattening spreads one object's properties into the
 * parent, and a list has none to spread.
 */
export type CustomAttributeOptions =
  | { openapi: CustomAttributeOpenapi; required?: false; flatten?: false }
  | { openapi: OpenapiForFlattening<CustomAttributeOpenapi>; required?: false; flatten: true }

type OpenapiForFlattening<Openapi> = Openapi extends unknown
  ? 'many' extends keyof Openapi
    ? Omit<Openapi, 'many'> & { many?: false }
    : Openapi
  : never

export type DreamModelSerializerType = (data: any, passthroughData?: any) => DreamSerializerBuilder<any, any>

export type SimpleObjectSerializerType = (
  data: any,
  passthroughData?: any
) => ObjectSerializerBuilder<any, any>

export type SerializerType = DreamModelSerializerType | SimpleObjectSerializerType
