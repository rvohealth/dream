import Dream from '../Dream.js'
import { ModelShapeDecoratorName } from './ModelDeclaredShapeContainsReference.js'

/**
 * Whether `value` can be a shape declared on a model: a shorthand string, an
 * array (a nullable shorthand such as `['string', 'null']`) or an object. Any
 * other value (`undefined`, `null`, a number, a boolean) declares no shape.
 */
export function isDeclarableShape(value: unknown): boolean {
  return typeof value === 'string' || (typeof value === 'object' && value !== null)
}

/**
 * Thrown when the models load at boot (`sync` and `db:migrate` included) for
 * a `@deco.Virtual`, `@deco.Encrypted` or `@deco.JSON` declared with a value
 * that is not a shape (`undefined`, `null`, a number or a boolean), one that
 * got past the types through a cast or JavaScript.
 *
 * Not exported: an application fixes the declaration rather than catching
 * this.
 */
export default class ModelDeclaredShapeIsNotAShape extends Error {
  constructor(
    public dreamClass: typeof Dream,
    public decoratorName: ModelShapeDecoratorName,
    public property: string,
    public value: unknown
  ) {
    super()
  }

  public override get message() {
    const declaration = `${this.dreamClass.name}#${this.property}`
    const given =
      this.decoratorName === '@deco.Encrypted'
        ? `The \`openapi\` option passed to ${this.decoratorName} on ${declaration}`
        : `The shape passed to ${this.decoratorName} on ${declaration}`

    return `
${given} is not a shape: it is ${describedValue(this.value)}.

A shape declared on a model is one of Dream's OpenAPI shorthands (such as
'string'), a nullable shorthand (such as ['string', 'null']), or an OpenAPI
shape object. A value that is none of these got past the types through a
cast or JavaScript, and would leave the property without a shape.

${this.fix(declaration)}`
  }

  private fix(declaration: string) {
    switch (this.decoratorName) {
      case '@deco.JSON':
        return `Declare the column's shape in @deco.JSON on ${declaration}, one that admits no
string, such as \`@deco.JSON('string[]')\` or an object shape such as
\`@deco.JSON({ type: 'object', properties: { ... } })\`.`

      case '@deco.Encrypted':
        return `Declare a shape in the \`openapi\` option of @deco.Encrypted on ${declaration},
such as \`{ openapi: 'string' }\`, or omit \`openapi\` to declare a string.`

      case '@deco.Virtual':
        return `Declare the property's shape in @deco.Virtual on ${declaration}, such as
\`@deco.Virtual('string')\`, or \`@deco.Virtual('json')\` for any object.`
    }
  }
}

function describedValue(value: unknown): string {
  if (value === undefined) return 'undefined'
  if (value === null) return 'null'
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint')
    return `the ${typeof value} ${String(value)}`
  return `a ${typeof value}`
}
