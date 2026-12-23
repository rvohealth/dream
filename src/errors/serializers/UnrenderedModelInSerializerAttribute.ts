import uncapitalize from '../../helpers/uncapitalize.js'
import type { UnrenderedSerializerValue } from '../../serializer/helpers/renderSerializerBuilders.js'

/**
 * Thrown while a serializer renders, when the value of one of its `attribute`,
 * `delegatedAttribute` or `customAttribute` declarations is a Dream model or a
 * view model, or a plain object or array holding one at any depth. Dream does
 * not render a model or view model no serializer rendered: JSON-encoding a
 * Dream model sends every column it holds, password digests included.
 *
 * Not exported: it signals a mistake in a serializer, which an application
 * fixes rather than catches.
 */
export default class UnrenderedModelInSerializerAttribute extends Error {
  // only names are kept, never the value itself: the error is logged, and the
  // value's own fields are what must not be sent or logged
  private kind: UnrenderedSerializerValue['kind']
  private className: string
  private path: string

  constructor(
    private serializerDescription: string,
    private attributeType: 'attribute' | 'delegatedAttribute' | 'customAttribute',
    private attributeName: string,
    // renderSerializerBuilders describes the value (its kind, class name and
    // bounded path), so this error and Psychic's describe it the same way
    { path, kind, className }: UnrenderedSerializerValue
  ) {
    super()
    this.kind = kind
    this.className = className
    this.path = path
  }

  public override get message() {
    const { kind, className, attributeType, attributeName } = this
    const where = this.path
      ? `holds ${kind}, ${className}, at \`${this.path}\`,`
      : `is ${kind}, ${className},`
    const valueExample =
      attributeType === 'customAttribute'
        ? `() => ${className}Serializer(${uncapitalize(className)})`
        : `a customAttribute returning ${className}Serializer(...)`

    return `
The ${this.serializerDescription} renders ${attributeType} \`${attributeName}\`, whose value ${where}
which no serializer rendered. Dream does not render a model or view model in an attribute's value:
JSON-encoding a Dream model sends every column it holds.

Render it with a serializer instead. For an association of the model, declare it with
\`rendersOne\` or \`rendersMany\` in place of the ${attributeType}:

  .rendersOne('<association>')
  .rendersMany('<association>')

Otherwise, return a serializer builder in its place, e.g. ${valueExample};
a serializer builder that is the value, or is nested in a plain object or array the value holds,
is rendered.`
  }
}
