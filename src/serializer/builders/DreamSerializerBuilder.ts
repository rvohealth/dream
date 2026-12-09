import Dream from '../../Dream.js'
import {
  DreamJSONDecoratedColumns,
  DreamOrViewModelSerializerKey,
  DreamVirtualColumns,
  NonJsonDreamColumnNames,
  ViewModel,
  ViewModelClass,
} from '../../types/dream.js'
import {
  AutomaticSerializerAttributeOptions,
  AutomaticSerializerAttributeOptionsForType,
  CustomAttributeOptions,
  DelegatedAttributeOptionsArgs,
  HoldsOnlyArray,
  HoldsOnlyOne,
  InternalAnyTypedSerializerAttribute,
  InternalAnyTypedSerializerCustomAttribute,
  InternalAnyTypedSerializerDelegatedAttribute,
  InternalAnyTypedSerializerRendersMany,
  InternalAnyTypedSerializerRendersOne,
  MayBeAssociation,
  NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption,
  RendersOptionsArgs,
  SerializerAttributeOptionsForJSONDecoratedColumn,
  SerializerAttributeOptionsForVirtualColumn,
  SerializerType,
} from '../../types/serializer.js'
import SerializerRenderer, { SerializerRendererOpts } from '../SerializerRenderer.js'

export type DreamPropertiesToExclude = keyof Dream | 'serializers'

export default class DreamSerializerBuilder<
  DataTypeForOpenapi extends typeof Dream,
  MaybeNullDataType extends Dream | null,
  PassthroughDataType = any,
  DataType extends Exclude<MaybeNullDataType, null> = Exclude<MaybeNullDataType, null>,
> {
  protected attributes: (
    | InternalAnyTypedSerializerAttribute
    | InternalAnyTypedSerializerDelegatedAttribute
    | InternalAnyTypedSerializerCustomAttribute
    | InternalAnyTypedSerializerRendersOne<DataType>
    | InternalAnyTypedSerializerRendersMany<DataType>
  )[] = []

  constructor(
    protected $typeForOpenapi: DataTypeForOpenapi,
    protected data: MaybeNullDataType,
    protected passthroughData: PassthroughDataType = {} as PassthroughDataType
  ) {}

  /**
   * Includes an attribute from the data object in the serialized output.
   *
   * For DreamSerializer, OpenAPI types are automatically inferred from database columns.
   * A json/jsonb column declared with `@deco.JSON` takes its shape from that declaration.
   * For other json/jsonb columns and virtual attributes (getters), the `openapi` option is
   * required.
   *
   * @param name - The attribute name from the data object
   * @param options - Configuration options:
   *   - `as` - Rename the attribute key in the serialized output and OpenAPI shape
   *   - `default` - Value to use when the attribute is undefined (not available for `type` columns)
   *   - `openapi` - OpenAPI schema definition; required for json/jsonb columns not declared
   *     with `@deco.JSON` and for non-virtual getters, optional for standard columns and
   *     `@deco.JSON` columns (where it can only supplement the inferred or declared shape with a
   *     `description`), and optional for `@deco.Virtual()` columns (where the type is inferred
   *     from the decorator)
   *   - `precision` - Round decimal values to the specified number of decimal places (0–9)
   *     during rendering; does not affect the OpenAPI shape (not available for `type` or
   *     virtual columns)
   *   - `required` - Set to `false` to mark the attribute as optional in the OpenAPI schema;
   *     when omitted, attributes are required by default, meaning `undefined` values will
   *     serialize as `null` (not available for `type` columns)
   * @returns The serializer builder for method chaining
   *
   * @example
   * ```typescript
   * // With type inference (database column)
   * .attribute('email')
   *
   * // With explicit OpenAPI type (virtual attribute or json column without @deco.JSON)
   * .attribute('fullName', { openapi: { type: 'string' } })
   *
   * // A json column declared with @deco.JSON on the model (shape comes from the model)
   * .attribute('preferences')
   *
   * // With default value
   * .attribute('status', { default: 'pending' })
   *
   * // Rename output key
   * .attribute('email', { as: 'userEmail' })
   *
   * // Round decimal to 2 places
   * .attribute('price', { precision: 2 })
   *
   * // Mark as optional in OpenAPI (omitted from response when undefined)
   * .attribute('deletedAt', { required: false })
   * ```
   */

  // `type` attribute
  public attribute(
    name: NonJsonDreamColumnNames<DataType> & keyof DataType & 'type',
    options?: AutomaticSerializerAttributeOptionsForType
  ): DreamSerializerBuilder<DataTypeForOpenapi, MaybeNullDataType, PassthroughDataType, DataType>

  // attribute is a virtual column
  public attribute(
    name: DreamVirtualColumns<DataType>[number],
    options?: SerializerAttributeOptionsForVirtualColumn
  ): DreamSerializerBuilder<DataTypeForOpenapi, MaybeNullDataType, PassthroughDataType, DataType>

  // attribute is a json/jsonb column whose shape is declared with @deco.JSON
  public attribute(
    name: DreamJSONDecoratedColumns<DataType>[number],
    options?: SerializerAttributeOptionsForJSONDecoratedColumn
  ): DreamSerializerBuilder<DataTypeForOpenapi, MaybeNullDataType, PassthroughDataType, DataType>

  // attribute is not a non-json dream column name
  public attribute<
    // `keyof DataType` includes columns listed as properties, so non-json columns and
    // @deco.JSON columns are excluded here, leaving them to the overloads above and below,
    // which accept only an OpenAPI description
    AttributeName extends Exclude<
      keyof DataType & string,
      | NonJsonDreamColumnNames<DataType>
      | DreamJSONDecoratedColumns<DataType>[number]
      | DreamPropertiesToExclude
    >,
  >(
    name: AttributeName,
    options: NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption
  ): DreamSerializerBuilder<DataTypeForOpenapi, MaybeNullDataType, PassthroughDataType, DataType>

  // attribute is a non-json dream column name
  public attribute<AttributeName extends NonJsonDreamColumnNames<DataType> & keyof DataType & string>(
    name: AttributeName,
    options?: AutomaticSerializerAttributeOptions
  ): DreamSerializerBuilder<DataTypeForOpenapi, MaybeNullDataType, PassthroughDataType, DataType>

  public attribute(name: unknown, options: unknown) {
    this.attributes.push({
      type: 'attribute',
      name: name as any,
      options: options ?? {},
    })

    return this
  }

  /**
   * Includes an attribute from a nested object in the serialized output.
   *
   * Accesses `targetName.name` on the data object. When the target object or the
   * delegated attribute is null/undefined, the resolution order is:
   *   1. `default` if provided → renders the default value
   *   2. `required: false` → omits the key entirely from the rendered output
   *   3. otherwise → renders `null`
   *
   * When the target is a Dream model, a non-json column's OpenAPI shape is inferred
   * from the column, and a json/jsonb column declared with `@deco.JSON` takes its shape
   * from that declaration, so for either the `openapi` option takes only a `description`.
   * Other json/jsonb columns and non-Dream targets have no shape to infer, so they require
   * a full `openapi` shape.
   *
   * `optional` and `required` are not aliases — they encode different things and can
   * be used together:
   *   - `optional: true` is an OpenAPI-only marker (no runtime effect). It declares
   *     that the rendered value may be `null` (e.g. when delegating through a HasOne
   *     that may be missing). Use this when you want the key to always be present
   *     but the value to be nullable in the schema.
   *   - `required: false` affects both runtime and OpenAPI. At runtime, when the
   *     resolved value is `undefined` (which includes the case of a missing delegated
   *     association with no `default`), the key is omitted from the rendered output.
   *     In OpenAPI, the field is marked as not required.
   *
   * @param targetName - The property name containing the target object (e.g., an association name)
   * @param name - The attribute name within the target object
   * @param options - Configuration options:
   *   - `as` - Rename the attribute key in the serialized output and OpenAPI shape
   *     (e.g., delegating `'user', 'email'` with `as: 'userEmail'` outputs the value
   *     under `userEmail`)
   *   - `default` - Value to use when the target object or its attribute is null/undefined
   *     (not available when delegating to a `'type'` STI discriminator column: substituting
   *     a discriminator string when the association is actually missing produces a response
   *     indistinguishable from "association present with that type," which is misleading)
   *   - `openapi` - OpenAPI schema definition; required for non-Dream targets and json/jsonb
   *     columns not declared with `@deco.JSON`. On a non-json Dream column, whose shape is
   *     inferred, and on a `@deco.JSON` column, whose shape is declared on the model, it takes
   *     only a `description` (and, on the STI `type` column, a `type: 'string'` and `enum`)
   *   - `optional` - Set to `true` to mark the value as nullable in the OpenAPI schema:
   *     Psychic adds `null` to the rendered schema (e.g., `type: 'string'` becomes
   *     `type: ['string', 'null']`, and a `$ref` becomes `anyOf: [{ $ref }, { type: 'null' }]`).
   *     OpenAPI-only — the key is still rendered (as `null`). For Dream models, this is
   *     auto-inferred from optional BelongsTo associations. Use this when delegating
   *     through a HasOne or other nullable association.
   *   - `precision` - Round decimal values to the specified number of decimal places (0–9)
   *     during rendering; does not affect the OpenAPI shape (not available when delegating
   *     to a `'type'` STI discriminator column, which is always a string enum)
   *   - `required` - Set to `false` to omit the key from the rendered output when the
   *     resolved value is `undefined` (including a missing delegated association with
   *     no `default`), and to mark the field as not required in the OpenAPI schema
   * @returns The serializer builder for method chaining
   *
   * @example
   * ```typescript
   * // Delegate to a Dream association's column (type inferred)
   * .delegatedAttribute('currentLocalizedText', 'title')
   *
   * // With default value for null target or attribute
   * .delegatedAttribute('user', 'displayName', { default: 'Unknown User' })
   *
   * // Rename the output key
   * .delegatedAttribute('profile', 'avatarUrl', { as: 'avatar' })
   *
   * // A json/jsonb column without @deco.JSON has no shape to infer, so it declares one
   * .delegatedAttribute('user', 'settings', {
   *   openapi: { type: 'object', properties: { theme: 'string' } }
   * })
   *
   * // A json/jsonb column declared with @deco.JSON on its model needs no openapi
   * .delegatedAttribute('user', 'preferences')
   * ```
   */
  public delegatedAttribute<
    ProvidedModelType = undefined,
    ProvidedTargetName extends ProvidedModelType extends undefined
      ? undefined
      : Exclude<keyof ProvidedModelType, DreamPropertiesToExclude> = ProvidedModelType extends undefined
      ? undefined
      : Exclude<keyof ProvidedModelType, DreamPropertiesToExclude>,
    ActualDataType extends ProvidedModelType extends undefined
      ? InstanceType<DataTypeForOpenapi>
      : ProvidedModelType = ProvidedModelType extends undefined
      ? InstanceType<DataTypeForOpenapi>
      : ProvidedModelType,
    TargetName extends ProvidedTargetName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedTargetName & keyof ActualDataType = ProvidedTargetName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedTargetName & keyof ActualDataType,
    //

    AssociatedModelType = Exclude<ActualDataType[TargetName], null>,
    TargetAttributeName extends AssociatedModelType extends object
      ? Exclude<keyof AssociatedModelType, DreamPropertiesToExclude> & string
      : never = AssociatedModelType extends object
      ? Exclude<keyof AssociatedModelType, DreamPropertiesToExclude> & string
      : never,
  >(
    targetName: TargetName,
    name: TargetAttributeName,
    ...options: DelegatedAttributeOptionsArgs<AssociatedModelType, TargetAttributeName>
  ) {
    this.attributes.push({
      type: 'delegatedAttribute',
      targetName: targetName as any,
      name: name as any,
      options: (options[0] as any) ?? {},
    })

    return this
  }

  /**
   * Includes a computed value in the serialized output.
   *
   * Executes a callback function to generate a custom attribute value.
   * The `openapi` option is always required since the return type cannot be inferred.
   *
   * The callback's return value renders as is, so any fallback or rounding belongs in the
   * callback.
   *
   * @param name - The attribute name for the computed value
   * @param fn - Callback function that returns the computed value
   * @param options - Configuration options:
   *   - `openapi` - (required) OpenAPI schema definition for the computed value
   *   - `flatten` - When `true`, spreads the returned object's properties directly into the
   *     parent serialized output instead of nesting them under `name`. The `openapi` option
   *     then describes the whole returned object, not each property: either an object schema
   *     with full property bodies (`type: 'object'`, `properties`, and `required` listing the
   *     keys that are always present), or `{ $serializer: SomeSerializer }` when the callback
   *     returns what that serializer renders. A serializer ref with `many: true` does not
   *     type-check here, since a list has no properties to spread. Whatever the callback
   *     returns, each key any shape of the `openapi` requires renders, as `null` wherever the
   *     value does not supply it (a returned plain object's key set to `undefined` does not
   *     supply it): a key an object shape lists in its `required` array, a key a `$serializer` or
   *     `$serializable` ref's serializer declares without `required: false` (for an STI base,
   *     any child's serializer), and each such key of any `allOf`, `anyOf` or `oneOf` member. So
   *     a `null` return, a serializer built over `null` or `undefined` data, or an `undefined`
   *     return without `required: false` renders each of them as `null`, and a present value
   *     renders its own keys over them, so a key another shape requires renders as `null` even
   *     when the value's own shape leaves it optional; the payload always includes the same
   *     keys whichever shape the value takes and whether it is null. An optional key no shape
   *     requires stays absent unless the value supplies it, and an `undefined` return with
   *     `required: false` adds no keys.
   *     Every key it adds follows the render's casing like the parent's own keys: a returned
   *     plain object's top-level keys and the `openapi`'s `properties` keys are cased (so
   *     `casing: 'snake'` renders `phoneNumber` as `phone_number`, present or `null`), while
   *     nested values render as returned. Attributes render in declaration order, so a key the
   *     returned object shares with another attribute takes the value of whichever is declared
   *     later, unless the later one leaves the key unrendered, which keeps the earlier value: a
   *     later flattened `customAttribute` or `rendersOne` whose value leaves out a key it does
   *     not require, or a later attribute, delegatedAttribute or customAttribute that its
   *     `required: false` option omits from the render. The OpenAPI schema describes the shared
   *     key by the later declaration's schema alone, so whichever value the key holds must
   *     match that schema
   *   - `required` - Set to `false` to mark the attribute as optional in the OpenAPI schema;
   *     when omitted, attributes are required by default
   * @returns The serializer builder for method chaining
   *
   * @example
   * ```typescript
   * // Simple computed value
   * .customAttribute('initials', () =>
   *   `${user.firstName?.[0]}${user.lastName?.[0]}`.toUpperCase(),
   *   { openapi: { type: 'string' } }
   * )
   *
   * // Flattened object properties: `openapi` describes the whole returned object
   * .customAttribute('coordinates', () => ({ lat: 40.7, lng: -74.0 }), {
   *   flatten: true,
   *   openapi: {
   *     type: 'object',
   *     required: ['lat', 'lng'],
   *     properties: {
   *       lat: { type: 'number' },
   *       lng: { type: 'number' }
   *     }
   *   }
   * })
   * ```
   */

  public customAttribute(name: string, fn: () => unknown, options: CustomAttributeOptions) {
    this.attributes.push({
      type: 'customAttribute',
      name,
      fn,
      options,
    })

    return this
  }

  /**
   * Includes a single associated object in the serialized output.
   *
   * When rendering a Dream association, the serializer and OpenAPI shape are automatically
   * inferred from that associated Dream model's registered serializers.
   *
   * It renders a single value: a `BelongsTo`, a `HasOne`, or another property that holds one
   * object. A `HasMany`, or any other property typed as an array, is a compile error whatever
   * the options, and `DreamApp.init` refuses a `HasMany` in a registered serializer. Render the
   * array with `rendersMany`. To render something computed from the whole collection, such as a
   * summary, render a view model built from it, and preload the collection separately:
   * `preloadFor` does not preload it, since the view model property is not an association (see
   * the last example).
   *
   * @param name - The name of a `BelongsTo` or `HasOne` association, or of another property
   *   given a `serializer` or `viewModelClass` option
   * @param options - Configuration options:
   *   - `as` - Rename the association key in the serialized output
   *   - `flatten` - When `true`, spreads the rendered association's attributes directly into
   *     the parent serialized output instead of nesting them under `name`. Attributes render in
   *     declaration order, so when the parent and the association share a key (e.g., `id`),
   *     whichever is declared later wins: the association's value replaces an attribute declared
   *     before the `rendersOne`, and an attribute declared after it replaces the association's.
   *     A later declaration that leaves the key unrendered keeps the earlier value instead: a key
   *     the association's serializer does not render, such as one declared there with
   *     `required: false` that no serializer requires (left out when that option omits it or the
   *     association is `null`), keeps the parent's earlier value, and an attribute,
   *     delegatedAttribute or customAttribute declared after the `rendersOne` that its
   *     `required: false` option omits from the render keeps the association's value.
   *     Each key its serializer requires always renders, as `null` wherever the association
   *     does not supply it: an attribute, delegatedAttribute or customAttribute declared without
   *     `required: false`, and every non-flattened `rendersOne` and `rendersMany` (for a
   *     polymorphic `BelongsTo`, each key the serializer of any of its target classes requires,
   *     and for an association to an STI base, each key the serializer of any of its STI children
   *     requires), in the same order (so an `id` declared before the `rendersOne` becomes `null`
   *     when the association is `null`). A flattened `customAttribute` in that serializer adds the
   *     keys its `openapi` requires: a key an object shape lists in its `required` array, a key a
   *     `$serializer` or `$serializable` ref's serializer declares without `required: false`, and
   *     each such key of an `allOf`, `anyOf` or `oneOf` member; a ref with `many: true` adds none,
   *     and a flattened `customAttribute` declared with `required: false` adds none. When the
   *     association is `null`, each of these keys renders as `null` and nothing in its serializer
   *     is rendered, so its custom attribute callbacks do not run. When it is present, the held
   *     object's serializer renders its own keys over them, so a key another STI child's or
   *     target's serializer requires renders as `null` where the held one's serializer does not
   *     render it, including a key that serializer declares with `required: false`; the payload
   *     always includes the same keys whichever is held and whether it is `null`. A key declared
   *     with `required: false` that no serializer requires stays absent unless it renders. The
   *     association's OpenAPI schema describes the parent's payload too, and a shared key is
   *     described by the later declaration's schema alone: the earlier declaration leaves the key
   *     out, and an earlier flattened association whose key is taken describes its remaining keys
   *     inline rather than by `$ref`. So whichever value the key holds must match the later
   *     declaration's schema
   *   - `optional` - When `true`, allows the association to be null/missing without causing
   *     an `OpenapiResponseValidationFailure` during Psychic controller unit specs. By default,
   *     `rendersOne` expects the association to be present (mirroring the `optional` option on
   *     `@deco.BelongsTo`). Set this to `true` when the association is genuinely nullable
   *   - `serializerKey` - Use a specific serializer key from the associated Dream model's
   *     registered serializers (e.g., `'summary'`)
   *   - `serializer` - Provide an explicit serializer function instead of using the
   *     associated model's registered serializers
   *
   *   A property that is not an association, such as a getter, has no registered serializers to
   *   infer, even when it returns a Dream model, so one of these is required. Without one, the
   *   declaration is a compile error, and `DreamApp.init` refuses it in a registered serializer:
   *   - `serializer`
   *   - for a ViewModel, `viewModelClass` + optional `serializerKey`
   *
   *   `preloadFor` preloads only associations, so load whatever such a property reads before
   *   rendering. When it only returns an association, render the association itself and rename
   *   it with `as`: `.rendersOne('user', { as: 'owner' })`
   * @returns The serializer builder for method chaining
   *
   * @example
   * ```typescript
   * // Auto-infer serializer from Dream association
   * .rendersOne('profile')
   *
   * // With specific serializer key
   * .rendersOne('user', { serializerKey: 'summary' })
   *
   * // Allow null association
   * .rendersOne('approver', { optional: true })
   *
   * // Flatten into parent object
   * .rendersOne('candidate', { serializerKey: 'summary', flatten: true })
   *
   * // Explicit serializer function
   * .rendersOne('owner', { serializer: CustomOwnerSerializer })
   *
   * // A summary of a HasMany, through a view model
   * // in the User model, where `ratings` is a HasMany:
   * public get ratingSummary() {
   *   return new RatingSummary(this.ratings)
   * }
   * // in the User serializer:
   * .rendersOne('ratingSummary', { viewModelClass: RatingSummary })
   * // wherever a User is loaded to be rendered:
   * User.preloadFor('default').preload('ratings')
   * ```
   */
  public rendersOne<
    ProvidedModelType = undefined,
    ProvidedAttributeName extends ProvidedModelType extends undefined
      ? undefined
      : Exclude<keyof ProvidedModelType, DreamPropertiesToExclude> = ProvidedModelType extends undefined
      ? undefined
      : Exclude<keyof ProvidedModelType, DreamPropertiesToExclude>,
    ActualDataType extends ProvidedModelType extends undefined
      ? InstanceType<DataTypeForOpenapi>
      : ProvidedModelType = ProvidedModelType extends undefined
      ? InstanceType<DataTypeForOpenapi>
      : ProvidedModelType,
    AttributeName extends ProvidedAttributeName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedAttributeName & keyof ActualDataType = ProvidedAttributeName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedAttributeName & keyof ActualDataType,
    //

    AssociatedModelType = NonNullable<ActualDataType[AttributeName]>,
    IsAssociation = MayBeAssociation<ActualDataType, AttributeName, AssociatedModelType>,
    SerializerOptions = AssociatedModelType extends Dream
      ? IsAssociation extends true
        ?
            | {
                serializerKey?: DreamOrViewModelSerializerKey<AssociatedModelType>
              }
            | {
                serializer?: SerializerType
              }
        : {
            serializer: SerializerType
          }
      : AssociatedModelType extends ViewModel
        ?
            | {
                viewModelClass: ViewModelClass
                serializerKey?: DreamOrViewModelSerializerKey<AssociatedModelType>
              }
            | {
                serializer: SerializerType
              }
        : {
            serializer: SerializerType
          },
    BaseOptions = {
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
    },
  >(
    name: HoldsOnlyArray<ActualDataType[AttributeName]> extends true
      ? 'rendersOne renders a single value: render an array with rendersMany, or something computed from it with a view model (viewModelClass), preloading the association separately'
      : AttributeName,
    ...options: RendersOptionsArgs<
      IsAssociation,
      HoldsOnlyArray<ActualDataType[AttributeName]>,
      BaseOptions & SerializerOptions
    >
  ) {
    this.attributes.push({
      type: 'rendersOne',
      name: name as any,
      options: (options[0] as any) ?? {},
    })

    return this
  }

  /**
   * Includes an array of associated objects in the serialized output.
   *
   * When rendering a Dream association, the serializer and OpenAPI shape are automatically
   * inferred from that associated Dream model's registered serializers.
   *
   * It renders an array: a `HasMany`, or another property that holds one. A `BelongsTo`, a
   * `HasOne`, or any other property typed as a single value is a compile error whatever the
   * options, and `DreamApp.init` refuses such an association in a registered serializer. Render
   * it with `rendersOne`.
   *
   * @param name - The name of a `HasMany` association, or of another property holding an array
   *   and given a `serializer` or `viewModelClass` option
   * @param options - Configuration options:
   *   - `as` - Rename the association key in the serialized output
   *   - `serializerKey` - Use a specific serializer key from the associated Dream model's
   *     registered serializers (e.g., `'summary'`)
   *   - `serializer` - Provide an explicit serializer function instead of using the
   *     associated model's registered serializers
   *
   *   A property that is not an association, such as a getter, has no registered serializers to
   *   infer, even when it returns a Dream model, so one of these is required. Without one, the
   *   declaration is a compile error, and `DreamApp.init` refuses it in a registered serializer:
   *   - `serializer`
   *   - for a ViewModel, `viewModelClass` + optional `serializerKey`
   *
   *   `preloadFor` preloads only associations, so load whatever such a property reads before
   *   rendering. When it only returns an association, render the association itself and rename
   *   it with `as`: `.rendersMany('users', { as: 'owners' })`
   * @returns The serializer builder for method chaining
   *
   * @example
   * ```typescript
   * // Auto-infer serializer from Dream association
   * .rendersMany('rooms')
   *
   * // With specific serializer key
   * .rendersMany('rooms', { serializerKey: 'summary' })
   *
   * // Explicit serializer function (for non-Dream objects)
   * .rendersMany('bedTypes', { serializer: BedTypeSerializer })
   *
   * // Rename output key
   * .rendersMany('rooms', { serializerKey: 'forGuests', as: 'guestRooms' })
   * ```
   */
  public rendersMany<
    ProvidedModelType = undefined,
    ProvidedAttributeName extends ProvidedModelType extends undefined
      ? undefined
      : Exclude<keyof ProvidedModelType, DreamPropertiesToExclude> = ProvidedModelType extends undefined
      ? undefined
      : Exclude<keyof ProvidedModelType, DreamPropertiesToExclude>,
    ActualDataType extends ProvidedModelType extends undefined
      ? InstanceType<DataTypeForOpenapi>
      : ProvidedModelType = ProvidedModelType extends undefined
      ? InstanceType<DataTypeForOpenapi>
      : ProvidedModelType,
    AttributeName extends ProvidedAttributeName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedAttributeName & keyof ActualDataType = ProvidedAttributeName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedAttributeName & keyof ActualDataType,
    //

    AssociatedModelType = NonNullable<ActualDataType[AttributeName]> extends (Dream | ViewModel)[]
      ? NonNullable<ActualDataType[AttributeName]> extends (infer U)[]
        ? U
        : object
      : object,
    IsAssociation = MayBeAssociation<ActualDataType, AttributeName, AssociatedModelType>,
    SerializerOptions = AssociatedModelType extends Dream
      ? IsAssociation extends true
        ?
            | {
                serializerKey?: DreamOrViewModelSerializerKey<AssociatedModelType>
              }
            | {
                serializer?: SerializerType
              }
        : {
            serializer: SerializerType
          }
      : AssociatedModelType extends ViewModel
        ?
            | {
                viewModelClass: ViewModelClass
                serializerKey?: DreamOrViewModelSerializerKey<AssociatedModelType>
              }
            | {
                serializer: SerializerType
              }
        : {
            serializer: SerializerType
          },
    BaseOptions = {
      as?: string
    },
  >(
    name: HoldsOnlyOne<ActualDataType[AttributeName]> extends true
      ? 'rendersMany renders an array: render a single value with rendersOne'
      : AttributeName,
    ...options: RendersOptionsArgs<
      IsAssociation,
      HoldsOnlyOne<ActualDataType[AttributeName]>,
      BaseOptions & SerializerOptions
    >
  ) {
    this.attributes.push({
      type: 'rendersMany',
      name: name as any,
      options: (options[0] as any) ?? {},
    })

    return this
  }

  /**
   * Executes the serializer and returns the serialized output.
   *
   * Processes all defined attributes, custom attributes, delegated attributes,
   * and associations to produce the final serialized object.
   *
   * @param passthrough - Additional data to pass through to nested serializers
   *   (e.g., locale, current user context)
   * @param opts - Rendering options for customizing the serialization process
   * @returns The serialized object, suitable for JSON responses
   *
   * @example
   * ```typescript
   * const result = UserSerializer(user).render()
   * // Returns: { id: 1, email: 'user@example.com', ... }
   *
   * // With passthrough data for nested serializers
   * const result = UserSerializer(user).render({ currentUserId: 123 })
   * ```
   */
  public render(passthrough: any = {}, opts: SerializerRendererOpts = {}) {
    return new SerializerRenderer(this, passthrough, opts).render()
  }
}
