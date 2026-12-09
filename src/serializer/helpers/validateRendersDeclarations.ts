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
        // the name may be an association that this copy of the model is missing, so it proves nothing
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
 * Whether the model's list of associations is complete, so that a name missing from it is certainly
 * not an association.
 *
 * It is always complete in a running app. It can be incomplete only under Vitest, which may
 * evaluate one model file twice while several files import it at once. For example, with `Balloon`
 * declaring `sandbags` and its STI child `Latex` extending it:
 *
 * 1. Vitest evaluates `Balloon.ts` twice, which makes two `Balloon` classes.
 * 2. Dream registers one of them, and sets up the associations of that one only.
 * 3. `Latex` extends the other. An STI child reads its associations from its base model, so
 *    `Latex` appears to have no `sandbags`.
 *
 * Refusing `.rendersMany('sandbags')` on `Latex` then would fail specs at random for a valid
 * serializer. So the list counts as complete for an STI child only when the base model it names in
 * `@STI` is registered and is the class it really extends.
 */
function hasAllAssociations(model: typeof Dream, registeredModels: (typeof Dream)[]) {
  if (!model['isSTIChild']) return true

  const baseModel = model['stiBaseClassOrOwnClass']
  return registeredModels.includes(baseModel) && model.prototype instanceof baseModel
}
