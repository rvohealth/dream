import { openapiShorthandPrimitiveTypes } from '../dream/constants.js'
import Dream from '../Dream.js'
import { ModelShapeDecoratorName } from './ModelDeclaredShapeContainsReference.js'

/**
 * Thrown when the models load at boot (`sync` and `db:migrate` included) for
 * a shape declared with `@deco.Virtual`, `@deco.Encrypted` or `@deco.JSON`
 * that names a type Dream does not recognize, one that got past the types
 * through a cast, an `as const` constant or JavaScript.
 *
 * Not exported: an application fixes the declaration rather than catching
 * this.
 */
export default class ModelDeclaredShapeNamesUnrecognizedType extends Error {
  constructor(
    public dreamClass: typeof Dream,
    public decoratorName: ModelShapeDecoratorName,
    public property: string,
    public typeName: string,
    public path: string,
    public inTypeKeyword: boolean,
    public closestRecognizedName: string | null
  ) {
    super()
  }

  public override get message() {
    const where = this.path === '' ? 'at the top level of the shape' : `at \`${this.path}\``
    const declaration = `${this.dreamClass.name}#${this.property}`

    return `
The shape passed to ${this.decoratorName} on ${declaration} names a type
Dream does not recognize: '${this.typeName}' ${where}.

A type name in a shape declared on a model must be one of Dream's OpenAPI
shorthands, each of which may be made nullable as \`['<name>', 'null']\`:

${wrappedNames()}

An object shape's \`type\` may also be 'object' or 'array'. For a string with a
format Dream has no shorthand for, declare \`{ type: 'string', format: '<format>' }\`.

${this.fix(declaration)}`
  }

  private fix(declaration: string) {
    if (this.closestRecognizedName !== null)
      return `Did you mean '${this.closestRecognizedName}'? Declare it in place of '${this.typeName}' in
${this.decoratorName} on ${declaration}.`

    if (!this.inTypeKeyword && this.typeName === 'object')
      return `Declare \`{ type: 'object' }\` (with its \`properties\`), or 'json' for any object,
in place of 'object' in ${this.decoratorName} on ${declaration}.`

    if (!this.inTypeKeyword && this.typeName === 'array')
      return `Declare \`{ type: 'array', items: <shape> }\`, or an array shorthand such as
'string[]', in place of 'array' in ${this.decoratorName} on ${declaration}.`

    return `Declare one of the names above, or a full OpenAPI shape, in place of
'${this.typeName}' in ${this.decoratorName} on ${declaration}.`
  }
}

function wrappedNames() {
  const lines: string[] = []
  let line = ' '

  for (const name of openapiShorthandPrimitiveTypes) {
    const entry = ` '${name}',`
    if (line.length + entry.length > 78) {
      lines.push(line)
      line = ' '
    }
    line += entry
  }
  lines.push(line.replace(/,$/, ''))

  return lines.join('\n')
}
