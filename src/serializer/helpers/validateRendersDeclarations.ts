import Dream from '../../Dream.js'
import AssociationDeclaredAsSerializerAttribute from '../../errors/serializers/AssociationDeclaredAsSerializerAttribute.js'
import InvalidRendersDeclaration from '../../errors/serializers/InvalidRendersDeclaration.js'
import { DreamModelSerializerType, SimpleObjectSerializerType } from '../../types/serializer.js'
import DreamSerializerBuilder from '../builders/DreamSerializerBuilder.js'

/**
 * @internal
 *
 * Refuses a `rendersOne` or `rendersMany` on a `DreamSerializer` that names:
 * - an association the method cannot render: `rendersOne` a `HasMany`, or `rendersMany` a
 *   `BelongsTo` or `HasOne`
 * - a property that is not an association, without saying which serializer renders it
 *
 * and an `attribute` on a `DreamSerializer` that names an association of its model, or a
 * `delegatedAttribute` that names an association of the target association's model (of any of its
 * models, for a polymorphic `BelongsTo`): an association holds a model, which only `rendersOne` or
 * `rendersMany` renders, so the render would refuse it. A `delegatedAttribute` whose target is not an
 * association, and a `customAttribute`, are left to the render, since nothing here says what they
 * hold.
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

    // Skips application base classes, such as `ApplicationModel`, and duplicate classes made by Vitest
    // (see below). Every other model has a table, so do not handle one without (see AGENTS.md).
    if (!registeredModels.includes(model)) continue

    // Happens only in specs: Vitest sometimes evaluates a model file twice, making two classes, and
    // Dream sets up associations only on the one it registers. An STI child that extends the other
    // has no associations, so its valid declarations would be refused.
    if (extendsUnregisteredSTIBase(model, registeredModels)) continue

    for (const attribute of builder['attributes']) {
      if (attribute.type === 'attribute') {
        const associationType = model['getAssociationMetadata'](attribute.name)?.type
        if (associationType)
          throw new AssociationDeclaredAsSerializerAttribute(
            serializerName,
            model,
            { method: 'attribute', property: attribute.name },
            associationType
          )
        continue
      }

      if (attribute.type === 'delegatedAttribute') {
        const targetAssociation = model['getAssociationMetadata'](attribute.targetName)
        if (!targetAssociation) continue

        const targetClassOrClasses = targetAssociation.modelCB()
        const targetClasses = Array.isArray(targetClassOrClasses)
          ? targetClassOrClasses
          : [targetClassOrClasses]

        for (const targetClass of targetClasses) {
          const associationType = targetClass['getAssociationMetadata'](attribute.name)?.type
          if (associationType)
            throw new AssociationDeclaredAsSerializerAttribute(
              serializerName,
              model,
              {
                method: 'delegatedAttribute',
                targetName: attribute.targetName,
                targetAssociationType: targetAssociation.type,
                targetClass,
                property: attribute.name,
              },
              associationType
            )
        }
        continue
      }

      if (attribute.type !== 'rendersOne' && attribute.type !== 'rendersMany') continue

      // undefined when the name is not an association
      const associationType = model['getAssociationMetadata'](attribute.name)?.type
      const { serializer, viewModelClass, dreamClass } = attribute.options

      const isValid = associationType
        ? attribute.type === (associationType === 'HasMany' ? 'rendersMany' : 'rendersOne')
        : serializer || viewModelClass || dreamClass

      if (!isValid)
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

function extendsUnregisteredSTIBase(model: typeof Dream, registeredModels: (typeof Dream)[]) {
  const extendsRegisteredSTIBase = registeredModels.some(
    registeredModel => registeredModel['isSTIBase'] && model.prototype instanceof registeredModel
  )
  return model['isSTIChild'] && !extendsRegisteredSTIBase
}
