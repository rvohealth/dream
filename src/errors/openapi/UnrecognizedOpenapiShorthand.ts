/**
 * Thrown when the shape expansion (`expandOpenapiShorthand`) meets a string,
 * at any depth, that is not one of Dream's shorthands
 * (`openapiShorthandPrimitiveTypes`), such as a misspelled `'interger'` or a
 * bare `'object'`. `openapiShorthandToOpenapi` does not expand: given such a
 * string as the whole shape, it throws `UnrecognizedOpenapiShape`.
 *
 * Not exported: the shape is fixed rather than this caught.
 */
export default class UnrecognizedOpenapiShorthand extends Error {
  constructor(private shorthand: any) {
    super()
  }

  public override get message() {
    return `Unrecognized OpenAPI shorthand: ${JSON.stringify(this.shorthand)}

A string in an OpenAPI shape must be one of Dream's shorthands, listed in
\`openapiShorthandPrimitiveTypes\` (exported from \`@rvoh/dream/openapi\`), each of
which may be made nullable as \`['<name>', 'null']\`. ${this.fix()}`
  }

  private fix() {
    if (this.shorthand === 'object')
      return `For an object, declare
\`{ type: 'object' }\` (with its \`properties\`), or 'json' for any object.`

    if (this.shorthand === 'array')
      return `For an array, declare
\`{ type: 'array', items: <shape> }\`, or an array shorthand such as 'string[]'.`

    return `Declare one of them, or a
full OpenAPI shape such as \`{ type: 'string', format: '<format>' }\`.`
  }
}
