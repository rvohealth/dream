import Dream from '../../Dream.js'
import { DreamOrViewModelSerializerKey, ViewModel, ViewModelClass } from '../../types/dream.js'
import {
  CustomAttributeOptions,
  InternalAnyTypedSerializerAttribute,
  InternalAnyTypedSerializerCustomAttribute,
  InternalAnyTypedSerializerDelegatedAttribute,
  InternalAnyTypedSerializerRendersMany,
  InternalAnyTypedSerializerRendersOne,
  NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption,
  SerializerType,
} from '../../types/serializer.js'
import SerializerRenderer, { SerializerRendererOpts } from '../SerializerRenderer.js'
import { DreamPropertiesToExclude } from './DreamSerializerBuilder.js'

export default class ObjectSerializerBuilder<
  MaybeNullDataType extends object | null,
  PassthroughDataType,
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
    protected data: MaybeNullDataType,
    protected passthroughData: PassthroughDataType = {} as PassthroughDataType
  ) {}

  /**
   * Includes an attribute from the data object in the serialized output.
   *
   * For ObjectSerializer, the `openapi` option is always required since type
   * inference is not available for plain objects or ViewModels.
   *
   * @param name - The attribute name from the data object
   * @param options - Configuration options:
   *   - `openapi` - (required) OpenAPI schema definition for the attribute
   *   - `as` - Rename the attribute key in the serialized output and OpenAPI shape
   *   - `default` - Value to use when the attribute is undefined
   *   - `precision` - Round decimal values to the specified number of decimal places (0–9)
   *     during rendering; does not affect the OpenAPI shape
   *   - `required` - Set to `false` to mark the attribute as optional in the OpenAPI schema;
   *     when omitted, attributes are required by default, meaning `undefined` values will
   *     serialize as `null`
   * @returns The serializer builder for method chaining
   *
   * @example
   * ```typescript
   * // Required OpenAPI schema
   * .attribute('email', {
   *   openapi: { type: 'string', format: 'email' }
   * })
   *
   * // With default value
   * .attribute('status', {
   *   openapi: { type: 'string' },
   *   default: 'active'
   * })
   *
   * // Rename output key
   * .attribute('email', {
   *   openapi: { type: 'string' },
   *   as: 'userEmail'
   * })
   *
   * // Round decimal to 2 places
   * .attribute('price', {
   *   openapi: 'decimal',
   *   precision: 2
   * })
   *
   * // Mark as optional in OpenAPI (omitted from response when undefined)
   * .attribute('nickname', {
   *   openapi: 'string',
   *   required: false
   * })
   * ```
   */
  public attribute<
    // don't attempt to exclude 'serializers' because it breaks types when adding
    // type generics to a serializer (e.g.: `<T extends MyClass>(data: MyClass) =>`)
    AttributeName extends keyof DataType & string,
  >(name: AttributeName, options: NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption) {
    this.attributes.push({
      type: 'attribute',
      name,
      options: options ?? {},
    })

    return this
  }

  /**
   * Includes an attribute from a nested object in the serialized output.
   *
   * Accesses `targetName.name` on the data object. The `openapi` option is always
   * required. When the target object or the delegated attribute is null/undefined,
   * the resolution order is:
   *   1. `default` if provided → renders the default value
   *   2. `required: false` → omits the key entirely from the rendered output
   *   3. otherwise → renders `null`
   *
   * `optional` and `required` are not aliases — they encode different things and can
   * be used together:
   *   - `optional: true` is an OpenAPI-only marker (no runtime effect). It declares
   *     that the rendered value may be `null`. Use this when you want the key to always
   *     be present but the value to be nullable in the schema.
   *   - `required: false` affects both runtime and OpenAPI. At runtime, when the
   *     resolved value is `undefined`, the key is omitted from the rendered output.
   *     In OpenAPI, the field is marked as not required.
   *
   * @param targetName - The property name containing the target object
   * @param name - The attribute name within the target object
   * @param options - Configuration options:
   *   - `openapi` - (required) OpenAPI schema definition for the attribute
   *   - `as` - Rename the attribute key in the serialized output and OpenAPI shape
   *     (e.g., delegating `'profile', 'avatarUrl'` with `as: 'avatar'` outputs the value
   *     under `avatar`)
   *   - `default` - Value to use when the target object or its attribute is null/undefined
   *   - `optional` - Set to `true` to mark the value as nullable in the OpenAPI schema:
   *     Psychic adds `null` to the rendered schema (e.g., `type: 'string'` becomes
   *     `type: ['string', 'null']`, and a `$ref` becomes `anyOf: [{ $ref }, { type: 'null' }]`).
   *     OpenAPI-only — the key is still rendered (as `null`)
   *   - `precision` - Round decimal values to the specified number of decimal places (0–9)
   *     during rendering; does not affect the OpenAPI shape
   *   - `required` - Set to `false` to omit the key from the rendered output when the
   *     resolved value is `undefined`, and to mark the field as not required in the
   *     OpenAPI schema
   * @returns The serializer builder for method chaining
   *
   * @example
   * ```typescript
   * // Delegate to user.email
   * .delegatedAttribute('user', 'email', {
   *   openapi: { type: 'string', format: 'email' }
   * })
   *
   * // With default value for null target or attribute
   * .delegatedAttribute('profile', 'displayName', {
   *   openapi: { type: 'string' },
   *   default: 'Anonymous User'
   * })
   *
   * // Rename the output key
   * .delegatedAttribute('profile', 'avatarUrl', {
   *   openapi: 'string',
   *   as: 'avatar'
   * })
   * ```
   */
  public delegatedAttribute<
    ProvidedModelType = undefined,
    ProvidedAttributeName extends ProvidedModelType extends undefined
      ? undefined
      : Exclude<keyof ProvidedModelType, DreamPropertiesToExclude> = ProvidedModelType extends undefined
      ? undefined
      : Exclude<keyof ProvidedModelType, DreamPropertiesToExclude>,
    ActualDataType extends ProvidedModelType extends undefined
      ? DataType
      : ProvidedModelType = ProvidedModelType extends undefined ? DataType : ProvidedModelType,
    TargetName extends ProvidedAttributeName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedAttributeName & keyof ActualDataType = ProvidedAttributeName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedAttributeName & keyof ActualDataType,
    //

    TargetObject extends ActualDataType[TargetName] = ActualDataType[TargetName],
    AttributeName extends TargetObject extends object
      ? Exclude<keyof TargetObject, DreamPropertiesToExclude> & string
      : never = TargetObject extends object
      ? Exclude<keyof TargetObject, DreamPropertiesToExclude> & string
      : never,
  >(
    targetName: TargetName,
    name: AttributeName,
    options: NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption & { optional?: boolean }
  ) {
    this.attributes.push({
      type: 'delegatedAttribute',
      targetName: targetName as any,
      name: name as any,
      options: options ?? {},
    })

    return this
  }

  /**
   * Includes a computed value in the serialized output.
   *
   * Executes a callback function to generate a custom attribute value.
   * The `openapi` option is always required since the return type cannot be inferred.
   *
   * The callback's return value renders as is, so any fallback belongs in the callback.
   *
   * A serializer builder the callback returns, or nests at any depth in a returned plain object
   * or array, is rendered with the render's passthrough data and casing. A Dream model or view
   * model returned, or nested in a returned plain object or array, is refused: rendering throws,
   * since JSON-encoding a model sends every column it holds. Render it through `rendersOne` or
   * `rendersMany`, or return its serializer builder instead.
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
   * .customAttribute('fullName', () =>
   *   `${user.firstName} ${user.lastName}`,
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
   * For ObjectSerializer, explicit serializer configuration is always required
   * since association schemas cannot be inferred from plain objects.
   *
   * @param name - The association property name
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
   *     always includes the same keys whichever is held and whether the association is `null`. A
   *     key declared with `required: false` that no serializer requires stays absent unless it
   *     renders. The association's OpenAPI schema describes the parent's payload too, and a
   *     shared key is described by the later declaration's schema alone: the earlier declaration
   *     leaves the key out, and an earlier flattened association whose key is taken describes
   *     its remaining keys inline rather than by `$ref`. So whichever value the key holds must
   *     match the later declaration's schema
   *   - `optional` - When `true`, allows the association to be null/missing without causing
   *     an `OpenapiResponseValidationFailure` during Psychic controller unit specs. By default,
   *     `rendersOne` expects the association to be present (mirroring the `optional` option on
   *     `@deco.BelongsTo`). Set this to `true` when the association is genuinely nullable
   *
   *   For Dream associations:
   *   - `dreamClass` - The Dream model class, enabling serializer inference; when specified,
   *     `serializerKey` may also be provided to select a specific registered serializer
   *   - `serializer` - Provide an explicit serializer function
   *
   *   For ViewModel associations:
   *   - `viewModelClass` + optional `serializerKey`
   *   - `serializer`
   *
   *   For non-Dream/non-ViewModel associations:
   *   - `serializer` is required
   * @returns The serializer builder for method chaining
   *
   * @example
   * ```typescript
   * // With explicit serializer function
   * .rendersOne('owner', { serializer: CustomOwnerSerializer })
   *
   * // With Dream class reference and serializer key
   * .rendersOne('creator', {
   *   dreamClass: User,
   *   serializerKey: 'summary'
   * })
   *
   * // Allow null association
   * .rendersOne('approver', { serializer: UserSerializer, optional: true })
   *
   * // Flatten into parent object
   * .rendersOne('profile', { serializer: ProfileSerializer, flatten: true })
   * ```
   */
  public rendersOne<
    ProvidedModelType = undefined,
    ProvidedAttributeName extends ProvidedModelType extends undefined
      ? undefined
      : keyof ProvidedModelType = ProvidedModelType extends undefined ? undefined : keyof ProvidedModelType,
    ActualDataType extends ProvidedModelType extends undefined
      ? DataType
      : ProvidedModelType = ProvidedModelType extends undefined ? DataType : ProvidedModelType,
    AttributeName extends ProvidedAttributeName extends undefined
      ? keyof ActualDataType
      : ProvidedAttributeName & keyof ActualDataType = ProvidedAttributeName extends undefined
      ? keyof ActualDataType
      : ProvidedAttributeName & keyof ActualDataType,
    //

    AssociatedModelType = Exclude<ActualDataType[AttributeName], null>,
    SerializerOptions = AssociatedModelType extends Dream
      ?
          | {
              dreamClass: typeof Dream
              serializerKey?: DreamOrViewModelSerializerKey<AssociatedModelType>
            }
          | {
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
  >(
    name: AttributeName,
    options: {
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
       * allowing `null` when the association doesn't resolve. Set this for
       * associations that may not exist.
       */
      optional?: boolean
    } & SerializerOptions
  ) {
    this.attributes.push({
      type: 'rendersOne',
      name: name as any,
      options: options ?? {},
    })

    return this
  }

  /**
   * Includes an array of associated objects in the serialized output.
   *
   * For ObjectSerializer, explicit serializer configuration is always required
   * since association schemas cannot be inferred from plain objects.
   *
   * @param name - The association property name (should resolve to an array)
   * @param options - Configuration options:
   *   - `as` - Rename the association key in the serialized output
   *
   *   For Dream associations:
   *   - `dreamClass` - The Dream model class, enabling serializer inference; when specified,
   *     `serializerKey` may also be provided to select a specific registered serializer
   *   - `serializer` - Provide an explicit serializer function
   *
   *   For ViewModel associations:
   *   - `viewModelClass` + optional `serializerKey`
   *   - `serializer`
   *
   *   For non-Dream/non-ViewModel associations:
   *   - `serializer` is required
   * @returns The serializer builder for method chaining
   *
   * @example
   * ```typescript
   * // With explicit serializer function
   * .rendersMany('articles', { serializer: ArticleSerializer })
   *
   * // With Dream class reference and serializer key
   * .rendersMany('posts', {
   *   dreamClass: Post,
   *   serializerKey: 'summary'
   * })
   *
   * // With ViewModel class reference
   * .rendersMany('comments', {
   *   viewModelClass: CommentViewModel,
   *   serializer: CommentViewModelSerializer
   * })
   *
   * // Rename output key
   * .rendersMany('articles', { serializer: ArticleSerializer, as: 'posts' })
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
      ? DataType
      : ProvidedModelType = ProvidedModelType extends undefined ? DataType : ProvidedModelType,
    AttributeName extends ProvidedAttributeName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedAttributeName & keyof ActualDataType = ProvidedAttributeName extends undefined
      ? Exclude<keyof ActualDataType, DreamPropertiesToExclude>
      : ProvidedAttributeName & keyof ActualDataType,
    //

    AssociatedModelType = ActualDataType[AttributeName] extends (Dream | ViewModel)[]
      ? ActualDataType[AttributeName] extends (infer U)[]
        ? U
        : object
      : object,
    SerializerOptions = AssociatedModelType extends Dream
      ?
          | {
              dreamClass: typeof Dream
              serializerKey?: DreamOrViewModelSerializerKey<AssociatedModelType>
            }
          | {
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
  >(
    name: AttributeName,
    options: {
      as?: string
    } & SerializerOptions
  ) {
    this.attributes.push({
      type: 'rendersMany',
      name: name as any,
      options: options ?? {},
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
   * const result = UserViewModelSerializer(userVm).render()
   * // Returns: { id: '123', email: 'user@example.com', ... }
   *
   * // With passthrough data for nested serializers
   * const result = UserViewModelSerializer(userVm).render({ currentUserId: '456' })
   * ```
   */
  public render(passthrough: any = {}, opts: SerializerRendererOpts = {}) {
    return new SerializerRenderer(this, passthrough, opts).render()
  }
}
