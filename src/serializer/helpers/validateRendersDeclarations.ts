import Dream from '../../Dream.js'
import InvalidRendersDeclaration from '../../errors/serializers/InvalidRendersDeclaration.js'
import {
  DreamModelSerializerType,
  InternalAnyTypedSerializerRendersMany,
  InternalAnyTypedSerializerRendersOne,
  SimpleObjectSerializerType,
} from '../../types/serializer.js'
import DreamSerializerBuilder from '../builders/DreamSerializerBuilder.js'

type RendersAttribute = InternalAnyTypedSerializerRendersOne<any> | InternalAnyTypedSerializerRendersMany<any>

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
      if (modelsToCheck.some(model => mayBeValid(attribute, model, registeredModels))) continue

      throw new InvalidRendersDeclaration(
        serializerName,
        dreamClass,
        attribute.type,
        attribute.name,
        modelsToCheck.map(model => associationType(model, attribute.name)).find(type => type)
      )
    }
  }
}

/**
 * Whether the declaration is valid for `model`, or cannot be judged because the model's
 * associations are incomplete.
 */
function mayBeValid(
  { type: method, name, options }: RendersAttribute,
  model: typeof Dream,
  registeredModels: (typeof Dream)[]
): boolean {
  switch (associationType(model, name)) {
    case 'HasMany':
      return method === 'rendersMany'

    case 'BelongsTo':
    case 'HasOne':
      return method === 'rendersOne'

    case undefined:
      if (options.serializer || options.viewModelClass || options.dreamClass) return true
      return !hasAllAssociations(model, registeredModels)
  }
}

/**
 * The kind of association `name` is on `model`, or undefined when it is not one. A name every
 * object inherits, such as `constructor`, finds a value that is not association metadata, and so
 * has no `type`.
 */
function associationType(model: typeof Dream, name: string) {
  return model['getAssociationMetadata'](name)?.type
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
