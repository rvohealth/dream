import Dream from '../Dream.js'
import RendersManyMustReceiveArray from '../errors/serializers/RendersManyMustReceiveArray.js'
import UnrenderedModelInSerializerAttribute from '../errors/serializers/UnrenderedModelInSerializerAttribute.js'
import compact from '../helpers/compact.js'
import round from '../helpers/round.js'
import snakeify from '../helpers/snakeify.js'
import { ViewModel } from '../types/dream.js'
import {
  DreamModelSerializerType,
  InternalAnyRendersOneOrManyOpts,
  NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption,
  SerializerCasing,
  SerializerResolutionContext,
  SerializerResolutionEdge,
  SimpleObjectSerializerType,
} from '../types/serializer.js'
import BaseClockTime from '../utils/datetime/BaseClockTime.js'
import CalendarDate from '../utils/datetime/CalendarDate.js'
import { DateTime } from '../utils/datetime/DateTime.js'
import DreamSerializerBuilder from './builders/DreamSerializerBuilder.js'
import ObjectSerializerBuilder from './builders/ObjectSerializerBuilder.js'
import inferSerializerFromDreamOrViewModel from './helpers/inferSerializerFromDreamOrViewModel.js'
import {
  nullFlattenedOpenapiKeys,
  nullFlattenedSerializerKeys,
} from './helpers/nullFlattenedSerializerKeys.js'
import renderSerializerBuilders from './helpers/renderSerializerBuilders.js'
import { serializersForAssociatedClass } from './helpers/serializersForAssociatedClass.js'

export interface SerializerRendererOpts {
  casing?: SerializerCasing
}

interface StandardizedSerializerRendererOpts {
  casing: SerializerCasing
}

export default class SerializerRenderer {
  private serializerBuilder: DreamSerializerBuilder<any, any> | null
  private passthroughData: object
  private renderOpts: StandardizedSerializerRendererOpts

  constructor(
    serializerBuilder:
      | DreamSerializerBuilder<any, any>
      | ObjectSerializerBuilder<any, any>
      | null
      | undefined,
    passthroughData: object = {},
    { casing = 'camel' }: SerializerRendererOpts = {}
  ) {
    this.serializerBuilder = (serializerBuilder ?? null) as DreamSerializerBuilder<any, any> | null
    this.passthroughData = passthroughData
    this.renderOpts = { casing }
  }

  public render() {
    if (this.serializerBuilder === null) return null
    const data = this.serializerBuilder['data']
    if (!data) return null

    // passthrough data must be passed both into the serializer and render
    // because, if the serializer does accept passthrough data, then passing it in is how
    // it gets into the serializer, but if it does not accept passthrough data, and therefore
    // does not pass it into the call to DreamSerializer/ObjectSerializer,
    // then it would be lost to serializers rendered via rendersOne/Many, and SerializerRenderer
    // handles passing its passthrough data into those
    const passthroughData = { ...this.passthroughData, ...this.serializerBuilder['passthroughData'] }

    let renderedAttributes: Record<string, any> = {}

    renderedAttributes = this.serializerBuilder['attributes'].reduce((accumulator, attribute) => {
      const attributeType = attribute.type
      switch (attributeType) {
        ////////////////
        // attributes //
        ////////////////
        case 'attribute': {
          const outputAttributeName = this.setCase(attribute.options?.as ?? attribute.name)
          const value = data[attribute.name] ?? attribute.options?.default
          if (value === undefined && attribute.options?.required === false) return accumulator
          accumulator[outputAttributeName] = applyRenderingOptionsToAttribute(
            data,
            value,
            attribute.name,
            attribute.options,
            this.passthroughData,
            this.renderOpts,
            this,
            'attribute'
          )

          return accumulator
        }
        /////////////////////
        // end: attributes //
        /////////////////////

        /////////////////////////
        // delegatedAttributes //
        /////////////////////////
        case 'delegatedAttribute': {
          const outputAttributeName = this.setCase(attribute.options?.as ?? attribute.name)
          const target = data[attribute.targetName]
          const value = target?.[attribute.name] ?? attribute.options?.default
          if (value === undefined && attribute.options?.required === false) return accumulator
          accumulator[outputAttributeName] = applyRenderingOptionsToAttribute(
            target,
            value,
            attribute.name,
            attribute.options,
            this.passthroughData,
            this.renderOpts,
            this,
            'delegatedAttribute'
          )
          return accumulator
        }
        //////////////////////////////
        // end: delegatedAttributes //
        //////////////////////////////

        //////////////////////
        // customAttributes //
        //////////////////////
        case 'customAttribute': {
          // customAttributes don't support `as` since they are already custom and there is nothing to override
          const outputAttributeName = this.setCase(attribute.name)
          // customAttributes don't support rendering options since the custom function should handle all
          // manipulation of the value

          const value = attribute.fn()
          if (value === undefined && attribute.options?.required === false) return accumulator

          if (attribute.options.flatten) {
            const flattenOptions = { casing: this.renderOpts.casing }

            // a flattened customAttribute's keys are the parent's own keys, cased like them, and
            // always include each key any shape of its openapi requires: a callback that returns
            // null or undefined, or a serializer built over null or undefined data (which renders
            // null), renders each of them as null, as a null flattened rendersOne does, and a
            // present value renders its own keys over them, so a required key it leaves out is null
            const valueIsSerializerBuilder =
              value instanceof DreamSerializerBuilder || value instanceof ObjectSerializerBuilder
            const valueRendersNull =
              value === null ||
              value === undefined ||
              (valueIsSerializerBuilder &&
                ((value as DreamSerializerBuilder<any, any>)['data'] ?? null) === null)
            const nullRequiredKeys = nullFlattenedOpenapiKeys(attribute.options.openapi, flattenOptions)

            if (valueRendersNull) return { ...accumulator, ...nullRequiredKeys }

            const renderedValue = applyRenderingOptionsToAttribute(
              null,
              value,
              attribute.name,
              {},
              this.passthroughData,
              this.renderOpts,
              this,
              'customAttribute'
            )

            return {
              ...accumulator,
              ...nullRequiredKeys,
              // a returned serializer renders its keys in the render's casing; a returned plain
              // object's top-level keys are cased here, its nested values left as returned, and a
              // key it sets to undefined is skipped, so a required key renders null beneath it
              ...(valueIsSerializerBuilder ? renderedValue : this.setCaseOfDefinedKeys(renderedValue)),
            }
          } else {
            accumulator[outputAttributeName] = applyRenderingOptionsToAttribute(
              null,
              value,
              attribute.name,
              {},
              this.passthroughData,
              this.renderOpts,
              this,
              'customAttribute'
            )
            return accumulator
          }
        }
        ///////////////////////////
        // end: customAttributes //
        ///////////////////////////

        /////////////////
        // rendersOnes //
        /////////////////
        case 'rendersOne': {
          const outputAttributeName = this.setCase(attribute.options.as ?? attribute.name)
          const associatedObject = data[attribute.name]

          const serializer = associatedObject
            ? serializerForAssociatedObject(
                associatedObject,
                attribute.options,
                renderTimeResolutionContext(attribute.options, 'rendersOne', attribute.name)
              )
            : null

          const serializerBuilder = serializer?.(
            associatedObject,
            // passthrough data going into the serializer is the argument that gets
            // used in the custom attribute callback function
            passthroughData
          )

          if (attribute.options.flatten) {
            return {
              ...accumulator,
              // a flattened rendersOne always renders each key any serializer the association may
              // render with (each STI child, each polymorphic target) requires: as null when the
              // associated object is null, and beneath the rendered serializer's own keys when it is
              // present, so a required key the rendered serializer leaves out renders as null
              ...nullFlattenedSerializerKeys(
                serializersForAssociatedClass(
                  data instanceof Dream ? (data.constructor as typeof Dream) : null,
                  attribute.name,
                  attribute.options
                ),
                { casing: this.renderOpts.casing }
              ),
              // passthrough data must be passed both into the serializer and render
              // because, if the serializer does accept passthrough data, then passing it in is how
              // it gets into the serializer, but if it does not accept passthrough data, and therefore
              // does not pass it into the call to DreamSerializer/ObjectSerializer,
              // then it would be lost to serializers rendered via rendersOne/Many, and SerializerRenderer
              // handles passing its passthrough data into those
              ...serializerBuilder?.render(passthroughData, this.renderOpts),
            }
          } else {
            // passthrough data must be passed both into the serializer and render
            // because, if the serializer does accept passthrough data, then passing it in is how
            // it gets into the serializer, but if it does not accept passthrough data, and therefore
            // does not pass it into the call to DreamSerializer/ObjectSerializer,
            // then it would be lost to serializers rendered via rendersOne/Many, and SerializerRenderer
            // handles passing its passthrough data into those
            accumulator[outputAttributeName] =
              serializerBuilder?.render(passthroughData, this.renderOpts) ?? null
            return accumulator
          }
        }
        //////////////////////
        // end: rendersOnes //
        //////////////////////

        //////////////////
        // rendersManys //
        //////////////////
        case 'rendersMany': {
          const outputAttributeName = this.setCase(attribute.options?.as ?? attribute.name)
          const associatedObjects = data[attribute.name]

          if (!associatedObjects) throw new RendersManyMustReceiveArray(attribute, associatedObjects)

          // Hoisted out of the map: the context is identical for every element, is immutable, and is
          // read only while an error message is being built, so one object serves the whole
          // collection rather than one per element.
          const resolutionContext = renderTimeResolutionContext(
            attribute.options,
            'rendersMany',
            attribute.name
          )

          accumulator[outputAttributeName] = compact(associatedObjects as ViewModel[]).map(
            associatedObject => {
              const serializer = serializerForAssociatedObject(
                associatedObject,
                attribute.options,
                resolutionContext
              )

              return (
                // passthrough data going into the serializer is the argument that gets
                // used in the custom attribute callback function
                serializer(associatedObject, passthroughData)
                  // passthrough data must be passed both into the serializer and render
                  // because, if the serializer does accept passthrough data, then passing it in is how
                  // it gets into the serializer, but if it does not accept passthrough data, and therefore
                  // does not pass it into the call to DreamSerializer/ObjectSerializer,
                  // then it would be lost to serializers rendered via rendersOne/Many, and SerializerRenderer
                  // handles passing its passthrough data into those
                  .render(passthroughData, this.renderOpts)
              )
            }
          )

          return accumulator
        }
        ///////////////////////
        // end: rendersManys //
        ///////////////////////

        default: {
          // protection so that if a new ValidationType is ever added, this will throw a type error at build time
          const _never: never = attributeType
          throw new Error(`Unhandled serializer attribute type: ${_never as string}`)
        }
      }
    }, renderedAttributes)
    return renderedAttributes
  }

  /**
   * @internal
   *
   * Names the serializer in an error. The builder holds no reference to the
   * serializer function that built it, so it is named by the class it renders.
   */
  public serializerDescription() {
    const builder = this.serializerBuilder as
      | DreamSerializerBuilder<any, any>
      | ObjectSerializerBuilder<any, any>
      | null
    if (builder instanceof DreamSerializerBuilder) {
      return `DreamSerializer of ${(builder['$typeForOpenapi'] as typeof Dream).sanitizedName}`
    }
    const data = builder?.['data'] as object | null | undefined
    return `ObjectSerializer of ${data?.constructor?.name || 'Object'}`
  }

  private setCaseOfDefinedKeys(value: unknown) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return value

    return Object.keys(value).reduce<Record<string, unknown>>((casedValue, key) => {
      const keyValue = (value as Record<string, unknown>)[key]
      if (keyValue !== undefined) casedValue[this.setCase(key)] = keyValue
      return casedValue
    }, {})
  }

  private setCase(attr: string) {
    switch (this.renderOpts.casing) {
      case 'camel':
        return attr
      case 'snake':
        return snakeify(attr)
      default: {
        // protection so that if a new Casing is ever added, this will throw a type error at build time
        const _never: never = this.renderOpts.casing
        throw new Error(`Unhandled Casing: ${_never as string}`)
      }
    }
  }
}

type RefusableAttributeType = 'attribute' | 'delegatedAttribute' | 'customAttribute'

function applyRenderingOptionsToAttribute(
  data: Dream | object | null,
  value: any,
  attributeName: string,
  options:
    | NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption
    | Partial<NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption>
    | undefined,
  passthroughData: object,
  renderOptions: SerializerRendererOpts,
  // named only in the error thrown for a model in the value
  renderer: SerializerRenderer,
  attributeType: RefusableAttributeType
) {
  if (Array.isArray(value))
    return value.map((val, index) =>
      _applyRenderingOptionsToAttribute(
        data,
        val,
        attributeName,
        options,
        passthroughData,
        renderOptions,
        renderer,
        attributeType,
        `[${index}]`
      )
    )
  return _applyRenderingOptionsToAttribute(
    data,
    value,
    attributeName,
    options,
    passthroughData,
    renderOptions,
    renderer,
    attributeType,
    ''
  )
}

function _applyRenderingOptionsToAttribute(
  data: Dream | object | null,
  value: any,
  attributeName: string,
  options:
    | NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption
    | Partial<NonAutomaticSerializerAttributeOptionsWithPossibleDecimalRenderOption>
    | undefined,
  passthroughData: object,
  renderOptions: SerializerRendererOpts,
  renderer: SerializerRenderer,
  attributeType: RefusableAttributeType,
  path: string
) {
  if (value instanceof DreamSerializerBuilder || value instanceof ObjectSerializerBuilder)
    return value.render(passthroughData, renderOptions)

  if (value instanceof DateTime || value instanceof CalendarDate || value instanceof BaseClockTime) {
    return value.toISO()
  }

  if (value !== null && typeof value === 'object') {
    // a serializer builder nested in a plain object or array is rendered, as one that is the value
    // is above; a model or view model, the value itself or nested in one, is refused, since
    // JSON-encoding a Dream model sends every column it holds
    const { data: rendered, unrendered } = renderSerializerBuilders(
      value,
      passthroughData,
      renderOptions,
      path
    )
    if (unrendered)
      throw new UnrenderedModelInSerializerAttribute(
        renderer.serializerDescription(),
        attributeType,
        attributeName,
        unrendered
      )
    return rendered
  }

  if (typeof value === 'bigint') return value.toString()
  const precision = options?.precision
  if (typeof value === 'number' && typeof precision === 'number') return round(value, precision)
  return value ?? null
}

/**
 * `resolutionContext` is error-only: it names the rendersOne/rendersMany this object is being
 * rendered through, so that a serializer that cannot be resolved for it says which association led
 * here rather than only which class failed. It is `undefined` whenever no resolution will happen —
 * see `renderTimeResolutionContext`.
 */
function serializerForAssociatedObject<ObjectType extends Dream | ViewModel>(
  associatedObject: ObjectType,
  options: InternalAnyRendersOneOrManyOpts,
  resolutionContext: SerializerResolutionContext | undefined
): DreamModelSerializerType | SimpleObjectSerializerType {
  if (options.serializer) return options.serializer
  return inferSerializerFromDreamOrViewModel(associatedObject, options.serializerKey, resolutionContext)
}

/**
 * Builds the error-only resolution context for one rendered association, or `undefined` when the
 * render will not resolve a serializer at all.
 *
 * Rendering is a hot path — once per rendered association per request, and `rendersMany` renders one
 * element at a time from a collection — so this deliberately allocates nothing it cannot use:
 * `serializerForAssociatedObject` returns `options.serializer` before resolving anything when the
 * association declares its own serializer, and in that case there is no resolution to describe.
 * Callers build this once per rendered association and share it across every element.
 *
 * The renderer holds no serializer object, so the edge carries no `declaredBy` — see
 * `SerializerResolutionContext`.
 */
function renderTimeResolutionContext(
  options: InternalAnyRendersOneOrManyOpts,
  type: SerializerResolutionEdge['type'],
  associationName: string
): SerializerResolutionContext | undefined {
  if (options.serializer) return undefined
  return { edge: { type, associationName } }
}
