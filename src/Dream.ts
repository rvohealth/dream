import { CompiledQuery, Selectable } from 'kysely'

import yoctocolors from 'yoctocolors'
import { STI_SCOPE_NAME } from './decorators/class/STI.js'
import { VirtualAttributeStatement } from './decorators/field-or-getter/Virtual.js'
import associationToGetterSetterProp from './decorators/field/association/associationToGetterSetterProp.js'
import { blankAssociationsFactory } from './decorators/field/association/shared.js'
import { EncryptedAttributeStatement } from './decorators/field/Encrypted.js'
import { JSONColumnShapeStatement } from './decorators/field/JSON.js'
import { blankHooksFactory } from './decorators/field/lifecycle/shared.js'
import resortAllRecords from './decorators/field/sortable/helpers/resortAllRecords.js'
import { SortableFieldConfig } from './decorators/field/sortable/Sortable.js'
import { ScopeStatement } from './decorators/static-method/Scope.js'
import DreamApp from './dream-app/index.js'
import { RECURSIVE_SERIALIZATION_MAX_REPEATS } from './dream/constants.js'
import DreamClassTransactionBuilder from './dream/DreamClassTransactionBuilder.js'
import DreamInstanceTransactionBuilder from './dream/DreamInstanceTransactionBuilder.js'
import DreamTransaction from './dream/DreamTransaction.js'
import assertRecognizedAssociationConditionKeys, {
  DESTROY_ASSOCIATION_OPTION_KEYS,
  UPDATE_ASSOCIATION_OPTION_KEYS,
} from './dream/internal/associations/assertRecognizedAssociationConditionKeys.js'
import associationQuery from './dream/internal/associations/associationQuery.js'
import associationUpdateQuery from './dream/internal/associations/associationUpdateQuery.js'
import createAssociation from './dream/internal/associations/createAssociation.js'
import createOrUndestroyBy from './dream/internal/createOrUndestroyBy.js'
import destroyAssociation from './dream/internal/associations/destroyAssociation.js'
import loadedOrLoadAssociation from './dream/internal/associations/loadedOrLoadAssociation.js'
import undestroyAssociation from './dream/internal/associations/undestroyAssociation.js'
import associationStringToNameAndAlias from './dream/internal/associationStringToNameAndAlias.js'
import destroyDream from './dream/internal/destroyDream.js'
import { destroyOptions, reallyDestroyOptions, undestroyOptions } from './dream/internal/destroyOptions.js'
import ensureSTITypeFieldIsSet from './dream/internal/ensureSTITypeFieldIsSet.js'
import findOrCreateBy from './dream/internal/findOrCreateBy.js'
import findOrCreateLookupStatement from './dream/internal/findOrCreateLookupStatement.js'
import type {
  InstanceDestroyOptions,
  InstanceUpdateOptions,
} from './dream/internal/instanceMutationOptions.js'
import mergeSerializerAssociationEdges from './dream/internal/mergeSerializerAssociationEdges.js'
import printSerializerHierarchyLevel from './dream/internal/printSerializerHierarchyLevel.js'
import reload from './dream/internal/reload.js'
import runValidations from './dream/internal/runValidations.js'
import saveDream from './dream/internal/saveDream.js'
import {
  DEFAULT_BYPASS_ALL_DEFAULT_SCOPES,
  DEFAULT_DEFAULT_SCOPES_TO_BYPASS,
  DEFAULT_SKIP_HOOKS,
} from './dream/internal/scopeHelpers.js'
import undestroyDream from './dream/internal/undestroyDream.js'
import undestroyOrCreateBy from './dream/internal/undestroyOrCreateBy.js'
import updateOrCreateBy from './dream/internal/updateOrCreateBy.js'
import LeftJoinLoadBuilder from './dream/LeftJoinLoadBuilder.js'
import LoadBuilder from './dream/LoadBuilder.js'
import Query from './dream/Query.js'
import InternalEncrypt from './encrypt/InternalEncrypt.js'
import CannotAssociationQueryOnUnpersistedDream from './errors/associations/CannotAssociationQueryOnUnpersistedDream.js'
import CannotCreateAssociationOnUnpersistedDream from './errors/associations/CannotCreateAssociationOnUnpersistedDream.js'
import CannotDestroyAssociationOnUnpersistedDream from './errors/associations/CannotDestroyAssociationOnUnpersistedDream.js'
import CannotPassNullOrUndefinedToRequiredBelongsTo from './errors/associations/CannotPassNullOrUndefinedToRequiredBelongsTo.js'
import CannotUpdateAssociationOnUnpersistedDream from './errors/associations/CannotUpdateAssociationOnUnpersistedDream.js'
import CanOnlyPassBelongsToModelParam from './errors/associations/CanOnlyPassBelongsToModelParam.js'
import CannotCallUndestroyOnANonSoftDeleteModel from './errors/CannotCallUndestroyOnANonSoftDeleteModel.js'
import ConstructorOnlyForInternalUse from './errors/ConstructorOnlyForInternalUse.js'
import CreateOrFindByFailedToCreateAndFind, {
  CreateOrFindFailureCause,
} from './errors/CreateOrFindByFailedToCreateAndFind.js'
import CreateOrUpdateByFailedToCreateAndUpdate from './errors/CreateOrUpdateByFailedToCreateAndUpdate.js'
import DoNotSetEncryptedFieldsDirectly from './errors/DoNotSetEncryptedFieldsDirectly.js'
import GlobalNameNotSet from './errors/dream-app/GlobalNameNotSet.js'
import DreamMissingRequiredOverride from './errors/DreamMissingRequiredOverride.js'
import NonExistentScopeProvidedToResort from './errors/NonExistentScopeProvidedToResort.js'
import RecordNotFound from './errors/RecordNotFound.js'
import areEqual from './helpers/areEqual.js'
import camelize from './helpers/camelize.js'
import cloneDeepSafe from './helpers/cloneDeepSafe.js'
import cachedTypeForAttribute from './helpers/db/cachedTypeForAttribute.js'
import isJsonColumn from './helpers/db/types/isJsonColumn.js'
import notEqual from './helpers/notEqual.js'
import { inferSerializersFromDreamClassOrViewModelClassOrFail } from './serializer/helpers/inferSerializerFromDreamOrViewModel.js'
import serializerGlobalName from './serializer/helpers/serializerGlobalName.js'
import { HasManyStatement } from './types/associations/hasMany.js'
import { HasOneStatement } from './types/associations/hasOne.js'
import {
  AssociationMetadataMap,
  AssociationStatementsMap,
  OnStatementForSpecificColumns,
  PassthroughOnClause,
  WhereStatement,
} from './types/associations/shared.js'
import { AssociationTableNames, DbConnectionType } from './types/db.js'
import {
  AllDefaultScopeNames,
  AssociationNameToDream,
  AttributeKeys,
  CreateOrFindByExtraOpts,
  DefaultOrNamedScopeName,
  DreamAssociationNames,
  DreamAssociationNamesWithoutRequiredOnClauses,
  DreamAssociationNamesWithPassthroughOnClauses,
  DreamAssociationNamesWithRequiredOnClauses,
  DreamRawAttributes,
  DreamBelongsToAssociationNames,
  DreamColumnNames,
  DreamConstructorType,
  DreamHasManyAssociationNames,
  DreamHasOneAssociationNames,
  DreamModelAssociationNames,
  DreamParamSafeColumnNames,
  DreamPrimaryKeyType,
  DreamSerializerKey,
  FindablePropertiesForClass,
  GlobalModelNames,
  GlobalSerializerName,
  JoinAndStatements,
  OrderDir,
  PassthroughColumnNames,
  PassthroughOnClauseKeys,
  PluckEachArgs,
  PrimaryKeyForFind,
  RequiredOnClauseKeys,
  TableColumnNames,
  UndestroyOrCreateByExtraOpts,
  UpdateableAssociationProperties,
  UpdateableProperties,
  UpdateablePropertiesForClass,
  UpdateOrCreateByExtraOpts,
  ValidatedPluckEachColumnNames,
} from './types/dream.js'
import { HookStatement, HookStatementMap } from './types/lifecycle.js'
import {
  BaseModelColumnTypes,
  CursorPaginatedDreamQueryOptions,
  CursorPaginatedDreamQueryResult,
  DefaultQueryTypeOptions,
  FindEachOpts,
  LoadForModifierFn,
  PaginatedDreamQueryOptions,
  PaginatedDreamQueryResult,
  QueryWithJoinedAssociationsType,
  QueryWithJoinedAssociationsTypeAndNoPreload,
} from './types/query.js'
import { RecursiveSerializerInfo } from './types/recursiveSerialization.js'
import { DreamModelSerializerType, SimpleObjectSerializerType } from './types/serializer.js'
import { ValidationStatement, ValidationType } from './types/validation.js'
import {
  JoinedAssociation,
  JoinedAssociationsTypeFromAssociations,
  VariadicJoinsArgs,
  VariadicLeftJoinLoadArgs,
  VariadicLoadArgs,
} from './types/variadic.js'

export default class Dream {
  public DB: any

  /**
   * @internal
   *
   * This getter will throw an error when developers use .toEqual instead of
   * useToMatchDreamModels or useToMatchDreamModel in a vite spec. This
   * must be the first getter in the class in order for this to work, so don't move it.
   *
   */
  private get _useToMatchDreamModels(): any {
    throw new Error(`
      Hi there! It looks like you're trying to compare a Dream model in
      a Vite expectation using \`toEqual\`. That won't work.
      Instead, use \`toMatchDreamModel\` or \`toMatchDreamModels\`.

      For example, instead of:

        expect(balloons).toEqual([balloon])

      write:

        expect(balloons).toMatchDreamModels([balloon])
    `)
  }

  /**
   * @internal
   *
   * Modern Javascript sets all properties that do not have an explicit
   * assignment within the constructor to undefined in an implicit constructor.
   * Since the Dream constructor sets the value of properties of instances of
   * classes that extend Dream (e.g. when passing attributes to #new or #create
   * or when loading a model via one of the #find methods or #all), we need to
   * prevent those properties from being set back to undefined. Since all
   * properties corresponding to a database column get a setter, we achieve this
   * protection by including a guard in the setters that returns if this
   * property is set.
   *
   */
  private columnSetterGuardActivated: boolean = false

  /**
   * @internal
   *
   * Certain features (e.g. passing a Dream instance to `create` so that it automatically destructures polymorphic type and primary key)
   * need static access to things set up by decorators (e.g. associations). Stage 3 Decorators change the context that is available
   * at decoration time such that the class of a property being decorated is only avilable during instance instantiation. In order
   * to only apply static values once, on boot, `globallyInitializingDecorators` is set to true on Dream, and all Dream models are instantiated.
   *
   */
  private static globallyInitializingDecorators: boolean = false

  public get schema(): any {
    throw new DreamMissingRequiredOverride(this.constructor as typeof Dream, 'schema')
  }

  public get connectionName(): any {
    return 'default' as const
  }

  public get connectionTypeConfig(): any {
    throw new DreamMissingRequiredOverride(this.constructor as typeof Dream, 'connectionTypeConfig')
  }

  public get globalTypeConfig(): any {
    throw new DreamMissingRequiredOverride(this.constructor as typeof Dream, 'globalTypeConfig')
  }

  /**
   * Determines if the provided Dream class is the same as or a subclass of this Dream class.
   * This method is particularly useful for runtime type checking and works with STI (Single Table Inheritance) classes.
   *
   * For regular Dream classes, this checks if the provided class is exactly the same class.
   * For STI classes, this checks inheritance relationships - a child STI class will return true
   * when compared against its parent class.
   *
   * ```ts
   * // Regular class comparison
   * User.typeof(User)    // true
   * User.typeof(Pet)     // false
   *
   * // STI inheritance checking
   * class Balloon extends ApplicationModel {
   *   // base STI class
   * }
   *
   * class Mylar extends Balloon {
   *   // STI child class
   * }
   *
   * Balloon.typeof(Balloon) // true
   * Balloon.typeof(Mylar)   // false
   * Mylar.typeof(Balloon)   // true (child recognizes parent)
   * Mylar.typeof(Mylar)     // true
   *
   * // Runtime type checking with variables
   * const dreamClass: typeof Dream = getRandomDreamClass()
   * if (dreamClass.typeof(Pet)) {
   *   // dreamClass is Pet or a subclass of Pet
   * }
   * ```
   *
   * @param dreamClass - The Dream class to compare against this class
   * @returns `true` if the provided class is the same as this class or if this class is a subclass of the provided class (STI inheritance), `false` otherwise
   */
  public static typeof(dreamClass: typeof Dream): boolean {
    return this.new() instanceof dreamClass
  }

  /**
   * Shadows #primaryKey, a getter which can be overwritten to customize the id field
   * for a given model.
   *
   * @returns string
   */
  public static get primaryKey() {
    return this.prototype._primaryKey
  }

  /**
   * Shadows #table, a getter which can be overwritten to customize the table field
   * for a given model.
   *
   * @returns string
   */
  public static get table() {
    return this.prototype.table
  }

  /**
   * @internal
   *
   * The `createdAt` field may be customized on a Dream model:
   *
   * ```ts
   *  class User extends ApplicationModel {
   *    public get createdAtField() {
   *       return 'createdAtTimestamp' as const
   *    }
   *  }
   *
   * const user = await User.first()
   * user.createdAtTimestamp // returns the DateTime that this user was created
   *
   * @returns string
   */
  private get _createdAtField() {
    return (this as any).createdAtField || 'createdAt'
  }

  /**
   * @internal
   *
   * The `updatedAt` field may be customized on a Dream model:
   *
   * ```ts
   *  class User extends ApplicationModel {
   *    public get updatedAtField() {
   *       return 'updatedAtTimestamp' as const
   *    }
   *  }
   *
   * const user = await User.first()
   * user.updatedAtTimestamp // returns the DateTime that this user was updated
   * ```
   *
   * @returns string
   */
  private get _updatedAtField() {
    return (this as any).updatedAtField || 'updatedAt'
  }

  /**
   * @internal
   *
   * The `deletedAt` field may be customized on a Dream model:
   *
   * ```ts
   *  class User extends ApplicationModel {
   *    public get deletedAtField() {
   *       return 'deletedAtTimestamp' as const
   *    }
   *  }
   *
   * const user = await User.first()
   * await user.destroy()
   * user.deletedAtTimestamp // returns the DateTime that this user was soft-deleted
   * ```
   *
   * @returns string
   */
  private get _deletedAtField() {
    return (this as any).deletedAtField || 'deletedAt'
  }

  /**
   * @internal
   *
   * Model storage for association metadata, set when using the association decorators like:
   *   @deco.HasOne
   *   @deco.HasMany
   *   @deco.BelongsTo
   */
  private static associationMetadataByType: AssociationStatementsMap = blankAssociationsFactory(this, {
    freeze: true,
  })

  /**
   * @internal
   *
   * Model storage for scope metadata, set when using the Scope decorator
   * (this default assignment simply ensures that it is
   * always an array rather than undefined,
   * freezing ensures that we never modify the static array on the inherited Dream class)
   */
  private static scopes: {
    default: readonly ScopeStatement[] | ScopeStatement[]
    named: readonly ScopeStatement[] | ScopeStatement[]
  } = Object.freeze({
    default: Object.freeze([]),
    named: Object.freeze([]),
  })

  /**
   * @internal
   *
   * Model storage for virtual attribute metadata, set on the inheriting class when
   * using the Virtual decorator (this default assignment simply ensures that it is
   * always an array rather than undefined,
   * freezing ensures that we never modify the static array on the inherited Dream class)
   */
  private static virtualAttributes: readonly VirtualAttributeStatement[] | VirtualAttributeStatement[] =
    Object.freeze([])

  /**
   * @internal
   *
   * Model storage for the shapes declared with the JSON decorator on json/jsonb
   * columns, set on the inheriting class (this default assignment simply ensures
   * that it is always an array rather than undefined, freezing ensures that we
   * never modify the static array on the inherited Dream class).
   *
   * Kept apart from `virtualAttributes` because a decorated column is a real
   * column: `isVirtualColumn` stays false for it. Not part of the public API;
   * Psychic reads a model's declared shapes through
   * `DreamApp.system.modelDeclaredShape`.
   */
  private static jsonColumnShapes: readonly JSONColumnShapeStatement[] | JSONColumnShapeStatement[] =
    Object.freeze([])

  /**
   * @internal
   *
   * Model storage for additional columns that may not be set via the new/create/update
   * methods. Set on the inheriting class when using the Virtual decorator (this default
   * assignment simply ensures that it is always an array rather than undefined)
   */
  private static explicitUnsafeParamColumns: readonly string[] | string[] = Object.freeze([])

  /**
   * @internal
   *
   * Model storage for encrypted attribute metadata, set on the inheriting class when
   * using the Encrypted decorator (this default assignment simply ensures that it is
   * always an array rather than undefined,
   * freezing ensures that we never modify the static array on the inherited Dream class)
   */
  private static encryptedAttributes: readonly EncryptedAttributeStatement[] | EncryptedAttributeStatement[] =
    Object.freeze([])

  /**
   * @internal
   *
   * Model storage for sortable metadata, set when using the Sortable decorator
   *  (this default assignment simply ensures that it is always an array rather than undefined,
   * freezing ensures that we never modify the static array on the inherited Dream class)
   *
   */
  private static sortableFields: readonly SortableFieldConfig[] | SortableFieldConfig[] = Object.freeze([])

  /**
   * @internal
   *
   * Model storage for STI metadata, set when using the STI decorator
   */
  private static extendedBy: (typeof Dream)[] | null = null

  /**
   * @internal
   *
   * Model storage for STI metadata, set when using the STI decorator
   *  (this default assignment simply ensures that it is always a valid object rather than undefined,
   * freezing ensures that we never modify the static array on the inherited Dream class)
   */
  private static sti: {
    active: boolean
    baseClass: typeof Dream | null
    value: string | null
  } = Object.freeze({
    active: false,
    baseClass: null,
    value: null,
  })

  /**
   * @internal
   *
   * Model storage for model hook metadata, set when using the following decorators:
   *   BeforeCreate
   *   BeforeUpdate
   *   BeforeSave
   *   BeforeDestroy
   *   AfterCreate
   *   AfterCreateCommit
   *   AfterUpdate
   *   AfterUpdateCommit
   *   AfterSave
   *   AfterSaveCommit
   *   AfterDestroy
   *   AfterDestroyCommit
   */
  private static hooks: Readonly<HookStatementMap> = blankHooksFactory(this, { freeze: true })

  /**
   * @internal
   *
   * Model storage for validation metadata, set when using the Validates decorator
   * (this default assignment simply ensures that it is always an array rather than undefined,
   * freezing ensures that we never modify the static array on the inherited Dream class)
   */
  private static validations: readonly ValidationStatement[] | ValidationStatement[] = Object.freeze([])

  /**
   * @internal
   *
   * Model storage for custom validation metadata, set when using the Validate decorator
   * (this default assignment simply ensures that it is always an array rather than undefined,
   * freezing ensures that we never modify the static array on the inherited Dream class)
   *
   */
  private static customValidations: readonly string[] | string[] = Object.freeze([])

  /**
   * @internal
   *
   * Model storage for replica-safe metadata, set when using the ReplicaSafe decorator
   */
  private static replicaSafe = false

  /**
   * @internal
   *
   * Model storage for soft-delete metadata, set when using the SoftDelete decorator
   */
  private static softDelete = false

  /**
   * @internal
   *
   * Provided to distinguish between Dream and other classes
   *
   * @returns true
   */
  public static get isDream() {
    return true
  }

  /**
   * @internal
   *
   * Returns true if this model class is the base class of other STI models
   *
   * @returns boolean
   */
  private static get isSTIBase() {
    return !!this.extendedBy?.length && !this.isSTIChild
  }

  /**
   * @internal
   *
   * This class together with every STI class below it, however deeply nested. These
   * are the classes whose rows a query rooted at this class can reach, since an STI
   * child's rows are a subset of its base's.
   *
   * The classes *above* this one are deliberately excluded, as are its siblings: a
   * column that only a sibling declares is meaningless for the rows this class
   * matches, so treating it as this class's business protects nothing and costs a
   * wider walk on every call.
   *
   * @returns An array of Dream classes
   */
  private static selfAndStiDescendants(this: typeof Dream): (typeof Dream)[] {
    return [this, ...(this.extendedBy ?? []).flatMap(dreamClass => dreamClass.selfAndStiDescendants())]
  }

  private static stiSiblings(): (typeof Dream)[] {
    const stiBase = this.stiBaseClassOrOwnClass
    if (!stiBase.isSTIBase) return []
    return stiBase.extendedBy!
  }

  /**
   * @internal
   *
   * Returns true if this model class a child class of a base STI model
   *
   * @returns boolean
   */
  private static get isSTIChild() {
    return !!this.sti?.active
  }

  /**
   * @internal
   *
   * Returns either the base STI class, or else this class
   *
   * @returns A dream class
   */
  private static get stiBaseClassOrOwnClass(): typeof Dream {
    return this.sti.baseClass || this
  }

  /**
   * Returns the string value representing this model type that will be stored in the
   * database for STI children or polymorphic associations.
   *
   * This value is used to identify the specific model class when querying polymorphic
   * associations or STI records. For STI models, this returns the base class' sanitized name.
   * For regular models, it returns the model's sanitized class name.
   *
   * When building queries manually, use this method for the type or polymorphic type part of
   * the query. For example:
   *
   * ```ts
   * // Using in polymorphic queries
   * const localizedTexts = await LocalizedText.passthrough({ locale })
   *   .whereAny(
   *     modelsWithTextAssociation.map(
   *       model => ({
   *         localizableId: model.primaryKeyValue(),
   *         localizableType: model.referenceTypeString,
   *       })
   *     )
   *   )
   *   .all()
   *
   * // Example values for different model types
   * const user = User.new()
   * user.referenceTypeString // 'User'
   *
   * // For STI child classes, returns the base class name
   * const mylarBalloon = MylarBalloon.new() // extends Balloon (STI base)
   * mylarBalloon.referenceTypeString // 'Balloon'
   * ```
   *
   * @returns The string identifier for this model type used in database storage
   */

  public static get referenceTypeString(): string {
    return this.stiBaseClassOrOwnClass.sanitizedName
  }

  /**
   * @internal
   *
   * Returns the class name, replacing prefixed underscores, since esbuild
   * will translate some class names to have underscore prefixes, which can
   * cause unexpected behavior.
   *
   * see https://github.com/evanw/esbuild/issues/1260 for more information
   *
   * @returns string
   */
  public static get sanitizedName(): string {
    return this.name.replace(/^_/, '')
  }

  /**
   * @internal
   *
   * Shadows .stiBaseClassOrOwnClass. Returns either the base STI class, or else this class
   *
   * @returns A dream class
   */
  private get stiBaseClassOrOwnClass(): typeof Dream {
    return (this.constructor as typeof Dream).stiBaseClassOrOwnClass
  }

  /**
   * Returns the string value representing this model type that will be stored in the
   * database for STI children or polymorphic associations.
   *
   * This value is used to identify the specific model class when querying polymorphic
   * associations or STI records. For STI models, this returns the base class' sanitized name.
   * For regular models, it returns the model's sanitized class name.
   *
   * When building queries manually, use this method for the type or polymorphic type part of
   * the query. For example:
   *
   * ```ts
   * // Using in polymorphic queries
   * const localizedTexts = await LocalizedText.passthrough({ locale })
   *   .whereAny(
   *     modelsWithTextAssociation.map(
   *       model => ({
   *         localizableId: model.primaryKeyValue(),
   *         localizableType: model.referenceTypeString,
   *       })
   *     )
   *   )
   *   .all()
   *
   * // Example values for different model types
   * const user = User.new()
   * user.referenceTypeString // 'User'
   *
   * // For STI child classes, returns the base class name
   * const mylarBalloon = MylarBalloon.new() // extends Balloon (STI base)
   * mylarBalloon.referenceTypeString // 'Balloon'
   * ```
   *
   * @returns The string identifier for this model type used in database storage
   */

  public get referenceTypeString(): string {
    return (this.constructor as typeof Dream).referenceTypeString
  }

  /**
   * this.constructor.name may be prefixed with an underscore during conversion to Javascript.
   * This method returns the constructor name without a leading underscore.
   *
   * @returns A string
   */
  public get sanitizedConstructorName(): string {
    return (this.constructor as typeof Dream).sanitizedName
  }

  /**
   * @internal
   *
   * Used by model hook decorators to apply a hook to a specific model.
   *
   * @param hookType - the type of hook you want to attach the provided statement to
   * @param statement - the statement to couple to the provided hookType
   * @returns void
   */
  private static addHook(hookType: keyof typeof this.hooks, statement: HookStatement) {
    const existingHook = this.hooks[hookType].find(hook => hook.method === statement.method)
    if (existingHook) return
    ;(this.hooks as HookStatementMap)[hookType] = [...this.hooks[hookType], statement]
  }

  /**
   * @internal
   *
   * Returns a unique global name for the given model.
   *
   * @returns A string representing a unique key for this model
   */
  public static get globalName(): string {
    if (!this._globalName) throw new GlobalNameNotSet(this)
    return this._globalName
  }
  private static _globalName: string

  /**
   * @internal
   *
   * Used by DreamApp during the load process
   * for models and serializers to assign
   * unique global names to each model based on the file
   * name of that model.
   */
  private static setGlobalName(globalName: string) {
    this._globalName = globalName
  }

  private static serializationMap<
    T extends typeof Dream,
    I extends InstanceType<T>,
    SerializerKey extends DreamSerializerKey<I>,
  >(this: T, serializerKey?: SerializerKey): RecursiveSerializerInfo {
    const key = serializerKey || 'default'
    // Deliberately one serializer: this maps a single serializer's view of the class, and taking
    // the first is only a narrowing when `this` is an STI base (where
    // inferSerializersFromDreamClassOrViewModelClass returns one serializer per child, sorted by
    // sanitizedName). That narrowing is deliberate and differs from `buildSerializerPreloadPaths`
    // and `displaySerialization` below, both of which union every child's serializer because they
    // answer "what does a query load / display for this class", not "what does one serializer
    // render". Nothing in src/ calls
    // this method; it exists as the single-serializer entry point onto recursiveSerializationMap and
    // is exercised by spec/unit/dream/serializationMap.spec.ts, which pins the narrowing on an STI
    // base so that the divergence from displaySerialization is executable rather than only
    // described here. A caller that wants the union for an STI base wants displaySerialization's
    // shape, not this one.
    //
    // Note that the narrowing is to one serializer of *this* class only: every association this
    // serializer renders is still walked with the full set of serializers its target resolves to,
    // so an STI base reached as a target below is unioned.
    const serializer = inferSerializersFromDreamClassOrViewModelClassOrFail(this, key)[0]!
    return this.recursiveSerializationMap([serializer])
  }

  private static displaySerialization<
    T extends typeof Dream,
    I extends InstanceType<T>,
    SerializerKey extends DreamSerializerKey<I>,
  >(this: T, serializerKey?: SerializerKey): RecursiveSerializerInfo {
    const key = serializerKey || 'default'

    /**
     * When `this` is an STI base, this is one serializer per STI child (deduped), since each child
     * may register a different serializer under `key`. Every one is walked, because this method
     * backs `psy i:serialization`, whose purpose is verifying what gets preloaded — and
     * `preloadFor` unions the preload paths of every child's serializer. Walking only one child's
     * serializer would print a strict subset of what the query actually loads.
     */
    // ...OrFail, rather than the plain inference, so that an empty serializer set raises
    // NoSerializersResolvedForKey instead of silently printing a class name with nothing under it.
    // That guard is unreachable today and is documented where it lives; it is shared with
    // buildSerializerPreloadPaths so that the display and the preload walk raise the same thing.
    const serializers = inferSerializersFromDreamClassOrViewModelClassOrFail(this, key)

    // eslint-disable-next-line no-console
    console.log(yoctocolors.cyan(this.sanitizedName))

    // One line per serializer: for an STI base the displayed tree is the union across its children,
    // so naming a single child's serializer under the base's own name would misattribute the tree.
    serializers.forEach(serializer => {
      // Interpolated rather than defaulted so the printed line is unchanged for a serializer with no
      // globalName; naming inline serializers in this tree is its own change.
      // eslint-disable-next-line no-console
      console.log(yoctocolors.gray(`${serializerGlobalName(serializer)}`))
    })

    return this.recursiveSerializationMap(serializers, {
      forDisplay: true,
    })
  }

  /**
   * @internal
   *
   * Maps the association tree reachable from `serializers` — every serializer that can render this
   * class at this point in the walk, which is more than one when this class is an STI base. The
   * serializers are merged into one edge set (see mergeSerializerAssociationEdges) rather than
   * walked one at a time, so an association several of them render is visited once and the nested
   * trees of a shared target merge instead of clobbering each other.
   */
  private static recursiveSerializationMap(
    serializers: (DreamModelSerializerType | SimpleObjectSerializerType)[],
    {
      forDisplay = false,
      forDisplayDepth = 0,
      repeatedAssociationTracker = {},
    }: {
      forDisplay?: boolean
      forDisplayDepth?: number
      repeatedAssociationTracker?: Record<string, number>
    } = {}
  ) {
    const depthTrackerId = this.globalName
    repeatedAssociationTracker[depthTrackerId] ??= 0
    if (repeatedAssociationTracker[depthTrackerId] + 1 > RECURSIVE_SERIALIZATION_MAX_REPEATS) return {}
    repeatedAssociationTracker[depthTrackerId]++

    const edges = mergeSerializerAssociationEdges(this, serializers)

    const mappedAssociations = edges.reduce((accumulator, edge) => {
      // An edge with no targets terminates: either a delegatedAttribute (never printed, and
      // carrying `targets: []` by construction) or an association resolving to no serializer. Its
      // nestedSerializerInfo is `{}` because this reduce never runs.
      const innerAssociationSerializerInfo = edge.targets.reduce((innerAccumulator, target) => {
        if (forDisplay) {
          // One heading per (association, target class), naming every serializer that renders that
          // target underneath it, and then — below all of them — the union of their association
          // trees, which is what `preloadFor` loads through this association.
          //
          // The recursion below is a single merged walk of every serializer of the target, so
          // there is one tree, not one per child. Grouping the serializer names under a single
          // heading is what keeps that honest — repeating the heading per serializer would leave
          // the merged tree indented directly beneath the last one's name and attribute every
          // sibling's associations to it.
          printSerializerHierarchyLevel({ targetSerializers: target.serializers, forDisplayDepth })
        }

        return {
          ...innerAccumulator,
          // recursed once per target class with *all* of that class's serializers, so their nested
          // trees merge rather than the last one winning a shallow spread
          ...target.dreamClass['recursiveSerializationMap'](
            target.serializers.map(({ serializer }) => serializer),
            {
              forDisplay,
              forDisplayDepth: forDisplayDepth + 1,
              repeatedAssociationTracker,
            }
          ),
        }
      }, {} as RecursiveSerializerInfo)

      accumulator[edge.associationAs] = {
        parentDreamClass: this,
        nestedSerializerInfo: innerAssociationSerializerInfo,
      }

      return accumulator
    }, {} as RecursiveSerializerInfo)

    // reduce the depth as we're coming up so that other branches of the serialization tree don't stop
    // rendering this association on this class
    repeatedAssociationTracker[depthTrackerId]--

    return mappedAssociations
  }

  /**
   * Returns the column names for the given model
   *
   * @returns The column names for the given model
   */
  public static columns<
    T extends typeof Dream,
    I extends InstanceType<T>,
    DB extends I['DB'],
    TableName extends keyof DB = InstanceType<T>['table'] & keyof DB,
    Table extends DB[keyof DB] = DB[TableName],
    RetType = Set<keyof Table & string>,
  >(this: T): RetType {
    if (this._columns) return this._columns as RetType

    const columns = this.prototype.schema[this.table]?.columns
    this._columns = new Set(columns ? Object.keys(columns) : [])

    return this._columns as RetType
  }
  private static _columns: Set<any>

  /**
   * Returns the list of column names that are safe for
   * casting automatically using `.paramsFor` within a
   * psychic controller. It will return a subset of the
   * `.columns` getter, but which filters out the following:
   *   * createdAt
   *   * updatedAt
   *   * deletedAt
   *   * type fields for STI models
   *   * foreign key fields for belongs to associations (these should usually be verified before being set)
   *   * type fields corresponding to polymorphic associations
   *
   * @internal
   *
   * Not part of the public API; Psychic reads a model's param-safe columns
   * through `DreamApp.system.paramSafeColumnNames`.
   *
   * @returns A subset of columns for the given dream class
   */
  private static paramSafeColumnsOrFallback<
    T extends typeof Dream,
    I extends InstanceType<T>,
    ParamSafeColumnsOverride extends InstanceType<T>['paramSafeColumns' & keyof InstanceType<T>] extends never
      ? undefined
      : InstanceType<T>['paramSafeColumns' & keyof InstanceType<T>] & string[],
    ReturnVal extends ParamSafeColumnsOverride extends string[]
      ? Extract<
          DreamParamSafeColumnNames<I>,
          ParamSafeColumnsOverride[number] & DreamParamSafeColumnNames<I>
        >[]
      : DreamParamSafeColumnNames<I>[],
  >(this: T): ReturnVal {
    let defaultParams = this.defaultParamSafeColumns() as ReturnVal
    const userDefinedParams = (this.prototype as any).paramSafeColumns as ReturnVal
    const userDefinedUnsafeParams = (this.prototype as any).paramUnsafeColumns as ReturnVal

    if (Array.isArray(userDefinedUnsafeParams)) {
      defaultParams = defaultParams.filter(
        param => !userDefinedUnsafeParams.includes(param as any)
      ) as ReturnVal
    }

    if (Array.isArray(userDefinedParams)) {
      return userDefinedParams.filter(param => defaultParams.includes(param as any)) as ReturnVal
    }

    return defaultParams
  }

  private static defaultParamSafeColumns<T extends typeof Dream, I extends InstanceType<T>>(
    this: T
  ): DreamParamSafeColumnNames<I>[] {
    // `columns()` is table scoped, so it offers this class every column of the shared
    // STI table, including those an STI child marks unsafe. A column unsafe for a child
    // is unsafe here, because a query rooted at this class reaches that child's rows.
    const explicitUnsafeParamColumns = new Set(
      this.selfAndStiDescendants().flatMap(dreamClass => [...dreamClass.explicitUnsafeParamColumns])
    )

    const columns: DreamParamSafeColumnNames<I>[] = [...this.columns()].filter(column => {
      if (this.prototype._primaryKey === column) return false
      if (this.prototype._createdAtField === column) return false
      if (this.prototype._updatedAtField === column) return false
      if (this.prototype._deletedAtField === column) return false
      if (explicitUnsafeParamColumns.has(column)) return false
      if (this.isBelongsToAssociationForeignKey(column, { includeStiSiblings: true })) return false
      if (this.isBelongsToAssociationPolymorphicTypeField(column, { includeStiSiblings: true })) return false
      if ((this.isSTIChild || this.isSTIBase) && column === 'type') return false
      return true
    }) as DreamParamSafeColumnNames<I>[]

    return [
      ...new Set([...columns, ...this.virtualAttributes.map(attr => attr.property)]),
    ] as DreamParamSafeColumnNames<I>[]
  }

  /**
   * @internal
   *
   * Returns true if the column is a column in the database
   *
   * @param columnName - the name of the property you are checking for
   * @returns boolean
   */
  public static isColumn<T extends typeof Dream>(this: T, columnName: string): boolean {
    return this.prototype.isColumn(columnName)
  }

  /**
   * @internal
   *
   * Returns true if the column is virtual (set using the Virtual decorator)
   *
   * @param columnName - the name of the property you are checking for
   * @returns boolean
   */
  public static isVirtualColumn<T extends typeof Dream>(this: T, columnName: string): boolean {
    return this.prototype.isVirtualColumn(columnName)
  }

  /**
   * @internal
   *
   * Locates an association's metadata by key
   *
   * ```ts
   * Post.getAssociationMetadata('user')
   * // {
   * //    modelCB: [Function (anonymous)],
   * //    type: 'BelongsTo',
   * //    as: 'user',
   * //    optional: false,
   * //    polymorphic: false,
   * //    primaryKeyOverride: null,
   * //    primaryKey: [Function: primaryKey],
   * //    primaryKeyValue: [Function: primaryKeyValue],
   * //    foreignKey: [Function: foreignKey],
   * //    foreignKeyTypeField: [Function: foreignKeyTypeField]
   * //  }
   * ```
   *
   * @param associationName - the name of the association you wish to retrieve metadata for
   * @returns Association metadata for the requested association
   */
  private static getAssociationMetadata<
    T extends typeof Dream,
    I extends InstanceType<T>,
    Schema extends I['schema'],
  >(this: T, associationName: Schema[I['table']]['associations'][number]) {
    return this.associationMetadataMap()[associationStringToNameAndAlias(associationName).name]
  }

  /**
   * @internal
   *
   * Returns an array containing all of the associations for this dream class
   *
   * @returns An array containing all of the associations for this dream class
   */
  private static associationMetadataMap<T extends typeof Dream>(
    this: T,
    opts: { includeStiSiblings: boolean } = { includeStiSiblings: false }
  ): AssociationMetadataMap {
    const allAssociations = [
      ...this.associationMetadataByType.belongsTo,
      ...this.associationMetadataByType.hasOne,
      ...this.associationMetadataByType.hasMany,
    ]

    const map: AssociationMetadataMap = opts.includeStiSiblings
      ? this.stiSiblings().reduce((map, sibling) => ({ ...map, ...sibling['associationMetadataMap']() }), {})
      : {}

    for (const association of allAssociations) {
      map[association.as] = association
    }

    return map
  }

  /**
   * Checks whether the specified association has been defined on this Dream model.
   *
   * ```ts
   * const user = User.new()
   *
   * user.hasAssociation('posts')
   * // true (if User has a posts association defined)
   *
   * user.hasAssociation('nonExistentAssociation')
   * // false
   *
   * // Useful for conditional association handling
   * if (user.hasAssociation('posts')) {
   *   user = await user.load('posts').execute()
   * }
   * ```
   *
   * @param associationName - The name of the association to check for
   * @returns `true` if the association exists on this model, `false` otherwise
   */
  public hasAssociation(associationName: string): boolean {
    return !!(
      this.associationMetadataByType.belongsTo.find(association => association.as === associationName) ||
      this.associationMetadataByType.hasOne.find(association => association.as === associationName) ||
      this.associationMetadataByType.hasMany.find(association => association.as === associationName)
    )
  }

  /**
   * Returns all of the association names for this Dream class.
   * This includes all BelongsTo, HasOne, and HasMany associations
   * defined on the model.
   *
   * This is useful for introspection, debugging, or dynamically working
   * with all associations on a model.
   *
   * ```ts
   * class User extends ApplicationModel {
   *   @deco.HasMany('Post')
   *   public posts: Post[]
   *
   *   @deco.HasOne('Profile')
   *   public profile: Profile
   *
   *   @deco.BelongsTo('Company')
   *   public company: Company
   * }
   *
   * User.associationNames
   * // ['posts', 'profile', 'company']
   * })
   * ```
   *
   * @returns An array containing all association names defined on this Dream class
   */
  public static get associationNames() {
    const allAssociations = [
      ...this.associationMetadataByType.belongsTo,
      ...this.associationMetadataByType.hasOne,
      ...this.associationMetadataByType.hasMany,
    ]
    return allAssociations.map(association => {
      return association.as
    })
  }

  /**
   * @deprecated Use {@link removeDefaultScope} instead. This method will become private in v3.
   *
   * Returns a query which bypasses user-removable default scopes, including on
   * association loads. An STI child's reserved type discriminator remains
   * enforced; query the STI base model to span its registered children.
   *
   * @returns A query which bypasses user-removable default scopes
   */
  public static removeAllDefaultScopes<T extends typeof Dream>(this: T): Query<InstanceType<T>> {
    return this.query()['removeAllDefaultScopes']()
  }

  /**
   * imports an object from the IOC. This is usually done in rare cases,
   * in order to avoid circular dependencies, since you can always
   * use regular imports to import models or serializers otherwise.
   *
   * @returns the found model or serializer, depending on what you are looking for
   */
  public static lookup<
    T extends typeof Dream,
    LookupName extends GlobalSerializerName<InstanceType<T>> | GlobalModelNames<InstanceType<T>> =
      | GlobalSerializerName<InstanceType<T>>
      | GlobalModelNames<InstanceType<T>>,
  >(this: T, lookupName: LookupName) {
    const dreamApp = DreamApp.getOrFail()
    const models = dreamApp.models
    const serializers = dreamApp.serializers
    return models[lookupName as keyof typeof models] || serializers[lookupName as keyof typeof serializers]
  }

  /**
   * Prevents a specific default scope from applying when
   * the Query is executed
   *
   * @returns A new Query which will prevent a specific default scope from applying
   */
  public static removeDefaultScope<T extends typeof Dream>(
    this: T,
    scopeName: AllDefaultScopeNames<InstanceType<T>>
  ): Query<InstanceType<T>> {
    return this.query().removeDefaultScope(scopeName)
  }

  /**
   * Retrieves an array containing all records corresponding to
   * this model. Be careful using this, since it will attempt to
   * pull every record into memory at once. For a large number
   * of records, consider using `.findEach`, which will pull
   * the records in batches.
   *
   * ```ts
   * await User.all()
   * // [User{id: 1}, User{id: 2}...]
   *
   * // only load specific columns (always includes primary key)
   * await User.all({ columns: ['name'] })
   * // Users will have both 'id' and 'name' properties
   * ```
   *
   * @param options - Query options
   * @param options.columns - Array of column names to select. The primary key is always included automatically. For STI models, the type field is also automatically included.
   * @returns an array of dreams
   */
  public static async all<T extends typeof Dream>(
    this: T,
    options: {
      columns?: DreamColumnNames<InstanceType<T>>[]
    } = {}
  ): Promise<InstanceType<T>[]> {
    return await this.query().all(options)
  }

  /**
   * Paginates the results of your query, accepting a pageSize and page argument,
   * which it uses to segment your query into pages, leveraging limit and offset
   * to deliver your query to you in pages.
   *
   * ```ts
   * const paginated = await User.paginate({ pageSize: 100, page: 2 })
   * paginated.results
   * // [ { User{id: 101}, User{id: 102}, ...}]
   *
   * paginated.recordCount
   * // 350
   *
   * paginated.pageCount
   * // 4
   *
   * paginated.currentPage
   * // 2
   * ```
   *
   * @param opts - Pagination options
   * @param opts.page - the page number that you want to fetch results for
   * @param opts.pageSize - the number of results per page (optional)
   * @returns A paginated result object containing:
   * - `recordCount` - A number representing the total number of records matching your query
   * - `pageCount` - The number of pages needed to encapsulate all the matching records
   * - `currentPage` - The current page (same as what is provided in the paginate args)
   * - `results` - An array of records matching the current record
   */
  public static async paginate<T extends typeof Dream>(
    this: T,
    opts: PaginatedDreamQueryOptions
  ): Promise<PaginatedDreamQueryResult<InstanceType<T>>> {
    return await this.query().paginate(opts)
  }

  /**
   * @deprecated Use {@link cursorPaginate} instead.
   *
   * Paginates the results of your query using cursor-based pagination,
   * accepting a pageSize and cursor argument. This method
   * provides better performance for large datasets by using cursor-based
   * pagination instead of offset-based pagination.
   *
   * Default order is ascending primary key.
   *
   * ```ts
   * // First page (using undefined to start from beginning)
   * const firstPage = await User.scrollPaginate({ pageSize: 100, cursor: undefined })
   * firstPage.results
   * // [ { User{id: 1}, User{id: 2}, ...}]
   *
   * firstPage.cursor
   * // "100" (or null if no more pages)
   *
   * // Next page using cursor from previous result
   * const nextPage = await User.scrollPaginate({
   *   pageSize: 100,
   *   cursor: firstPage.cursor
   * })
   * ```
   *
   * @param opts - scroll pagination options
   * @param opts.pageSize - the number of results per page
   * @param opts.cursor - identifier of where to start the next page; use undefined to start from the beginning
   * @returns A fast pagination result object containing:
   * - `cursor` - identifier for the next page, or null if no more pages
   * - `results` - An array of records for the current page
   */
  public static async scrollPaginate<T extends typeof Dream>(
    this: T,
    opts: CursorPaginatedDreamQueryOptions
  ): Promise<CursorPaginatedDreamQueryResult<InstanceType<T>>> {
    return await this.query().scrollPaginate(opts)
  }

  /**
   * Paginates the results of your query using cursor-based pagination,
   * accepting a pageSize and cursor argument. This method
   * provides better performance for large datasets by using cursor-based
   * pagination instead of offset-based pagination.
   *
   * Default order is descending primary key.
   *
   * ```ts
   * // First page (using undefined to start from beginning)
   * const firstPage = await User.cursorPaginate({ pageSize: 100, cursor: undefined })
   * firstPage.results
   * // [ { User{id: 777}, User{id: 776}, ...}]
   *
   * firstPage.cursor
   * // "100" (or null if no more pages)
   *
   * // Next page using cursor from previous result
   * const nextPage = await User.cursorPaginate({
   *   pageSize: 100,
   *   cursor: firstPage.cursor
   * })
   * ```
   *
   * @param opts - cursor pagination options
   * @param opts.pageSize - the number of results per page
   * @param opts.cursor - identifier of where to start the next page; use undefined to start from the beginning
   * @returns A fast pagination result object containing:
   * - `cursor` - identifier for the next page, or null if no more pages
   * - `results` - An array of records for the current page
   */
  public static async cursorPaginate<T extends typeof Dream>(
    this: T,
    opts: CursorPaginatedDreamQueryOptions
  ): Promise<CursorPaginatedDreamQueryResult<InstanceType<T>>> {
    return await this.query().cursorPaginate(opts)
  }

  /**
   * Forces use of a database connection (e.g. 'primary') during the query.
   *
   * NOTE: all queries within a transaction always use the 'primary' replica, so
   * explicitly setting connection within a transaction has no effect.
   *
   * @param connection - The connection you wish to access ('primary' or 'replica')
   * @returns A Query with the requested connection
   */
  public static connection<T extends typeof Dream>(
    this: T,
    connection: DbConnectionType
  ): Query<InstanceType<T>> {
    return new Query<InstanceType<T>>(this.prototype as InstanceType<T>, {
      connection,
    })
  }

  /**
   * Retrieves the number of records corresponding
   * to this model.
   *
   * ```ts
   * const userCount = await User.count()
   * // 42
   * ```
   *
   * @returns The number of records corresponding to this model
   */
  public static async count<T extends typeof Dream>(this: T): Promise<number> {
    return await this.query().count()
  }

  /**
   * Retrieves the number of records in each group, keyed by the
   * value of the provided group column (a SQL `GROUP BY`).
   *
   * ```ts
   * await User.countBy('name')
   * // Map(2) { 'fred' => 2, 'zed' => 1 }
   * ```
   *
   * Only groups with at least one matching row appear in the Map; seed absent
   * groups yourself with `map.get(key) ?? 0`. When the group column is nullable,
   * records with a `null` value are grouped under a real `null` key.
   *
   * @param groupColumn - the column to group by
   * @returns A Map from each present group value to the number of records in that group
   */
  public static async countBy<
    T extends typeof Dream,
    GroupColumnName extends DreamColumnNames<InstanceType<T>>,
  >(this: T, groupColumn: GroupColumnName) {
    return await this.query().countBy(groupColumn)
  }

  /**
   * Retrieves the max value of the specified column
   * for this model's records.
   *
   * ```ts
   * await User.max('id')
   * // 99
   * ```
   *
   * @param columnName - a column name on the model
   * @returns the max value of the specified column for this model's records
   */
  public static async max<T extends typeof Dream, ColumnName extends DreamColumnNames<InstanceType<T>>>(
    this: T,
    columnName: ColumnName
  ) {
    return await this.query().max(columnName)
  }

  /**
   * Retrieves the max value of the specified column within each group, keyed by
   * the value of the provided group column (a SQL `GROUP BY`).
   *
   * ```ts
   * await CompositionAsset.maxBy('name', 'score')
   * // Map(2) { 'primary' => 9, 'secondary' => 4 }
   * ```
   *
   * Only groups with at least one matching row appear in the Map. When the group
   * column is nullable, records with a `null` value are grouped under a real
   * `null` key; a group whose aggregated values are all `null` yields a `null`
   * value.
   *
   * @param groupColumn - the column to group by
   * @param aggregatedColumn - the column to take the max of within each group
   * @returns A Map from each present group value to the max of the aggregated column in that group
   */
  public static async maxBy<
    T extends typeof Dream,
    GroupColumnName extends DreamColumnNames<InstanceType<T>>,
    AggregatedColumnName extends DreamColumnNames<InstanceType<T>>,
  >(this: T, groupColumn: GroupColumnName, aggregatedColumn: AggregatedColumnName) {
    return await this.query().maxBy(groupColumn, aggregatedColumn)
  }

  /**
   * Retrieves the min value of the specified column
   * for this model's records.
   *
   *
   * ```ts
   * await User.min('id')
   * // 1
   * ```
   *
   * @param columnName - a column name on the model
   * @returns the min value of the specified column for this model's records
   */
  public static async min<T extends typeof Dream, ColumnName extends DreamColumnNames<InstanceType<T>>>(
    this: T,
    columnName: ColumnName
  ) {
    return await this.query().min(columnName)
  }

  /**
   * Retrieves the min value of the specified column within each group, keyed by
   * the value of the provided group column (a SQL `GROUP BY`).
   *
   * ```ts
   * await CompositionAsset.minBy('name', 'score')
   * // Map(2) { 'primary' => 1, 'secondary' => 4 }
   * ```
   *
   * Only groups with at least one matching row appear in the Map. When the group
   * column is nullable, records with a `null` value are grouped under a real
   * `null` key; a group whose aggregated values are all `null` yields a `null`
   * value.
   *
   * @param groupColumn - the column to group by
   * @param aggregatedColumn - the column to take the min of within each group
   * @returns A Map from each present group value to the min of the aggregated column in that group
   */
  public static async minBy<
    T extends typeof Dream,
    GroupColumnName extends DreamColumnNames<InstanceType<T>>,
    AggregatedColumnName extends DreamColumnNames<InstanceType<T>>,
  >(this: T, groupColumn: GroupColumnName, aggregatedColumn: AggregatedColumnName) {
    return await this.query().minBy(groupColumn, aggregatedColumn)
  }

  /**
   * Retrieves the sum for all values of the specified column
   * for this model's records.
   *
   *
   * ```ts
   * await Game.sum('score')
   * // 100
   * ```
   *
   * @param columnName - a column name on the model
   * @returns the sum for all values of the specified column for this model's records
   */
  public static async sum<T extends typeof Dream, ColumnName extends DreamColumnNames<InstanceType<T>>>(
    this: T,
    columnName: ColumnName
  ) {
    return await this.query().sum(columnName)
  }

  /**
   * Retrieves the sum of the specified column within each group, keyed by
   * the value of the provided group column (a SQL `GROUP BY`).
   *
   * ```ts
   * await CompositionAsset.sumBy('name', 'score')
   * // Map(2) { 'primary' => 10, 'secondary' => 4 }
   * ```
   *
   * Only groups with at least one matching row appear in the Map. When the group
   * column is nullable, records with a `null` value are grouped under a real
   * `null` key; a group whose aggregated values are all `null` yields a `null`
   * value.
   *
   * @param groupColumn - the column to group by
   * @param aggregatedColumn - the column to sum within each group
   * @returns A Map from each present group value to the sum of the aggregated column in that group
   */
  public static async sumBy<
    T extends typeof Dream,
    GroupColumnName extends DreamColumnNames<InstanceType<T>>,
    AggregatedColumnName extends DreamColumnNames<InstanceType<T>>,
  >(this: T, groupColumn: GroupColumnName, aggregatedColumn: AggregatedColumnName) {
    return await this.query().sumBy(groupColumn, aggregatedColumn)
  }

  /**
   * Retrieves the average for all values of the specified column
   * for this model's records.
   *
   *
   * ```ts
   * await Game.avg('score')
   * // 100
   * ```
   *
   * @param columnName - a column name on the model
   * @returns the average for all values of the specified column for this model's records
   */
  public static async avg<T extends typeof Dream, ColumnName extends DreamColumnNames<InstanceType<T>>>(
    this: T,
    columnName: ColumnName
  ) {
    return await this.query().avg(columnName)
  }

  /**
   * Retrieves the average of the specified column within each group, keyed by
   * the value of the provided group column (a SQL `GROUP BY`).
   *
   * ```ts
   * await CompositionAsset.avgBy('name', 'score')
   * // Map(2) { 'primary' => 5, 'secondary' => 4 }
   * ```
   *
   * Only groups with at least one matching row appear in the Map. When the group
   * column is nullable, records with a `null` value are grouped under a real
   * `null` key; a group whose aggregated values are all `null` yields a `null`
   * value.
   *
   * @param groupColumn - the column to group by
   * @param aggregatedColumn - the column to average within each group
   * @returns A Map from each present group value to the average of the aggregated column in that group
   */
  public static async avgBy<
    T extends typeof Dream,
    GroupColumnName extends DreamColumnNames<InstanceType<T>>,
    AggregatedColumnName extends DreamColumnNames<InstanceType<T>>,
  >(this: T, groupColumn: GroupColumnName, aggregatedColumn: AggregatedColumnName) {
    return await this.query().avgBy(groupColumn, aggregatedColumn)
  }

  /**
   * Persists a new record, setting the provided attributes.
   * Automatically sets createdAt and updatedAt timestamps.
   *
   * ```ts
   * const user = await User.create({ email: 'how@yadoin', password: 'secure123' })
   * // Creates and saves a User with the given attributes
   *
   * await Post.create({ body: 'howdy', user })
   * // Creates a Post with a BelongsTo association to the user
   * ```
   *
   * @param attributes - attributes or belongs to associations you wish to set on this model before persisting
   * @param __namedParameters - optional parameters
   * @param __namedParameters.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @returns A newly persisted dream instance
   */
  public static async create<T extends typeof Dream>(
    this: T,
    attributes?: UpdateablePropertiesForClass<T>,
    { skipHooks }: { skipHooks?: boolean } = {}
  ): Promise<InstanceType<T>> {
    const dreamModel = this.new(attributes)
    await dreamModel.save(skipHooks ? { skipHooks } : undefined)
    return dreamModel
  }

  /**
   * Attempt to create the model. If creation fails
   * due to uniqueness constraint, then find the existing
   * model.
   *
   * This is useful in situations where we want to avoid
   * a race condition creating duplicate records.
   *
   * IMPORTANT: A unique index/uniqueness constraint must exist on
   * at least one of the provided attributes
   *
   * The lookup applies the model's default scopes, so a conflicting
   * record they hide (for example, a soft-deleted one under a plain
   * unique index) is never returned. When the lookup finds nothing,
   * `CreateOrFindByFailedToCreateAndFind` is thrown. When the database
   * identifies the violated unique index (Postgres does, unless it is an
   * expression or partial index), its message names the `createWith`
   * attributes that index covers as the likely cause, unless the index
   * also covers every find attribute. When the index covers only find
   * attributes, or every find attribute, and the record is found with the
   * model's default scopes removed, the message names the default scope
   * likely hiding it. Otherwise it lists the possible causes.
   *
   * ```ts
   * const logEntry = await LogEntry.createOrFindBy({ externalId }, { createWith: params })
   * ```
   *
   * @param attributes - The base attributes to persist, but also the attributes to use to find when create fails
   * @param extraOpts - Additional options
   * @param extraOpts.createWith - additional attributes to persist when creating, but not used for finding
   * @param extraOpts.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @returns A dream instance
   */
  public static async createOrFindBy<T extends typeof Dream>(
    this: T,
    attributes: FindablePropertiesForClass<T>,
    extraOpts: CreateOrFindByExtraOpts<T> = {}
  ): Promise<InstanceType<T>> {
    const { skipHooks } = extraOpts

    try {
      const dreamModel = this.new({
        ...(attributes as UpdateablePropertiesForClass<T>),
        ...extraOpts?.createWith,
      })
      await dreamModel.save(skipHooks ? { skipHooks } : undefined)
      return dreamModel
    } catch (err) {
      if (Query.dbDriverClass(this.prototype.connectionName).isUniqueConstraintViolation(err)) {
        const lookup = findOrCreateLookupStatement(this, attributes as UpdateablePropertiesForClass<T>)
        // where().first() rather than findBy: a value the database rejects is raised, never read as no match
        const dreamModel = await this.where(lookup).first()
        if (!dreamModel)
          throw new CreateOrFindByFailedToCreateAndFind(
            this,
            await this.createOrFindFailureCause(err, lookup, extraOpts.createWith)
          )
        return dreamModel
      }
      throw err
    }
  }

  /**
   * Attempt to update the model with the given attributes.
   * If no record is found, then a new record is created.
   * All lifecycle hooks are run for whichever action is taken.
   *
   * ```ts
   * const user = await User.updateOrCreateBy({ email }, { with: { name: 'Alice' })
   * ```
   *
   * @param attributes - The base attributes for finding which record to update, also used when creating
   * @param extraOpts - Additional options
   * @param extraOpts.with - additional attributes to persist when updating and creating, but not used for finding
   * @param extraOpts.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @returns A dream instance
   */
  public static async updateOrCreateBy<T extends typeof Dream>(
    this: T,
    attributes: FindablePropertiesForClass<T>,
    extraOpts: UpdateOrCreateByExtraOpts<T> = {}
  ): Promise<InstanceType<T>> {
    return await updateOrCreateBy(this, null, attributes as UpdateablePropertiesForClass<T>, extraOpts)
  }

  /**
   * Find the record with the given attributes, including a soft-deleted one.
   * A soft-deleted match is undestroyed, along with its associations marked
   * `dependent: 'destroy'`, and then updated with `with`. A live match is
   * updated with `with` and is not undestroyed. If no record is found, then a
   * new record is created from the attributes, `with` and `createWith`.
   *
   * The lookup removes only the SoftDelete default scope, so a record hidden by
   * any other default scope is not found. A live match is preferred over a
   * soft-deleted one. A soft-deleted match is a row whose `deletedAt` is set;
   * when several match, the most recently deleted one is restored and the
   * others stay deleted.
   *
   * The whole call runs in one transaction that Dream opens, so a failure at
   * any step, such as saving `with` after the undestroy, rolls back the
   * undestroy as well. When that transaction is undone by a concurrent writer
   * (a deadlock, or a unique constraint refusing the COMMIT), Dream runs the
   * whole call again, up to 3 attempts in all, so before hooks can run more
   * than once. To run it inside a transaction of your own, use
   * `User.txn(txn).undestroyOrCreateBy(...)`, which is not retried.
   *
   * A soft-deleted match is undestroyed and then saved with `with`, so its
   * update hooks run twice; the second time, the after hooks run only when
   * `with` changes an attribute.
   *
   * Two simultaneous calls with the same attributes can both find no record
   * and both insert one. When a unique index covers the attributes, the second
   * call raises the database's unique-violation error. A soft-deleted match
   * that a concurrent writer restores while this call runs is not undestroyed
   * again; a new record is created instead, or, when a unique index covers the
   * attributes, the database's unique-violation error is raised.
   *
   * If the model is not a SoftDelete model, this will raise an exception.
   *
   * ```ts
   * const user = await User.undestroyOrCreateBy(
   *   { email },
   *   { with: { name: 'Alice' }, createWith: { password } }
   * )
   * ```
   *
   * @param attributes - The base attributes for finding which record to restore or update, also used when creating
   * @param extraOpts - Additional options
   * @param extraOpts.with - additional attributes to persist when restoring, updating and creating, but not used for finding
   * @param extraOpts.createWith - additional attributes to persist only when creating, but not used for finding
   * @param extraOpts.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @param extraOpts.cascade - if false, skips undestroying associations marked `dependent: 'destroy'`. Defaults to true
   * @returns A dream instance
   */
  public static async undestroyOrCreateBy<T extends typeof Dream>(
    this: T,
    attributes: FindablePropertiesForClass<T>,
    extraOpts: UndestroyOrCreateByExtraOpts<T> = {}
  ): Promise<InstanceType<T>> {
    return await undestroyOrCreateBy(this, null, attributes as UpdateablePropertiesForClass<T>, extraOpts)
  }

  /**
   * Attempt to create the model from the attributes, `with` and `createWith`.
   * If creation fails due to a uniqueness constraint, then find the
   * conflicting record, including a soft-deleted one. A soft-deleted match is
   * undestroyed, along with its associations marked `dependent: 'destroy'`,
   * and then updated with `with`. A live match is updated with `with` and is
   * not undestroyed. `createWith` is applied only when creating.
   *
   * This is the create-first counterpart of `undestroyOrCreateBy`, useful in
   * situations where we want to avoid a race condition creating duplicate
   * records.
   *
   * IMPORTANT: A unique index/uniqueness constraint must exist on
   * at least one of the provided attributes. With none, or with a partial
   * unique index that skips soft-deleted rows (for example
   * `WHERE deleted_at IS NULL`), the insert never conflicts with a
   * soft-deleted record, so a new record is created instead of restoring it.
   * A `DEFERRABLE INITIALLY DEFERRED` unique constraint (such as one added
   * with `addDeferrableUniqueConstraint`) is not checked until COMMIT, so the
   * conflict is not detected: after retrying, the call raises the database's
   * unique-violation error.
   *
   * The lookup removes only the SoftDelete default scope, so a record hidden by
   * any other default scope is not found. A live match is preferred over a
   * soft-deleted one; when several soft-deleted records match, the most
   * recently deleted one is restored and the others stay deleted. When the
   * lookup finds nothing, `CreateOrUndestroyByFailedToCreateAndUndestroy` is
   * thrown, with a message naming the likely cause as `createOrFindBy`'s
   * does. That also happens when a concurrent writer deletes or restores the
   * conflicting record between the failed insert and the lookup.
   *
   * A unique violation is recognized through the connection's query driver.
   * Dream's Postgres driver recognizes one; a driver that does not (the
   * default for a custom driver) lets the database's unique-violation error
   * reach the caller instead of recovering from it.
   *
   * The whole call runs in one transaction that Dream opens, with the insert
   * inside a savepoint, so a failure at any step, such as saving `with` after
   * the undestroy, rolls back the undestroy as well. When that transaction is
   * undone by a concurrent writer (a deadlock, or a unique constraint refusing
   * the COMMIT), Dream runs the whole call again, up to 3 attempts in all, so
   * before hooks can run more than once.
   *
   * A soft-deleted match is undestroyed and then saved with `with`, so its
   * update hooks run twice; the second time, the after hooks run only when
   * `with` changes an attribute.
   *
   * If the model is not a SoftDelete model, this will raise an exception.
   *
   * ```ts
   * const user = await User.createOrUndestroyBy(
   *   { email },
   *   { with: { name: 'Alice' }, createWith: { password } }
   * )
   * ```
   *
   * @param attributes - The base attributes to persist, but also the attributes to use to find when create fails
   * @param extraOpts - Additional options
   * @param extraOpts.with - additional attributes to persist when creating, restoring and updating, but not used for finding
   * @param extraOpts.createWith - additional attributes to persist only when creating, but not used for finding
   * @param extraOpts.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @param extraOpts.cascade - if false, skips undestroying associations marked `dependent: 'destroy'`. Defaults to true
   * @returns A dream instance
   */
  public static async createOrUndestroyBy<T extends typeof Dream>(
    this: T,
    attributes: FindablePropertiesForClass<T>,
    extraOpts: UndestroyOrCreateByExtraOpts<T> = {}
  ): Promise<InstanceType<T>> {
    return await createOrUndestroyBy(this, null, attributes as UpdateablePropertiesForClass<T>, extraOpts)
  }

  /**
   * Attempt to create the model with the given attributes.
   * If creation fails due to uniqueness constraint, then find and update
   * the existing model. All lifecycle hooks are run for whichever
   * action is taken.
   *
   * This is useful in situations where we want to avoid
   * a race condition creating duplicate records.
   *
   * IMPORTANT: A unique index/uniqueness constraint must exist on
   * at least one of the provided attributes
   *
   * The lookup applies the model's default scopes, so a conflicting
   * record they hide (for example, a soft-deleted one under a plain
   * unique index) is never updated. When the lookup finds nothing,
   * `CreateOrUpdateByFailedToCreateAndUpdate` is thrown. When the database
   * identifies the violated unique index (Postgres does, unless it is an
   * expression or partial index), its message names the `with`
   * attributes that index covers as the likely cause, unless the index
   * also covers every find attribute. When the index covers only find
   * attributes, or every find attribute, and the record is found with the
   * model's default scopes removed, the message names the default scope
   * likely hiding it. Otherwise it lists the possible causes.
   *
   * @param attributes - The base attributes for finding which record to update, also used when creating
   * @param extraOpts - Additional options
   * @param extraOpts.with - additional attributes to persist when updating and creating, but not used for finding
   * @param extraOpts.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @returns A dream instance
   */
  public static async createOrUpdateBy<T extends typeof Dream>(
    this: T,
    attributes: FindablePropertiesForClass<T>,
    extraOpts: UpdateOrCreateByExtraOpts<T> = {}
  ): Promise<InstanceType<T>> {
    const { skipHooks } = extraOpts

    try {
      return await this.create(
        {
          ...(attributes as UpdateablePropertiesForClass<T>),
          ...extraOpts?.with,
        },
        skipHooks ? { skipHooks } : undefined
      )
    } catch (err) {
      if (Query.dbDriverClass(this.prototype.connectionName).isUniqueConstraintViolation(err)) {
        const lookup = findOrCreateLookupStatement(this, attributes as UpdateablePropertiesForClass<T>)
        // where().first() rather than findBy: a value the database rejects is raised, never read as no match
        const existingRecord = await this.where(lookup).first()
        if (!existingRecord)
          throw new CreateOrUpdateByFailedToCreateAndUpdate(
            this,
            await this.createOrFindFailureCause(err, lookup, extraOpts.with)
          )
        const { with: attrs } = extraOpts

        if (existingRecord) {
          existingRecord.assignAttributes(attrs ?? {})
          return await saveDream(existingRecord, null, skipHooks ? { skipHooks } : undefined)
        }
      }
      throw err
    }
  }

  /**
   * @internal
   *
   * Used by createOrFindBy and createOrUpdateBy after their default-scoped
   * lookup finds nothing, and by createOrUndestroyBy after its lookup with
   * the SoftDelete scope removed finds nothing, to tell why. The driver names the columns of the
   * unique index the insert violated, when it can. When that index covers a
   * `createWith`/`with` attribute but not every find attribute, one of those
   * values likely conflicted with another record. When it covers only find
   * attributes, or every find attribute, a record matching them that the
   * default scopes hide is the record the insert conflicted with. Otherwise
   * the cause is undetermined, and a hidden record matching the find
   * attributes is only a candidate.
   *
   * @param txn - the transaction the lookup ran in, so the hidden-record
   * probe sees what that transaction wrote; null outside one
   * @param unreportedDefaultScopes - default scopes the caller's lookup
   * already removed, which are never named as hiding the record
   */
  private static async createOrFindFailureCause<T extends typeof Dream>(
    this: T,
    error: unknown,
    lookup: WhereStatement<InstanceType<T>>,
    extraAttributes: UpdateablePropertiesForClass<T> | undefined,
    {
      txn = null,
      unreportedDefaultScopes = [],
    }: { txn?: DreamTransaction<any> | null; unreportedDefaultScopes?: string[] } = {}
  ): Promise<CreateOrFindFailureCause> {
    const connectionName = this.prototype.connectionName
    const indexColumns = await Query.dbDriverClass(connectionName).violatedUniqueIndexColumns(
      connectionName,
      error,
      this.table
    )
    const indexAttributes: string[] | null = indexColumns?.map(column => camelize(column)) ?? null
    const extraAttributeNames = Object.keys(
      extraAttributes ? this.extractAttributesFromUpdateableProperties(extraAttributes) : {}
    )

    // the conflicting record holds the inserted value in every column of the index, so when the
    // index covers every find attribute, that record matches them and is not a different record
    const indexCoversEveryFindAttribute =
      !!indexAttributes && Object.keys(lookup).every(attribute => indexAttributes.includes(attribute))

    if (!indexCoversEveryFindAttribute) {
      const conflictingAttributes = (indexAttributes ?? []).filter(attribute =>
        extraAttributeNames.includes(attribute)
      )
      if (conflictingAttributes.length)
        return { kind: 'conflictingAttributes', attributes: conflictingAttributes }
    }

    const hidingDefaultScopes = await this.defaultScopesHidingLookup(lookup, txn, unreportedDefaultScopes)
    const indexCoversOnlyFindAttributes = !!indexAttributes?.every(attribute => attribute in lookup)
    if (hidingDefaultScopes.length && (indexCoversOnlyFindAttributes || indexCoversEveryFindAttribute))
      return { kind: 'hiddenByDefaultScope', defaultScopes: hidingDefaultScopes }

    return {
      kind: 'undetermined',
      hidingDefaultScopes,
      extraAttributesMayConflict: indexAttributes === null && extraAttributeNames.length > 0,
    }
  }

  /**
   * @internal
   *
   * Used by createOrFindFailureCause. Returns the model's removable default scopes when a
   * record matching `lookup` exists once they are all removed, and an empty
   * array otherwise. The STI type discriminator is never removed. One probe
   * with every removable scope removed cannot tell which of several scopes
   * hid the record, so all of them are returned as candidates.
   *
   * The probe still removes `unreportedDefaultScopes`, but they are left out
   * of the returned candidates: the caller's lookup already removed them, so
   * they cannot be what hid the record from it.
   */
  private static async defaultScopesHidingLookup<T extends typeof Dream>(
    this: T,
    lookup: WhereStatement<InstanceType<T>>,
    txn: DreamTransaction<any> | null,
    unreportedDefaultScopes: string[]
  ): Promise<string[]> {
    const removableDefaultScopes = this['scopes'].default
      .map(scope => scope.method)
      .filter(scopeName => scopeName !== STI_SCOPE_NAME)
    const reportableDefaultScopes = removableDefaultScopes.filter(
      scopeName => !unreportedDefaultScopes.includes(scopeName)
    )
    if (!reportableDefaultScopes.length) return []

    let query: Query<InstanceType<T>, any> = this.query().txn(txn)
    for (const scopeName of removableDefaultScopes) {
      query = query.removeDefaultScope(scopeName as AllDefaultScopeNames<InstanceType<T>>)
    }

    // where() rather than findBy: a value the database rejects is raised, never read as no match
    return (await query.where(lookup).exists()) ? reportableDefaultScopes : []
  }

  /**
   * Returns a new query instance with the distinct query applied.
   * If no columnName is provided, then distinct will apply to the
   * primary key by default.
   *
   * ```ts
   * await User.distinct('name').pluck('name')
   * ```
   *
   * @param columnName - The column name you wish to apply the distinct clause to
   * @returns A Query scoped to this Dream model with the distinct clause applied
   */
  public static distinct<
    T extends typeof Dream,
    I extends InstanceType<T>,
    DB extends I['DB'],
    TableName extends InstanceType<T>['table'],
  >(this: T, columnName?: TableColumnNames<DB, TableName> | null | boolean) {
    return this.query().distinct(columnName as any)
  }

  /**
   * Finds a record for the corresponding model with the
   * specified primary key. Returns null if not found,
   * including when the primary key is a value its column
   * cannot hold (for example, `'abc'` for an integer
   * primary key).
   *
   * When the database rejects a value elsewhere in the query (for
   * example, in a `whereNot`, `whereAny` or `leftJoinPreload`
   * clause), that rejection is raised as `DataTypeColumnTypeMismatch`
   * or `ColumnOverflow`, since a record may still match. Inside a
   * transaction, a primary key the database rejects is raised that
   * way too, because the database has then aborted the transaction.
   *
   * ```ts
   * await User.find(123)
   * // User{id: 123}
   *
   * await User.find('abc')
   * // null
   *
   * await User.find(null)
   * // null
   *
   * await User.find(undefined)
   * // null
   * ```
   *
   * @param primaryKey - The primaryKey of the record to look up.
   * @returns Either the found record, or else null
   */
  public static async find<T extends typeof Dream, I extends InstanceType<T>>(
    this: T,
    primaryKey: PrimaryKeyForFind<I>
  ): Promise<InstanceType<T> | null> {
    return await this.query().find(primaryKey)
  }

  /**
   * Finds a record for the corresponding model with the
   * specified primary key. If not found, `RecordNotFound` is
   * raised, including when the primary key is a value its
   * column cannot hold (for example, `'abc'` for an integer
   * primary key).
   *
   * When the database rejects a value elsewhere in the query (for
   * example, in a `whereNot`, `whereAny` or `leftJoinPreload`
   * clause), that rejection is raised as `DataTypeColumnTypeMismatch`
   * or `ColumnOverflow`, since a record may still match. Inside a
   * transaction, a primary key the database rejects is raised that
   * way too, because the database has then aborted the transaction.
   *
   * ```ts
   * await User.findOrFail(123)
   * // User{id: 123}
   * ```
   *
   * @param primaryKey - The primaryKey of the record to look up
   * @returns The found record
   * @throws RecordNotFound if no record is found
   */
  public static async findOrFail<T extends typeof Dream, I extends InstanceType<T>>(
    this: T,
    primaryKey: PrimaryKeyForFind<I>
  ): Promise<InstanceType<T>> {
    return await this.query().findOrFail(primaryKey)
  }

  /**
   * Finds all records for the corresponding model in batches,
   * and then calls the provided callback
   * for each found record. Once all records
   * have been passed for a given batch, the next set of
   * records will be fetched and passed to your callback, until all
   * records matching the corresponding model have been fetched.
   *
   * ```ts
   * await User.findEach(user => {
   *   console.log(user)
   * })
   * // User{email: 'hello@world'}
   * // User{email: 'goodbye@world'}
   * ```
   *
   * Records are always visited in ascending primary key order; any `order`
   * applied to the query is discarded. See {@link Query.findEach} for why.
   *
   * @param cb - The callback to call for each found record
   * @param opts - Optional parameters for batch processing
   * @param opts.batchSize - the batch size you wish to collect records in. If not provided, it will default to 1000
   * @returns void
   */
  public static async findEach<T extends typeof Dream>(
    this: T,
    cb: (instance: InstanceType<T>) => void | Promise<void>,
    opts?: FindEachOpts
  ): Promise<void> {
    await this.query().findEach(cb, opts)
  }

  /**
   * Encrypts every value of the model's `@deco.Encrypted` properties again
   * with the current column encryption key, so that reading them no longer
   * needs the `legacy` key. It is a step of a key rotation (see
   * `Encrypt.generateKey`): run it in each environment, once that
   * environment has deployed its rotated keys, from a console or a script,
   * not from a migration, whose result would then depend on the keys a given
   * environment has configured when the migration runs.
   *
   * ```ts
   * await User.reencryptEncryptedColumns()
   * ```
   *
   * It walks every row of the model's table, including rows its default
   * scopes (such as soft delete) hide and an STI model's siblings, in batches in primary key order, and opens
   * each non-null value with the current key or, failing that, the legacy
   * one (see `Encrypt.reencrypt`). Each row is written on its own, with
   * no model hooks and without changing `updatedAt`, and only while the
   * column still holds the value read, so a row an app saves in between
   * keeps the newer value. Reading values here does not fire
   * `dreamApp.on('encryption:legacy-key-used', ...)`.
   *
   * **Run it only once every server encrypts with the new key.** It walks
   * the table once, so a row a server still configured with the old
   * `current` writes behind it stays encrypted with the old key, and so does
   * old-key ciphertext later written straight into a backing column
   * (`setAttribute`, `setAttributes` and `updateAttributes` accept, for a
   * backing column, ciphertext that either key opens). Once no writer uses
   * the old key and this has run for every model with encrypted properties,
   * `legacy` is safe to drop.
   *
   * **A value neither key opens stops it**, throwing as reading the property
   * would (`DecryptionRotationError` while a `legacy` key is configured,
   * `DecryptionError` without one). The rows rewritten before it stay
   * rewritten; running it again once the value is fixed rewrites them again
   * harmlessly.
   *
   * @param opts - Optional parameters
   * @param opts.batchSize - how many rows to read per batch. Defaults to 1000
   */
  public static async reencryptEncryptedColumns<T extends typeof Dream>(
    this: T,
    opts?: FindEachOpts
  ): Promise<void> {
    const encryptedColumnNames = this.encryptedAttributes.map(attribute => attribute.encryptedColumnName)
    if (!encryptedColumnNames.length) return

    const tableClass = this.stiBaseClassOrOwnClass
    await tableClass.removeAllDefaultScopes().findEach(async record => {
      for (const columnName of encryptedColumnNames) {
        const ciphertext = record.getAttribute(columnName as any)
        if (ciphertext === null || ciphertext === undefined) continue

        // written through Kysely, since Query#update refuses any value for a
        // backing column, ciphertext included
        await tableClass
          .removeAllDefaultScopes()
          .where({ [tableClass.primaryKey]: record.primaryKeyValue(), [columnName]: ciphertext } as any)
          .toKysely('update')
          .set({ [columnName]: InternalEncrypt.reencryptColumn(ciphertext) } as any)
          .execute()
      }
    }, opts)
  }

  /**
   * Returns a new instance of Query scoped to the given
   * model class. Especially useful with {@link Query#toKysely}.
   *
   * ```ts
   *  await Balloon.query().toKysely('update').
   *  .set({
   *    multicolor: sql`array_remove(multicolor, ${colorToRemoveFromAllBalloons})`,
   *  })
   *  .execute()
   * ```
   *
   * @returns A new Query instance scoped to this Dream class
   *
   */
  public static query<T extends typeof Dream, I extends InstanceType<T>>(this: T): Query<I> {
    return new Query(this.prototype as I)
  }

  /**
   * Returns a new instance of Query scoped to the given
   * model class. Especially useful with {@link Query#toKysely}.
   *
   * ```ts
   *  await balloon.query().toKysely('update')
   *  .set({
   *    multicolor: sql`array_append(multicolor, 'red')`,
   *  })
   *  .execute()
   * ```
   *
   * @returns A new Query instance scoped to this Dream class
   *
   */
  public query<I extends Dream>(this: I): Query<I> {
    const dreamClass = this.constructor as DreamConstructorType<I>
    return dreamClass.where({ [this._primaryKey]: this.primaryKeyValue() } as any)[
      /**
       * The Dream may have default scopes that would preclude finding the instance, so the Query
       * that finds the loaded model must be unscoped, but that unscoping should not carry through
       * to other associations (thus the use of `removeAllDefaultScopesExceptOnAssociations`
       * instead of `removeAllDefaultScopes`).
       */
      'removeAllDefaultScopesExceptOnAssociations'
    ]()
  }

  /**
   * Finds the first record—ordered by primary key—matching
   * the corresponding model and the specified where statement.
   * If not found, null is returned, including when a value the where
   * statement compares for equality (a plain value or
   * `ops.equal`) is one its column cannot hold: for example,
   * `'abc'` for a uuid column, or a date string Dream cannot
   * parse for a date column.
   *
   * A value the database rejects anywhere else (in a list of values,
   * under another operator such as `ops.not.equal` or `ops.lessThan`,
   * or elsewhere in the query, such as a `whereNot` or `whereAny`
   * clause) is raised as `DataTypeColumnTypeMismatch` or
   * `ColumnOverflow`, since a record may still match; so is a date,
   * datetime or time string there that Dream cannot parse. Inside a
   * transaction, an equality value the database rejects is raised that
   * way too, because the database has then aborted the transaction; a
   * date, datetime or time string Dream cannot parse never reaches the
   * database, so it is treated as not found there as well.
   *
   * ```ts
   * await User.findBy({ email: 'how@yadoin' })
   * // User{email: 'how@yadoin'}
   * ```
   *
   * @param whereStatement - The where statement used to locate the record
   * @returns The first model found matching the whereStatement
   */
  public static async findBy<T extends typeof Dream, I extends InstanceType<T>>(
    this: T,
    whereStatement: WhereStatement<I>
  ): Promise<InstanceType<T> | null> {
    return await this.query().findBy(whereStatement)
  }

  /**
   * Finds the first record—ordered by primary key—matching
   * the corresponding model and the specified where statement.
   * If not found, `RecordNotFound` is raised, including when
   * a value the where statement compares for equality (a plain
   * value or `ops.equal`) is one its column cannot hold: for
   * example, `'abc'` for a uuid column, or a date string Dream
   * cannot parse for a date column.
   *
   * A value the database rejects anywhere else (in a list of values,
   * under another operator such as `ops.not.equal` or `ops.lessThan`,
   * or elsewhere in the query, such as a `whereNot` or `whereAny`
   * clause) is raised as `DataTypeColumnTypeMismatch` or
   * `ColumnOverflow`, since a record may still match; so is a date,
   * datetime or time string there that Dream cannot parse. Inside a
   * transaction, an equality value the database rejects is raised that
   * way too, because the database has then aborted the transaction; a
   * date, datetime or time string Dream cannot parse never reaches the
   * database, so it is treated as not found there as well.
   *
   * ```ts
   * await User.findOrFailBy({ email: 'how@yadoin' })
   * // User{email: 'how@yadoin'}
   * ```
   *
   * @param whereStatement - The where statement used to locate the record
   * @returns The first model found matching the whereStatement
   * @throws RecordNotFound if no record is found
   */
  public static async findOrFailBy<T extends typeof Dream, I extends InstanceType<T>>(
    this: T,
    whereStatement: WhereStatement<I>
  ): Promise<InstanceType<T>> {
    return await this.query().findOrFailBy(whereStatement)
  }

  /**
   * Attempt to find the model with the given attributes.
   * If no record is found, then a new record is created.
   *
   * ```ts
   * const user = await User.findOrCreateBy({ email }, { createWith: params })
   * ```
   *
   * @param attributes - The base attributes for finding, but also the attributes to use when creating
   * @param extraOpts - Additional options
   * @param extraOpts.createWith - additional attributes to persist when creating, but not used for finding
   * @param extraOpts.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @returns A dream instance
   */
  public static async findOrCreateBy<T extends typeof Dream>(
    this: T,
    attributes: FindablePropertiesForClass<T>,
    extraOpts: CreateOrFindByExtraOpts<T> = {}
  ): Promise<InstanceType<T>> {
    return await findOrCreateBy(this, null, attributes as UpdateablePropertiesForClass<T>, extraOpts)
  }

  /**
   * Returns true if a record exists for the given
   * model class
   *
   * ```ts
   * await User.exists()
   * // false
   *
   * await User.create({ email: 'how@yadoin' })
   *
   * await User.exists()
   * // true
   * ```
   *
   * @returns boolean
   */
  public static async exists<T extends typeof Dream>(this: T): Promise<boolean> {
    return await this.query().exists()
  }

  /**
   * Load each specified association using a single SQL query.
   * See {@link Dream.preload} for preloading in separate queries.
   *
   * Note: since leftJoinPreload loads via single query, it has
   * some downsides and that may be avoided using {@link Dream.preload}:
   * 1. `limit` and `offset` will be automatically removed
   * 2. `through` associations will bring additional namespaces into the query that can conflict with through associations from other associations, creating an invalid query
   * 3. each nested association will result in an additional record which duplicates data from the outer record. E.g., given `.leftJoinPreload('a', 'b', 'c')`, if each `a` has 10 `b` and each `b` has 10 `c`, then for one `a`, 100 records will be returned, each of which has all of the columns of `a`. `.preload('a', 'b', 'c')` would perform three separate SQL queries, but the data for a single `a` would only be returned once.
   * 4. the individual query becomes more complex the more associations are included
   * 5. associations loading associations loading associations could result in exponential amounts of data; in those cases, `.preload(...).findEach(...)` avoids instantiating massive amounts of data at once
   * 6. leftJoinPreload must enumerate every compiled column of every joined
   * model, so unlike base-model reads, `preload`/`load`, and saves, it does
   * not tolerate schema/image skew from an unplanned column drop during a
   * rolling deploy; see {@link Query.leftJoinPreload} and the
   * `ignoredColumns` getter for the two-deploy process that makes a
   * planned drop safe.
   *
   * ```ts
   * const user = await User.leftJoinPreload('posts', 'comments', { and: { visibility: 'public' } }, 'replies').first()
   * console.log(user.posts[0].comments[0].replies)
   * // [Reply{id: 1}, Reply{id: 2}]
   * ```
   *
   * @param args - A chain of association names and and/andNot/andAny clauses
   * @returns A query for this model with the include statement applied
   */
  public static leftJoinPreload<
    T extends typeof Dream,
    I extends InstanceType<T>,
    DB extends I['DB'],
    TableName extends InstanceType<T>['table'],
    Schema extends I['schema'],
    const Arr extends readonly unknown[],
    const LastArg extends VariadicLeftJoinLoadArgs<I, DB, Schema, TableName, Arr, LastArg>,
    const JoinedAssociationsCandidate = JoinedAssociationsTypeFromAssociations<
      DB,
      Schema,
      TableName,
      [...Arr, LastArg]
    >,
    const JoinedAssociations extends
      readonly JoinedAssociation[] = JoinedAssociationsCandidate extends readonly JoinedAssociation[]
      ? JoinedAssociationsCandidate
      : never,
    RetQuery = QueryWithJoinedAssociationsTypeAndNoPreload<Query<I>, JoinedAssociations>,
  >(this: T, ...args: [...Arr, LastArg]): RetQuery {
    return this.query().leftJoinPreload(...(args as any))
  }

  /**
   * Applies preload statement to a Query scoped to this model.
   * Upon instantiating records of this model type,
   * specified associations will be preloaded.
   *
   * Preloading/loading/including is necessary prior to accessing associations
   * on a Dream instance.
   *
   * Preload is useful for avoiding the N+1 query problem
   *
   * ```ts
   * const user = await User.preload('posts', 'comments', { and: { visibility: 'public' } }, 'replies').first()
   * console.log(user.posts[0].comments[0].replies)
   * // [Reply{id: 1}, Reply{id: 2}]
   * ```
   *
   * @param args - A chain of association names and and/andNot/andAny clauses
   * @returns A query for this model with the preload statement applied
   */
  public static preload<
    T extends typeof Dream,
    I extends InstanceType<T>,
    DB extends I['DB'],
    TableName extends InstanceType<T>['table'],
    Schema extends I['schema'],
    const Arr extends readonly unknown[],
  >(this: T, ...args: [...Arr, VariadicLoadArgs<I, DB, Schema, TableName, Arr>]) {
    return this.query().preload(...(args as any))
  }

  /**
   * Recursively preloads all Dream associations referenced by `rendersOne` and `rendersMany`
   * in a DreamSerializer. This traverses the entire content tree of serializers to automatically
   * load all necessary associations, eliminating N+1 query problems and removing the need to
   * manually remember which associations to preload for serialization.
   *
   * This method decouples data loading code from data rendering code by having the serializer
   * (rendering code) inform the query (loading code) about which associations are needed.
   * As serializers evolve over time - adding new `rendersOne` and `rendersMany` calls or
   * modifying existing ones - the loading code automatically adapts without requiring
   * corresponding modifications to preload statements.
   *
   * This method analyzes the serializer (specified by `serializerKey` or 'default') and
   * automatically preloads all associations that will be needed during serialization.
   *
   * ```ts
   * // Instead of manually specifying all associations:
   * await User.preload('posts', 'comments', 'replies').all()
   *
   * // Automatically preload everything needed for serialization:
   * await User.preloadFor('summary').all()
   *
   * // Add where conditions to specific associations during preloading:
   * await User.preloadFor('default', (associationName, dreamClass) => {
   *   if (dreamClass.typeof(Post) && associationName === 'comments') {
   *     return { and: { published: true } }
   *   }
   * }).all()
   *
   * // Skip preloading specific associations to handle them manually:
   * await User.preloadFor('summary', (associationName, dreamClass) => {
   *   if (dreamClass.typeof(User) && associationName === 'posts') {
   *     return 'omit' // Handle posts preloading separately with custom logic
   *   }
   * })
   * .preload('posts', { and: { featured: true } }) // Custom preloading
   * .all()
   * ```
   *
   * @param serializerKey - The serializer key to use for determining which associations to preload.
   * @param modifierFn - Optional callback function to modify or omit specific associations during preloading. Called for each association with the Dream class and association name. Return an object with `and`, `andAny`, or `andNot` properties to add where conditions, return 'omit' to skip preloading that association (useful when you want to handle it manually), or return undefined to use default preloading
   * @returns A Query with all serialization associations preloaded
   */
  public static preloadFor<
    T extends typeof Dream,
    I extends InstanceType<T>,
    SerializerKey extends DreamSerializerKey<I>,
  >(this: T, serializerKey: SerializerKey, modifierFn?: LoadForModifierFn) {
    return this.query().preloadFor(serializerKey, modifierFn)
  }

  /**
   * Returns a new Query instance with the provided
   * inner join statement attached
   *
   * ```ts
   * await User.innerJoin('posts').first()
   * ```
   *
   * @param args - A chain of association names and and/andNot/andAny clauses
   * @returns A Query for this model with the inner join clause applied
   */
  public static innerJoin<
    T extends typeof Dream,
    I extends InstanceType<T>,
    DB extends I['DB'],
    Schema extends I['schema'],
    TableName extends I['table'] & keyof Schema,
    const Arr extends readonly unknown[],
    const LastArg extends VariadicJoinsArgs<I, DB, Schema, TableName, Arr, LastArg>,
    const JoinedAssociationsCandidate = JoinedAssociationsTypeFromAssociations<
      DB,
      Schema,
      TableName,
      [...Arr, LastArg]
    >,
    const JoinedAssociations extends
      readonly JoinedAssociation[] = JoinedAssociationsCandidate extends readonly JoinedAssociation[]
      ? JoinedAssociationsCandidate
      : never,
    RetQuery = QueryWithJoinedAssociationsType<Query<I>, JoinedAssociations>,
  >(this: T, ...args: [...Arr, LastArg]): RetQuery {
    return this.query().innerJoin(...(args as any))
  }

  /**
   * Returns a new Query instance with the provided
   * inner join statement attached
   *
   * ```ts
   * await user.innerJoin('posts').first()
   * ```
   *
   * @param args - A chain of association names and and/andNot/andAny clauses
   * @returns A Query for this model with the inner join clause applied
   */
  public innerJoin<
    I extends Dream,
    DB extends I['DB'],
    Schema extends I['schema'],
    TableName extends I['table'] & keyof Schema,
    const Arr extends readonly unknown[],
    const LastArg extends VariadicJoinsArgs<I, DB, Schema, TableName, Arr, LastArg>,
    const JoinedAssociationsCandidate = JoinedAssociationsTypeFromAssociations<
      DB,
      Schema,
      TableName,
      [...Arr, LastArg]
    >,
    const JoinedAssociations extends
      readonly JoinedAssociation[] = JoinedAssociationsCandidate extends readonly JoinedAssociation[]
      ? JoinedAssociationsCandidate
      : never,
    RetQuery = QueryWithJoinedAssociationsType<Query<I>, JoinedAssociations>,
  >(this: I, ...args: [...Arr, LastArg]): RetQuery {
    return this.query().innerJoin(...(args as any))
  }

  /**
   * Returns a new Query instance with the provided
   * left join statement attached
   *
   * ```ts
   * await User.leftJoin('posts').first()
   * ```
   *
   * @param args - A chain of association names and and/andNot/andAny clauses
   * @returns A Query for this model with the left join clause applied
   */
  public static leftJoin<
    T extends typeof Dream,
    I extends InstanceType<T>,
    DB extends I['DB'],
    Schema extends I['schema'],
    TableName extends I['table'] & keyof Schema,
    const Arr extends readonly unknown[],
    const LastArg extends VariadicJoinsArgs<I, DB, Schema, TableName, Arr, LastArg>,
    const JoinedAssociationsCandidate = JoinedAssociationsTypeFromAssociations<
      DB,
      Schema,
      TableName,
      [...Arr, LastArg]
    >,
    const JoinedAssociations extends
      readonly JoinedAssociation[] = JoinedAssociationsCandidate extends readonly JoinedAssociation[]
      ? JoinedAssociationsCandidate
      : never,
    RetQuery = QueryWithJoinedAssociationsType<Query<I>, JoinedAssociations>,
  >(this: T, ...args: [...Arr, LastArg]): RetQuery {
    return this.query().leftJoin(...(args as any))
  }

  /**
   * Returns a new Query instance with the provided
   * left join statement attached
   *
   * ```ts
   * await user.leftJoin('posts').first()
   * ```
   *
   * @param args - A chain of association names and and/andNot/andAny clauses
   * @returns A Query for this model with the left join clause applied
   */
  public leftJoin<
    I extends Dream,
    DB extends I['DB'],
    Schema extends I['schema'],
    TableName extends I['table'] & keyof Schema,
    const Arr extends readonly unknown[],
    const LastArg extends VariadicJoinsArgs<I, DB, Schema, TableName, Arr, LastArg>,
    const JoinedAssociationsCandidate = JoinedAssociationsTypeFromAssociations<
      DB,
      Schema,
      TableName,
      [...Arr, LastArg]
    >,
    const JoinedAssociations extends
      readonly JoinedAssociation[] = JoinedAssociationsCandidate extends readonly JoinedAssociation[]
      ? JoinedAssociationsCandidate
      : never,
    RetQuery = QueryWithJoinedAssociationsType<Query<I>, JoinedAssociations>,
  >(this: I, ...args: [...Arr, LastArg]): RetQuery {
    return this.query().leftJoin(...(args as any))
  }

  /**
   * Returns the first record corresponding to the
   * model, ordered by primary key.
   *
   * ```ts
   * await User.first()
   * // User{id: 1}
   * ```
   *
   * @returns First record, or null if no record exists
   */
  public static async first<T extends typeof Dream>(this: T): Promise<InstanceType<T> | null> {
    return await this.query().first()
  }

  /**
   * Returns the first record corresponding to the
   * model, ordered by primary key. If no record is
   * found, an exception is raised.
   *
   * ```ts
   * await User.firstOrFail()
   * // User{id: 1}
   * ```
   *
   * @returns First record
   */
  public static async firstOrFail<T extends typeof Dream>(this: T): Promise<InstanceType<T>> {
    return await this.query().firstOrFail()
  }

  /**
   * Returns the last record corresponding to the
   * model, ordered by primary key.
   *
   * ```ts
   * await User.last()
   * // User{id: 99}
   * ```
   *
   * @returns Last record, or null if no record exists
   */
  public static async last<T extends typeof Dream>(this: T): Promise<InstanceType<T> | null> {
    return await this.query().last()
  }

  /**
   * Returns the last record corresponding to the
   * model, ordered by primary key. If no record
   * is found, an exception is raised.
   *
   * ```ts
   * await User.lastOrFail()
   * // User{id: 99}
   * ```
   *
   * @returns Last record
   */
  public static async lastOrFail<T extends typeof Dream>(this: T): Promise<InstanceType<T>> {
    return await this.query().lastOrFail()
  }

  /**
   * Returns a new Query instance, specifying a limit
   *
   * ```ts
   * await User.limit(2).all()
   * // [User{}, User{}]
   * ```
   *
   * @returns A Query for this model with the limit clause applied
   */
  public static limit<T extends typeof Dream>(this: T, count: number | null) {
    return this.query().limit(count)
  }

  /**
   * Returns a new Query instance, specifying an offset
   *
   * ```ts
   * await User.offset(2).order('id').limit(2).all()
   * // [User{id: 3}, User{id: 4}]
   * ```
   *
   * @returns A Query for this model with the offset clause applied
   */
  public static offset<T extends typeof Dream>(this: T, offset: number | null) {
    return this.query().offset(offset)
  }

  /**
   * Returns a new Query instance, attaching the provided
   * order statement
   *
   * ```ts
   * await User.order('id').all()
   * // [User{id: 1}, User{id: 2}, ...]
   * ```
   *
   * ```ts
   * await User.order({ name: 'asc', id: 'desc' }).all()
   * // [User{name: 'a', id: 99}, User{name: 'a', id: 97}, User{ name: 'b', id: 98 } ...]
   * ```
   *
   * @param orderStatement - Either a string or an object specifying order. If a string, the order is implicitly ascending. If the orderStatement is an object, statements will be provided in the order of the keys set in the object
   * @returns A query for this model with the order clause applied
   */
  public static order<T extends typeof Dream, I extends InstanceType<T>>(
    this: T,
    orderStatement: DreamColumnNames<I> | Partial<Record<DreamColumnNames<I>, OrderDir>> | null
  ): Query<InstanceType<T>> {
    return this.query().order(orderStatement as any)
  }

  /**
   * Plucks the provided fields from the corresponding model
   *
   * ```ts
   * await User.pluck('id')
   * // [1, 3, 2]
   * ```
   *
   * If more than one column is requested, a multi-dimensional
   * array is returned:
   *
   * ```ts
   * await User.order('id').pluck('id', 'email')
   * // [[1, 'a@a.com'], [2, 'b@b.com']]
   * ```
   *
   * @param columnNames - The column or array of columns to pluck
   * @returns An array of pluck results
   */
  public static async pluck<
    T extends typeof Dream,
    I extends InstanceType<T>,
    ColumnNames extends TableColumnNames<I['DB'], I['table']>[],
    ReturnValue extends ColumnNames['length'] extends 1
      ? BaseModelColumnTypes<ColumnNames, I>[0][]
      : BaseModelColumnTypes<ColumnNames, I>[],
  >(this: T, ...columnNames: ColumnNames): Promise<ReturnValue> {
    return (await this.query().pluck(...(columnNames as any[]))) as ReturnValue
  }

  /**
   * Plucks the specified fields from the given dream class table
   * in batches, passing each found columns into the
   * provided callback function
   *
   * ```ts
   * await User.order('id').pluckEach('id', (id) => {
   *   console.log(id)
   * })
   * // 1
   * // 2
   * // 3
   * ```
   *
   * @param args - a list of fields to pluck, followed by a callback function to call for each set of found fields
   * @returns void
   */
  public static pluckEach<
    T extends typeof Dream,
    I extends InstanceType<T>,
    const ColumnNames extends unknown[],
  >(
    this: T,
    ...args: PluckEachArgs<
      ValidatedPluckEachColumnNames<ColumnNames, TableColumnNames<I['DB'], I['table']>>,
      BaseModelColumnTypes<
        ValidatedPluckEachColumnNames<ColumnNames, TableColumnNames<I['DB'], I['table']>>,
        I
      >
    >
  ): Promise<void>
  public static pluckEach<
    T extends typeof Dream,
    I extends InstanceType<T>,
    const ColumnNames extends TableColumnNames<I['DB'], I['table']>[],
  >(this: T, ...args: PluckEachArgs<ColumnNames, BaseModelColumnTypes<ColumnNames, I>>): Promise<void>
  public static async pluckEach(this: typeof Dream, ...args: unknown[]) {
    return await this.query().pluckEach(...(args as any))
  }

  /**
   * Used in conjunction with the Sortable decorator, `resort`
   * takes a list of sortable fields, and for each one, finds and
   * sorts each record in the DB matching the field based on the
   * scope provided for each Sortable decorator found.
   *
   * Calling this method shouldn't be necessary, but if
   * the contents of the database have shifted without firing the
   * correct callback mechanisms at the application layer, calling
   * `resort` will ensure that all sortable fields are set from 1..n
   * with no gaps, accounting for the scopes specified in the
   * corresponding Sortable decorator.
   *
   * Each sort scope is renumbered in its own transaction, under the advisory
   * lock every direct position-mutating path takes on that scope, from a read
   * of the scope taken inside that lock — so a concurrent create or direct
   * destroy cannot make the renumbering land on positions it never read. A
   * cascaded destroy or undestroy takes no scope lock (see `@deco.Sortable`),
   * so one running at the same moment can still change a scope under `resort`;
   * a later `resort` repairs whatever that leaves.
   *
   * **Do not call `resort` from inside a transaction you own.** It opens those
   * transactions itself, on connections of its own, so it can neither join
   * yours nor roll back with it: its writes commit on their own. Worse, if your
   * transaction already holds the scope lock for a scope being renumbered — any
   * direct position-mutating write to that scope earlier in the transaction
   * takes it; a cascaded destroy or undestroy takes none —
   * `resort` waits on that lock from the outside, where no deadlock detector
   * can see the cycle, until the wait bound expires and it throws
   * `SortableScopeLockWaitTimedOut`.
   *
   * On an STI hierarchy the position space is shared by every class in the
   * hierarchy, exactly as it is for creates, updates and destroys. Calling
   * `resort` on a child class therefore renumbers the hierarchy's rows, not
   * only the receiver's.
   *
   * ```ts
   * class Post extends ApplicationModel {
   *   @deco.Sortable({ scope: ['user']})
   *   public position: DreamColumn<User, 'position'>
   * }
   *
   * await Post.all()
   * // [Post{position: 1}, Post{position: 3}, Post{position: 5}]
   *
   * await Post.resort('position')
   * await Post.all()
   * // [Post{position: 1}, Post{position: 2}, Post{position: 3}]
   * ```
   *
   * @param fields - A list of sortable fields to resort
   * @returns void
   *
   */
  public static async resort<T extends typeof Dream>(
    this: T,
    ...fields: DreamColumnNames<InstanceType<T>>[]
  ) {
    for (const field of fields) {
      const sortableMetadata = this.sortableFields.find(conf => conf.positionField === field)
      if (!sortableMetadata) throw new NonExistentScopeProvidedToResort(fields as string[], this)
      await resortAllRecords(this, field, sortableMetadata.scope)
    }
  }

  /**
   * Returns a Query scoped to this model with
   * the specified scope applied.
   *
   * ```ts
   * class User extends ApplicationModel {
   *   @deco.Scope()
   *   public visible(query: Query<User>) {
   *     return query.where({ hidden: false })
   *   }
   * }
   *
   * await User.scope('visible').all()
   * // [User{hidden: false}, User{hidden: false}]
   * ```
   *
   * @param scopeName - The name of the scope
   * @returns a Query scoped to this model with the specified scope applied
   */
  public static scope<T extends typeof Dream>(this: T, scopeName: DefaultOrNamedScopeName<InstanceType<T>>) {
    return (this as any)[scopeName](this.query()) as Query<InstanceType<T>>
  }

  /**
   * Returns the sql that would be executed by a Query
   * scoped to this model.
   *
   * ```ts
   * User.sql()
   * // {
   * //  query: {
   * //    kind: 'SelectQueryNode',
   * //    from: { kind: 'FromNode', froms: [Array] },
   * //    selections: [ [Object] ],
   * //    distinctOn: undefined,
   * //    joins: undefined,
   * //    groupBy: undefined,
   * //    orderBy: undefined,
   * //    where: { kind: 'WhereNode', where: [Object] },
   * //    frontModifiers: undefined,
   * //    endModifiers: undefined,
   * //    limit: undefined,
   * //    offset: undefined,
   * //    with: undefined,
   * //    having: undefined,
   * //    explain: undefined,
   * //    setOperations: undefined
   * //  },
   * //  sql: 'select "users".* from "users" where "users"."deleted_at" is null',
   * //  parameters: []
   * //}
   * ```
   *
   * @returns An object representing the underlying sql statement
   *
   */
  public static sql<T extends typeof Dream>(this: T): CompiledQuery<object> {
    return this.query().sql()
  }

  /**
   * Converts the given Dream class into a Kysely query, enabling
   * you to build custom queries using the Kysely API
   *
   * ```ts
   * await User.toKysely('select').where('email', '=', 'how@yadoin').execute()
   * ```
   *
   * @param type - The type of Kysely query builder instance you would like to obtain
   * @returns A Kysely query. Depending on the type passed, it will return either a SelectQueryBuilder, DeleteQueryBuilder, UpdateQueryBuilder, or an InsertQueryBuilder
   */
  public static toKysely<T extends typeof Dream, QueryType extends 'select' | 'delete' | 'update'>(
    this: T,
    type: QueryType
  ) {
    return this.query().toKysely(type)
  }

  /**
   * Applies transaction to a new Query scoped
   * to this model
   *
   * ```ts
   * await ApplicationModel.transaction(async txn => {
   *   await User.txn(txn).create({ email: 'how@yadoin' })
   * })
   * ```
   *
   * @param txn - A DreamTransaction instance (usually collected by calling `ApplicationModel.transaction`)
   * @returns A Query scoped to this model with the transaction applied
   */
  public static txn<T extends typeof Dream, I extends InstanceType<T>>(
    this: T,
    txn: DreamTransaction<I> | null
  ): DreamClassTransactionBuilder<T, I> {
    return new DreamClassTransactionBuilder<T, I>(this, txn)
  }

  /**
   * Builds a new DreamTransaction instance, provides
   * the instance to the provided callback.
   *
   * ```ts
   * await ApplicationModel.transaction(async txn => {
   *   const user = await User.txn(txn).create({ email: 'how@yadoin' })
   *   await Pet.txn(txn).create({ user })
   * })
   * ```
   *
   * Commit hooks (AfterCreateCommit, AfterUpdateCommit, AfterSaveCommit,
   * AfterDestroyCommit) for records written in the transaction run after
   * COMMIT. When one throws, this call rejects with that hook's error even
   * though the transaction's writes are already in the database. To tell
   * that apart from a transaction that did not commit, keep the transaction
   * in an outer variable and read its `isCommitted` after the rejection
   * (see {@link DreamTransaction.isCommitted}).
   *
   * On Postgres, a failed statement aborts the transaction, so a callback
   * that catches a failed statement's error and resolves still cannot
   * commit: this call rejects with Postgres's "current transaction is
   * aborted" error, none of the transaction's writes are saved, and its
   * commit hooks do not run.
   *
   * @param callback - A callback function to call. The transaction provided to the callback can be passed to subsequent database calls within the transaction callback
   * @returns The value the callback resolves to
   */
  public static async transaction<
    T extends typeof Dream,
    CB extends (txn: DreamTransaction<InstanceType<T>>) => unknown,
    RetType extends ReturnType<CB>,
  >(this: T, callback: CB): Promise<RetType> {
    const dbDriverClass = Query.dbDriverClass<InstanceType<T>>(this.prototype.connectionName)
    return (await dbDriverClass.transaction(this.prototype, callback)) as RetType
  }

  /**
   * Sends data through for use as passthrough data
   * for the associations that require it.
   *
   * ```ts
   * class Post {
   *   @deco.HasMany('LocalizedText')
   *   public localizedTexts: LocalizedText[]
   *
   *   @deco.HasOne('LocalizedText', {
   *     where: { locale: DreamConst.passthrough },
   *   })
   *   public currentLocalizedText: LocalizedText
   * }
   *
   * await User.passthrough({ locale: 'es-ES' })
   *   .preload('posts', 'currentLocalizedText')
   *   .first()
   * ```
   *
   * @param passthroughWhereStatement - Where statement used for associations that require passthrough data
   * @returns A Query for this model with the passthrough data
   */
  public static passthrough<
    T extends typeof Dream,
    I extends InstanceType<T>,
    PassthroughColumns extends PassthroughColumnNames<I>,
  >(this: T, passthroughWhereStatement: PassthroughOnClause<PassthroughColumns>): Query<InstanceType<T>> {
    return this.query().passthrough(passthroughWhereStatement)
  }

  /**
   * Applies a where statement to a new Query instance
   * scoped to this model
   *
   * ```ts
   * await User.where({ email: 'how@yadoin' }).first()
   * // User{email: 'how@yadoin'}
   * ```
   *
   * @param whereStatement - Where statement to apply to the Query
   * @returns A Query for this model with the where clause applied
   */
  public static where<T extends typeof Dream, I extends InstanceType<T>>(
    this: T,
    whereStatement: WhereStatement<I>
  ): Query<InstanceType<T>> {
    return this.query().where(whereStatement)
  }

  /**
   * Applies "OR"'d where statements to a Query scoped
   * to this model.
   *
   * ```ts
   * await User.whereAny([{ email: 'how@yadoin' }, { name: 'fred' }]).first()
   * // [User{email: 'how@yadoin'}, User{name: 'fred'}, User{name: 'fred'}]
   * ```
   *
   * @param statements - a list of where statements to `OR` together
   * @returns A Query for this model with the whereAny clause applied
   */
  public static whereAny<T extends typeof Dream, I extends InstanceType<T>>(
    this: T,
    statements: WhereStatement<I>[]
  ): Query<InstanceType<T>> {
    return this.query().whereAny(statements)
  }

  /**
   * Applies a whereNot statement to a new Query instance
   * scoped to this model.
   *
   * ```ts
   * await User.whereNot({ email: 'how@yadoin' }).first()
   * // User{email: 'hello@world'}
   * ```
   *
   * @param attributes - A where statement to negate and apply to the Query
   * @returns A Query for this model with the whereNot clause applied
   */
  public static whereNot<T extends typeof Dream, I extends InstanceType<T>>(
    this: T,
    attributes: WhereStatement<I>
  ): Query<InstanceType<T>> {
    return this.query().whereNot(attributes)
  }

  /**
   * @internal
   *
   * Given a column, checks to see if it is a foreign key
   * belonging to a BelongsTo association
   *
   * ```ts
   * Post.isBelongsToAssociationForeignKey('id')
   * // false
   * Post.isBelongsToAssociationForeignKey('userId')
   * // true
   * ```
   *
   * @param column - A column on this Dream class
   * @returns A boolean
   */
  private static isBelongsToAssociationForeignKey<T extends typeof Dream>(
    this: T,
    column: DreamColumnNames<InstanceType<T>>,
    opts: { includeStiSiblings: boolean } = { includeStiSiblings: false }
  ) {
    return this.belongsToAssociationForeignKeys(opts).includes(column)
  }

  /**
   * @internal
   *
   * Given a column, checks to see if it is a belongs to
   * polymorphic type field
   *
   * ```ts
   * LocalizedText.isBelongsToAssociationPolymorphicTypeField('localizableId')
   * // false
   * LocalizedText.isBelongsToAssociationPolymorphicTypeField('localizableType')
   * // true
   * ```
   *
   * @param column - a column on this dream class
   * @returns A boolean
   */
  private static isBelongsToAssociationPolymorphicTypeField<T extends typeof Dream>(
    this: T,
    column: DreamColumnNames<InstanceType<T>>,
    opts: { includeStiSiblings: boolean } = { includeStiSiblings: false }
  ) {
    return this.polymorphicTypeColumns(opts).includes(column)
  }

  /**
   * @internal
   *
   * Returns an array of column names that are belongs
   * to foreign keys on this dream class
   *
   * ```ts
   * Post.belongsToAssociationForeignKeys()
   * // ['userId']
   * ```
   *
   * @returns An array of column names that are belongs to foreign keys on this dream class
   */
  private static belongsToAssociationForeignKeys(
    opts: { includeStiSiblings: boolean } = { includeStiSiblings: false }
  ) {
    const associationMap = this.associationMetadataMap(opts)
    return this.belongsToAssociationNames(opts).map(belongsToKey =>
      associationMap[belongsToKey]?.foreignKey()
    )
  }

  /**
   * @internal
   *
   * Returns all polymorphic type columns
   *
   * ```ts
   * LocalizedText.polymorphicTypeColumns()
   * // ['localizableType']
   * ```
   *
   * @returns An array of column names that are polymorphic type fields on the given dream class
   */
  private static polymorphicTypeColumns(
    opts: { includeStiSiblings: boolean } = { includeStiSiblings: false }
  ) {
    const associationMap = this.associationMetadataMap(opts)
    return this.belongsToAssociationNames(opts)
      .filter(key => associationMap[key]?.polymorphic)
      .map(belongsToKey => associationMap[belongsToKey]?.foreignKeyTypeField())
  }

  /**
   * @internal
   *
   * Returns a list of association names which
   * correspond to belongs to associations
   * on this model class.
   *
   * ```ts
   * Post.belongsToAssociationNames()
   * // ['user']
   * ```
   *
   * @returns An array of belongs to association names
   */
  private static belongsToAssociationNames(
    opts: { includeStiSiblings: boolean } = { includeStiSiblings: false }
  ) {
    const associationMap = this.associationMetadataMap(opts)
    return Object.keys(associationMap).filter(key => associationMap[key]?.type === 'BelongsTo')
  }

  /**
   * @internal
   *
   * Returns a list of association names which
   * have `dependent: destroy` set
   *
   * ```ts
   * Post.dependentDestroyAssociationNames()
   * // ['user']
   * ```
   *
   * @returns An array of HasOne/HasMany association names with `dependent: 'destroy'` defined
   */
  private static dependentDestroyAssociationNames() {
    const associationMap = this.associationMetadataMap()
    return Object.keys(associationMap).filter(
      key =>
        (associationMap[key] as HasOneStatement<any, any, any, any> | HasManyStatement<any, any, any, any>)
          .dependent === 'destroy'
    )
  }

  /**
   * @internal
   *
   * Returns the metadata for the provided association
   *
   * ```ts
   * new Post()['getAssociationMetadata']('user')
   * // {
   * //    modelCB: [Function (anonymous)],
   * //    type: 'BelongsTo',
   * //    as: 'user',
   * //    optional: false,
   * //    polymorphic: false,
   * //    primaryKeyOverride: null,
   * //    primaryKey: [Function: primaryKey],
   * //    primaryKeyValue: [Function: primaryKeyValue],
   * //    foreignKey: [Function: foreignKey],
   * //    foreignKeyTypeField: [Function: foreignKeyTypeField]
   * //  }
   * ```
   *
   * @returns Association metadata
   *
   */
  private getAssociationMetadata<I extends Dream, Schema extends I['schema']>(
    this: I,
    associationName: keyof Schema[I['table']]['associations']
  ) {
    return (this.constructor as typeof Dream).getAssociationMetadata(associationName)
  }

  /**
   * @internal
   *
   * Returns all association metadata for the given dream class
   *
   * ```ts
   * new Post()['associationMetadataMap']()
   * // {
   * //     user: {
   * //       modelCB: [Function (anonymous)],
   * //       type: 'BelongsTo',
   * //       as: 'user',
   * //       optional: false,
   * //       polymorphic: false,
   * //       primaryKeyOverride: null,
   * //       primaryKey: [Function: primaryKey],
   * //       primaryKeyValue: [Function: primaryKeyValue],
   * //       foreignKey: [Function: foreignKey],
   * //       foreignKeyTypeField: [Function: foreignKeyTypeField]
   * //     },
   * //     ratings: {
   * //       modelCB: [Function (anonymous)],
   * //       type: 'HasMany',
   * //       as: 'ratings',
   * //       polymorphic: true,
   * //       source: 'ratings',
   * //       and: undefined,
   * //       andNot: undefined,
   * //       selfAnd: undefined,
   * //       selfAndNot: undefined,
   * //       primaryKeyOverride: null,
   * //       primaryKey: [Function: primaryKey],
   * //       primaryKeyValue: [Function: primaryKeyValue],
   * //       through: undefined,
   * //       distinct: undefined,
   * //       order: undefined,
   * //       foreignKey: [Function: foreignKey],
   * //       foreignKeyTypeField: [Function: foreignKeyTypeField]
   * //     },
   * //     ...
   * // }
   * ```
   *
   * @returns association metadata
   */
  private associationMetadataMap<T extends Dream>(this: T) {
    return (this.constructor as typeof Dream).associationMetadataMap()
  }

  /**
   * @internal
   *
   * returns all association data for the given dream class,
   * organized by the type of association
   *
   * ```ts
   * new Post().associationMetadataByType
   * // {
   * //   belongsTo: [
   * //     {
   * //       modelCB: [Function (anonymous)],
   * //       type: 'BelongsTo',
   * //       as: 'user',
   * //       optional: false,
   * //       polymorphic: false,
   * //       primaryKeyOverride: null,
   * //       primaryKey: [Function: primaryKey],
   * //       primaryKeyValue: [Function: primaryKeyValue],
   * //       foreignKey: [Function: foreignKey],
   * //       foreignKeyTypeField: [Function: foreignKeyTypeField]
   * //     },
   * //   ],
   * //   hasMany: [
   * //   ],
   * //   hasOne: []
   * //   }
   * // }
   * ```
   *
   * @returns association metadata by type
   *
   */
  private get associationMetadataByType() {
    return (this.constructor as typeof Dream).associationMetadataByType
  }

  /**
   * @internal
   *
   * Returns an array of association names for the
   * given dream class
   *
   * ```ts
   * new Post().associationNames
   * // [ 'user', 'postVisibility', 'ratings', 'heartRatings' ]
   * ```
   *
   * @returns association names array
   */
  public get associationNames() {
    return (this.constructor as typeof Dream).associationNames
  }

  /**
   * Returns true if any of the attributes on the instance
   * have changed since it was last pulled from the database.
   * On an unpersisted instance, it returns true when at least
   * one column has a value other than `undefined`.
   *
   * ```ts
   * const post = Post.new({ body: 'howyadoin' })
   * post.isDirty
   * // true
   *
   * await post.save()
   * post.isDirty
   * // false
   *
   * post.body = 'groiyyyt'
   * post.isDirty
   * // true
   * ```
   *
   * @returns A boolean
   */
  public get isDirty() {
    return !!Object.keys(this.dirtyAttributes()).length
  }

  /**
   * Runs validation checks against all validations
   * declared using the Validate and Validates decorators,
   * and returns true if any of them fail.
   *
   * Runs no model hooks. `save` runs BeforeCreate or BeforeUpdate
   * hooks and then BeforeSave hooks before it validates, so a record
   * one of those hooks would complete (for example, by setting a
   * required BelongsTo foreign key) can be invalid here and still
   * save successfully.
   *
   * ```ts
   * class User extends ApplicationModel {
   *   @deco.Validates('presence')
   *   public email: DreamColumn<User, 'email'>
   * }
   * const user = User.new()
   * user.isInvalid
   * // true
   *
   * user.email = 'how@yadoin'
   * user.isInvalid
   * // false
   * ```
   *
   * @returns A boolean
   */
  public get isInvalid(): boolean {
    return !this.isValid
  }

  /**
   * Returns true if the model has not been persisted
   * to the database.
   *
   * ```ts
   * const user = User.new({ email: 'howyadoin' })
   * user.isNewRecord
   * // true
   *
   * await user.save()
   * user.isNewRecord
   * // false
   * ```
   *
   * @returns A boolean
   */
  public get isNewRecord() {
    return !this.isPersisted
  }

  /**
   * Runs validation checks against all validations
   * declared using the Validate and Validates decorators,
   * and those a declaration registers: the required-association
   * check of a BelongsTo that is not `optional`, and the shape
   * check of a `@deco.JSON` column or `@deco.Encrypted` property.
   * Returns true if none of the validations fail.
   *
   * NOTE: Any validations that fail will leave the errors
   * field populated on your model instance.
   *
   * Runs no model hooks. `save` runs BeforeCreate or BeforeUpdate
   * hooks and then BeforeSave hooks before it validates, so a record
   * one of those hooks would complete (for example, by setting a
   * required BelongsTo foreign key) can be invalid here and still
   * save successfully.
   *
   * ```ts
   * class User extends ApplicationModel {
   *   @deco.Validates('presence')
   *   public email: DreamColumn<User, 'email'>
   * }
   *
   * const user = User.new()
   * user.isValid
   * // false
   *
   * user.email = 'how@yadoin'
   * user.isValid
   * // true
   * ```
   *
   * @returns A boolean
   */
  public get isValid(): boolean {
    this._errors = {}
    runValidations(this)
    return !Object.keys(this.errors).filter(key => !!this.errors[key]?.length).length
  }

  /**
   * @internal
   *
   * The primary key may be customized on a Dream model:
   *
   * ```ts
   * class User extends ApplicationModel {
   *   public customIdField: DreamColumn<User, 'customIdField'>
   *
   *   public get primaryKey() {
   *     return 'customIdField' as const
   *   }
   * }
   * ```
   *
   * @returns The primary key column name
   */
  private get _primaryKey() {
    return (this as any).primaryKey || 'id'
  }

  /**
   * Returns the value of the primary key
   *
   * @returns The value of the primary key field for this Dream instance
   */
  public primaryKeyValue<I extends Dream>(this: I): DreamPrimaryKeyType<I> {
    return (this as any)[this._primaryKey] || null
  }

  /**
   * This must be defined on every model, and it must point
   * to a table in your database. In addition, you must
   * return the value using the `as const` suffix, like so:
   *
   * ```ts
   * class User extends ApplicationModel {
   *   public override get table() {
   *     return 'users' as const
   *   }
   * }
   * ```
   *
   * @returns The table name for this model
   */
  public get table(): AssociationTableNames<any, any> {
    throw new DreamMissingRequiredOverride(this.constructor as typeof Dream, 'table')
  }

  /**
   * Columns that Dream should behave as though they do not exist.
   *
   * Declaring a column ignored removes it from the generated types the next
   * time `sync` runs: it is omitted from both the db types file (the Kysely
   * `DB` interface) and the dream schema file, so it disappears from
   * `columns()` and from every place that flows from `columns()` — select
   * lists built for `preload`/`load` and `leftJoinPreload`, save hydration,
   * attribute definition, and param safety. References to the column in
   * application code become type errors, which is the point: they must be
   * removed before the column can be dropped.
   *
   * This enables safely dropping a column under rolling deploys — the same
   * problem Rails solves with `ignored_columns`. The safety requirement is
   * that no image that can run against the post-drop schema names the
   * column in any SQL it generates. To satisfy it: remove all application
   * code that uses the column, declare it here, and run `sync`; then let
   * the drop migration run only once no image lacking the declaration can
   * run against the database — whether the migration ships in a later
   * deploy of its own, or together with the declaration in a pipeline that
   * runs migrations only after the new images have rolled out. Once the
   * column is dropped, remove this declaration and resync.
   *
   * Precondition: as soon as an image built with this declaration runs,
   * the column is never placed in INSERT column lists, so before that
   * image can run, the column must be nullable or carry a database
   * default — a live `NOT NULL` column without a default fails every
   * create against the table.
   *
   * Dropping the column while an image that names it can still run leaves
   * a window during which those containers (including a rolled-back image)
   * fail with `42703 column does not exist` — `leftJoinPreload` in
   * particular has no runtime tolerance for this, since it must enumerate
   * aliased columns.
   *
   * This is a mechanism for the drop window, not for permanently hiding
   * wide columns: the ignored column is still transferred from the
   * database on every `RETURNING *` / `select *` until it is actually
   * dropped.
   *
   * The declaration is read only while `sync` generates the types files; it
   * has no runtime behavior of its own. A declared-but-not-synced model is
   * therefore not yet protected — CI should verify that `sync` produces no
   * diff. `sync` will fail loudly if a declared name is not camelCase
   * (generated column names are camelized, so any other shape could never
   * match and would be silently inert), if models sharing a table declare
   * different ignored columns, or if a model attempts to ignore a column
   * the framework itself reads and writes by name: its primary key, an STI
   * model's `type` column, any association's foreign key, polymorphic type
   * field, or `primaryKeyOverride` column, an `@Sortable` position field or
   * plain-column `@Sortable` scope, an `@Encrypted` backing column, or a
   * SoftDelete model's `deletedAt` column.
   *
   * Because an ignored column vanishes from `columns()`, runtime access via
   * type escape hatches behaves exactly like any unknown attribute: reads
   * return `undefined`, and writes assign a plain instance property that is
   * never persisted.
   *
   * ```ts
   * class User extends ApplicationModel {
   *   public override get ignoredColumns() {
   *     return ['legacyEmail'] as const
   *   }
   * }
   * ```
   *
   * NOTE: this getter is intentionally typed as `readonly string[]` rather
   * than as a union of known column names: during the deploy that declares
   * a column ignored, the regenerated types no longer contain the column,
   * so a column-name-derived type would reject the very declaration that
   * removed it.
   *
   * @returns The list of column names this model should ignore
   */
  public get ignoredColumns(): readonly string[] {
    return []
  }

  /**
   * @internal
   *
   * _errors is used to inform validation errors,
   * and is built whenever validations are run on
   * a dream instance.
   */
  private _errors: { [key: string]: ValidationType[] } = {}

  /**
   * @internal
   *
   * Used for the changes api
   */
  private frozenAttributes: { [key: string]: any } = {}

  /**
   * @internal
   *
   * Used for the changes api
   */
  private originalAttributes: { [key: string]: any } = {}

  /**
   * @internal
   *
   * Used for the changes api
   */
  private currentAttributes: { [key: string]: any } = {}

  /**
   * @internal
   *
   * Used for the changes api
   */
  private attributesFromBeforeLastSave: { [key: string]: any } = {}

  /**
   * @internal
   *
   * Stores whether the record has been persisted or not
   */
  private _isPersisted: boolean

  /**
   * Returns true if the model has been persisted
   * to the database.
   *
   * ```ts
   * const user = User.new({ email: 'howyadoin' })
   * user.isPersisted
   * // false
   *
   * await user.save()
   * user.isPersisted
   * // true
   * ```
   *
   * @returns A boolean
   */
  public get isPersisted() {
    return this._isPersisted || false
  }

  private set isPersisted(val: boolean) {
    this._isPersisted = val
  }

  /**
   * Since typescript prevents constructor functions
   * from absorbing type generics, we provide the `new`
   * method to instantiate with type protection
   *
   * ```ts
   * const user = User.new({ email: 'how@yadoin' })
   * ```
   *
   * @param opts - the attributes to set on the new instance
   * @param additionalOpts - optional parameters
   * @param additionalOpts.bypassUserDefinedSetters - if true, sets the attributes
   * as {@link Dream.setAttributes | setAttributes} does, bypassing any
   * custom-defined setters. An encrypted property (e.g. `secret`) is still
   * encrypted, and an `@Encrypted` backing column (e.g. `encryptedSecret`)
   * accepts only ciphertext that decrypts with this app's column encryption
   * keys, or `null`; anything else throws (see
   * {@link Dream.setAttribute | setAttribute}). Defaults to false
   * @returns A new (unpersisted) instance of the provided dream class
   */
  public static new<T extends typeof Dream>(
    this: T,
    opts?: UpdateablePropertiesForClass<T>,
    additionalOpts: { bypassUserDefinedSetters?: boolean } = {}
  ) {
    const dreamModel = new this(opts as any, {
      ...additionalOpts,
      _internalUseOnly: true,
    }) as InstanceType<T>

    dreamModel.finalizeConstruction()

    return dreamModel
  }

  /**
   * @internal
   *
   * NOTE: avoid using the constructor function directly.
   * Use the static `.new` or `.create` methods instead, which
   * will provide type guarding for your attributes.
   *
   * Since typescript prevents constructor functions
   * from absorbing type generics, we provide the `new`
   * method to instantiate with type protection.
   *
   * ```ts
   * const user = User.new({ email: 'how@yadoin' })
   * ```
   *
   * @returns A new (unpersisted) instance of the provided dream class
   */
  constructor(
    opts: any,
    additionalOpts: {
      bypassUserDefinedSetters?: boolean
      fromDatabase?: boolean
      isPersisted?: boolean
      _internalUseOnly: true
    }
  ) {
    if (!additionalOpts._internalUseOnly) throw new ConstructorOnlyForInternalUse()
    this.isPersisted = additionalOpts?.isPersisted || false

    ensureSTITypeFieldIsSet(this)

    if (opts) {
      const marshalledOpts = this._setAttributes(opts, additionalOpts)

      // if id is set, then we freeze attributes after setting them, so that
      // any modifications afterwards will indicate updates.
      if (this.isPersisted) {
        this.freezeAttributes()
        this.originalAttributes = { ...marshalledOpts }
        this.attributesFromBeforeLastSave = { ...marshalledOpts }
      } else {
        const columns = (this.constructor as typeof Dream).columns()
        columns.forEach(column => {
          this.originalAttributes[column] = undefined
          this.attributesFromBeforeLastSave[column] = undefined
        })
      }
    }

    /**
     *
     * Modern Javascript sets all properties that do not have an explicit
     * assignment within the constructor to undefined in an implicit constructor.
     * Since the Dream constructor sets the value of properties of instances of
     * classes that extend Dream (e.g. when passing attributes to #new or #create
     * or when loading a model via one of the #find methods or #all), we need to
     * prevent those properties from being set back to undefined. Since all
     * properties corresponding to a database column get a setter, we achieve this
     * protection by including a guard in the setters that returns if this
     * property is set.
     *
     */
    this.columnSetterGuardActivated = true
  }

  /**
   * @internal
   *
   * Used for determining which attributes to update
   */
  private static extractAttributesFromUpdateableProperties<T extends typeof Dream>(
    this: T,
    attributes: UpdateablePropertiesForClass<T>,
    dreamInstance?: InstanceType<T>,
    { bypassUserDefinedSetters = false, fromDatabase = false }: SetAttributesOptions = {}
  ): WhereStatement<InstanceType<T>> {
    const returnValues: any = {}

    const setAttributeOnDreamInstance = (attr: any, value: any) => {
      if (!dreamInstance) return value

      if (!dreamInstance.columns().has(attr)) {
        // not a column. set via the setter and return the getter value
        ;(dreamInstance as any)[attr] = value
        return (dreamInstance as any)[attr]
        //
      } else if (bypassUserDefinedSetters && !isJsonColumn(this, attr)) {
        // bypass user defined setters, and this field is not json, so set
        // the attribute directly and return the attribute. A row read from
        // the database already holds the ciphertext Dream stored, so it skips
        // setAttribute's check of @Encrypted backing columns
        if (fromDatabase) dreamInstance['setAttributeUnchecked'](attr, value)
        else dreamInstance.setAttribute(attr, value)
        return dreamInstance.getAttribute(attr)
      } else {
        // don't bypass user defined setters, or this field is json, so set
        // the attribute directly and return the attribute
        dreamInstance.assignAttribute(attr, value)
        return dreamInstance.getAttribute(attr)
      }
    }

    Object.keys(attributes as any).forEach(attr => {
      const associationMetaData = this.associationMetadataMap()[attr]

      if (associationMetaData && associationMetaData.type !== 'BelongsTo') {
        throw new CanOnlyPassBelongsToModelParam(this, associationMetaData)
      } else if (associationMetaData) {
        const belongsToAssociationMetaData = associationMetaData
        const associatedObject = (attributes as any)[attr] as Dream | null

        // if dream instance is passed, set the loaded association
        if (dreamInstance && associatedObject !== undefined) (dreamInstance as any)[attr] = associatedObject

        if (!associationMetaData.optional && !associatedObject)
          throw new CannotPassNullOrUndefinedToRequiredBelongsTo(this, associationMetaData)

        const foreignKey = belongsToAssociationMetaData.foreignKey()
        const foreignKeyValue = belongsToAssociationMetaData.primaryKeyValue(associatedObject)

        if (foreignKeyValue !== undefined) {
          returnValues[foreignKey] = foreignKeyValue
          setAttributeOnDreamInstance(foreignKey, returnValues[foreignKey])
          // Set the belongs-to association
          setAttributeOnDreamInstance(attr, (attributes as any)[attr])
        }

        if (belongsToAssociationMetaData.polymorphic) {
          const foreignKeyTypeField = belongsToAssociationMetaData.foreignKeyTypeField()
          returnValues[foreignKeyTypeField] = associatedObject?.referenceTypeString
          setAttributeOnDreamInstance(foreignKeyTypeField, returnValues[foreignKeyTypeField])
        }
      } else {
        returnValues[attr] = setAttributeOnDreamInstance(attr, (attributes as any)[attr])
      }
    })

    return returnValues
  }

  /**
   * @internal
   *
   * defines attribute setters and getters for every column
   * set within your types/dream.ts file
   */
  private static defineAttributeAccessors() {
    const dreamClass = this
    const columns = dreamClass.columns()
    const dreamPrototype = dreamClass.prototype

    columns.forEach(column => {
      if (!Object.getOwnPropertyDescriptor(dreamPrototype, column)?.set) {
        if (isJsonColumn(dreamClass, column)) {
          // handle JSON columns
          Object.defineProperty(dreamPrototype, column, {
            get() {
              const val = this.getAttribute(column)
              if (val === null) return null
              if (val === undefined) return undefined
              return JSON.parse(val)
            },

            set(val: any) {
              /**
               *
               * Modern Javascript sets all properties that do not have an explicit
               * assignment within the constructor to undefined in an implicit constructor.
               * Since the Dream constructor sets the value of properties of instances of
               * classes that extend Dream (e.g. when passing attributes to #new or #create
               * or when loading a model via one of the #find methods or #all), we need to
               * prevent those properties from being set back to undefined. Since all
               * properties corresponding to a database column get a setter, we achieve this
               * protection by including a guard in the setters that returns if this
               * property is set.
               *
               */
              if (this.columnSetterGuardActivated) return

              this.setAttribute(
                column,
                val === null
                  ? null
                  : val === undefined
                    ? undefined
                    : typeof val === 'string'
                      ? val
                      : JSON.stringify(val)
              )
            },

            configurable: true,
          })
        } else {
          // handle all other columns
          Object.defineProperty(dreamPrototype, column, {
            get() {
              return this.getAttribute(column)
            },

            set(val: any) {
              /**
               *
               * Modern Javascript sets all properties that do not have an explicit
               * assignment within the constructor to undefined in an implicit constructor.
               * Since the Dream constructor sets the value of properties of instances of
               * classes that extend Dream (e.g. when passing attributes to #new or #create
               * or when loading a model via one of the #find methods or #all), we need to
               * prevent those properties from being set back to undefined. Since all
               * properties corresponding to a database column get a setter, we achieve this
               * protection by including a guard in the setters that returns if this
               * property is set.
               *
               */
              if (this.columnSetterGuardActivated) return
              this.setAttribute(column, val)
            },

            configurable: true,
          })
        }
      }
    })
  }

  /**
   * @internal
   *
   * Modern Javascript applies implicit accessors to instance properties that
   * shadow prototype accessors applied by Dream. This method is called after
   * every Dream model is initialized to delete the instance accessors so that
   * the prototype accessors can be reached.
   */
  private unshadowColumnPropertyPrototypeAccessors() {
    ;(this.constructor as typeof Dream).columns().forEach(column => delete (this as any)[column])
  }

  private finalizeConstruction() {
    /**
     *
     * Modern Javascript sets all properties that do not have an explicit
     * assignment within the constructor to undefined in an implicit constructor.
     * Since the Dream constructor sets the value of properties of instances of
     * classes that extend Dream (e.g. when passing attributes to #new or #create
     * or when loading a model via one of the #find methods or #all), we need to
     * prevent those properties from being set back to undefined. Since all
     * properties corresponding to a database column get a setter, we achieve this
     * protection by including a guard in the setters that returns if this
     * property is set.
     *
     */
    this.columnSetterGuardActivated = false

    /**
     * Modern Javascript applies implicit accessors to instance properties
     * that don't have an accessor explicitly defined in the class definition.
     * The instance accessors shadow prototype accessors applied by Dream.
     * This method is called after every Dream model is initialized to delete the
     * instance accessors so that the prototype accessors can be reached.
     */
    this.unshadowColumnPropertyPrototypeAccessors()
  }

  /**
   * @internal
   *
   * Returns true if the column is a column in the database
   *
   * @param columnName - the name of the property you are checking for
   * @returns boolean
   */
  public isColumn<T extends Dream>(this: T, columnName: string): boolean {
    return this.columns().has(columnName)
  }

  /**
   * Returns true if the columnName passed is marked by a
   * Virtual attribute decorator
   *
   * @param columnName - A property on this model to check
   * @returns A boolean
   */
  public isVirtualColumn<T extends Dream>(this: T, columnName: string): boolean {
    return !!(this.constructor as typeof Dream).virtualAttributes.find(attr => attr.property === columnName)
  }

  /**
   * Returns an object with column names for keys, and an
   * array of strings representing validation errors for values.
   *
   * @returns An error object
   */
  public get errors(): { [key: string]: ValidationType[] } {
    return { ...this._errors }
  }

  /**
   * Adds an error to the model. Any errors added to the model
   * will cause the model to be invalid, and will prevent the
   * model from saving.
   *
   * ```ts
   *  class User extends ApplicationModel {
   *    ...
   *    @deco.Validate()
   *    public async validateName() {
   *      if (typeof this.name === 'number')
   *        this.addError('name', 'name cannot be a number')
   *    }
   *  }
   * ```
   *
   * @returns void
   */
  public addError<I extends Dream, Key extends AttributeKeys<I>>(
    this: I,
    column: Key & string,
    error: string
  ) {
    this._errors[column] ||= []
    this._errors[column].push(error as any)
  }

  /**
   * Changes the attribute value for a single attribute,
   * leveraging any custom-defined setters. If you would like to
   * bypass custom-defined setters, use #setAttribute instead
   *
   * ```ts
   *  const user = new User()
   *  user.assignAttribute('email', 'sally@gmail.com')
   * ```
   */
  public assignAttribute<I extends Dream, Key extends AttributeKeys<I>>(
    this: I,
    attr: Key & string,
    val: any
  ): void {
    ;(this as any)[attr] = val
  }

  /**
   * Changes the attribute value for a single attribute internally,
   * bypassing any custom-defined setters. If you would like to set attributes
   * without bypassing custom-defined setters, use #assignAttribute instead
   *
   * An `@Encrypted` backing column (e.g. `encryptedSecret`) accepts only
   * a string of ciphertext that decrypts with this app's column encryption
   * keys (current or legacy), or `null`, which clears it. Anything else,
   * including plaintext, `undefined`, a non-string value, and ciphertext
   * made with a key this app does not hold, throws and leaves the column
   * unchanged. The check covers the backing columns of this model's class,
   * including those it inherits from an STI parent; a backing column
   * declared only by another class in the same STI hierarchy is not
   * checked.
   *
   * Given the name of an encrypted property (e.g. `secret`), setAttribute
   * neither encrypts the value nor stores it: it keeps the value,
   * unencrypted, under that name in this instance's attributes, which a
   * save does not write, while the backing column and the property keep
   * the value they had. To store a new value, assign the property
   * (`user.secret = 'new secret'`) or pass it to
   * {@link Dream.setAttributes | setAttributes}, each of which encrypts it.
   *
   * A json[] or jsonb[] column declared with `@deco.JSON` keeps the value as
   * the JSON the database stores for it, as a json/jsonb column keeps JSON
   * text, so it reads back the same before a save as after one: a
   * `CalendarDate` or `DateTime` in an element reads back as its string.
   *
   * ```ts
   *  const user = new User()
   *  user.setAttribute('email', 'sally@gmail.com')
   * ```
   */
  public setAttribute<I extends Dream, Key extends AttributeKeys<I>>(
    this: I,
    column: Key & string,
    val: any
  ): void {
    const dreamClass = this.constructor as typeof Dream
    const encryptedAttribute = dreamClass.encryptedAttributes.find(
      ({ encryptedColumnName }) => encryptedColumnName === column
    )

    if (
      encryptedAttribute &&
      val !== null &&
      !(typeof val === 'string' && InternalEncrypt.isDecryptableColumnCiphertext(val))
    )
      throw new DoNotSetEncryptedFieldsDirectly(dreamClass, column, encryptedAttribute.property)

    this.setAttributeUnchecked(
      column,
      val !== null && val !== undefined && dreamClass.isDeclaredJsonArrayColumn(column)
        ? JSON.parse(JSON.stringify(val))
        : val
    )
  }

  /**
   * @internal
   *
   * Whether `column` is a json[] or jsonb[] column declared with `@deco.JSON`,
   * whose generated type reads each element as the JSON the database returns
   * for it.
   */
  private static isDeclaredJsonArrayColumn(column: string): boolean {
    return (
      this.jsonColumnShapes.some(statement => statement.column === column) &&
      ['json[]', 'jsonb[]'].includes(cachedTypeForAttribute(this, column as any))
    )
  }

  /**
   * @internal
   *
   * Writes the value into the current attributes as given, with none of
   * setAttribute's checks. Only for values Dream already trusts: a row read
   * from the database, and the ciphertext the @Encrypted property setter
   * writes (freshly encrypted, or the ciphertext as loaded or last saved,
   * which it keeps when that already holds the assigned plaintext). Every
   * caller-supplied value goes through setAttribute.
   */
  private setAttributeUnchecked(column: string, val: any): void {
    this.currentAttributes[column] = val
  }

  /**
   * Returns the value for a columnName provided,
   * bypassing the getters.
   *
   * ```ts
   *  const user = User.new({ email: 'how@yadoin' })
   *  user.getAttribute('email') // 'how@yadoin'
   * ```
   */
  public getAttribute<I extends Dream, Key extends AttributeKeys<I>>(
    this: I,
    column: Key & string
  ): Key extends keyof DreamRawAttributes<I> ? DreamRawAttributes<I>[Key] : unknown {
    return (this as any).currentAttributes[column]
  }

  /**
   * Returns an object containing all the columns
   * on this dream class, as well as their values,
   * bypassing getters.
   *
   * ```ts
   *  const user = User.new({ email: 'how@yadoin' })
   *  user.getAttributes()
   *  // {
   *  //   email: 'how@yadoin',
   *  //   ...
   *  // }
   * ```
   */
  public getAttributes<I extends Dream, DB extends I['DB']>(
    this: I
  ): DreamRawAttributes<I, Selectable<DB[I['table']]>> {
    return { ...this.currentAttributes } as DreamRawAttributes<I, Selectable<DB[I['table']]>>
  }

  /**
   * Returns the attributes that have changed since
   * being persisted to the database, with the values
   * that were last persisted to the database.
   *
   * On a record that has not been persisted, only columns
   * with values other than `undefined` count as changed.
   *
   * ```ts
   *  const user = User.new({ email: 'original@email', password: 'howyadoin' })
   *  await user.save()
   *
   *  user.email = 'new@email'
   *  user.changedAttributes()
   *  // { email: 'original@email' }
   *
   *  user.email = 'original@email'
   *  user.changedAttributes()
   *  // {}
   * ```
   *
   * @returns An object containing changed attributes and their original values
   */
  public changedAttributes<
    I extends Dream,
    DB extends I['DB'],
    Schema extends I['schema'],
    TableName extends AssociationTableNames<DB, Schema> & keyof DB = I['table'] &
      AssociationTableNames<DB, Schema>,
    Table extends DB[keyof DB] = DB[TableName],
  >(this: I): Partial<DreamRawAttributes<I, Selectable<Table>>> {
    const obj: Partial<DreamRawAttributes<I, Selectable<Table>>> = {}

    Object.keys(this.dirtyAttributes()).forEach(column => {
      ;(obj as any)[column] = (this.frozenAttributes as any)[column]
    })
    return obj
  }

  /**
   * Returns an object containing the attributes that have
   * changed since last persisting, along with their current
   * and previously persisted values.
   *
   * For a column with an unsaved change, `was` is its value
   * as of the most recent save. For every other column, `was`
   * is its value from before that save, so the changes the
   * save made keep appearing, beside any later unsaved change,
   * until the next save.
   *
   * On a create, that earlier value is `undefined` for every
   * column of an instance from `new` or `create`, assigned or
   * not, and the copied value for an instance from
   * {@link Dream.dup | dup}. So after a create from `new` or
   * `create`, every column the insert returned counts as
   * changed: the primary key, timestamps, database defaults,
   * and `null` for each nullable column nobody assigned. After
   * a create from `dup`, the columns `dup` cleared (the primary
   * key, timestamps and sortable positions) count, and a copied
   * column counts only if the insert returned a different value.
   *
   * ```ts
   * const pet = Pet.new({ species: 'dog' })
   * pet.changes()
   * // {
   * //   species: { was: undefined, now: 'dog' },
   * // }
   *
   * await pet.save()
   * pet.changes()
   * // {
   * //   id: { was: undefined, now: 1 },
   * //   species: { was: undefined, now: 'dog' },
   * //   name: { was: undefined, now: null },
   * //   ...every other column the insert returned
   * // }
   *
   * pet.species = 'cat'
   * pet.species = 'frog'
   * pet.changes()
   * // {
   * //   id: { was: undefined, now: 1 },
   * //   species: { was: 'dog', now: 'frog' },
   * //   name: { was: undefined, now: null },
   * //   ...every other change the create made
   * // }
   *
   * await pet.save()
   * pet.changes()
   * // {
   * //   species: { was: 'dog', now: 'frog' },
   * // }
   * // (and `updatedAt`, on a model with that column)
   * ```
   *
   * @returns An object containing changed attributes
   */
  public changes<
    I extends Dream,
    DB extends I['DB'],
    TableName extends I['table'],
    Table extends DB[TableName],
    Attributes = DreamRawAttributes<I, Selectable<Table>>,
    RetType = Partial<
      Record<
        DreamColumnNames<I>,
        {
          was: Attributes[DreamColumnNames<I> & keyof Attributes]
          now: Attributes[DreamColumnNames<I> & keyof Attributes]
        }
      >
    >,
  >(this: I): RetType {
    const obj: RetType = {} as RetType

    ;(this.constructor as typeof Dream).columns().forEach(column => {
      const was = this.previousValueForAttribute(column as any)
      const now = this.getAttribute(column as any)
      if (notEqual(was, now)) (obj as any)[column] = { was, now }
    })
    return obj
  }

  /**
   * Returns the value the column held before the most
   * recent save. For a column with an unsaved change, it
   * returns the column's value as of that save instead.
   *
   * On a create, the value before the save is `undefined`
   * for every column of an instance from `new` or `create`,
   * assigned or not, and the copied value for an instance
   * from {@link Dream.dup | dup} (`undefined` for the
   * columns `dup` cleared). So after a create from `new` or
   * `create`, this returns `undefined` for every column
   * without an unsaved change, not the value the insert
   * wrote. After an update, it returns the column's value
   * from before that update, which for a column the update
   * did not change is its current value. On a record loaded
   * from the database and not saved since, it returns the
   * loaded value.
   *
   * ```ts
   * const pet = Pet.new({ species: 'cat' })
   * pet.previousValueForAttribute('species')
   * // undefined
   *
   * await pet.save()
   * pet.previousValueForAttribute('species')
   * // undefined
   *
   * pet.species = 'dog'
   * pet.previousValueForAttribute('species')
   * // 'cat'
   *
   * await pet.save()
   * pet.previousValueForAttribute('species')
   * // 'cat'
   *
   * await pet.update({ species: 'cat' })
   * pet.previousValueForAttribute('species')
   * // 'dog'
   * ```
   *
   * @param columnName - The column name you want the previous value for
   * @returns Returns the previous value for an attribute
   */
  public previousValueForAttribute<
    I extends Dream,
    DB extends I['DB'],
    TableName extends I['table'],
    Table extends DB[TableName],
    ColumnName extends DreamColumnNames<I>,
    Attributes = DreamRawAttributes<I, Selectable<Table>>,
  >(this: I, columnName: ColumnName): Attributes[ColumnName & keyof Attributes] {
    if (notEqual(this.frozenAttributes[columnName], this.getAttribute(columnName as any)))
      return this.frozenAttributes[columnName]
    return (this.attributesFromBeforeLastSave as any)[columnName]
  }

  /**
   * Returns true if the columnName provided has
   * changes that were persisted during the most
   * recent save. An unsaved change does not count,
   * and an unsaved edit made after that save does
   * not undo a change the save made. On a record
   * that has not been persisted, this returns false.
   *
   * A create compares the value the insert returned
   * with `undefined` for every column of an instance
   * from `new` or `create`, assigned or not, and with
   * the copied value for an instance from
   * {@link Dream.dup | dup}. So after a create from
   * `new` or `create`, this returns true for every
   * column the insert returned: the primary key,
   * timestamps, database defaults, and a nullable
   * column nobody assigned, which comes back `null`.
   * To react only to the columns a create assigned,
   * use the `ifChanged` option of an after hook.
   *
   * ```ts
   * const pet = await Pet.create({ species: 'cat' })
   * pet.savedChangeToAttribute('species')
   * // true
   * pet.savedChangeToAttribute('name')
   * // true (unassigned, so the insert returned null)
   *
   * await pet.update({ name: 'Snoopy' })
   * pet.savedChangeToAttribute('species')
   * // false
   *
   * pet.species = 'dog'
   * pet.savedChangeToAttribute('species')
   * // false (not saved yet)
   * ```
   *
   * @param columnName - the column name to check
   * @returns A boolean
   */
  public savedChangeToAttribute<I extends Dream>(this: I, columnName: DreamColumnNames<I>): boolean {
    if (!this.isPersisted) return false
    return notEqual(
      (this.attributesFromBeforeLastSave as any)[columnName],
      (this.frozenAttributes as any)[columnName]
    )
  }

  /**
   * Returns true if the columnName provided has
   * changes that have not yet been persisted.
   *
   * On a record that has not been persisted, this returns
   * true only for a column with a value other than `undefined`.
   * An explicit `null` counts as a change.
   *
   * @param attribute - the column name to check
   * @returns A boolean
   */
  public willSaveChangeToAttribute<I extends Dream>(this: I, attribute: DreamColumnNames<I>): boolean {
    return this.attributeIsDirty(attribute as any)
  }

  /**
   * Returns the column names for the given model
   *
   * @returns The column names for the given model
   */
  public columns<
    I extends Dream,
    DB extends I['DB'],
    TableName extends keyof DB = I['table'] & keyof DB,
    Table extends DB[keyof DB] = DB[TableName],
  >(this: I): Set<keyof Table> {
    return (this.constructor as DreamConstructorType<I>).columns()
  }

  /**
   * Returns an object containing the column names
   * of columns that have changed since last persist,
   * and their current values.
   *
   * On a record that has not been persisted, the object
   * contains only columns with values other than `undefined`.
   * An explicit `null` is included.
   *
   * ```ts
   *  const user = User.new({ email: 'hello@world' })
   *  user.dirtyAttributes()
   *  // { email: 'hello@world' }
   *
   *  await user.save()
   *
   *  user.email = 'hello@world'
   *  user.dirtyAttributes()
   *  // {}
   *
   *  user.email = 'goodbye@world'
   *  user.dirtyAttributes()
   *  // { email: 'goodbye@world' }
   *
   *  user.email = 'hello@world'
   *  user.dirtyAttributes()
   *  // {}
   * ```
   *
   * @returns An object containing the changed attributes
   */
  public dirtyAttributes<
    I extends Dream,
    DB extends I['DB'],
    Schema extends I['schema'],
    TableName extends AssociationTableNames<DB, Schema> & keyof DB = I['table'] &
      AssociationTableNames<DB, Schema>,
    Table extends DB[keyof DB] = DB[TableName],
  >(this: I): Partial<DreamRawAttributes<I, Selectable<Table>>> {
    const obj: Partial<DreamRawAttributes<I, Selectable<Table>>> = {}

    this.columns().forEach(column => {
      if (this.attributeIsDirty(column as any)) (obj as any)[column] = this.getAttribute(column as any)
    })

    return obj
  }

  /**
   * Returns true if an attribute has changes since last persist
   *
   * @returns A boolean
   */
  private attributeIsDirty<I extends Dream>(this: I, attribute: DreamColumnNames<I>): boolean {
    if (this.isNewRecord) return this.getAttribute(attribute) !== undefined
    return !areEqual((this.frozenAttributes as any)[attribute], this.getAttribute(attribute))
  }

  /**
   * Deletes the record represented by this instance
   * from the database, calling any destroy
   * hooks on this model.
   *
   * ```ts
   * const user = await User.last()
   * await user.destroy()
   * ```
   *
   * @param options - Options for destroying the instance
   * @param options.skipHooks - If true, skips applying model hooks during the destroy operation. Defaults to false
   * @param options.cascade - If false, skips destroying associations marked `dependent: 'destroy'`. Defaults to true
   * @param options.bypassAllDefaultScopes - If true, bypasses user-removable default scopes when cascade destroying; an STI child's reserved discriminator remains enforced, including when associations are loaded. Defaults to false
   * @param options.defaultScopesToBypass - An array of default scope names to bypass when cascade destroying. Defaults to an empty array
   * @returns The instance that was destroyed
   */
  public async destroy<I extends Dream>(this: I, options: InstanceDestroyOptions<I> = {}): Promise<I> {
    return await destroyDream(this, null, destroyOptions<I>(options))
  }

  /**
   * Deletes the record represented by this instance
   * from the database, calling any destroy
   * hooks on this model.
   *
   * If the record being destroyed is using
   * a SoftDelete decorator, the soft delete
   * will be bypassed, causing the record
   * to be permanently removed from the database.
   *
   * ```ts
   * const user = await User.last()
   * await user.reallyDestroy()
   * ```
   *
   * @param options - Options for destroying the instance
   * @param options.skipHooks - If true, skips applying model hooks during the destroy operation. Defaults to false
   * @param options.cascade - If false, skips destroying associations marked `dependent: 'destroy'`. Defaults to true
   * @param options.bypassAllDefaultScopes - If true, bypasses user-removable default scopes when cascade destroying; an STI child's reserved discriminator remains enforced, including when associations are loaded. Defaults to false
   * @param options.defaultScopesToBypass - An array of default scope names to bypass when cascade destroying. Defaults to an empty array
   * @returns The instance that was destroyed
   */
  public async reallyDestroy<I extends Dream>(this: I, options: InstanceDestroyOptions<I> = {}): Promise<I> {
    return await destroyDream(this, null, reallyDestroyOptions<I>(options))
  }

  /**
   * Undestroys a SoftDelete model, unsetting
   * the `deletedAt` field in the database.
   *
   * If the model is not a SoftDelete model,
   * this will raise an exception.
   *
   * ```ts
   * const user = await User.removeDefaultScope('dream:SoftDelete').last()
   * await user.undestroy()
   * ```
   *
   * @param options - Options for undestroying the instance
   * @param options.skipHooks - If true, skips applying model hooks during the undestroy operation. Defaults to false
   * @param options.cascade - If false, skips undestroying associations marked `dependent: 'destroy'`. Defaults to true
   * @param options.bypassAllDefaultScopes - If true, bypasses user-removable default scopes when cascade undestroying; an STI child's reserved discriminator remains enforced, including when associations are loaded. Defaults to false
   * @param options.defaultScopesToBypass - An array of default scope names to bypass when cascade undestroying (soft delete is always bypassed). Defaults to an empty array
   * @returns The undestroyed record
   */
  public async undestroy<I extends Dream>(this: I, options: InstanceDestroyOptions<I> = {}): Promise<I> {
    const dreamClass = this.constructor as typeof Dream
    if (!dreamClass['softDelete']) throw new CannotCallUndestroyOnANonSoftDeleteModel(dreamClass)

    await undestroyDream(this, null, undestroyOptions<I>(options))

    return this
  }

  /**
   * Returns true if the argument is the same Dream class
   * with the same primary key value.
   *
   * NOTE: This does not compare attribute values other than
   * the primary key.
   *
   * @returns A boolean
   */
  public equals(other: any): boolean {
    return (
      !!(other instanceof Dream) &&
      this.isPersisted &&
      other.isPersisted &&
      this.comparisonKey === other.comparisonKey
    )
  }

  public get comparisonKey(): string {
    return `${(this.constructor as typeof Dream).globalName}:${this.primaryKeyValue()}`
  }

  /**
   * @internal
   *
   * Used for changes API
   */
  private freezeAttributes() {
    this.frozenAttributes = { ...this.getAttributes() }
  }

  /**
   * Deep clones the model and its non-association attributes.
   * Unsets primaryKey, created and updated fields.
   *
   * @returns Non-persisted, cloned Dream instance
   */
  public dup<I extends Dream>(this: I): I {
    const clone = this.clone({ includeAssociations: false })

    clone.isPersisted = false
    ;(clone as any)[clone._primaryKey] = undefined
    ;(clone as any)[clone._createdAtField] = undefined
    ;(clone as any)[clone._updatedAtField] = undefined

    const dreamClass = this.constructor as typeof Dream
    dreamClass.sortableFields.forEach(data => {
      ;(clone as any)[data.positionField] = undefined
    })

    clone.freezeAttributes()
    clone.originalAttributes = { ...clone.getAttributes() }
    clone.attributesFromBeforeLastSave = { ...clone.getAttributes() }

    return clone
  }

  /**
   * Deep clones the model and it's attributes, but maintains references to
   * loaded associations
   */
  private clone<I extends Dream>(
    this: I,
    { includeAssociations = true }: { includeAssociations?: boolean } = {}
  ): I {
    const self: any = this
    const clone: any = (self.constructor as typeof Dream).new({})

    const associationDataKeys = Object.values(
      (this.constructor as typeof Dream).associationMetadataMap()
    ).map(association => associationToGetterSetterProp(association))

    Object.keys(this).forEach(property => {
      if (!associationDataKeys.includes(property)) clone[property] = cloneDeepSafe(self[property])
    })

    if (includeAssociations) {
      associationDataKeys.forEach(
        associationDataKey => (clone[associationDataKey] = self[associationDataKey])
      )
    }

    return clone as I
  }

  /**
   * Creates an association for an instance. Automatically
   * handles setting foreign key and, in the case of polymorphism,
   * foreign key type.
   *
   * ```ts
   * await user.createAssociation('posts', { body: 'hello world' })
   * ```
   *
   * @param associationName - the name of the association to create
   * @param attributes - the attributes with which to create the associated model
   * @returns The created association
   */
  public async createAssociation<
    I extends Dream,
    AssociationName extends DreamAssociationNames<I>,
    PossibleArrayAssociationType extends I[AssociationName & keyof I],
    AssociationType extends PossibleArrayAssociationType extends (infer ElementType)[]
      ? ElementType
      : PossibleArrayAssociationType,
    RestrictedAssociationType extends AssociationType extends Dream ? AssociationType : never,
  >(
    this: I,
    associationName: AssociationName,
    attributes: UpdateableAssociationProperties<I, RestrictedAssociationType> = {} as any
  ): Promise<NonNullable<AssociationType>> {
    if (this.isNewRecord) throw new CannotCreateAssociationOnUnpersistedDream(this, associationName)

    return createAssociation(this, null, associationName, attributes)
  }

  ///////////////////
  // destroyAssociation
  ///////////////////
  public async destroyAssociation<
    I extends Dream,
    DB extends I['DB'],
    TableName extends I['table'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithRequiredOnClauses<I>,
    RequiredOnClauseKeysForThisAssociation extends RequiredOnClauseKeys<Schema, TableName, AssociationName>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
  >(
    this: I,
    associationName: AssociationName,
    options: InstanceDestroyOptions<I> &
      JoinAndStatements<I, DB, Schema, AssociationTableName, RequiredOnClauseKeysForThisAssociation>
  ): Promise<number>

  public async destroyAssociation<
    I extends Dream,
    DB extends I['DB'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithoutRequiredOnClauses<I>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
  >(
    this: I,
    associationName: AssociationName,
    options?: InstanceDestroyOptions<I> & JoinAndStatements<I, DB, Schema, AssociationTableName, null>
  ): Promise<number>

  /**
   * Destroys models associated with the current instance,
   * deleting their corresponding records within the database.
   *
   * ```ts
   * await user.destroyAssociation('posts', { and: { body: 'hello world' } })
   * ```
   *
   * @param associationName - The name of the association to destroy
   * @param options - Options for destroying the association
   * @param options.and - Optional and statement to apply to query before destroying
   * @param options.andNot - Optional andNot statement to apply to query before destroying
   * @param options.andAny - Optional andAny statement to apply to query before destroying
   * @param options.skipHooks - If true, skips applying model hooks during the destroy operation. Defaults to false
   * @param options.cascade - If false, skips destroying associations marked `dependent: 'destroy'`. Defaults to true
   * @param options.bypassAllDefaultScopes - If true, bypasses user-removable default scopes when destroying the association; an STI child's reserved discriminator remains enforced, including when associations are loaded. Defaults to false
   * @param options.defaultScopesToBypass - An array of default scope names to bypass when destroying the association. Defaults to an empty array
   * @returns The number of records deleted
   */
  public async destroyAssociation<I extends Dream, AssociationName extends DreamAssociationNames<I>>(
    this: I,
    associationName: AssociationName,
    options?: unknown
  ): Promise<number> {
    assertRecognizedAssociationConditionKeys(
      options,
      DESTROY_ASSOCIATION_OPTION_KEYS,
      associationName,
      'destroyAssociation'
    )
    if (this.isNewRecord) throw new CannotDestroyAssociationOnUnpersistedDream(this, associationName)

    return await destroyAssociation(this, null, associationName, {
      ...destroyOptions<I>(options as any),
      joinAndStatements: {
        and: (options as any)?.and,
        andNot: (options as any)?.andNot,
        andAny: (options as any)?.andAny,
      },
    })
  }
  ///////////////////
  // end: destroyAssociation
  ///////////////////

  ///////////////////
  // reallyDestroyAssociation
  ///////////////////
  public async reallyDestroyAssociation<
    I extends Dream,
    DB extends I['DB'],
    TableName extends I['table'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithRequiredOnClauses<I>,
    RequiredOnClauseKeysForThisAssociation extends RequiredOnClauseKeys<Schema, TableName, AssociationName>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
  >(
    this: I,
    associationName: AssociationName,
    options: InstanceDestroyOptions<I> &
      JoinAndStatements<I, DB, Schema, AssociationTableName, RequiredOnClauseKeysForThisAssociation>
  ): Promise<number>

  public async reallyDestroyAssociation<
    I extends Dream,
    DB extends I['DB'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithoutRequiredOnClauses<I>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
  >(
    this: I,
    associationName: AssociationName,
    options?: InstanceDestroyOptions<I> & JoinAndStatements<I, DB, Schema, AssociationTableName, null>
  ): Promise<number>

  /**
   * Destroys models associated with the current instance,
   * deleting their corresponding records within the database.
   *
   * If the record, or else any of its associations
   * which are marked cascade: "destroy", are using
   * the SoftDelete decorator, it will be bypassed,
   * causing those records to be deleted from the database.
   *
   * ```ts
   * await user.reallyDestroyAssociation('posts', { and: { body: 'hello world' } })
   * ```
   *
   * @param associationName - The name of the association to destroy
   * @param options - Options for destroying the association
   * @param options.and - Optional and statement to apply to query before destroying
   * @param options.andNot - Optional andNot statement to apply to query before destroying
   * @param options.andAny - Optional andAny statement to apply to query before destroying
   * @param options.skipHooks - If true, skips applying model hooks during the destroy operation. Defaults to false
   * @param options.cascade - If true, cascades the destroy operation to associations marked with `dependent: 'destroy'`. Defaults to true
   * @param options.bypassAllDefaultScopes - If true, bypasses user-removable default scopes when destroying the association; an STI child's reserved discriminator remains enforced, including when associations are loaded. Defaults to false
   * @param options.defaultScopesToBypass - An array of default scope names to bypass when destroying the association. Defaults to an empty array
   * @returns The number of records deleted
   */
  public async reallyDestroyAssociation<I extends Dream, AssociationName extends DreamAssociationNames<I>>(
    this: I,
    associationName: AssociationName,
    options?: unknown
  ): Promise<number> {
    assertRecognizedAssociationConditionKeys(
      options,
      DESTROY_ASSOCIATION_OPTION_KEYS,
      associationName,
      'reallyDestroyAssociation'
    )
    if (this.isNewRecord) throw new CannotDestroyAssociationOnUnpersistedDream(this, associationName)

    return await destroyAssociation(this, null, associationName, {
      ...reallyDestroyOptions<I>(options as any),
      joinAndStatements: {
        and: (options as any)?.and,
        andNot: (options as any)?.andNot,
        andAny: (options as any)?.andAny,
      },
    })
  }
  ////////////////////////////////
  // end: reallyDestroyAssociation
  ////////////////////////////////

  ///////////////////
  // undestroyAssociation
  ///////////////////
  public async undestroyAssociation<
    I extends Dream,
    DB extends I['DB'],
    TableName extends I['table'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithRequiredOnClauses<I>,
    RequiredOnClauseKeysForThisAssociation extends RequiredOnClauseKeys<Schema, TableName, AssociationName>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
  >(
    this: I,
    associationName: AssociationName,
    options: InstanceDestroyOptions<I> &
      JoinAndStatements<I, DB, Schema, AssociationTableName, RequiredOnClauseKeysForThisAssociation>
  ): Promise<number>

  public async undestroyAssociation<
    I extends Dream,
    DB extends I['DB'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithoutRequiredOnClauses<I>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
  >(
    this: I,
    associationName: AssociationName,
    options?: InstanceDestroyOptions<I> & JoinAndStatements<I, DB, Schema, AssociationTableName, null>
  ): Promise<number>

  /**
   * Undestroys a SoftDelete association.
   * If cascade: true is passed, any child
   * associations that have been soft deleted
   * will also be undeleted.
   *
   * ```ts
   * await user.undestroyAssociation('posts', { and: { body: 'hello world' } })
   * ```
   *
   * @param associationName - The name of the association to undestroy
   * @param options - Options for undestroying the association
   * @param options.and - Optional and statement to apply to query before undestroying
   * @param options.andNot - Optional andNot statement to apply to query before undestroying
   * @param options.andAny - Optional andAny statement to apply to query before undestroying
   * @param options.skipHooks - If true, skips applying model hooks during the undestroy operation. Defaults to false
   * @param options.cascade - If false, skips undestroying associations marked `dependent: 'destroy'`. Defaults to true
   * @param options.bypassAllDefaultScopes - If true, bypasses user-removable default scopes when undestroying the association; an STI child's reserved discriminator remains enforced, including when associations are loaded. Defaults to false
   * @param options.defaultScopesToBypass - An array of default scope names to bypass when undestroying the association. Defaults to an empty array
   * @returns The number of records undestroyed
   */
  public async undestroyAssociation<I extends Dream, AssociationName extends DreamAssociationNames<I>>(
    this: I,
    associationName: AssociationName,
    options?: unknown
  ): Promise<number> {
    assertRecognizedAssociationConditionKeys(
      options,
      DESTROY_ASSOCIATION_OPTION_KEYS,
      associationName,
      'undestroyAssociation'
    )

    return await undestroyAssociation(this, null, associationName, {
      ...undestroyOptions<I>(options as any),
      joinAndStatements: {
        and: (options as any)?.and,
        andNot: (options as any)?.andNot,
        andAny: (options as any)?.andAny,
      },
    })
  }

  ///////////////////
  // end: undestroyAssociation
  ///////////////////

  ///////////////////
  // associationQuery
  ///////////////////
  public associationQuery<
    I extends Dream,
    DB extends I['DB'],
    TableName extends I['table'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithRequiredOnClauses<I>,
    RequiredOnClauseKeysForThisAssociation extends RequiredOnClauseKeys<Schema, TableName, AssociationName>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
  >(
    this: I,
    associationName: AssociationName,
    joinAndStatements: JoinAndStatements<
      AssociationDream,
      DB,
      Schema,
      AssociationTableName,
      RequiredOnClauseKeysForThisAssociation
    >
  ): Query<AssociationDream, DefaultQueryTypeOptions<AssociationDream, AssociationName & string>>

  public associationQuery<
    I extends Dream,
    DB extends I['DB'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithoutRequiredOnClauses<I>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
  >(
    this: I,
    associationName: AssociationName,
    joinAndStatements?: JoinAndStatements<AssociationDream, DB, Schema, AssociationTableName, null>
  ): Query<AssociationDream, DefaultQueryTypeOptions<AssociationDream, AssociationName & string>>

  /**
   * Returns a Query instance for the specified
   * association on the current instance.
   *
   * ```ts
   * await user.associationQuery('posts').all()
   * // only user posts returned
   * ```
   *
   * @returns A Query scoped to the specified association on the current instance
   *
   */
  public associationQuery<I extends Dream, AssociationName extends DreamAssociationNames<I>>(
    this: I,
    associationName: AssociationName,
    joinAndStatements?: unknown
  ): unknown {
    if (this.isNewRecord) throw new CannotAssociationQueryOnUnpersistedDream(this, associationName)

    return associationQuery(this, null, associationName, {
      joinAndStatements: joinAndStatements as any,
      bypassAllDefaultScopes: DEFAULT_BYPASS_ALL_DEFAULT_SCOPES,
      defaultScopesToBypass: DEFAULT_DEFAULT_SCOPES_TO_BYPASS,
    })
  }
  ///////////////////
  // end: associationQuery
  ///////////////////

  ///////////////////
  // updateAssociation
  ///////////////////
  public async updateAssociation<
    I extends Dream,
    DB extends I['DB'],
    TableName extends I['table'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithRequiredOnClauses<I>,
    RequiredOnClauseKeysForThisAssociation extends RequiredOnClauseKeys<Schema, TableName, AssociationName>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
    //
    PossibleArrayAssociationType extends I[AssociationName & keyof I],
    AssociationType extends PossibleArrayAssociationType extends (infer ElementType)[]
      ? ElementType
      : PossibleArrayAssociationType,
    RestrictedAssociationType extends AssociationType extends Dream ? AssociationType : never,
  >(
    this: I,
    associationName: AssociationName,

    attributes: UpdateableAssociationProperties<I, RestrictedAssociationType>,
    updateAssociationOptions: InstanceUpdateOptions & {
      bypassAllDefaultScopes?: boolean
      defaultScopesToBypass?: AllDefaultScopeNames<I>[]
    } & JoinAndStatements<I, DB, Schema, AssociationTableName, RequiredOnClauseKeysForThisAssociation>
  ): Promise<number>

  public async updateAssociation<
    I extends Dream,
    DB extends I['DB'],
    Schema extends I['schema'],
    AssociationName extends DreamAssociationNamesWithoutRequiredOnClauses<I>,
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
    //
    PossibleArrayAssociationType extends I[AssociationName & keyof I],
    AssociationType extends PossibleArrayAssociationType extends (infer ElementType)[]
      ? ElementType
      : PossibleArrayAssociationType,
    RestrictedAssociationType extends AssociationType extends Dream ? AssociationType : never,
  >(
    this: I,
    associationName: AssociationName,
    attributes: UpdateableAssociationProperties<I, RestrictedAssociationType>,
    updateAssociationOptions?: InstanceUpdateOptions & {
      bypassAllDefaultScopes?: boolean
      defaultScopesToBypass?: AllDefaultScopeNames<I>[]
    } & JoinAndStatements<I, DB, Schema, AssociationTableName, null>
  ): Promise<number>

  /**
   * Updates all records matching the association with
   * the provided attributes. If an and, andNot or andAny
   * statement is passed, it will be applied to the query
   * before updating.
   *
   * ```ts
   * await user.createAssociation('posts', { body: 'hello world' })
   * await user.createAssociation('posts', { body: 'howyadoin' })
   * await user.updateAssociation('posts', { body: 'goodbye world' }, { and: { body: 'hello world' }})
   * // 1
   * ```
   *
   * @param associationName - The name of the association to update
   * @param attributes - The attributes to update on the association
   * @param updateAssociationOptions - Options for updating the association
   * @param updateAssociationOptions.and - Optional and statement to apply to query before updating
   * @param updateAssociationOptions.andNot - Optional andNot statement to apply to query before updating
   * @param updateAssociationOptions.andAny - Optional andAny statement to apply to query before updating
   * @param updateAssociationOptions.skipHooks - If true, skips applying model hooks during the update operation. Defaults to false
   * @param updateAssociationOptions.bypassAllDefaultScopes - If true, bypasses user-removable default scopes when updating the association; an STI child's reserved discriminator remains enforced, including when associations are loaded. Defaults to false
   * @param updateAssociationOptions.defaultScopesToBypass - An array of default scope names to bypass when updating the association. Defaults to an empty array
   * @returns The number of updated records
   */
  public async updateAssociation<I extends Dream, AssociationName extends DreamAssociationNames<I>>(
    this: I,
    associationName: AssociationName,
    attributes: unknown,
    updateAssociationOptions?: unknown
  ): Promise<number> {
    assertRecognizedAssociationConditionKeys(
      updateAssociationOptions,
      UPDATE_ASSOCIATION_OPTION_KEYS,
      associationName,
      'updateAssociation'
    )
    if (this.isNewRecord) throw new CannotUpdateAssociationOnUnpersistedDream(this, associationName)

    return associationUpdateQuery(this, null, associationName, {
      joinAndStatements: {
        and: (updateAssociationOptions as any)?.and,
        andNot: (updateAssociationOptions as any)?.andNot,
        andAny: (updateAssociationOptions as any)?.andAny,
      },

      bypassAllDefaultScopes:
        (updateAssociationOptions as any)?.bypassAllDefaultScopes ?? DEFAULT_BYPASS_ALL_DEFAULT_SCOPES,
      defaultScopesToBypass:
        (updateAssociationOptions as any)?.defaultScopesToBypass ?? DEFAULT_DEFAULT_SCOPES_TO_BYPASS,
    }).update(attributes as any, {
      skipHooks: (updateAssociationOptions as any)?.skipHooks ?? DEFAULT_SKIP_HOOKS,
    })
  }

  ///////////////////
  // end: updateAssociation
  ///////////////////

  /**
   * Sends data through for use as passthrough data
   * for the associations that require it.
   *
   * ```ts
   * class Post {
   *   @deco.HasMany('LocalizedText')
   *   public localizedTexts: LocalizedText[]
   *
   *   @deco.HasOne('LocalizedText', {
   *     where: { locale: DreamConst.passthrough },
   *   })
   *   public currentLocalizedText: LocalizedText
   * }
   *
   * await User.passthrough({ locale: 'es-ES' })
   *   .preload('posts', 'currentLocalizedText')
   *   .first()
   * ```
   *
   * @param passthroughWhereStatement - where statement used for associations that require passthrough data
   * @returns A cloned Query with the passthrough data
   */
  public passthrough<I extends Dream, PassthroughColumns extends PassthroughColumnNames<I>>(
    this: I,
    passthroughWhereStatement: PassthroughOnClause<PassthroughColumns>
  ): LoadBuilder<I> {
    return new LoadBuilder<I>(this).passthrough(passthroughWhereStatement)
  }

  /**
   * Loads the requested associations upon execution.
   *
   * **IMPORTANT:** `load().execute()` returns a **new clone** of the model with the
   * associations loaded. It does NOT modify the original instance. You must use the
   * returned value:
   *
   * ```ts
   * // CORRECT — use the returned clone:
   * const loaded = await user.load('posts').execute()
   * loaded.posts // works
   *
   * // WRONG — original is not modified:
   * await user.load('posts').execute()
   * user.posts // association not loaded!
   * ```
   *
   * NOTE: {@link Dream.preload} is often a preferrable way of achieving the
   * same goal. Alternatively, `await model.association('posts')` loads only
   * if the association is not already loaded.
   *
   * ```ts
   * const loadedUser = await user
   *  .load('posts', { and: { body: ops.ilike('%hello world%') } }, 'comments', 'replies')
   *  .load('images')
   *  .execute()
   *
   * loadedUser.posts[0].comments[0].replies[0]
   * // Reply{}
   *
   * loadedUser.images[0]
   * // Image{}
   * ```
   *
   * @param args - A chain of association names and and/andNot/andAny clauses
   * @returns A chainable LoadBuilder instance. Call `.execute()` to get the cloned model with associations loaded.
   */
  public load<
    I extends Dream,
    DB extends I['DB'],
    TableName extends I['table'],
    Schema extends I['schema'],
    const Arr extends readonly unknown[],
  >(this: I, ...args: [...Arr, VariadicLoadArgs<I, DB, Schema, TableName, Arr>]): LoadBuilder<I> {
    return new LoadBuilder<I>(this).load(...(args as any))
  }

  ///////////////////
  // association
  ///////////////////
  /**
   * If the association is already loaded on the instance, it returns the loaded value
   * immediately without making a database query. If the association is not loaded,
   * it performs a database query to fetch the association.
   *
   * If a query is performed, the association is set on the model so that future calls to
   * access this association can access the already loaded value.
   *
   * For HasMany associations, returns an array (empty if no records). For BelongsTo/HasOne
   * associations, returns the associated model or null if not found.
   *
   * @remarks
   * **Warning:** Using `association` in loops or when processing multiple records can lead to the
   * [N+1 query problem](https://guides.rubyonrails.org/active_record_querying.html#eager-loading-associations).
   * Each call to `association` on an unloaded association will trigger a separate database query.
   * To avoid this, use {@link Dream.load | `load`} or {@link Dream.preload | `preload`} to eager load
   * associations before accessing them.
   *
   * ```ts
   * // Basic association loading
   * const user = await post.association('user')
   * const comments = await post.association('comments')
   *
   * // With required clause (for associations with DreamConst.required `and` clauses)
   * const pets = await user.association('petsWithRequiredName', {
   *   required: { name: 'Woodstock' }
   * })
   *
   * // With passthrough clause (for associations with DreamConst.passthrough `and` clauses)
   * const pets = await user.association('petsWithPassthroughName', {
   *   passthrough: { name: 'Woodstock' }
   * })
   *
   * // With both required and passthrough clauses (for associations with DreamConst.required and DreamConst.passthrough `and` clauses)
   * const text = await composition.association('passthroughAndRequiredCurrentLocalizedText', {
   *   passthrough: { name: 'My Composition' },
   *   required: { locale: 'de-DE' }
   * })
   *
   * // With a specific database connection
   * const comments = await post.association('comments', { connection: 'replica' })
   * ```
   *
   * @param associationName - The name of the BelongsTo, HasOne, or HasMany association
   * @param options - Optional configuration for required and passthrough clauses and the database connection
   * @param options.required - for associations with DreamConst.required `and` clauses
   * @param options.passthrough - for associations with DreamConst.passthrough `and` clauses
   * @param options.connection - the database connection to use when loading the association ('primary' or 'replica')
   * @returns The associated model instance(s) or null/empty array if not found
   */
  public async association<
    I extends Dream,
    MaybeAssociationName extends
      | DreamBelongsToAssociationNames<I>
      | DreamHasOneAssociationNames<I>
      | DreamHasManyAssociationNames<I>,
    AssociationName extends MaybeAssociationName extends
      | DreamAssociationNamesWithPassthroughOnClauses<I>
      | DreamAssociationNamesWithRequiredOnClauses<I>
      ? MaybeAssociationName
      : never,
    //
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
    //

    DB extends I['DB'],
    TableName extends I['table'],
    Schema extends I['schema'],
    PassthroughOnStatement extends Required<
      OnStatementForSpecificColumns<
        I,
        DB,
        Schema,
        AssociationTableName,
        PassthroughOnClauseKeys<Schema, TableName, AssociationName> & string[]
      >
    >,
    RequiredOnStatement extends Required<
      OnStatementForSpecificColumns<
        I,
        DB,
        Schema,
        AssociationTableName,
        RequiredOnClauseKeys<Schema, TableName, AssociationName> & string[]
      >
    >,
    Opts extends AssociationName extends DreamAssociationNamesWithPassthroughOnClauses<I> &
      DreamAssociationNamesWithRequiredOnClauses<I>
      ? {
          passthrough: PassthroughOnStatement
          required: RequiredOnStatement
          connection?: DbConnectionType
        }
      : AssociationName extends DreamAssociationNamesWithPassthroughOnClauses<I>
        ? {
            passthrough: PassthroughOnStatement
            connection?: DbConnectionType
          }
        : AssociationName extends DreamAssociationNamesWithRequiredOnClauses<I>
          ? {
              required: RequiredOnStatement
              connection?: DbConnectionType
            }
          : never,
    ReturnType extends AssociationName extends DreamHasManyAssociationNames<I>
      ? AssociationNameToDream<I, AssociationName>[]
      : AssociationNameToDream<I, AssociationName> | null,
  >(this: I, associationName: AssociationName, options: Opts): Promise<ReturnType>

  public async association<
    I extends Dream,
    MaybeAssociationName extends
      | DreamBelongsToAssociationNames<I>
      | DreamHasOneAssociationNames<I>
      | DreamHasManyAssociationNames<I>,
    AssociationName extends MaybeAssociationName extends
      | DreamAssociationNamesWithPassthroughOnClauses<I>
      | DreamAssociationNamesWithRequiredOnClauses<I>
      ? never
      : MaybeAssociationName,
    ReturnType extends AssociationName extends DreamHasManyAssociationNames<I>
      ? AssociationNameToDream<I, AssociationName>[]
      : AssociationNameToDream<I, AssociationName> | null,
  >(
    this: I,
    associationName: AssociationName,
    options?: { connection?: DbConnectionType }
  ): Promise<ReturnType>

  public async association<
    I extends Dream,
    AssociationName extends
      | DreamBelongsToAssociationNames<I>
      | DreamHasOneAssociationNames<I>
      | DreamHasManyAssociationNames<I>,
    ReturnType extends AssociationName extends DreamHasManyAssociationNames<I>
      ? AssociationNameToDream<I, AssociationName>[]
      : AssociationNameToDream<I, AssociationName> | null,
  >(
    this: I,
    associationName: AssociationName,
    options?: {
      passthrough?: Record<string, string>
      required?: Record<string, string>
      connection?: DbConnectionType
    }
  ): Promise<ReturnType> {
    return await loadedOrLoadAssociation(this, this, associationName, options)
  }
  ///////////////////
  // end:association
  ///////////////////

  ///////////////////
  // associationOrFail
  ///////////////////
  /**
   * If the association is already loaded on the instance, it returns the loaded value
   * immediately without making a database query. If the association is not loaded,
   * it performs a database query to fetch the association.
   *
   * Unlike `association`, this method throws an exception if no associated
   * record is found for BelongsTo/HasOne associations, guaranteeing a non-null result.
   * For HasMany associations, returns an empty array instead of throwing when no records exist.
   *
   * If a query is performed, the association is set on the model so that future calls to
   * access this association can access the already loaded value.
   *
   * For HasMany associations, returns an array (empty if no records). For BelongsTo/HasOne
   * associations, returns the associated model or throws RecordNotFound if not found.
   *
   * @remarks
   * **Warning:** Using `associationOrFail` in loops or when processing multiple records can lead to the
   * [N+1 query problem](https://guides.rubyonrails.org/active_record_querying.html#eager-loading-associations).
   * Each call to `associationOrFail` on an unloaded association will trigger a separate database query.
   * To avoid this, use {@link Dream.load | `load`} or {@link Dream.preload | `preload`} to eager load
   * associations before accessing them.
   *
   * ```ts
   * // Basic association loading - throws RecordNotFound if user doesn't exist
   * const user = await post.associationOrFail('user')
   *
   * // HasMany - returns empty array if no comments, never throws
   * const comments = await post.associationOrFail('comments')
   *
   * // With required clause (for associations with DreamConst.required `and` clauses)
   * const pets = await user.associationOrFail('petsWithRequiredName', {
   *   required: { name: 'Woodstock' }
   * })
   *
   * // With passthrough clause (for associations with DreamConst.passthrough `and` clauses)
   * const pets = await user.associationOrFail('petsWithPassthroughName', {
   *   passthrough: { name: 'Woodstock' }
   * })
   *
   * // With both required and passthrough clauses (for associations with DreamConst.required and DreamConst.passthrough `and` clauses)
   * const text = await composition.associationOrFail('passthroughAndRequiredCurrentLocalizedText', {
   *   passthrough: { name: 'My Composition' },
   *   required: { locale: 'de-DE' }
   * })
   *
   * // With a specific database connection
   * const comments = await post.associationOrFail('comments', { connection: 'replica' })
   * ```
   *
   * @param associationName - The name of the BelongsTo, HasOne, or HasMany association
   * @param options - Optional configuration for required and passthrough clauses and the database connection
   * @param options.required - for associations with DreamConst.required `and` clauses
   * @param options.passthrough - for associations with DreamConst.passthrough `and` clauses
   * @param options.connection - the database connection to use when loading the association ('primary' or 'replica')
   * @returns The associated model instance(s) (never null for BelongsTo/HasOne)
   * @throws RecordNotFound if no associated record exists (BelongsTo/HasOne only)
   */
  public async associationOrFail<
    I extends Dream,
    MaybeAssociationName extends
      | DreamBelongsToAssociationNames<I>
      | DreamHasOneAssociationNames<I>
      | DreamHasManyAssociationNames<I>,
    AssociationName extends MaybeAssociationName extends
      | DreamAssociationNamesWithPassthroughOnClauses<I>
      | DreamAssociationNamesWithRequiredOnClauses<I>
      ? MaybeAssociationName
      : never,
    //
    AssociationDream extends AssociationNameToDream<I, AssociationName>,
    AssociationTableName extends AssociationDream['table'],
    //

    DB extends I['DB'],
    TableName extends I['table'],
    Schema extends I['schema'],
    PassthroughOnStatement extends Required<
      OnStatementForSpecificColumns<
        I,
        DB,
        Schema,
        AssociationTableName,
        PassthroughOnClauseKeys<Schema, TableName, AssociationName> & string[]
      >
    >,
    RequiredOnStatement extends Required<
      OnStatementForSpecificColumns<
        I,
        DB,
        Schema,
        AssociationTableName,
        RequiredOnClauseKeys<Schema, TableName, AssociationName> & string[]
      >
    >,
    Opts extends AssociationName extends DreamAssociationNamesWithPassthroughOnClauses<I> &
      DreamAssociationNamesWithRequiredOnClauses<I>
      ? {
          passthrough: PassthroughOnStatement
          required: RequiredOnStatement
          connection?: DbConnectionType
        }
      : AssociationName extends DreamAssociationNamesWithPassthroughOnClauses<I>
        ? {
            passthrough: PassthroughOnStatement
            connection?: DbConnectionType
          }
        : AssociationName extends DreamAssociationNamesWithRequiredOnClauses<I>
          ? {
              required: RequiredOnStatement
              connection?: DbConnectionType
            }
          : never,
    ReturnType extends AssociationName extends DreamHasManyAssociationNames<I>
      ? AssociationNameToDream<I, AssociationName>[]
      : AssociationNameToDream<I, AssociationName>,
  >(this: I, associationName: AssociationName, options: Opts): Promise<ReturnType>

  public async associationOrFail<
    I extends Dream,
    MaybeAssociationName extends
      | DreamBelongsToAssociationNames<I>
      | DreamHasOneAssociationNames<I>
      | DreamHasManyAssociationNames<I>,
    AssociationName extends MaybeAssociationName extends
      | DreamAssociationNamesWithPassthroughOnClauses<I>
      | DreamAssociationNamesWithRequiredOnClauses<I>
      ? never
      : MaybeAssociationName,
    ReturnType extends AssociationName extends DreamHasManyAssociationNames<I>
      ? AssociationNameToDream<I, AssociationName>[]
      : AssociationNameToDream<I, AssociationName>,
  >(
    this: I,
    associationName: AssociationName,
    options?: { connection?: DbConnectionType }
  ): Promise<ReturnType>

  public async associationOrFail<
    I extends Dream,
    AssociationName extends
      | DreamBelongsToAssociationNames<I>
      | DreamHasOneAssociationNames<I>
      | DreamHasManyAssociationNames<I>,
    ReturnType extends AssociationName extends DreamHasManyAssociationNames<I>
      ? AssociationNameToDream<I, AssociationName>[]
      : AssociationNameToDream<I, AssociationName>,
  >(
    this: I,
    associationName: AssociationName,
    options?: {
      passthrough?: Record<string, string>
      required?: Record<string, string>
      connection?: DbConnectionType
    }
  ): Promise<ReturnType> {
    const response = await this.association(associationName as any, options as any)

    if (this[associationName] === null) throw new RecordNotFound(this['sanitizedConstructorName'])

    return response as ReturnType
  }
  ///////////////////
  // end:associationOrFail
  ///////////////////

  /**
   * Recursively loads all Dream associations referenced by `rendersOne` and `rendersMany`
   * in a DreamSerializer. This traverses the entire content tree of serializers to automatically
   * load all necessary associations, eliminating N+1 query problems and removing the need to
   * manually remember which associations to preload for serialization.
   *
   * This method decouples data loading code from data rendering code by having the serializer
   * (rendering code) inform the query (loading code) about which associations are needed.
   * As serializers evolve over time - adding new `rendersOne` and `rendersMany` calls or
   * modifying existing ones - the loading code automatically adapts without requiring
   * corresponding modifications to preload statements.
   *
   * This method analyzes the serializer (specified by `serializerKey` or 'default') and
   * automatically preloads all associations that will be needed during serialization.
   *
   * ```ts
   * // Instead of manually specifying all associations:
   * await User.preload('posts', 'comments', 'replies').all()
   *
   * // Automatically preload everything needed for serialization:
   * await user.loadFor('summary').execute()
   *
   * // Add where conditions to specific associations during preloading:
   * await user.loadFor('detailed', (associationName, dreamClass) => {
   *   if (dreamClass.typeof(Post) && associationName === 'comments') {
   *     return { and: { published: true } }
   *   }
   * })
   *    .execute()
   *
   * // Skip preloading specific associations to handle them manually:
   * await user
   *   .loadFor('summary', (associationName, dreamClass) => {
   *     if (dreamClass.typeof(User) && associationName === 'posts') {
   *       return 'omit' // Handle posts preloading separately with custom logic
   *     }
   *   })
   *     .load('posts', { and: { featured: true } }) // Custom preloading
   *     .execute()
   * ```
   *
   * @param serializerKey - The serializer key to use for determining which associations to preload.
   * @param modifierFn - Optional callback function to modify or omit specific associations during preloading. Called for each association with the Dream class and association name. Return an object with `and`, `andAny`, or `andNot` properties to add where conditions, return 'omit' to skip preloading that association (useful when you want to handle it manually), or return undefined to use default preloading
   * @returns A Query with all serialization associations preloaded
   */
  public loadFor<I extends Dream, SerializerKey extends DreamSerializerKey<I>>(
    this: I,
    serializerKey: SerializerKey,
    modifierFn?: LoadForModifierFn
  ) {
    return new LoadBuilder<I>(this)['loadFor'](serializerKey, modifierFn)
  }

  /**
   * Load each specified association using a single SQL query.
   * See {@link Dream.load} for loading in separate queries.
   *
   * **IMPORTANT:** Like `load()`, `leftJoinLoad().execute()` returns a **new clone** of the
   * model with associations loaded. It does NOT modify the original instance.
   *
   * Note: since leftJoinLoad loads via single query, it has
   * some downsides that may be avoided using {@link Dream.load}:
   * 1. `limit` and `offset` will be automatically removed
   * 2. `through` associations will bring additional namespaces into the query that can conflict with through associations from other associations, creating an invalid query
   * 3. each nested association will result in an additional record which duplicates data from the outer record. E.g., given `.leftJoinLoad('a', 'b', 'c')`, if each `a` has 10 `b` and each `b` has 10 `c`, then for one `a`, 100 records will be returned, each of which has all of the columns of `a`. `.load('a', 'b', 'c')` would perform three separate SQL queries, but the data for a single `a` would only be returned once.
   * 4. the individual query becomes more complex the more associations are included
   * 5. associations loading associations loading associations could result in exponential amounts of data; in those cases, `.load(...).findEach(...)` avoids instantiating massive amounts of data at once
   *
   * ```ts
   * const loadedUser = await user
   *  .leftJoinLoad('posts', { and: { body: ops.ilike('%hello world%') } }, 'comments', 'replies')
   *  .leftJoinLoad('images')
   *  .execute()
   *
   * loadedUser.posts[0].comments[0].replies[0]
   * // Reply{}
   *
   * loadedUser.images[0]
   * // Image{}
   * ```
   *
   * @param args - A chain of association names and and/andNot/andAny clauses
   * @returns A chainable LeftJoinLoadBuilder instance. Call `.execute()` to get the cloned model with associations loaded.
   */
  public leftJoinLoad<
    I extends Dream,
    DB extends I['DB'],
    TableName extends I['table'],
    Schema extends I['schema'],
    const Arr extends readonly unknown[],
  >(
    this: I,
    ...args: [...Arr, VariadicLeftJoinLoadArgs<I, DB, Schema, TableName, Arr>]
  ): LeftJoinLoadBuilder<I> {
    return new LeftJoinLoadBuilder<I>(this).leftJoinLoad(...(args as any))
  }

  /**
   * Returns true if the association specified has
   * been loaded on this instance
   *
   * Since accessing associations that haven't been
   * loaded/preloaded will raise an exception, `loaded`
   * is useful for conditionally loading from the database
   * in contexts where an association may not yet be loaded.
   *
   * ```ts
   * user.loaded('posts')
   * // false
   *
   * user = await user.load('posts').execute()
   * user.loaded('posts')
   * // true
   * ```
   *
   * @param associationName - the association name you wish to check the loading of
   * @returns A boolean
   */
  public loaded<
    I extends Dream,
    TableName extends I['table'],
    Schema extends I['schema'],
    //
    AssociationName extends DreamModelAssociationNames<Schema, TableName>,
  >(this: I, associationName: AssociationName) {
    const association = this['getAssociationMetadata'](associationName as any)
    if (association === undefined) return false

    return (this as any)[associationToGetterSetterProp(association)] !== undefined
  }

  /**
   * Reloads an instance, refreshing all it's attribute values
   * to those in the database.
   *
   * NOTE: this does not refresh associations
   *
   * ```ts
   * await user.reload()
   * ```
   *
   * @returns void
   */
  public async reload<I extends Dream>(this: I) {
    await reload(this)
  }

  /**
   * Takes the attributes passed in and sets their values,
   * leveraging any custom setters defined for these attributes.
   *
   * NOTE:
   * To bypass custom-defined setters, use `#setAttributes` instead.
   *
   * ```ts
   *  const user = new User()
   *  user.assignAttributes({ email: 'my@email', password: 'my password' })
   * ```
   */
  public assignAttributes<I extends Dream>(this: I, attributes: UpdateableProperties<I>) {
    return this._setAttributes(attributes, { bypassUserDefinedSetters: false })
  }

  /**
   * Takes the attributes passed in and sets their values internally,
   * bypassing any custom setters defined for these attributes.
   *
   * An encrypted property (e.g. `secret`) is still encrypted. Its
   * `@Encrypted` backing column (e.g. `encryptedSecret`) accepts only
   * ciphertext that decrypts with this app's column encryption keys, or
   * `null`; anything else throws (see {@link Dream.setAttribute | setAttribute}).
   * Attributes are set in order, so those before the rejected one have
   * already been set when it throws.
   *
   * NOTE:
   * To leverage custom-defined setters, use `#assignAttributes` instead.
   *
   * ```ts
   *  const user = new User()
   *  user.setAttributes({ email: 'my@email', password: 'my password' })
   * ```
   */
  public setAttributes<I extends Dream>(this: I, attributes: UpdateableProperties<I>) {
    return this._setAttributes(attributes, { bypassUserDefinedSetters: true })
  }

  private _setAttributes<I extends Dream>(
    this: I,
    attributes: UpdateableProperties<I>,
    additionalOpts: SetAttributesOptions = {}
  ) {
    const dreamClass = this.constructor as typeof Dream
    const marshalledOpts = dreamClass.extractAttributesFromUpdateableProperties(
      attributes as any,
      this,
      additionalOpts
    )
    return marshalledOpts
  }

  /**
   * Saves the state of the current instance to the
   * database. For new instances (that have not been
   * persisted), `save` and `create` model hooks will be called.
   * For instances that have already been persisted,
   * the `save` and `update` model hooks will be called.
   *
   * Upon saving a new instance, the primary key, timestamp
   * fields (if defined), and `type` (if STI) will be set on
   * the model.
   *
   * Upon updating an instance, the update timestamp (if defined)
   * will be updated on the model.
   *
   * A column whose value is `undefined` is skipped, not written: a new
   * record gets the column's database default, and a persisted record
   * keeps the value stored for it. Set a column to `null` to clear it.
   *
   * ```ts
   * const user = User.new({ email: 'how@yadoin' })
   * user.name = 'fred'
   * await user.save()
   *
   * user.email // 'how@yadoin'
   * user.name // 'fred'
   * user.id // 1
   * user.createdAt // A DateTime object
   * user.updatedAt // A DateTime object
   *
   * // If User were STI:
   * user.type // 'User'
   * ```
   *
   * @param __namedParameters - optional parameters
   * @param __namedParameters.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @returns void
   */
  public async save<I extends Dream>(this: I, { skipHooks }: { skipHooks?: boolean } = {}): Promise<void> {
    await saveDream(this, null, skipHooks ? { skipHooks } : undefined)
  }

  /**
   * Applies transaction to a new Query instance
   *
   * ```ts
   * await ApplicationModel.transaction(async txn => {
   *   const user = await User.txn(txn).create({ email: 'how@yadoin' })
   *   await Pet.txn(txn).create({ user })
   * })
   * ```
   *
   * @param txn - A DreamTransaction instance (collected by calling `ApplicationModel.transaction`)
   * @returns A Query scoped to this model with the transaction applied
   */
  public txn<I extends Dream>(
    this: I,
    txn: DreamTransaction<Dream> | null
  ): DreamInstanceTransactionBuilder<I> {
    return new DreamInstanceTransactionBuilder<I>(this, txn)
  }

  /**
   * Applies all attribute changes passed to the Dream
   * instance, leveraging any custom-defined setters,
   * and then saves the Dream instance. Can be called
   * on an unpersisted Dream instance.
   *
   * See {@link Dream.save | save} for details on
   * the side effects of saving.
   *
   * A column whose value is still `undefined` after setters run is
   * skipped, not written (see {@link Dream.save | save}), with two
   * `@Encrypted` exceptions: `undefined` for an encrypted property (e.g.
   * `secret`) is encrypted to `null`, so it clears the column, and
   * `undefined` for its backing column (e.g. `encryptedSecret`) throws.
   *
   * NOTE:
   * To bypass custom-defined setters, use {@link Dream.updateAttributes | updateAttributes} instead.
   *
   * ```ts
   *  const user = await User.create({ email: 'saly@gmail.com' })
   *  await user.update({ email: 'sally@gmail.com' })
   * ```
   *
   * @param attributes - the attributes to set on the model
   * @param __namedParameters - optional parameters
   * @param __namedParameters.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @returns void
   */
  public async update<I extends Dream>(
    this: I,
    attributes: UpdateableProperties<I>,
    { skipHooks }: InstanceUpdateOptions = {}
  ): Promise<void> {
    // use #assignAttributes to leverage any custom-defined setters
    this.assignAttributes(attributes)
    await this.save(skipHooks ? { skipHooks } : undefined)
  }

  /**
   * Applies all attribute changes passed to the dream,
   * bypassing any custom-defined setters,
   * and then saves the dream instance. Does not bypass
   * model hooks.
   *
   * See {@link Dream.save | save} for details on
   * the side effects of saving.
   *
   * An encrypted property (e.g. `secret`) is still encrypted. Its
   * `@Encrypted` backing column (e.g. `encryptedSecret`) accepts only
   * ciphertext that decrypts with this app's column encryption keys, or
   * `null`; anything else throws before anything is saved (see
   * {@link Dream.setAttribute | setAttribute}).
   *
   * A column whose value is still `undefined` after setters run is
   * skipped, not written (see {@link Dream.save | save}), with two
   * `@Encrypted` exceptions: `undefined` for an encrypted property (e.g.
   * `secret`) is encrypted to `null`, so it clears the column, and
   * `undefined` for its backing column (e.g. `encryptedSecret`) throws.
   *
   * NOTE:
   * To update the values without bypassing any custom-defined
   * setters, use {@link Dream.update | update} instead.
   *
   * ```ts
   * const user = await User.create({ email: 'saly@gmail.com' })
   * await user.updateAttributes({ email: 'sally@gmail.com' })
   * ```
   *
   * @param attributes - The attributes to update on this instance
   * @param __namedParameters - optional parameters
   * @param __namedParameters.skipHooks - if true, will skip applying model hooks. Defaults to false
   * @returns - void
   */
  public async updateAttributes<I extends Dream>(
    this: I,
    attributes: UpdateableProperties<I>,
    { skipHooks }: InstanceUpdateOptions = {}
  ): Promise<void> {
    // use #setAttributes to bypass any custom-defined setters
    this.setAttributes(attributes)
    await this.save(skipHooks ? { skipHooks } : undefined)
  }

  /**
   * Flags a dream model so that it does not
   * actually destroy when in a destroy phase.
   * This is usually used for a soft-delete
   * pattern
   *
   * The veto is fail-closed, and the record is left
   * entirely untouched: on a soft-delete model the soft
   * delete is skipped as well, no `afterDestroy` or
   * `afterDestroyCommit` hooks run, since the record is
   * still present, and the destroy returns before the
   * `dependent: 'destroy'` cascade, so this record's
   * dependent associations survive too.
   *
   * A veto only stops the subtree rooted at the record
   * that called it. When a record is reached by another
   * record's cascade, vetoing spares it and its own
   * dependents; the destroy that reached it carries on.
   *
   * ```ts
   * class User extends ApplicationModel {
   *   @deco.BeforeDestroy()
   *   public softDelete() {
   *     await this.update({ deletedAt: DateTime.now() })
   *     this.preventDeletion()
   *   }
   * }
   * ```
   *
   * @returns void
   */
  public preventDeletion() {
    this._preventDeletion = true
  }

  /**
   * Flags a dream model so that it allows
   * deletion once again.
   *
   * Undoes {@link Dream.preventDeletion}
   *
   * ```ts
   * class User extends ApplicationModel {
   *   @deco.BeforeDestroy()
   *   public async softDelete() {
   *     await this.update({ deletedAt: DateTime.now() })
   *     this.preventDeletion()
   *   }
   *
   *   @deco.BeforeDestroy()
   *   public async undoSoftDelete() {
   *     await this.update({ deletedAt: null })
   *     this.unpreventDeletion()
   *   }
   * }
   * ```
   *
   * @returns void
   */
  public unpreventDeletion() {
    this._preventDeletion = false
    return this
  }
  private _preventDeletion: boolean = false
}

interface SetAttributesOptions {
  bypassUserDefinedSetters?: boolean
  /**
   * The attributes are a row read from the database, whose @Encrypted backing
   * columns already hold the ciphertext Dream stored
   */
  fromDatabase?: boolean
}
