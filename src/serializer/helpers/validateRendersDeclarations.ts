import Dream from '../../Dream.js'
import InvalidRendersDeclaration from '../../errors/serializers/InvalidRendersDeclaration.js'
import { DreamModelSerializerType, SimpleObjectSerializerType } from '../../types/serializer.js'
import DreamSerializerBuilder from '../builders/DreamSerializerBuilder.js'

/**
 * @internal
 *
 * Refuses a `rendersOne` or `rendersMany` on a `DreamSerializer` that names:
 * - an association the method cannot render whatever its options: `rendersOne` a `HasMany`, or
 *   `rendersMany` a `BelongsTo` or `HasOne`
 * - a property that is not an association of its model, with nothing that says which serializer
 *   renders it
 *
 * Only serializers on a model in `models` are checked. A base model with no table is not among
 * them: its associations are registered only on the models that extend it, so they would look
 * missing here.
 *
 * @param serializers - The registered serializers, by global name
 * @param models - The registered models, by global name
 */
export default function validateRendersDeclarations(
  serializers: Record<string, DreamModelSerializerType | SimpleObjectSerializerType>,
  models: Record<string, typeof Dream>
) {
  const modelClasses = new Set(Object.values(models))

  for (const [serializerName, serializer] of Object.entries(serializers)) {
    const builder = serializer(undefined, undefined)
    if (!(builder instanceof DreamSerializerBuilder)) continue

    const dreamClass: typeof Dream = builder['$typeForOpenapi']
    if (!modelClasses.has(dreamClass)) continue

    for (const attribute of builder['attributes']) {
      if (attribute.type !== 'rendersOne' && attribute.type !== 'rendersMany') continue

      // a name every object inherits, such as `constructor`, finds a value that is not
      // association metadata, and so has no association `type`
      const associationType = dreamClass['getAssociationMetadata'](attribute.name)?.type
      const { options } = attribute
      const isValid = associationType
        ? (associationType === 'HasMany') === (attribute.type === 'rendersMany')
        : options.serializer || options.viewModelClass || options.dreamClass
      if (isValid) continue

      throw new InvalidRendersDeclaration(
        serializerName,
        dreamClass,
        attribute.type,
        attribute.name,
        associationType
      )
    }
  }
}
