import Dream from '../../Dream.js'

/**
 * Thrown while `DreamApp.init` runs, for a registered `DreamSerializer` whose
 * `rendersOne` or `rendersMany` names:
 * - an association the method cannot render: `rendersOne` a `HasMany`, which
 *   holds an array, or `rendersMany` a `BelongsTo` or `HasOne`, which holds a
 *   single model; or
 * - a property that is not an association of its model, giving no serializer to
 *   render it with, so nothing says which serializer renders the property.
 *
 * Not exported: an application fixes the declaration rather than catching
 * this.
 */
export default class InvalidRendersDeclaration extends Error {
  constructor(
    public serializerName: string,
    public dreamClass: typeof Dream,
    public method: 'rendersOne' | 'rendersMany',
    public property: string,
    /** undefined when the property is not an association */
    public associationType: 'BelongsTo' | 'HasOne' | 'HasMany' | undefined
  ) {
    super()
  }

  public override get message() {
    const model = this.dreamClass.sanitizedName
    const declaration = `${this.serializerName} declares .${this.method}('${this.property}') on ${model}`

    switch (this.associationType) {
      case undefined:
        return `
${declaration}, but no association named '${this.property}' is registered on ${model}, and the declaration gives no serializer.

If '${this.property}' returns an association of ${model}, render that association under this name, which
\`preloadFor\` also preloads:

  .${this.method}('<association>', { as: '${this.property}' })

Otherwise, give the serializer that renders it, and load whatever '${this.property}' reads
before rendering, since \`preloadFor\` preloads only associations:

  .${this.method}('${this.property}', { serializer: <serializer> })`

      case 'HasMany':
        return `
${declaration}, but '${this.property}' is a HasMany association, which holds an array, and \`rendersOne\` renders a single value.

Render the array with \`rendersMany\`:

  .rendersMany('${this.property}')

To render something computed from the whole collection instead, add a property to ${model} that
returns a view model built from '${this.property}', and render that property:

  .rendersOne('<property>', { viewModelClass: <view model class> })

Then preload '${this.property}' wherever the serializer is rendered, as in
\`${model}.preloadFor('default').preload('${this.property}')\`: the property is not an association, so
\`preloadFor\` alone does not preload what it reads.`

      case 'BelongsTo':
      case 'HasOne':
        return `
${declaration}, but '${this.property}' is a ${this.associationType} association, which holds a single model, and \`rendersMany\` renders an array.

Render the model with \`rendersOne\`:

  .rendersOne('${this.property}')`
    }
  }
}
