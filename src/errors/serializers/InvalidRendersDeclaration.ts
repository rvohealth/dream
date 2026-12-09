import Dream from '../../Dream.js'

/**
 * Thrown while `DreamApp.init` runs, for a registered `DreamSerializer` whose
 * `rendersOne` or `rendersMany` names a property that is not an association of
 * its model and gives no serializer to render it with, so nothing says which
 * serializer renders the property.
 *
 * Not exported: an application fixes the declaration rather than catching
 * this.
 */
export default class InvalidRendersDeclaration extends Error {
  constructor(
    public serializerName: string,
    public dreamClass: typeof Dream,
    public method: 'rendersOne' | 'rendersMany',
    public property: string
  ) {
    super()
  }

  public override get message() {
    const model = this.dreamClass.sanitizedName

    return `
${this.serializerName} declares .${this.method}('${this.property}') on ${model}, but no association named '${this.property}' is registered on ${model}, and the declaration gives no serializer.

If '${this.property}' returns an association of ${model}, render that association under this name, which
\`preloadFor\` also preloads:

  .${this.method}('<association>', { as: '${this.property}' })

Otherwise, give the serializer that renders it, and load whatever '${this.property}' reads
before rendering, since \`preloadFor\` preloads only associations:

  .${this.method}('${this.property}', { serializer: <serializer> })`
  }
}
