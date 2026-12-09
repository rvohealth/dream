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
 * A base model with no table is not in `models`, and its associations are registered only on the
 * models that extend it, so a serializer on one is checked against those. They may declare
 * different associations under one name, so it is refused only when it is invalid for all of them.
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

    const dreamClass: typeof Dream = builder['$typeForOpenapi']
    const modelsToCheck = registeredModels.includes(dreamClass)
      ? [dreamClass]
      : registeredModels.filter(model => extendsModel(model, dreamClass))
    if (!modelsToCheck.length) continue

    for (const attribute of builder['attributes']) {
      if (attribute.type !== 'rendersOne' && attribute.type !== 'rendersMany') continue

      const { options } = attribute
      const givesSerializer = options.serializer || options.viewModelClass || options.dreamClass

      // a name every object inherits, such as `constructor`, finds a value that is not
      // association metadata, and so has no association `type`
      const associationTypes = modelsToCheck.map(
        model => model['getAssociationMetadata'](attribute.name)?.type
      )
      const mayBeValid = modelsToCheck.some((model, index) => {
        const associationType = associationTypes[index]
        return associationType
          ? (associationType === 'HasMany') === (attribute.type === 'rendersMany')
          : givesSerializer || !hasAllAssociations(model, registeredModels)
      })
      if (mayBeValid) continue

      throw new InvalidRendersDeclaration(
        serializerName,
        dreamClass,
        attribute.type,
        attribute.name,
        associationTypes.find(associationType => associationType)
      )
    }
  }
}

/**
 * Whether `model` extends `baseModel` or another copy of it.
 *
 * Vitest can evaluate one model file twice while several files import it at once, and the models
 * that extend that model may then extend different copies of it, whose source is the same.
 */
function extendsModel(model: typeof Dream, baseModel: typeof Dream): boolean {
  const parent = Object.getPrototypeOf(model) as typeof Dream
  if (!parent.isDream) return false
  return parent === baseModel || String(parent) === String(baseModel) || extendsModel(parent, baseModel)
}

/**
 * Whether a name missing from the model's associations is certainly not one of them.
 *
 * An STI child reads its associations from the base model it extends, which has them only if it is
 * registered. The child may extend another copy of its base, which is not (see `extendsModel`).
 */
function hasAllAssociations(model: typeof Dream, registeredModels: (typeof Dream)[]) {
  if (!model['isSTIChild']) return true

  const baseModel = model['stiBaseClassOrOwnClass']
  return registeredModels.includes(baseModel) && model.prototype instanceof baseModel
}
