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
 * @param serializers - The registered serializers, by global name
 * @param models - The registered models, by global name
 */
export default function validateRendersDeclarations(
  serializers: Record<string, DreamModelSerializerType | SimpleObjectSerializerType>,
  models: Record<string, typeof Dream>
) {
  const registeredModels = Object.values(models)

  for (const [serializerName, serializer] of Object.entries(serializers)) {
    const builder = serializer(undefined, undefined)
    if (!(builder instanceof DreamSerializerBuilder)) continue

    const model: typeof Dream = builder['$typeForOpenapi']
    // Checking this one model is enough. Every Dream model has a table, and every model with a table
    // is registered, so the only classes skipped here are the application base classes, such as
    // `ApplicationModel`, and the second copy of a model that Vitest evaluated twice (see
    // `hasAllAssociations`). Do not look for models that extend an unregistered class: a base model
    // with no table, whose associations belong to its children, is not something Dream supports.
    if (!registeredModels.includes(model)) continue

    for (const attribute of builder['attributes']) {
      if (attribute.type !== 'rendersOne' && attribute.type !== 'rendersMany') continue

      // undefined for a name that is not an association, including one every object inherits, such
      // as `constructor`, which finds a value that is not association metadata
      const associationType = model['getAssociationMetadata'](attribute.name)?.type

      if (associationType) {
        const fittingMethod = associationType === 'HasMany' ? 'rendersMany' : 'rendersOne'
        if (attribute.type === fittingMethod) continue
      } else {
        const { serializer, viewModelClass, dreamClass } = attribute.options
        if (serializer || viewModelClass || dreamClass) continue
        if (!hasAllAssociations(model, registeredModels)) continue
      }

      throw new InvalidRendersDeclaration(
        serializerName,
        model,
        attribute.type,
        attribute.name,
        associationType
      )
    }
  }
}

/**
 * Whether a name missing from the model's associations is certainly not one of them.
 *
 * An STI child reads its associations from the base model it extends, which has them only if it is
 * registered. Vitest can evaluate one model file twice while several files import it at once, and
 * the child may then extend the copy that is not registered.
 */
function hasAllAssociations(model: typeof Dream, registeredModels: (typeof Dream)[]) {
  if (!model['isSTIChild']) return true

  const baseModel = model['stiBaseClassOrOwnClass']
  return registeredModels.includes(baseModel) && model.prototype instanceof baseModel
}
