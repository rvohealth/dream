import {
  ComparisonOperatorExpression as KyselyComparisonOperatorExpression,
  RawBuilder,
  Selectable,
  SelectQueryBuilder,
} from 'kysely'
import Dream from '../../Dream.js'
import { DreamConst } from '../../dream/constants.js'
import { Range } from '../../helpers/range.js'
import CurriedOpsStatement from '../../ops/curried-ops-statement.js'
import OpsStatement, { ExtraSimilarityArgs } from '../../ops/ops-statement.js'
import { ClockTime, ClockTimeTz } from '../../package-exports/index.js'
import CalendarDate from '../../utils/datetime/CalendarDate.js'
import { DateTime } from '../../utils/datetime/DateTime.js'
import { AssociationTableNames } from '../db.js'
import {
  DefaultScopeName,
  DefaultScopeNameForTable,
  DreamBelongsToAssociationMetadata,
  DreamColumnNames,
  GlobalModelNameTableMap,
  ModelColumnType,
  OrderDir,
  TableColumnEnumTypeArray,
  TableColumnIsArray,
  TableColumnNames,
  TableColumnType,
  TableNameForGlobalModelName,
  TrigramOperator,
} from '../dream.js'
import { Inc, IsNever, MergeUnionOfRecordTypes, ReadonlyTail, UnionToIntersection } from '../utils.js'
import { JoinedAssociation } from '../variadic.js'
import { BelongsToStatement } from './belongsTo.js'
import { HasManyStatement } from './hasMany.js'
import { HasOneStatement } from './hasOne.js'

export type MAX_JOINED_TABLES_DEPTH = 25

export type AssociationMetadataMap = Record<string, AssociationStatement>

export type AssociatedBelongsToModelType<
  I extends Dream,
  AssociationName extends keyof DreamBelongsToAssociationMetadata<I>,
  PossibleArrayAssociationType extends I[AssociationName & keyof I] = I[AssociationName & keyof I],
  AssociationType extends PossibleArrayAssociationType extends (infer ElementType)[]
    ? ElementType
    : PossibleArrayAssociationType = PossibleArrayAssociationType extends (infer ElementType)[]
    ? ElementType
    : PossibleArrayAssociationType,
> = AssociationType

// For sending a BelongsTo model into a statement such as `await Post.create({ user })`

export type AssociatedModelParam<
  I extends Dream,
  AssociationExists = IsNever<keyof DreamBelongsToAssociationMetadata<I>> extends true ? false : true,
  AssociationName = AssociationExists extends false
    ? never
    : keyof DreamBelongsToAssociationMetadata<I> & string,
  RetObj = AssociationExists extends false
    ? never
    : AssociationName extends never
      ? never
      : {
          [K in AssociationName &
            keyof DreamBelongsToAssociationMetadata<I> &
            string]: AssociatedBelongsToModelType<I, K> | null
        },
> = Partial<UnionToIntersection<RetObj>>

type TypesAllowedForBigintAgainstTheDb = string | bigint | number

export type PassthroughOnClause<PassthroughColumns extends string[]> = Partial<
  Record<PassthroughColumns[number], any>
>
type DreamSelectable<
  DB,
  Schema,
  TableName extends AssociationTableNames<DB, Schema> & keyof DB,
  AllowSimilarityOps extends boolean = true,
> = Partial<{
  [ColumnName in keyof DB[TableName]]: NonKyselySupportedSupplementalWhereClauseValues<
    DB,
    Schema,
    TableName,
    ColumnName,
    AllowSimilarityOps
  >
}>
type NonKyselySupportedSupplementalWhereClauseValues<
  DB,
  Schema,
  TableName,
  Column,
  // Whether a string column accepts the trigram similarity operators
  // (`ops.similarity`, `ops.wordSimilarity`, `ops.strictWordSimilarity`). They
  // are applied by a ranked trigram subquery that the driver builds only from a
  // Query's own where and join conditions. One in an association declaration's
  // `and`, `andNot` or `andAny` never reached that subquery and was silently
  // dropped, so those clauses pass `false`, which makes it a compile error
  // there. Apply a similarity condition at the call site instead, e.g.
  // `user.associationQuery('posts', { and: { body: ops.similarity('hello') } })`.
  //
  // The operators are left out here, as each column's values are built, rather
  // than filtered out of the finished where statement by a mapped type over
  // it. A decorator's options are checked while the associated table is still
  // being inferred, and a mapped type over a where statement made the compiler
  // build that statement for every table in the schema, for each model that
  // declares an `and` clause.
  AllowSimilarityOps extends boolean = true,
  ModelPropertyType = ModelColumnType<Schema, TableName, Column>,
  ColumnType = TableColumnType<Schema, TableName, Column>,
  EnumTypeArray extends string[] | null = TableColumnEnumTypeArray<Schema, TableName, Column>,
  IsArrayColumn = TableColumnIsArray<Schema, TableName, Column>,
  //
  PermanentOpsValTypes = null | readonly [],
  // The element type of an array column, e.g. `string` for `text[]` and
  // `BalloonColorsEnum` for `balloon_colors_enum[]`.
  ArrayElementType = ModelPropertyType extends readonly (infer ElementType)[] ? ElementType : never,
  // The whole-array value accepted by equality operators against an array
  // column, e.g. `ops.equal(['a', 'b'])` against a `text[]` column. Readonly,
  // because `ops.equal`'s `const` type parameter infers array literals as
  // readonly tuples.
  ArrayOpsValType = readonly ArrayElementType[] | PermanentOpsValTypes | RawBuilder<unknown>,
  //
  // NOTE: the array-ness branch MUST come before the enum branches: the schema
  // sets `enumArrayType` for scalar enum columns AND for enum array columns, so
  // an enum array column would otherwise take the scalar enum path.
  OpsValType = IsArrayColumn extends true
    ? ArrayElementType | PermanentOpsValTypes
    : EnumTypeArray extends null
      ? ColumnType extends 'bigint'
        ? TypesAllowedForBigintAgainstTheDb | PermanentOpsValTypes
        : ModelPropertyType extends DateTime | CalendarDate
          ? DateTime | CalendarDate | null
          : ModelPropertyType extends ClockTime
            ? ClockTime | null
            : ModelPropertyType extends ClockTimeTz
              ? ClockTimeTz | null
              : ModelPropertyType extends number | string
                ? ModelPropertyType | PermanentOpsValTypes
                : never
      : EnumTypeArray extends string[]
        ? EnumTypeArray[number] | PermanentOpsValTypes
        : never,
  //
  ResolvedOpsValType = OpsValType | RawBuilder<unknown>,
  //
  // NOTE: as with `OpsValType` above, the array-ness branch MUST come first.
  //
  // A whole-array value is only accepted under the equality operators, which
  // are the only ones the driver binds as a single array parameter
  // (EQUALITY_OPERATORS_TAKING_A_WHOLE_ARRAY_VALUE in QueryDriver/Kysely.ts).
  // Under any other operator an array value is rendered as a SQL value list,
  // which PostgreSQL rejects, so it stays a compile error rather than becoming
  // a database error.
  PartialTypes = IsArrayColumn extends true
    ?
        | OpsStatement<'=' | '!=' | '<>', ArrayOpsValType, any>
        | OpsStatement<KyselyComparisonOperatorExpression, PermanentOpsValTypes | RawBuilder<unknown>, any>
    : EnumTypeArray extends null
      ? ModelPropertyType extends DateTime
        ?
            | Range<DateTime | CalendarDate>
            | Range<null, DateTime | CalendarDate>
            | (() => Range<DateTime | CalendarDate>)
            | (() => Range<null, DateTime | CalendarDate>)
            | OpsStatement<KyselyComparisonOperatorExpression, ResolvedOpsValType, any>
        : ModelPropertyType extends ClockTime
          ?
              | Range<ClockTime>
              | Range<null, ClockTime>
              | (() => Range<ClockTime>)
              | (() => Range<null, ClockTime>)
              | OpsStatement<KyselyComparisonOperatorExpression, ResolvedOpsValType, any>
          : ModelPropertyType extends ClockTimeTz
            ?
                | Range<ClockTimeTz>
                | Range<null, ClockTimeTz>
                | (() => Range<ClockTimeTz>)
                | (() => Range<null, ClockTimeTz>)
                | OpsStatement<KyselyComparisonOperatorExpression, ResolvedOpsValType, any>
            : ModelPropertyType extends CalendarDate
              ?
                  | Range<DateTime | CalendarDate>
                  | Range<null, DateTime | CalendarDate>
                  | (() => Range<DateTime | CalendarDate>)
                  | (() => Range<null, DateTime | CalendarDate>)
                  | OpsStatement<KyselyComparisonOperatorExpression, ResolvedOpsValType>
              : ColumnType extends 'bigint'
                ?
                    | Range<TypesAllowedForBigintAgainstTheDb>
                    | Range<null, TypesAllowedForBigintAgainstTheDb>
                    | OpsStatement<KyselyComparisonOperatorExpression, ResolvedOpsValType, any>
                : ModelPropertyType extends number
                  ?
                      | Range<ModelPropertyType>
                      | Range<null, ModelPropertyType>
                      | OpsStatement<KyselyComparisonOperatorExpression, ResolvedOpsValType, any>
                  : ModelPropertyType extends string
                    ?
                        | Range<string>
                        | Range<null, string>
                        | OpsStatement<KyselyComparisonOperatorExpression, string, any>
                        | (AllowSimilarityOps extends true
                            ? OpsStatement<TrigramOperator, ResolvedOpsValType, ExtraSimilarityArgs>
                            : never)
                    : never
      : EnumTypeArray extends string[]
        ? EnumTypeArray | OpsStatement<KyselyComparisonOperatorExpression, ResolvedOpsValType, any>
        : never,
  // A json/jsonb column whose values are objects (one declared with
  // `@deco.JSON`, typed by its shape) has no ops of its own above, so it takes
  // the expression forms (`ops.jsonb`, `ops.expression` with a RawBuilder).
  // `IsNever` keeps the check from distributing over `never`, which would
  // yield `never` and leave the column without them; any other column with no
  // ops stays `never`, as before.
> =
  IsNever<PartialTypes> extends true
    ? ColumnType extends 'json' | 'jsonb'
      ?
          | OpsStatement<KyselyComparisonOperatorExpression, ResolvedOpsValType, any>
          | CurriedOpsStatement<any, any, any, ResolvedOpsValType>
          | SelectQueryBuilder<DB, keyof DB, any>
      : never
    :
        | PartialTypes
        | CurriedOpsStatement<any, any, any, ResolvedOpsValType>
        | SelectQueryBuilder<DB, keyof DB, any>

export type WhereStatementForDreamClass<DreamClass extends typeof Dream> = WhereStatement<
  InstanceType<DreamClass>
>

// TODO: deprecate, since this is now the same as WhereStatement? it is not used internally, only exported.
export type WhereStatementForDream<DreamInstance extends Dream> = WhereStatement<DreamInstance>

type AssociationNameToDotReferencedColumns<
  DB,
  TableName extends keyof DB,
  AssociationName,
> = `${AssociationName & string}.${TableColumnNames<DB, TableName>}`

export type ColumnNamesAccountingForJoinedAssociations<
  JoinedAssociations extends Readonly<JoinedAssociation[]>,
  DB,
  RootTableName extends keyof DB,
  RootTableAlias extends string,
> = JoinedAssociations['length'] extends 0
  ? TableColumnNames<DB, RootTableName> // no associations; simply return the un-namespaced columns for the root table
  :
      | TableColumnNames<DB, RootTableName>
      | JoinedAssociationColumnNames<
          JoinedAssociations,
          DB,
          // namespace columns for the root table
          AssociationNameToDotReferencedColumns<DB, RootTableName & keyof DB, RootTableAlias>
        >
type JoinedAssociationColumnNames<
  JoinedAssociations extends Readonly<JoinedAssociation[]>,
  DB,
  AllColumnNames,
  Depth extends number = 0,
  CurrentJoinedAssociation = Readonly<JoinedAssociations[0]>,
  NextTableName = CurrentJoinedAssociation extends Readonly<JoinedAssociation>
    ? CurrentJoinedAssociation['table']
    : never,
  NextAssociationName = CurrentJoinedAssociation extends Readonly<JoinedAssociation>
    ? CurrentJoinedAssociation['alias']
    : never,
> = JoinedAssociations['length'] extends 0
  ? AllColumnNames
  : Depth extends MAX_JOINED_TABLES_DEPTH
    ? AllColumnNames
    : JoinedAssociationColumnNames<
        ReadonlyTail<JoinedAssociations>,
        DB,
        | AllColumnNames
        | AssociationNameToDotReferencedColumns<DB, NextTableName & keyof DB, NextAssociationName>,
        Inc<Depth>
      >

// The plain value form of a where clause targets regular (scalar) columns: a
// value means `=`, a list of values means `IN`, and `null` means `IS NULL`.
// Comparing an array column against an array value goes through `ops`, e.g.
// `Post.where({ tags: ops.equal(['a', 'b']) })`. An array column's plain value
// is therefore limited to `null` and a list whose entries are each a whole
// array or `null` (an `IN` of whole arrays, where `[]` matches nothing). A flat
// list of elements against an array column, e.g.
// `Post.where({ tags: ['a', 'b'] })`, is a compile error, since it is rendered
// as the value list `IN ('a', 'b')`, which PostgreSQL rejects for an array
// column unless every element is itself an array literal such as `'{a}'`.
// Array-ness comes from the schema (`TableColumnIsArray`), not from the
// Kysely column type, which also admits arrays for jsonb columns.
type Whereable<DB, Schema, TableName extends keyof DB, R = DB[TableName]> = {
  [K in keyof Selectable<R>]?: TableColumnIsArray<Schema, TableName, K> extends true
    ? Extract<Selectable<R>[K], null> | Selectable<R>[K][]
    : Selectable<R>[K] | Selectable<R>[K][]
}

// For filtering by BelongsTo model instance(s) in a where/and statement, e.g.
// `await Room.where({ place: [place1, place2] }).all()`. Unlike
// `AssociatedModelParam` (the create/update param type, where an array of
// instances would be meaningless), each association also accepts an array
// of associated model instances.
type WhereableAssociatedModelParam<I extends Dream> = {
  [K in keyof AssociatedModelParam<I>]: AssociatedModelParam<I>[K] | NonNullable<AssociatedModelParam<I>[K]>[]
}

export type WhereStatement<I extends Dream> = InternalWhereStatement<I, I['DB'], I['schema'], I['table']>

export type InternalWhereStatement<
  I extends Dream,
  DB,
  Schema,
  TableName extends AssociationTableNames<DB, Schema> & keyof DB,
  // see `AllowSimilarityOps` on `NonKyselySupportedSupplementalWhereClauseValues`
  AllowSimilarityOps extends boolean = true,
> = Partial<
  MergeUnionOfRecordTypes<
    | Whereable<DB, Schema, TableName>
    | DreamSelectable<DB, Schema, TableName, AllowSimilarityOps>
    | WhereableAssociatedModelParam<I>
  >
>

export type OnStatementForAssociation<
  I extends Dream,
  DB,
  Schema,
  TableName extends AssociationTableNames<DB, Schema> & keyof DB,
  RequiredOnClauseKeysForThisAssociation,
  OnStatement extends InternalWhereStatement<I, DB, Schema, TableName> = InternalWhereStatement<
    I,
    DB,
    Schema,
    TableName
  >,
> = RequiredOnClauseKeysForThisAssociation extends null
  ? InternalWhereStatement<I, DB, Schema, TableName>
  : RequiredOnClauseKeysForThisAssociation extends string[]
    ? Required<Pick<OnStatement, RequiredOnClauseKeysForThisAssociation[number] & keyof OnStatement>> &
        Partial<Omit<OnStatement, RequiredOnClauseKeysForThisAssociation[number] & keyof OnStatement>>
    : never

export type OnStatementForSpecificColumns<
  I extends Dream,
  DB,
  Schema,
  TableName extends AssociationTableNames<DB, Schema> & keyof DB,
  Columns extends string[],
  OnStatement extends InternalWhereStatement<I, DB, Schema, TableName> = InternalWhereStatement<
    I,
    DB,
    Schema,
    TableName
  >,
> = Pick<OnStatement, Columns[number] & keyof OnStatement>

// where statement for the `andNot` and `andAny` clauses of an association
// definition: a where statement without the trigram similarity operators (see
// `AllowSimilarityOps` on `NonKyselySupportedSupplementalWhereClauseValues`)
export type WhereStatementForAssociationDefinition<
  I extends Dream,
  DB,
  Schema,
  TableName extends AssociationTableNames<DB, Schema> & keyof DB,
> = InternalWhereStatement<I, DB, Schema, TableName, false>

// on statement on an association definition, also without the trigram
// similarity operators
type OnStatementForAssociationDefinition<
  DB,
  Schema,
  TableName extends AssociationTableNames<DB, Schema> & keyof DB,
> = Partial<
  MergeUnionOfRecordTypes<
    // As in `Whereable`, the plain value form targets regular (scalar) columns.
    // An array column accepts only `null` and `[]` as a plain value here;
    // every other comparison against it goes through `ops`.
    | Partial<{
        [K in keyof Selectable<DB[TableName]>]: TableColumnIsArray<Schema, TableName, K> extends true
          ? Extract<Selectable<DB[TableName]>[K], null> | readonly []
          : Selectable<DB[TableName]>[K]
      }>
    | Partial<{
        [ColumnName in keyof DB[TableName]]:
          | NonKyselySupportedSupplementalWhereClauseValues<DB, Schema, TableName, ColumnName, false>
          | typeof DreamConst.passthrough
          | typeof DreamConst.required
      }>
  >
>

export type SelfOnStatement<
  BaseInstance extends Dream,
  DB,
  Schema,
  TableName extends AssociationTableNames<DB, Schema> & keyof DB,
> = Partial<Record<keyof DB[TableName], DreamColumnNames<BaseInstance>>>

export type WhereStatementForJoinedAssociation<
  I extends Dream,
  JoinedAssociations extends Readonly<JoinedAssociation[]>,
  DB,
  Schema,
  TableName extends AssociationTableNames<DB, Schema> & keyof DB,
> = RecursiveWhereStatementForJoinedAssociation<
  I,
  JoinedAssociations,
  DB,
  Schema,
  InternalWhereStatement<I, DB, Schema, TableName>
>
type RecursiveWhereStatementForJoinedAssociation<
  I extends Dream,
  JoinedAssociations extends Readonly<JoinedAssociation[]>,
  DB,
  Schema,
  OriginalOnStatement,
  Depth extends number = 0,
  CurrentJoinedAssociation = JoinedAssociations[0],
  TableName = CurrentJoinedAssociation extends JoinedAssociation ? CurrentJoinedAssociation['table'] : never,
  AssociationName = CurrentJoinedAssociation extends JoinedAssociation
    ? CurrentJoinedAssociation['alias']
    : never,
  NonNamespacedAssociationOnStatement = TableName extends never
    ? never
    : AssociationName extends never
      ? never
      : InternalWhereStatement<I, DB, Schema, TableName & AssociationTableNames<DB, Schema> & keyof DB>,
  NextOnStatement = NonNamespacedAssociationOnStatement extends never
    ? OriginalOnStatement
    : OriginalOnStatement & {
        [K in keyof NonNamespacedAssociationOnStatement as `${AssociationName & string}.${K & string}`]:
          | NonNamespacedAssociationOnStatement[K & keyof NonNamespacedAssociationOnStatement]
          // `| null` so that we can query for models that don't have a particular association
          | null
      },
> = JoinedAssociations['length'] extends 0
  ? OriginalOnStatement
  : Depth extends MAX_JOINED_TABLES_DEPTH
    ? OriginalOnStatement
    : TableName extends never
      ? OriginalOnStatement
      : RecursiveWhereStatementForJoinedAssociation<
          I,
          ReadonlyTail<JoinedAssociations>,
          DB,
          Schema,
          NextOnStatement,
          Inc<Depth>
        >

export type OrderStatement<DB, Schema, TableName extends AssociationTableNames<DB, Schema> & keyof DB> =
  | TableColumnNames<DB, TableName>
  | Partial<Record<TableColumnNames<DB, TableName>, OrderDir>>

export type LimitStatement = number
export type OffsetStatement = number

export type OrderQueryStatement<ColumnType> = {
  column: ColumnType & string
  direction: OrderDir
}

export interface HasStatement<
  BaseInstance extends Dream,
  DB,
  Schema,
  ForeignTableName extends AssociationTableNames<DB, Schema> & keyof DB,
  HasType extends 'HasOne' | 'HasMany',
> {
  modelCB: () => typeof Dream
  as: string
  dependent?: DependentOptions
  foreignKey: () => keyof DB[ForeignTableName] & string
  foreignKeyTypeField: () => keyof DB[ForeignTableName] & string
  globalAssociationNameOrNames: string[]
  and?: OnStatementForAssociationDefinition<DB, Schema, ForeignTableName>
  andNot?: WhereStatementForAssociationDefinition<BaseInstance, DB, Schema, ForeignTableName>
  andAny?: WhereStatementForAssociationDefinition<BaseInstance, DB, Schema, ForeignTableName>[]
  // ATTENTION
  //
  // Using `order` with HasOne is tempting as an elegant API
  // (e.g. a `currentXyz` variant of a `currentXyzs` HasMany
  // association by ordering on `createdAt`); however, it
  // creates a fundamental problem when querying through the
  // HasMany association: we can't `limit(1)` as part of the
  // query because multiple records may match the HasMany
  // association, each of which may HaveOne of the subsequent
  // association
  polymorphic: boolean
  primaryKey: (associationInstance?: Dream) => DreamColumnNames<BaseInstance>
  primaryKeyOverride?: DreamColumnNames<BaseInstance> | null
  primaryKeyValue: (associationInstance: Dream) => any
  selfAnd?: SelfOnStatement<BaseInstance, DB, Schema, ForeignTableName>
  selfAndNot?: SelfOnStatement<BaseInstance, DB, Schema, ForeignTableName>
  source: string
  through?: string
  type: HasType
  withoutDefaultScopes?: DefaultScopeName<BaseInstance>[]
}

interface HasOptionsBase<
  BaseInstance extends Dream,
  AssociationGlobalName extends keyof GlobalModelNameTableMap<BaseInstance>,
  ThroughAssociationName extends keyof BaseInstance['schema'][BaseInstance['table']]['associations'],
  ForeignTableName extends
    BaseInstance['schema'][BaseInstance['table']]['associations'][ThroughAssociationName]['tables'][number] = BaseInstance['schema'][BaseInstance['table']]['associations'][ThroughAssociationName]['tables'][number],
  AssociationTableName = TableNameForGlobalModelName<
    BaseInstance,
    AssociationGlobalName & keyof GlobalModelNameTableMap<BaseInstance>
  >,
> {
  /**
   * If `'destroy'`, associated records will be cascade-deleted when the base model is destroyed.
   */
  dependent?: DependentOptions

  /**
   * A custom column on the associated model to use as the foreign key for this association,
   * overriding the default convention-based foreign key.
   */
  on?: TableColumnNames<BaseInstance['DB'], AssociationTableName & keyof BaseInstance['DB']>

  /**
   * A where clause applied whenever this association is loaded, scoping the association
   * to only records matching the given conditions.
   *
   * ```ts
   * @deco.HasMany('Collar', { and: { lost: false } })
   * public currentCollars: Collar[]
   * ```
   */
  and?: OnStatementForAssociationDefinition<
    BaseInstance['DB'],
    BaseInstance['schema'],
    AssociationTableName &
      AssociationTableNames<BaseInstance['DB'], BaseInstance['schema']> &
      keyof BaseInstance['DB']
  >

  /**
   * A negated where clause applied whenever this association is loaded, excluding
   * records matching the given conditions.
   *
   * ```ts
   * @deco.HasOne('Collar', { andNot: { lost: true } })
   * public notLostCollar: Collar
   * ```
   */
  andNot?: WhereStatementForAssociationDefinition<
    BaseInstance,
    BaseInstance['DB'],
    BaseInstance['schema'],
    AssociationTableName &
      AssociationTableNames<BaseInstance['DB'], BaseInstance['schema']> &
      keyof BaseInstance['DB']
  >

  /**
   * An array of where clauses combined with OR logic, applied whenever this association
   * is loaded. At least one of the clauses must match.
   *
   * ```ts
   * @deco.HasMany('Balloon', { andAny: [{ color: 'red' }, { color: 'blue' }] })
   * public redOrBlueBalloons: Balloon[]
   * ```
   */
  andAny?: WhereStatementForAssociationDefinition<
    BaseInstance,
    BaseInstance['DB'],
    BaseInstance['schema'],
    AssociationTableName &
      AssociationTableNames<BaseInstance['DB'], BaseInstance['schema']> &
      keyof BaseInstance['DB']
  >[]

  /**
   * Marks this as a polymorphic association, where the foreign key and a type column
   * together identify the associated record across multiple tables.
   */
  polymorphic?: boolean

  /**
   * A custom column on this model to use as the primary key for this association,
   * instead of the default primary key (e.g., `'uuid'` instead of `'id'`).
   */
  primaryKeyOverride?: DreamColumnNames<BaseInstance> | null

  /**
   * Adds a join condition between a column on the associated model and a column on this model,
   * so the association is scoped by matching column values across both models.
   *
   * ```ts
   * @deco.HasMany('Post', { selfAnd: { species: 'targetSpecies' } })
   * public postsMatchingSpecies: Post[]
   * ```
   */
  selfAnd?: SelfOnStatement<
    BaseInstance,
    BaseInstance['DB'],
    BaseInstance['schema'],
    AssociationTableName &
      AssociationTableNames<BaseInstance['DB'], BaseInstance['schema']> &
      keyof BaseInstance['DB']
  >

  /**
   * Adds a negated join condition between a column on the associated model and a column
   * on this model, excluding records where the columns match.
   */
  selfAndNot?: SelfOnStatement<
    BaseInstance,
    BaseInstance['DB'],
    BaseInstance['schema'],
    AssociationTableName &
      AssociationTableNames<BaseInstance['DB'], BaseInstance['schema']> &
      keyof BaseInstance['DB']
  >

  /**
   * Used in conjunction with `through` to specify which association on the intermediate model
   * should be used to reach the target model.
   */
  source?: keyof BaseInstance['schema'][ForeignTableName]['associations']

  /**
   * Loads this association through an intermediate association, similar to a SQL join
   * through a join table.
   *
   * ```ts
   * @deco.HasMany('Rating', { through: 'posts' })
   * public ratings: Rating[]
   * ```
   */
  through?: ThroughAssociationName

  /**
   * A list of default scopes to bypass when loading this association.
   */
  withoutDefaultScopes?: DefaultScopeNameForTable<
    BaseInstance['schema'],
    AssociationTableName & keyof BaseInstance['DB']
  >[]
}

export type PolymorphicOption = 'polymorphic'
export type ForeignKeyOption = 'on'
type ThroughIncompatibleOptions =
  | 'dependent'
  | 'primaryKeyOverride'
  | 'withoutDefaultScopes'
  | ForeignKeyOption
  | PolymorphicOption
type ThroughOnlyOptions = 'through' | 'source'

export type HasOptions<
  BaseInstance extends Dream,
  AssociationGlobalName extends keyof GlobalModelNameTableMap<BaseInstance>,
  ThroughAssociationName extends keyof BaseInstance['schema'][BaseInstance['table']]['associations'],
> = Omit<
  HasOptionsBase<BaseInstance, AssociationGlobalName, ThroughAssociationName>,
  ThroughOnlyOptions | PolymorphicOption
>

export type PolymorphicHasOptions<
  BaseInstance extends Dream,
  AssociationGlobalName extends keyof GlobalModelNameTableMap<BaseInstance>,
  ThroughAssociationName extends keyof BaseInstance['schema'][BaseInstance['table']]['associations'],
> = HasOptionsBase<BaseInstance, AssociationGlobalName, ThroughAssociationName> &
  Required<
    Pick<
      HasOptionsBase<BaseInstance, AssociationGlobalName, ThroughAssociationName>,
      PolymorphicOption | ForeignKeyOption
    >
  >

export type HasThroughOptions<
  BaseInstance extends Dream,
  AssociationGlobalName extends keyof GlobalModelNameTableMap<BaseInstance>,
  ThroughAssociationName extends keyof BaseInstance['schema'][BaseInstance['table']]['associations'],
> = Omit<
  HasOptionsBase<BaseInstance, AssociationGlobalName, ThroughAssociationName>,
  ThroughIncompatibleOptions
>

export interface AssociationStatementsMap {
  belongsTo: readonly BelongsToStatement<any, any, any, any>[] | BelongsToStatement<any, any, any, any>[]
  hasMany: readonly HasManyStatement<any, any, any, any>[] | HasManyStatement<any, any, any, any>[]
  hasOne: readonly HasOneStatement<any, any, any, any>[] | HasOneStatement<any, any, any, any>[]
}

export type DependentOptions = 'destroy'
type partialTypeFields =
  | 'modelCB'
  | 'type'
  | 'polymorphic'
  | 'as'
  | 'primaryKey'
  | 'primaryKeyValue'
  | 'primaryKeyOverride'
type hasOneManySpecificFields = 'source' | 'through' | 'and' | 'andNot' | 'andAny' | 'selfAnd' | 'selfAndNot'
type belongsToSpecificFields = 'optional'

export type PartialAssociationStatement =
  | Pick<HasManyStatement<any, any, any, any>, partialTypeFields | hasOneManySpecificFields>
  | Pick<HasOneStatement<any, any, any, any>, partialTypeFields | hasOneManySpecificFields>
  | Pick<BelongsToStatement<any, any, any, any>, partialTypeFields | belongsToSpecificFields>

export type AssociationStatement =
  | HasManyStatement<any, any, any, any>
  | HasOneStatement<any, any, any, any>
  | BelongsToStatement<any, any, any, any>
