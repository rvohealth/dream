import Dream from '../../Dream.js'

/**
 * Thrown while `DreamApp.init` runs, for a registered `DreamSerializer` that
 * declares an association as an `attribute`, or as the attribute of a
 * `delegatedAttribute` (an association of the target association's model). An
 * association holds a Dream model, or an array of them, and Dream does not
 * render a model no serializer rendered, so the declaration could only fail at
 * the first render that has the association loaded.
 *
 * Not exported: an application fixes the declaration rather than catching
 * this.
 */
export default class AssociationDeclaredAsSerializerAttribute extends Error {
  constructor(
    public serializerName: string,
    public dreamClass: typeof Dream,
    public declaration:
      | { method: 'attribute'; property: string }
      | {
          method: 'delegatedAttribute'
          targetName: string
          targetAssociationType: 'BelongsTo' | 'HasOne' | 'HasMany'
          targetClass: typeof Dream
          property: string
        },
    public associationType: 'BelongsTo' | 'HasOne' | 'HasMany'
  ) {
    super()
  }

  public override get message() {
    const model = this.dreamClass.sanitizedName
    const { declaration, associationType } = this
    const { property } = declaration
    const rendersMethod = associationType === 'HasMany' ? 'rendersMany' : 'rendersOne'

    switch (declaration.method) {
      case 'attribute':
        return `
${this.serializerName} declares .attribute('${property}') on ${model}, but '${property}' is a ${associationType} association.
An association holds ${associationType === 'HasMany' ? 'an array of Dream models' : 'a Dream model'}, which an attribute cannot render: JSON-encoding a Dream model
sends every column it holds.

Render the association with a serializer instead:

  .${rendersMethod}('${property}')`

      case 'delegatedAttribute': {
        const { targetName, targetAssociationType, targetClass } = declaration
        const target = targetClass.sanitizedName
        const targetRendersMethod = targetAssociationType === 'HasMany' ? 'rendersMany' : 'rendersOne'
        const throughDecorator =
          associationType === 'HasMany' || targetAssociationType === 'HasMany' ? 'HasMany' : 'HasOne'
        const throughRendersMethod = throughDecorator === 'HasMany' ? 'rendersMany' : 'rendersOne'

        return `
${this.serializerName} declares .delegatedAttribute('${targetName}', '${property}') on ${model}, but '${property}' is a ${associationType} association of ${target}.
An association holds ${associationType === 'HasMany' ? 'an array of Dream models' : 'a Dream model'}, which a delegated attribute cannot render: JSON-encoding a Dream model
sends every column it holds.

Render it with a serializer instead. Either render '${targetName}' with a serializer of ${target} that declares
\`.${rendersMethod}('${property}')\`:

  .${targetRendersMethod}('${targetName}', { serializerKey: '<key of that serializer>' })

or add an association to ${model} through '${targetName}', such as
\`@deco.${throughDecorator}('<model>', { through: '${targetName}', source: '${property}' })\`, and render it:

  .${throughRendersMethod}('<that association>')`
      }
    }
  }
}
