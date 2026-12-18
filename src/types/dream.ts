import { ColumnType, Updateable } from 'kysely'
import { STI_SCOPE_NAME } from '../decorators/class/STI.js'
import Dream from '../Dream.js'
import { TRIGRAM_OPERATORS } from '../dream/constants.js'
import OpsStatement from '../ops/ops-statement.js'
import CalendarDate from '../utils/datetime/CalendarDate.js'
import { DateTime } from '../utils/datetime/DateTime.js'
import {
  AssociatedModelParam,
  AssociationStatement,
  OnStatementForAssociation,
  InternalWhereStatement,
} from './associations/shared.js'
import { AssociationTableNames } from './db.js'
import { FindEachOpts } from './query.js'
import { DreamModelSerializerType, SimpleObjectSerializerType } from './serializer.js'
import { FilterInterface, Inc, IsAny, IsNever, RejectInterface } from './utils.js'
import { AliasedSchemaAssociation } from './variadic.js'

export type DreamPrimaryKeyType<
  I extends Dream,
  Schema extends I['schema'] = I['schema'],
  TableName extends keyof Schema = I['table'] & keyof Schema,
  PrimaryKey extends I['primaryKey' & keyof I] extends undefined
    ? 'id'
    : I['primaryKey' & keyof I] = I['primaryKey' & keyof I] extends undefined
    ? 'id'
    : I['primaryKey' & keyof I],
> = Schema[TableName]['columns'][PrimaryKey & keyof Schema[TableName]['columns']]['coercedType']

export type Timestamp = ColumnType<DateTime | CalendarDate>

export type MAX_VARIADIC_DEPTH = 25
export type TrigramOperator = (typeof TRIGRAM_OPERATORS)[number]
export type OrderDir = 'asc' | 'desc'

export interface SortableOptions<T extends Dream> {
  scope?:
    | DreamBelongsToAssociationNames<T>
    | DreamColumnNames<T>
    | (DreamBelongsToAssociationNames<T> | DreamColumnNames<T>)[]
}

export type PrimaryKeyForFind<
  I extends Dream,
  PrimaryKeyType extends DreamPrimaryKeyType<I> = DreamPrimaryKeyType<I>,
> = PrimaryKeyType extends bigint
  ? bigint | number | string | null | undefined
  : PrimaryKeyType | string | null | undefined

export type DreamColumnNames<
  DreamInstance extends Dream,
  // This should be analogous to the below, DB table based approach, but it breaks Psychic paramsFor
  //   Schema extends DreamInstance['schema'] = DreamInstance['schema'],
  //   TableName extends DreamInstance['table'] & keyof Schema = DreamInstance['table'] & keyof Schema,
  //   AttributeName extends keyof Schema[TableName]['columns'] & string = keyof Schema[TableName]['columns'] &
  //     string,
  // > = AttributeName
  DB = DreamInstance['DB'],
  TableName extends keyof DB = DreamInstance['table'] & keyof DB,
  Table extends DB[keyof DB] = DB[TableName],
  AttributeName extends keyof Table & string = keyof Table & string,
> = AttributeName

export type NonJsonDreamColumnNames<
  DreamInstance extends Dream,
  Schema extends DreamInstance['schema'] = DreamInstance['schema'],
  TableName extends DreamInstance['table'] & keyof Schema = DreamInstance['table'] & keyof Schema,
  AttributeName extends Exclude<Schema[TableName]['nonJsonColumnNames'][number], keyof Dream> &
    string = Exclude<Schema[TableName]['nonJsonColumnNames'][number], keyof Dream> & string,
> = AttributeName

export type DreamParamSafeColumnNames<DreamInstance extends Dream> = Exclude<
  keyof UpdateableProperties<DreamInstance>,
  DreamParamUnsafeColumnNames<DreamInstance>
>

export type DreamParamUnsafeColumnNames<
  DreamInstance extends Dream,
  BelongsToForeignKeys = DreamBelongsToForeignKeys<DreamInstance>,
  BelongsToForeignKeyTypes = DreamBelongsToForeignKeyTypes<DreamInstance>,
  AssociationNames = DreamAssociationNames<DreamInstance>,
> =
  | BelongsToForeignKeys
  | BelongsToForeignKeyTypes
  | (DreamInstance['primaryKey' & keyof DreamInstance] extends undefined
      ? 'id'
      : DreamInstance['primaryKey' & keyof DreamInstance])
  | (DreamInstance['createdAtField' & keyof DreamInstance] extends undefined
      ? 'createdAt'
      : DreamInstance['createdAtField' & keyof DreamInstance])
  | (DreamInstance['updatedAtField' & keyof DreamInstance] extends undefined
      ? 'updatedAt'
      : DreamInstance['updatedAtField' & keyof DreamInstance])
  | (DreamInstance['deletedAtField' & keyof DreamInstance] extends undefined
      ? 'deletedAt'
      : DreamInstance['deletedAtField' & keyof DreamInstance])
  | AssociationNames
  | 'type'

export type DreamBelongsToForeignKeyTypes<
  DreamInstance extends Dream,
  AssociationSchema = DreamAssociationMetadata<DreamInstance>,
  BelongsToAssociationSchema = AssociationSchema[DreamBelongsToAssociationNames<DreamInstance> &
    keyof AssociationSchema],
  BelongsToForeignKeys = Exclude<
    BelongsToAssociationSchema['foreignKeyTypeColumn' & keyof BelongsToAssociationSchema],
    null
  >,
> = BelongsToForeignKeys

export type DreamBelongsToForeignKeys<
  DreamInstance extends Dream,
  AssociationSchema = DreamAssociationMetadata<DreamInstance>,
  BelongsToAssociationSchema = AssociationSchema[DreamBelongsToAssociationNames<DreamInstance> &
    keyof AssociationSchema],
  BelongsToForeignKeys = Exclude<
    BelongsToAssociationSchema['foreignKey' & keyof BelongsToAssociationSchema],
    null
  >,
> = BelongsToForeignKeys

export type TableColumnNames<
  DB,
  TableName extends keyof DB,
  Table extends DB[keyof DB] = DB[TableName],
> = keyof Table & string

/**
 * The type of a model's column, or of one of its `@deco.Encrypted` properties
 * (its decrypted value), as the generated schema gives it. A `@deco.JSON`
 * column and a `@deco.Encrypted` property are typed by their declared shape.
 */
export type DreamColumn<
  DreamInstance extends Dream,
  Column extends keyof Attrs,
  Attrs = DreamAttributes<DreamInstance> & DreamEncryptedAttributes<DreamInstance>,
> = Attrs[Column & keyof Attrs]

export type DreamClassColumn<
  DreamClass extends typeof Dream,
  Column extends keyof (DreamAttributes<DreamInstance> & DreamEncryptedAttributes<DreamInstance>),
  DreamInstance extends InstanceType<DreamClass> = InstanceType<DreamClass>,
> = DreamColumn<DreamInstance, Column>

export type AssociationNameToDream<
  DreamInstance extends Dream,
  AssociationName extends DreamAssociationNames<DreamInstance>,
  PossibleArrayAssociationType = DreamInstance[AssociationName & keyof DreamInstance],
  AssociationType extends Dream = PossibleArrayAssociationType extends (infer ElementType)[]
    ? ElementType extends Dream
      ? ElementType
      : never
    : PossibleArrayAssociationType extends Dream
      ? PossibleArrayAssociationType
      : never,
> = AssociationType

export type DreamAssociationMetadata<
  DreamInstance extends Dream,
  Schema = DreamInstance['schema'],
  AssociationMetadata = Schema[DreamInstance['table'] & keyof Schema]['associations' &
    keyof Schema[DreamInstance['table'] & keyof Schema]],
> = AssociationMetadata

export type DreamAssociationNamesWithoutRequiredOnClauses<
  DreamInstance extends Dream,
  SchemaAssociations = DreamAssociationMetadata<DreamInstance>,
  SchemaTypeInterface = {
    [K in keyof SchemaAssociations]: SchemaAssociations[K]['requiredAndClauses' & keyof SchemaAssociations[K]]
  },
  RequiredOnClauses = keyof FilterInterface<SchemaTypeInterface, null> & string,
> = RequiredOnClauses

export type DreamAssociationNamesWithRequiredOnClauses<
  DreamInstance extends Dream,
  SchemaAssociations = DreamAssociationMetadata<DreamInstance>,
  SchemaTypeInterface = {
    [K in keyof SchemaAssociations]: SchemaAssociations[K]['requiredAndClauses' & keyof SchemaAssociations[K]]
  },
  RequiredOnClauses = keyof RejectInterface<SchemaTypeInterface, null> & string,
> = RequiredOnClauses

export type DreamAssociationNamesWithPassthroughOnClauses<
  DreamInstance extends Dream,
  SchemaAssociations = DreamAssociationMetadata<DreamInstance>,
  SchemaTypeInterface = {
    [K in keyof SchemaAssociations]: SchemaAssociations[K]['passthroughAndClauses' &
      keyof SchemaAssociations[K]]
  },
  PassthroughOnClauses = keyof RejectInterface<SchemaTypeInterface, null> & string,
> = PassthroughOnClauses

export type RequiredOnClauseKeys<
  Schema,
  TableName,
  AssociationName,
  Associations = TableName extends null
    ? null
    : TableName extends keyof Schema & string
      ? Schema[TableName]['associations' & keyof Schema[TableName]]
      : null,
  Association = Associations extends null
    ? null
    : AssociationName extends keyof Associations
      ? Associations[AssociationName]
      : null,
  RequiredOnClauses = Association extends null
    ? null
    : Association['requiredAndClauses' & keyof Association] & (string[] | null),
> = RequiredOnClauses

export type PassthroughOnClauseKeys<
  Schema,
  TableName,
  AssociationName,
  Associations = TableName extends null
    ? null
    : TableName extends keyof Schema & string
      ? Schema[TableName]['associations' & keyof Schema[TableName]]
      : null,
  Association = Associations extends null
    ? null
    : AssociationName extends keyof Associations
      ? Associations[AssociationName]
      : null,
  PassthroughOnClauses = Association extends null
    ? null
    : Association['passthroughAndClauses' & keyof Association] & (string[] | null),
> = PassthroughOnClauses

/**
 * Resolves to `true` when the named association on the given table is a
 * non-optional (required) BelongsTo, and `false` otherwise. A required
 * BelongsTo getter is typed non-null and that non-null type flows through
 * serializers into the generated OpenAPI spec as a non-nullable field, so a
 * load-time constraint that could filter the parent out (nulling the value)
 * must be forbidden at compile time for the hydrating load variants.
 */
export type IsNonOptionalBelongsToAssociation<
  Schema,
  TableName,
  AssociationName,
  Associations = TableName extends null
    ? null
    : TableName extends keyof Schema & string
      ? Schema[TableName]['associations' & keyof Schema[TableName]]
      : null,
  Association = Associations extends null
    ? null
    : AssociationName extends keyof Associations
      ? Associations[AssociationName]
      : null,
> = Association extends null
  ? false
  : Association['type' & keyof Association] extends 'BelongsTo'
    ? Association['optional' & keyof Association] extends false
      ? true
      : false
    : false

/**
 * Resolves to `true` when the named association on the given table is a
 * polymorphic BelongsTo. Joining a polymorphic BelongsTo raises
 * CannotJoinPolymorphicBelongsToError at runtime, so the variadic join types
 * (innerJoin / leftJoin / leftJoinPreload / leftJoinLoad) reject these
 * association names at compile time.
 */
export type IsPolymorphicBelongsToAssociation<
  Schema,
  TableName,
  AssociationName,
  Associations = TableName extends null
    ? null
    : TableName extends keyof Schema & string
      ? Schema[TableName]['associations' & keyof Schema[TableName]]
      : null,
  Association = Associations extends null
    ? null
    : AssociationName extends keyof Associations
      ? Associations[AssociationName]
      : null,
> = Association extends null
  ? false
  : Association['type' & keyof Association] extends 'BelongsTo'
    ? Association['foreignKeyTypeColumn' & keyof Association] extends string
      ? true
      : false
    : false

/**
 * Union of the association names on the given table that are polymorphic
 * BelongsTo associations. Used by the variadic join types to exclude these
 * names from the allowed argument values, since joining a polymorphic
 * BelongsTo raises CannotJoinPolymorphicBelongsToError at runtime.
 */
export type PolymorphicBelongsToAssociationNames<
  Schema,
  TableName extends keyof Schema,
  AssociationMetadata = AssociationMetadataForTable<Schema, TableName>,
> =
  // when the schema is untyped (`any`), resolve to `never` so nothing is
  // excluded from the allowed association names
  IsAny<AssociationMetadata> extends true
    ? never
    : {
        [K in keyof AssociationMetadata]: AssociationMetadata[K]['type' &
          keyof AssociationMetadata[K]] extends 'BelongsTo'
          ? AssociationMetadata[K]['foreignKeyTypeColumn' & keyof AssociationMetadata[K]] extends string
            ? K
            : never
          : never
      }[keyof AssociationMetadata]

export type DreamAssociationNames<
  DreamInstance extends Dream,
  SchemaAssociations = DreamAssociationMetadata<DreamInstance>,
> = keyof SchemaAssociations

export type DreamBelongsToAssociationNames<DreamInstance extends Dream> =
  keyof DreamBelongsToAssociationMetadata<DreamInstance>

export type DreamHasOneAssociationNames<DreamInstance extends Dream> =
  keyof DreamHasOneAssociationMetadata<DreamInstance>

export type DreamHasManyAssociationNames<DreamInstance extends Dream> =
  keyof DreamHasManyAssociationMetadata<DreamInstance>

type VirtualColumnsForTable<
  Schema,
  TableName extends keyof Schema,
  TableSchema = Schema[TableName],
> = TableSchema['virtualColumns' & keyof TableSchema]

/**
 * The table's `encryptedAttributes`, as sync writes them: for each
 * `@deco.Encrypted` property, the type of its value read (`coercedType`) and
 * written (`writeType`). A schema written before sync emitted them has none.
 */
type EncryptedAttributesForTable<
  Schema,
  TableName extends keyof Schema,
  TableSchema = Schema[TableName],
  EncryptedAttributes = TableSchema['encryptedAttributes' & keyof TableSchema],
> = IsNever<EncryptedAttributes> extends true ? Record<never, never> : EncryptedAttributes

/**
 * The type of each `@deco.Encrypted` property's decrypted value, keyed by
 * property, from its declared shape (a bare `@deco.Encrypted()` is a
 * string), with `null` when its backing column allows null.
 */
export type DreamEncryptedAttributes<
  DreamInstance extends Dream,
  Schema = DreamInstance['schema'],
  EncryptedAttributes = EncryptedAttributesForTable<Schema, DreamInstance['table'] & keyof Schema>,
> = {
  -readonly [K in keyof EncryptedAttributes]: EncryptedAttributes[K]['coercedType' &
    keyof EncryptedAttributes[K]]
}

/**
 * The type each virtual column takes when written: an `@deco.Encrypted`
 * property's write type (its declared shape, where a `date` or `date-time`
 * string also takes a `CalendarDate` or a `DateTime`), or `undefined`, as
 * Kysely's `Updateable` gives a column, and `any` for the others
 * (`@deco.Virtual` properties).
 */
type VirtualColumnWriteTypes<
  Schema,
  TableName,
  VirtualColumns,
  EncryptedAttributes = EncryptedAttributesForTable<Schema, TableName & keyof Schema>,
> = VirtualColumns extends readonly any[]
  ? {
      [K in VirtualColumns[number]]: K extends keyof EncryptedAttributes
        ? EncryptedAttributes[K]['writeType' & keyof EncryptedAttributes[K]] | undefined
        : any
    }
  : object

export type DreamVirtualColumns<
  DreamInstance extends Dream,
  Schema = DreamInstance['schema'],
> = VirtualColumnsForTable<Schema, DreamInstance['table'] & keyof Schema>

/**
 * The json/jsonb columns of a model, i.e. its columns that are not listed
 * in the schema's `nonJsonColumnNames`. These are the columns `@deco.JSON`
 * may decorate.
 */
export type JsonDreamColumnNames<DreamInstance extends Dream> = Exclude<
  DreamColumnNames<DreamInstance>,
  NonJsonDreamColumnNames<DreamInstance>
>

/**
 * The json/jsonb columns of a model whose shape is declared with
 * `@deco.JSON`, as listed in the schema's `jsonDecoratedColumns` (written by
 * sync). A schema written before sync emitted that list yields `never`.
 */
export type DreamJSONDecoratedColumns<
  DreamInstance extends Dream,
  Schema = DreamInstance['schema'],
  TableSchema = Schema[DreamInstance['table'] & keyof Schema],
> = TableSchema['jsonDecoratedColumns' & keyof TableSchema]

export type DreamBelongsToAssociationMetadata<
  DreamInstance extends Dream,
  SchemaAssociations = DreamAssociationMetadata<DreamInstance>,
  SchemaTypeInterface = {
    [K in keyof SchemaAssociations]: SchemaAssociations[K]['type' & keyof SchemaAssociations[K]]
  },
  BelongsToKeys = keyof FilterInterface<SchemaTypeInterface, 'BelongsTo'> & string,
  TypeRecord = { [K in BelongsToKeys & string]: SchemaAssociations[K & keyof SchemaAssociations] },
> = TypeRecord

export type DreamHasOneAssociationMetadata<
  DreamInstance extends Dream,
  SchemaAssociations = DreamAssociationMetadata<DreamInstance>,
  SchemaTypeInterface = {
    [K in keyof SchemaAssociations]: SchemaAssociations[K]['type' & keyof SchemaAssociations[K]]
  },
  HasOneKeys = keyof FilterInterface<SchemaTypeInterface, 'HasOne'> & string,
  TypeRecord = { [K in HasOneKeys & string]: SchemaAssociations[K & keyof SchemaAssociations] },
> = TypeRecord

export type DreamHasManyAssociationMetadata<
  DreamInstance extends Dream,
  SchemaAssociations = DreamAssociationMetadata<DreamInstance>,
  SchemaTypeInterface = {
    [K in keyof SchemaAssociations]: SchemaAssociations[K]['type' & keyof SchemaAssociations[K]]
  },
  HasManyKeys = keyof FilterInterface<SchemaTypeInterface, 'HasMany'> & string,
  TypeRecord = { [K in HasManyKeys & string]: SchemaAssociations[K & keyof SchemaAssociations] },
> = TypeRecord

export type DreamAttributes<
  DreamInstance extends Dream,
  Schema = DreamInstance['schema'],
  SchemaColumns = Schema[DreamInstance['table'] & keyof Schema]['columns' &
    keyof Schema[DreamInstance['table'] & keyof Schema]],
> = {
  -readonly [K in keyof SchemaColumns]: SchemaColumns[K]['coercedType' & keyof SchemaColumns[K]]
}

/**
 * The columns of a model whose attribute holds JSON text: the json and jsonb
 * columns (not json[] or jsonb[]) declared with `@deco.JSON`. Their getter
 * parses the text, so the column's type is its declared shape, while the
 * readers that bypass getters (`getAttribute`, `getAttributes`,
 * `changedAttributes`, `changes`, `previousValueForAttribute`,
 * `dirtyAttributes`) return the text.
 */
type DreamJsonTextColumnNames<
  DreamInstance extends Dream,
  Schema = DreamInstance['schema'],
  TableSchema = Schema[DreamInstance['table'] & keyof Schema],
  SchemaColumns = TableSchema['columns' & keyof TableSchema],
  JsonDecoratedColumns = TableSchema['jsonDecoratedColumns' & keyof TableSchema],
> = JsonDecoratedColumns extends readonly any[]
  ? {
      [K in JsonDecoratedColumns[number] & keyof SchemaColumns]: SchemaColumns[K]['dbType' &
        keyof SchemaColumns[K]] extends 'json' | 'jsonb'
        ? K
        : never
    }[JsonDecoratedColumns[number] & keyof SchemaColumns]
  : never

/**
 * `Attributes` (a model's attributes, or a row of its table) with the
 * attributes that hold JSON text (see `DreamJsonTextColumnNames`) typed as
 * that text: a string, or `null` when the column allows null.
 */
export type DreamRawAttributes<
  DreamInstance extends Dream,
  Attributes = DreamAttributes<DreamInstance>,
  JsonTextColumnNames = DreamJsonTextColumnNames<DreamInstance>,
  SchemaColumns = DreamInstance['schema'][DreamInstance['table'] & keyof DreamInstance['schema']]['columns' &
    keyof DreamInstance['schema'][DreamInstance['table'] & keyof DreamInstance['schema']]],
> =
  IsNever<JsonTextColumnNames> extends true
    ? Attributes
    : {
        [K in keyof Attributes]: K extends JsonTextColumnNames
          ? SchemaColumns[K & keyof SchemaColumns]['allowNull' &
              keyof SchemaColumns[K & keyof SchemaColumns]] extends true
            ? string | null
            : string
          : Attributes[K]
      }

export type DreamAttributeDbTypes<
  DreamInstance extends Dream,
  Schema = DreamInstance['schema'],
  SchemaColumns = Schema[DreamInstance['table'] & keyof Schema]['columns' &
    keyof Schema[DreamInstance['table'] & keyof Schema]],
> = {
  -readonly [K in keyof SchemaColumns]: SchemaColumns[K]['dbType' & keyof SchemaColumns[K]]
}

export type DreamParamSafeAttributes<DreamInstance extends Dream> = {
  [K in keyof UpdateableProperties<DreamInstance> & DreamParamSafeColumnNames<DreamInstance>]: IsAny<
    UpdateableProperties<DreamInstance>[K]
  > extends true
    ? K extends keyof DreamInstance
      ? DreamInstance[K]
      : UpdateableProperties<DreamInstance>[K]
    : UpdateableProperties<DreamInstance>[K]
}

export type DreamTableSchema<DreamInstance extends Dream> = Updateable<
  DreamInstance['DB'][DreamInstance['table']]
>

export type ModelColumnType<
  Schema,
  TableName,
  Column,
  TableSchema extends Schema[TableName & keyof Schema] = Schema[TableName & keyof Schema],
  TableColumns extends TableSchema['columns' & keyof TableSchema] = TableSchema['columns' &
    keyof TableSchema],
  TableColumnMetadata extends TableColumns[Column & keyof TableColumns] = TableColumns[Column &
    keyof TableColumns],
  ColumnType extends TableColumnMetadata['coercedType' &
    keyof TableColumnMetadata] = TableColumnMetadata['coercedType' & keyof TableColumnMetadata],
> = ColumnType

export type TableColumnType<
  Schema,
  TableName,
  Column,
  TableSchema extends Schema[TableName & keyof Schema] = Schema[TableName & keyof Schema],
  TableColumns extends TableSchema['columns' & keyof TableSchema] = TableSchema['columns' &
    keyof TableSchema],
  TableColumnMetadata extends TableColumns[Column & keyof TableColumns] = TableColumns[Column &
    keyof TableColumns],
  ColumnType extends TableColumnMetadata['dbType' &
    keyof TableColumnMetadata] = TableColumnMetadata['dbType' & keyof TableColumnMetadata],
> = ColumnType

export type TableColumnEnumTypeArray<
  Schema,
  TableName,
  Column,
  TableSchema extends Schema[TableName & keyof Schema] = Schema[TableName & keyof Schema],
  TableColumns extends TableSchema['columns' & keyof TableSchema] = TableSchema['columns' &
    keyof TableSchema],
  TableColumnMetadata extends TableColumns[Column & keyof TableColumns] = TableColumns[Column &
    keyof TableColumns],
  EnumTypeCandidate = TableColumnMetadata['enumArrayType' & keyof TableColumnMetadata],
  EnumTypeArray extends string[] | null = EnumTypeCandidate extends null
    ? null
    : EnumTypeCandidate extends undefined
      ? null
      : EnumTypeCandidate extends string[]
        ? EnumTypeCandidate
        : never,
> = EnumTypeArray

/**
 * Resolves to `true` when the schema marks the column as a database array
 * column (e.g. `text[]`, `integer[]`, `balloon_colors_enum[]`), otherwise
 * `false`. Enum array columns carry both `enumArrayType` and `isArray: true`,
 * so any branch keyed off array-ness must be checked before branching on
 * `TableColumnEnumTypeArray`, which is also set for scalar enum columns.
 */
export type TableColumnIsArray<
  Schema,
  TableName,
  Column,
  TableSchema extends Schema[TableName & keyof Schema] = Schema[TableName & keyof Schema],
  TableColumns extends TableSchema['columns' & keyof TableSchema] = TableSchema['columns' &
    keyof TableSchema],
  TableColumnMetadata extends TableColumns[Column & keyof TableColumns] = TableColumns[Column &
    keyof TableColumns],
  IsArrayCandidate = TableColumnMetadata['isArray' & keyof TableColumnMetadata],
  // NOTE: the leading `never` arm is load-bearing. A schema entry that omits
  // `isArray` makes `IsArrayCandidate` resolve to `never`, and a bare
  // `IsArrayCandidate extends true` distributes over that naked type parameter
  // and yields `never` rather than the documented `false` — which then
  // propagates into the array-ness branches of `OpsValType`/`PartialTypes`
  // (also keyed off naked type parameters) and erases every `ops` and `Range`
  // form from the column in `where()`. `IsNever` does not distribute, which
  // defuses distribution for that one check only: the second arm stays
  // deliberately distributive so that an `any` schema still resolves to
  // `boolean` and reaches both the array and the scalar branch, as internal
  // callers with an untyped schema rely on.
> = IsNever<IsArrayCandidate> extends true ? false : IsArrayCandidate extends true ? true : false

///////////////////////////
// Association type helpers
///////////////////////////
type AssociationMetadataForTable<Schema, TableName extends keyof Schema> = Schema[TableName]['associations' &
  keyof Schema[TableName]]

export type AssociationNamesForTable<Schema, TableName extends keyof Schema> =
  | keyof AssociationMetadataForTable<Schema, TableName>
  | AliasedSchemaAssociation<Schema, TableName>

type MetadataForAssociation<
  Schema,
  TableName extends keyof Schema,
  AssociationName,
  AssociationMetadata = AssociationMetadataForTable<Schema, TableName>,
> = AssociationMetadata[AssociationName & keyof AssociationMetadata]

export type AssociationTableName<
  Schema,
  TableName extends keyof Schema,
  AssociationName,
  AssociationData = MetadataForAssociation<Schema, TableName, AssociationName>,
> = (AssociationData['tables' & keyof AssociationData] & any[])[0] & keyof Schema

/**
 * @internal
 *
 * Union of all table names for an association, accounting
 * for polymorphic associations, which contain more than one
 * table.
 *
 * ```ts
 * AssociationTableNamesForAssociation<Schema, 'ratings', 'rateable'>
 * // 'compositions' | 'posts'
 * ```
 */
export type AssociationTableNamesForAssociation<
  Schema,
  TableName extends keyof Schema,
  AssociationName,
  AssociationData = MetadataForAssociation<Schema, TableName, AssociationName>,
> = (AssociationData['tables' & keyof AssociationData] & readonly (keyof Schema)[])[number]

/**
 * @internal
 *
 * Union of all association names for an association, accounting
 * for polymorphic associations. In a polymorphic scenario, an association
 * like `Rating#rateable` will point to multiple models, in this case
 * either Composition or Post. Both of these models have some shared associations
 * (i.e. `user`), but also some differing associations. This type helper
 * will union all of these possibilities together, enabling us to preload
 * inner associations safely at the type layer, since it is already
 * supported at the implementation layer.
 *
 * In the example below, `compositionAssets` will come from the Composition model,
 * while `comments` will come from the Post model.
 *
 * ```ts
 * AssociationNamesForAssociation<Schema, 'ratings', 'rateable'>
 * // 'compositionAssets' | 'comments' ...
 * ```
 */
export type AssociationNamesForAssociation<
  Schema,
  TableName extends keyof Schema,
  AssociationName,
  TableNamesUnion = AssociationTableNamesForAssociation<Schema, TableName, AssociationName>,
> = TableNamesUnion extends keyof Schema ? AssociationNamesForTable<Schema, TableNamesUnion> : never

export type DreamClassAssociationAndStatement<
  DreamClass extends typeof Dream,
  AssociationName,
  DreamInstance extends InstanceType<DreamClass> = InstanceType<DreamClass>,
  DB extends DreamInstance['DB'] = DreamInstance['DB'],
  Schema extends DreamInstance['schema'] = DreamInstance['schema'],
  TableName extends DreamInstance['table'] = DreamInstance['table'],
  AssocTableName extends keyof Schema & AssociationTableNames<DB, Schema> & keyof DB = AssociationTableName<
    Schema,
    TableName,
    AssociationName
  >,
  RequiredOnClauseKeysForThisAssociation extends RequiredOnClauseKeys<
    Schema,
    TableName,
    AssociationName
  > = RequiredOnClauseKeys<Schema, TableName, AssociationName>,
  Statements extends JoinAndStatements<
    DreamInstance,
    DB,
    Schema,
    AssocTableName,
    RequiredOnClauseKeysForThisAssociation
  > = JoinAndStatements<DreamInstance, DB, Schema, AssocTableName, RequiredOnClauseKeysForThisAssociation>,
> = Statements

export type JoinAndStatements<
  I extends Dream,
  DB,
  Schema,
  TableName extends keyof Schema & AssociationTableNames<DB, Schema> & keyof DB,
  RequiredOnClauseKeysForThisAssociation,
> = RequiredOnClauseKeysForThisAssociation extends null
  ? {
      and?: InternalWhereStatement<I, DB, Schema, TableName>
      andNot?: InternalWhereStatement<I, DB, Schema, TableName>
      // andNot?: WhereStatementWithoutSimilarityClauses<DB, Schema, TableName>
      andAny?: InternalWhereStatement<I, DB, Schema, TableName>[]
      // andAny?: WhereStatementWithoutSimilarityClauses<DB, Schema, TableName>[]
    }
  : RequiredOnClauseKeysForThisAssociation extends string[]
    ? {
        and: OnStatementForAssociation<I, DB, Schema, TableName, RequiredOnClauseKeysForThisAssociation>
        andNot?: InternalWhereStatement<I, DB, Schema, TableName>
        // andNot?: WhereStatementWithoutSimilarityClauses<DB, Schema, TableName>
        andAny?: InternalWhereStatement<I, DB, Schema, TableName>[]
        // andAny?: WhereStatementWithoutSimilarityClauses<DB, Schema, TableName>[]
      }
    : never
////////////////////////////////
// end: Association type helpers
////////////////////////////////

export type UpdateablePropertiesForClass<
  DreamClass extends typeof Dream,
  TableName extends AssociationTableNames<
    InstanceType<DreamClass>['DB'],
    InstanceType<DreamClass>['schema']
  > &
    InstanceType<DreamClass>['table'] = InstanceType<DreamClass>['table'],
  VirtualColumns = DreamVirtualColumns<InstanceType<DreamClass>>,
> = Partial<
  Updateable<InstanceType<DreamClass>['DB'][TableName]> &
    VirtualColumnWriteTypes<InstanceType<DreamClass>['schema'], TableName, VirtualColumns> &
    (IsNever<AssociatedModelParam<InstanceType<DreamClass>>> extends true
      ? object
      : AssociatedModelParam<InstanceType<DreamClass>>)
>

/**
 * Like {@link UpdateablePropertiesForClass} but without virtual columns
 * (including `@Encrypted` properties). Used for the find-key argument of
 * findOrCreateBy / createOrFindBy / updateOrCreateBy / createOrUpdateBy:
 * that argument builds the lookup query, and virtual columns are not real
 * columns while encrypted columns store non-deterministic ciphertext, so
 * neither can be queried by.
 */
export type FindablePropertiesForClass<
  DreamClass extends typeof Dream,
  TableName extends AssociationTableNames<
    InstanceType<DreamClass>['DB'],
    InstanceType<DreamClass>['schema']
  > &
    InstanceType<DreamClass>['table'] = InstanceType<DreamClass>['table'],
> = Partial<
  Updateable<InstanceType<DreamClass>['DB'][TableName]> &
    (IsNever<AssociatedModelParam<InstanceType<DreamClass>>> extends true
      ? object
      : AssociatedModelParam<InstanceType<DreamClass>>)
>

export type UpdateableAssociationProperties<
  DreamInstance extends Dream,
  AssociationClass extends Dream,
  Schema = DreamInstance['schema'],
  AssociationTableName extends AssociationTableNames<DreamInstance['DB'], DreamInstance['schema']> &
    keyof DreamInstance['DB'] = AssociationClass['table'],
  VirtualColumns = VirtualColumnsForTable<Schema, AssociationTableName>,
> = Partial<
  Updateable<DreamInstance['DB'][AssociationTableName]> &
    VirtualColumnWriteTypes<Schema, AssociationTableName, VirtualColumns> &
    (IsNever<AssociatedModelParam<AssociationClass>> extends true
      ? object
      : AssociatedModelParam<AssociationClass>)
>

export type AttributeKeys<
  I extends Dream,
  TableName extends AssociationTableNames<I['DB'], I['schema']> & I['table'] = I['table'],
  VirtualColumns = DreamVirtualColumns<I>,
> = keyof (Updateable<I['DB'][TableName]> &
  (VirtualColumns extends readonly any[] ? Record<VirtualColumns[number], any> : object))

export type UpdateableProperties<
  I extends Dream,
  TableName extends AssociationTableNames<I['DB'], I['schema']> & I['table'] = I['table'],
  VirtualColumns = DreamVirtualColumns<I>,
> = Partial<
  Updateable<I['DB'][TableName]> &
    VirtualColumnWriteTypes<I['schema'], TableName, VirtualColumns> &
    (IsNever<AssociatedModelParam<I>> extends true ? object : AssociatedModelParam<I>)
>

export interface CreateOrFindByExtraOpts<T extends typeof Dream> {
  /**
   * Additional attributes to include when creating the record, but NOT used
   * for finding the record if the create fails due to a uniqueness violation.
   */
  createWith?: UpdateablePropertiesForClass<T>

  /**
   * If `true`, skips all model lifecycle hooks (BeforeCreate, AfterCreate, etc.).
   * Defaults to `false`.
   */
  skipHooks?: boolean

  /**
   * If `true`, a soft-deleted record matching the find attributes can be
   * restored (with its `dependent: 'destroy'` associations, as `undestroy()`
   * does) and returned. It is restored only when no live record matches: for
   * findOrCreateBy, instead of creating a record; for createOrFindBy, only
   * when the insert collides with an existing record. When several
   * soft-deleted records match, the most recently deleted is restored.
   * `createWith` is not applied to a restored record. The restore runs the
   * model's update hooks, as `undestroy()` does, unless `skipHooks` is set.
   *
   * Under a partial unique index that leaves soft-deleted records out (for
   * example, `WHERE deleted_at IS NULL`), createOrFindBy's insert does not
   * collide, so it creates a record and restores nothing.
   *
   * Throws on a model that is not a SoftDelete model, before running any
   * query. Defaults to `false`.
   */
  undestroy?: boolean
}

export interface UpdateOrCreateByExtraOpts<T extends typeof Dream> {
  /**
   * Additional attributes to include when creating or updating the record,
   * but NOT used for finding the existing record.
   */
  with?: UpdateablePropertiesForClass<T>

  /**
   * If `true`, skips all model lifecycle hooks (BeforeCreate, AfterCreate,
   * BeforeUpdate, AfterUpdate, etc.). Defaults to `false`.
   */
  skipHooks?: boolean

  /**
   * If `true`, a soft-deleted record matching the find attributes can be
   * restored (with its `dependent: 'destroy'` associations, as `undestroy()`
   * does) and `with` saved onto it. It is restored only when no live record
   * matches: for updateOrCreateBy, instead of creating a record; for
   * createOrUpdateBy, only when the insert collides with an existing record.
   * When several soft-deleted records match, the most recently deleted is
   * restored. The restore and the save happen together: if the save fails,
   * the record stays deleted. Within `txn.updateOrCreateBy` they run in the
   * caller's transaction, so what a caller who catches an error and commits
   * keeps depends on where it was thrown. A validation error, or an error
   * thrown by a before-save or before-update hook while `with` is saved, comes
   * before `with` is written, so the record stays restored without `with`; an
   * error thrown by an after-save or after-update hook while `with` is saved
   * comes after it is written, so the record keeps `with` too. The restore runs
   * the update hooks before `with` is saved: a before-update hook that throws
   * there leaves the record deleted, and an after-update hook that throws there
   * leaves it restored without `with`. An error raised by the database (for example, a violated NOT NULL,
   * check or unique constraint) is different on Postgres: it aborts the
   * caller's transaction, so the transaction cannot commit and the record
   * stays deleted. The restore runs the model's update
   * hooks, as `undestroy()` does, unless `skipHooks` is set.
   *
   * Under a partial unique index that leaves soft-deleted records out (for
   * example, `WHERE deleted_at IS NULL`), createOrUpdateBy's insert does not
   * collide, so it creates a record and restores nothing.
   *
   * Throws on a model that is not a SoftDelete model, before running any
   * query. Defaults to `false`.
   */
  undestroy?: boolean
}

// Model global names and tables
export type TableNameForGlobalModelName<
  I extends Dream,
  GMN extends keyof GlobalModelNameTableMap<I>,
> = GlobalModelNameTableMap<I>[GMN]

export type GlobalModelNames<I extends Dream> = keyof GlobalModelNameTableMap<I>

export type GlobalModelNameTableMap<
  I extends Dream,
  ConnectionTypeConfig = I['connectionTypeConfig'],
  GlobalNames = ConnectionTypeConfig['globalNames' & keyof ConnectionTypeConfig],
> = GlobalNames['models' & keyof GlobalNames]
// end:Model global names and tables

// Serializer global names
export type GlobalSerializerName<I extends Dream> = GlobalSerializerNames<I>[number]

type GlobalSerializerNames<
  I extends Dream,
  GlobalTypeConfig = I['globalTypeConfig'],
> = GlobalTypeConfig['serializers' & keyof GlobalTypeConfig]
// end:Serializer global names

export type DreamSerializers<I extends Dream> = Record<'default', GlobalSerializerName<I>> &
  Record<string, GlobalSerializerName<I>>

export type DreamConstructorType<T extends Dream> = (new (...arguments_: any[]) => T) & typeof Dream

export type ViewModel = {
  serializers: Record<string, DreamModelSerializerType | SimpleObjectSerializerType | string>
}
export type ViewModelClass = abstract new (...args: any) => ViewModel

/**
 * given a Dream model and an association name, this
 * type will return the actual type set for that association,
 * excluding null or arrays.
 *
 * ```ts
 * DreamAssociationNameToAssociatedModel<User, 'compositions'>
 * // Composition
 *
 * DreamAssociationNameToAssociatedModel<User, 'featuredPost'>
 * // Post
 * ```
 */
export type DreamAssociationNameToAssociatedModel<
  I extends Dream,
  AssociationName extends keyof I,
> = I[AssociationName] extends (infer U extends Dream)[]
  ? U
  : I[AssociationName] extends Dream
    ? I[AssociationName]
    : I[AssociationName] extends Dream | null
      ? Required<I[AssociationName]> & Dream
      : I

// preload
export type DreamModelAssociationNames<
  Schema,
  TableName,
  SchemaAssociations = Schema[TableName & keyof Schema]['associations' &
    keyof Schema[TableName & keyof Schema]],
> = (keyof SchemaAssociations & string) | (keyof SchemaAssociations & string)[]

export type PreloadArgumentTypeAssociatedTableNames<
  Schema,
  PreviousTableNames,
  ArgumentType,
  PreviousSchemaAssociations = PreviousTableNames extends undefined
    ? undefined
    : Schema[PreviousTableNames & keyof Schema],
> = ArgumentType extends string[]
  ? undefined
  : (PreviousSchemaAssociations[ArgumentType & (keyof PreviousSchemaAssociations & string)] &
      string[])[number]
// end:preload

export type AssociationNameToDreamClassMap = Record<string, typeof Dream>
export type AssociationNameToAssociationMap = Record<string, AssociationStatement>
export type AssociationNameToAssociationDataAndDreamClassMap = Record<
  string,
  {
    dreamClass: typeof Dream
    association: AssociationStatement
  }
>

type IdToDreamMap = Map<string | number, Dream>
export type AliasToDreamIdMap = Record<string, IdToDreamMap>

export type RelaxedPreloadStatement<Depth extends number = 0> = RelaxedJoinStatement<Depth>

export type RelaxedJoinStatement<Depth extends number = 0> = Depth extends 7
  ? object
  : Record<string, RelaxedJoinStatement<Inc<Depth>>>

export type RelaxedPreloadOnStatement<I extends Dream, DB, Schema, Depth extends number = 0> = Depth extends 7
  ? object
  : {
      [key: string]:
        | RelaxedPreloadOnStatement<I, DB, Schema, Inc<Depth>>
        | JoinAndStatements<I, any, any, any, any>
        | FakeOnClauseValue
        | object
    }

export type RelaxedJoinAndStatement<I extends Dream, DB, Schema, Depth extends number = 0> = Depth extends 7
  ? object
  : {
      [key: string]:
        | RelaxedJoinAndStatement<I, DB, Schema, Inc<Depth>>
        | JoinAndStatements<I, any, any, any, any>
        | FakeOnClauseValue
        | object
    }

// Just need something that is not an object, but that could be an array and also null
type FakeOnClauseValue = string | string[] | number | number[] | null

export type TableOrAssociationName<Schema> = (keyof Schema & string) | (keyof Schema[keyof Schema] & string)

export type SqlCommandType = 'select' | 'update' | 'delete' | 'insert'

export type DreamSerializeOptions<T> = {
  serializerKey?: DreamSerializerKey<T>
  casing?: 'camel' | 'snake' | null
}

export type DreamOrViewModelClassSerializerKey<T> = T extends typeof Dream
  ? DreamSerializerKey<InstanceType<T>>
  : T extends ViewModelClass
    ? ViewModelSerializerKey<InstanceType<T>>
    : never

export type DreamOrViewModelSerializerKey<T> = T extends Dream
  ? DreamSerializerKey<T>
  : ViewModelSerializerKey<T>

// export type DreamOrViewModelArray<
//   StartingArray extends readonly DreamOrViewModel[] = [],
//   Depth extends number = 0,
// > = Depth extends 20
//   ? StartingArray
//   : StartingArray | DreamOrViewModelArray<[DreamOrViewModel, ...StartingArray], Inc<Depth>>

export type DreamSerializable =
  | typeof Dream
  | ViewModelClass
  | DreamModelSerializerType
  | SimpleObjectSerializerType

export type DreamSerializableArray<
  StartingArray extends readonly DreamSerializable[] = [],
  Depth extends number = 0,
> = Depth extends 20
  ? StartingArray
  : StartingArray | DreamSerializableArray<[DreamSerializable, ...StartingArray], Inc<Depth>>

export type DreamSerializerKey<
  T,
  Table = T['table' & keyof T] extends string ? T['table' & keyof T] : never,
  Schema = T['schema' & keyof T] extends object ? T['schema' & keyof T] : never,
  TableSchema = Table extends never ? never : Schema extends never ? never : Schema[Table & keyof Schema],
  SerializerKeys = TableSchema extends never
    ? never
    : TableSchema['serializerKeys' & keyof TableSchema] & (string[] | Readonly<string[]>),
  SerializerKey = SerializerKeys extends string[] | Readonly<string[]> ? SerializerKeys[number] : never,
> = SerializerKey

export type ViewModelSerializerKey<
  T,
  SerializerType = T extends null
    ? never
    : T['serializers' & keyof T] extends object
      ? keyof T['serializers' & keyof T]
      : never,
> = SerializerType

export interface SimilarityStatement {
  tableName: string
  tableAlias: string
  columnName: string
  opsStatement: OpsStatement<any, any>
}

export type PassthroughColumnNames<
  DreamConf,
  ConnectionTypeConfig = DreamConf['connectionTypeConfig' & keyof DreamConf],
  PassthroughColumns = ConnectionTypeConfig['passthroughColumns' & keyof ConnectionTypeConfig],
> = PassthroughColumns

export type DefaultScopeName<
  DreamInstance extends Dream,
  Schema = DreamInstance['schema'],
  TableName extends keyof Schema = DreamInstance['table'] & keyof Schema,
> = DefaultScopeNameForTable<Schema, TableName>

export type DefaultScopeNameForTable<
  Schema,
  TableName extends keyof Schema,
  SchemaTable = Schema[TableName],
  SchemaDefaultScopes extends string[] = SchemaTable['scopes' & keyof SchemaTable]['default' &
    keyof SchemaTable['scopes' & keyof SchemaTable]] &
    string[],
> =
  // it is not valid to remove the STI scope
  Exclude<SchemaDefaultScopes[number], typeof STI_SCOPE_NAME>

export type AllDefaultScopeNames<
  DreamConf,
  ConnectionTypeConfig = DreamConf['connectionTypeConfig' & keyof DreamConf],
  AllNames = ConnectionTypeConfig['allDefaultScopeNames' & keyof ConnectionTypeConfig],
> =
  // it is not valid to remove the STI scope
  Exclude<AllNames[number & keyof AllNames], typeof STI_SCOPE_NAME>

export type NamedScopeName<
  DreamInstance extends Dream,
  Schema = DreamInstance['schema'],
  SchemaTable = Schema[DreamInstance['table'] & keyof Schema],
  SchemaNamedScopes extends string[] = SchemaTable['scopes' & keyof SchemaTable]['named' &
    keyof SchemaTable['scopes' & keyof SchemaTable]] &
    string[],
> = SchemaNamedScopes[number]

export type DefaultOrNamedScopeName<DreamInstance extends Dream> =
  | DefaultScopeName<DreamInstance>
  | NamedScopeName<DreamInstance>

export type PluckEachArgs<ColumnNames extends unknown[], CbArgTypes extends unknown[]> =
  | [...fields: ColumnNames]
  | [...fields: ColumnNames, callback: (...values: CbArgTypes) => void | Promise<void>]
  | [...fields: ColumnNames, callback: (...values: CbArgTypes) => void | Promise<void>, opts: FindEachOpts]

export type ValidatedPluckEachColumnNames<ColumnNames extends unknown[], AllowedColumnName> = {
  [Index in keyof ColumnNames]: ColumnNames[Index] extends AllowedColumnName
    ? ColumnNames[Index]
    : AllowedColumnName
}
