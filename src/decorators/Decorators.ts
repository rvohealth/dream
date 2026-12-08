import '../helpers/polyfills/symbolMetadata.js'

import Dream from '../Dream.js'
import {
  NonPolymorphicBelongsToOptions,
  PolymorphicBelongsToOptions,
} from '../types/associations/belongsTo.js'
import {
  HasManyOptions,
  HasManyThroughOptions,
  PolymorphicHasManyOptions,
} from '../types/associations/hasMany.js'
import {
  HasOneOptions,
  HasOneThroughOptions,
  PolymorphicHasOneOptions,
} from '../types/associations/hasOne.js'
import {
  DreamColumnNames,
  GlobalModelNameTableMap,
  JsonDreamColumnNames,
  SortableOptions,
} from '../types/dream.js'
import { AfterHookOpts, BeforeHookOpts } from '../types/lifecycle.js'
import Virtual, { VirtualAttributeShape } from './field-or-getter/Virtual.js'
import Encrypted, { EncryptedOptions } from './field/Encrypted.js'
import JSONDecorator, { JSONColumnDecorator, JSONColumnShape } from './field/JSON.js'
import BelongsTo from './field/association/BelongsTo.js'
import HasMany from './field/association/HasMany.js'
import HasOne from './field/association/HasOne.js'
import AfterCreate from './field/lifecycle/AfterCreate.js'
import AfterCreateCommit from './field/lifecycle/AfterCreateCommit.js'
import AfterDestroy from './field/lifecycle/AfterDestroy.js'
import AfterDestroyCommit from './field/lifecycle/AfterDestroyCommit.js'
import AfterSave from './field/lifecycle/AfterSave.js'
import AfterSaveCommit from './field/lifecycle/AfterSaveCommit.js'
import AfterUpdate from './field/lifecycle/AfterUpdate.js'
import AfterUpdateCommit from './field/lifecycle/AfterUpdateCommit.js'
import BeforeCreate from './field/lifecycle/BeforeCreate.js'
import BeforeDestroy from './field/lifecycle/BeforeDestroy.js'
import BeforeSave from './field/lifecycle/BeforeSave.js'
import BeforeUpdate from './field/lifecycle/BeforeUpdate.js'
import Sortable from './field/sortable/Sortable.js'
import Validates, { DeclarableValidationType } from './field/validation/Validates.js'
import Validate from './method/Validate.js'
import Scope from './static-method/Scope.js'

export default class Decorators<TD extends typeof Dream, T extends Dream = InstanceType<TD>> {
  public BelongsTo<
    const AssociationGlobalNameOrNames extends
      | keyof GlobalModelNameTableMap<T>
      | (keyof GlobalModelNameTableMap<T>)[],
  >(
    this: Decorators<TD>,
    globalAssociationNameOrNames: AssociationGlobalNameOrNames,
    options?: NonPolymorphicBelongsToOptions<T, AssociationGlobalNameOrNames>
  ): any

  public BelongsTo<
    const AssociationGlobalNameOrNames extends
      | keyof GlobalModelNameTableMap<T>
      | (keyof GlobalModelNameTableMap<T>)[],
  >(
    this: Decorators<TD>,
    globalAssociationNameOrNames: AssociationGlobalNameOrNames,
    options?: PolymorphicBelongsToOptions<T, AssociationGlobalNameOrNames>
  ): any

  /**
   * Establishes a "BelongsTo" association between the base dream
   * and the child dream, where the base dream has a foreign key
   * which points back to the child dream.
   *
   * ```ts
   * class UserSettings extends ApplicationModel {
   *   @deco.BelongsTo('User')
   *   public user: User
   *   public userId: DreamColumn<UserSettings, 'userId'>
   * }
   *
   * class User extends ApplicationModel {
   *   @deco.HasOne('UserSettings')
   *   public userSettings: UserSettings
   * }
   * ```
   *
   *
   *
   * @param modelCB - a function that immediately returns the dream class you are associating with this dream class
   * @param options - the options you want to use to apply to this association
   * @returns A BelongsTo decorator
   */
  public BelongsTo<
    const AssociationGlobalNameOrNames extends
      | keyof GlobalModelNameTableMap<T>
      | (keyof GlobalModelNameTableMap<T>)[],
  >(this: Decorators<TD>, globalAssociationNameOrNames: AssociationGlobalNameOrNames, options: unknown = {}) {
    return BelongsTo<T, AssociationGlobalNameOrNames>(globalAssociationNameOrNames, options as any)
  }

  ///////////
  // HasMany
  ///////////
  public HasMany<
    const AssociationGlobalName extends keyof GlobalModelNameTableMap<T>,
    const ThroughAssociationName extends keyof T['schema'][T['table']]['associations'],
  >(
    this: Decorators<TD>,
    globalAssociationNameOrNames: AssociationGlobalName,
    options?: HasManyOptions<T, AssociationGlobalName, ThroughAssociationName>
  ): any

  public HasMany<
    const AssociationGlobalName extends keyof GlobalModelNameTableMap<T>,
    const ThroughAssociationName extends keyof T['schema'][T['table']]['associations'],
  >(
    this: Decorators<TD>,
    globalAssociationNameOrNames: AssociationGlobalName,
    options?: HasManyThroughOptions<T, AssociationGlobalName, ThroughAssociationName>
  ): any

  public HasMany<
    const AssociationGlobalName extends keyof GlobalModelNameTableMap<T>,
    const ThroughAssociationName extends keyof T['schema'][T['table']]['associations'],
  >(
    this: Decorators<TD>,
    globalAssociationNameOrNames: AssociationGlobalName,
    options?: PolymorphicHasManyOptions<T, AssociationGlobalName, ThroughAssociationName>
  ): any

  /**
   *
   * Establishes a "HasMany" association between the base dream
   * and the child dream, where the child dream has a foreign key
   * which points back to the base dream.
   *
   * ```ts
   * class User extends ApplicationModel {
   *   @deco.HasMany('Post')
   *   public posts: Post[]
   * }
   *
   * class Post extends ApplicationModel {
   *   @deco.BelongsTo('User')
   *   public user: User
   *   public userId: DreamColumn<Post, 'userId'>
   * }
   * ```
   *
   * @param modelCB - a function that immediately returns the dream class you are associating with this dream class
   * @param options - the options you want to use to apply to this association
   * @returns A HasMany decorator
   */
  public HasMany<
    const AssociationGlobalName extends keyof GlobalModelNameTableMap<T>,
    const ThroughAssociationName extends keyof T['schema'][T['table']]['associations'],
  >(this: Decorators<TD>, globalAssociationNameOrNames: AssociationGlobalName, options: unknown = {}) {
    return HasMany<T, AssociationGlobalName, ThroughAssociationName>(
      globalAssociationNameOrNames,
      options as any
    )
  }
  ///////////////
  // end: HasMany
  //////////////

  ///////////
  // HasOne
  ///////////
  public HasOne<
    const AssociationGlobalName extends keyof GlobalModelNameTableMap<T>,
    const ThroughAssociationName extends keyof T['schema'][T['table']]['associations'],
  >(
    this: Decorators<TD>,
    globalAssociationNameOrNames: AssociationGlobalName,
    options?: HasOneOptions<T, AssociationGlobalName, ThroughAssociationName>
  ): any

  public HasOne<
    const AssociationGlobalName extends keyof GlobalModelNameTableMap<T>,
    const ThroughAssociationName extends keyof T['schema'][T['table']]['associations'],
  >(
    this: Decorators<TD>,
    globalAssociationNameOrNames: AssociationGlobalName,
    options?: HasOneThroughOptions<T, AssociationGlobalName, ThroughAssociationName>
  ): any

  public HasOne<
    const AssociationGlobalName extends keyof GlobalModelNameTableMap<T>,
    const ThroughAssociationName extends keyof T['schema'][T['table']]['associations'],
  >(
    this: Decorators<TD>,
    globalAssociationNameOrNames: AssociationGlobalName,
    options?: PolymorphicHasOneOptions<T, AssociationGlobalName, ThroughAssociationName>
  ): any

  /**
   * Establishes a "HasOne" association between the base dream
   * and the child dream, where the child dream has a foreign key
   * which points back to the base dream.
   *
   * ```ts
   * class User extends ApplicationModel {
   *   @deco.HasOne('UserSettings')
   *   public userSettings: UserSettings
   * }
   *
   * class UserSettings extends ApplicationModel {
   *   @deco.BelongsTo('User')
   *   public user: User
   *   public userId: DreamColumn<UserSettings, 'userId'>
   * }
   * ```
   *
   * @param modelCB - A function that immediately returns the dream class you are associating with this dream class
   * @param options - The options you want to use to apply to this association
   * @returns A HasOne decorator
   */
  public HasOne<
    const AssociationGlobalName extends keyof GlobalModelNameTableMap<T>,
    const ThroughAssociationName extends keyof T['schema'][T['table']]['associations'],
  >(this: Decorators<TD>, globalAssociationNameOrNames: AssociationGlobalName, options: unknown = {}): any {
    return HasOne<T, AssociationGlobalName, ThroughAssociationName>(
      globalAssociationNameOrNames,
      options as any
    )
  }
  //////////////
  // end: HasOne
  //////////////

  /**
   * The Encrypted decorator automatically encrypts (upon setting)
   * and decrypts (upon getting) so that the encrypted value is
   * stored in the database.
   *
   * ```ts
   * class User {
   *   @deco.Encrypted()
   *   // automatically sets `encryptedSsn` to the encrypted value that
   *   // `ssn` is set to in new/create/update, e.g., `await user.update({ ssn })`
   *   public ssn: DreamColumn<User, 'ssn'>
   *
   *   // automatically sets `myEncryptedPhone` to the encrypted value that
   *   // `phone` is set to new/create/update, e.g., `await user.update({ phone })`
   *   @deco.Encrypted('myEncryptedPhone')
   *   public phone: DreamColumn<User, 'phone'>
   *
   *   // automatically sets `myEncryptedMfaSettings` to the encrypted value that
   *   // `mfaSettings` is set to in new/create/update, and declares the
   *   // value's OpenAPI shape, since it is not a string; when the backing
   *   // column allows null, so does the property
   *   @deco.Encrypted({
   *     column: 'myEncryptedMfaSettings',
   *     openapi: { type: 'object', properties: { token: 'string' } },
   *   })
   *   public mfaSettings: DreamColumn<User, 'mfaSettings'>
   * }
   * ```
   *
   * The decorated property may hold any JSON-serializable value. Its OpenAPI
   * shape is what every save checks the property's value against (see below),
   * and what Psychic uses to cast the property in params and to render it in
   * request body and serializer OpenAPI. Without an `openapi` option, that
   * shape is `'string'`. Pass `openapi` when the property holds a non-string
   * value, such as an object, a number, or an array; it accepts any shape
   * `@deco.Virtual` accepts, so it may not contain a reference
   * (`$serializer`, `$serializable`, `$schema` or `$ref`) or name a type
   * other than Dream's shorthands (and `'object'` or `'array'` as an object
   * shape's `type`). The shape describes
   * the property's non-null value: whether it may be null comes from the
   * backing column, as for `@deco.JSON`, so when the backing column allows
   * null, `null` is added to the shape (a shape that already accepts null is
   * used as declared).
   *
   * Every save (and `isValid`) decrypts the backing column and checks the
   * value against that shape as stored, with no coercion: a `'5'` assigned to
   * an `'integer'` property is stored and read back as the string `'5'`, so
   * it fails. A value that does not match, and ciphertext that no longer
   * decrypts, fail the `declaredShape` validation, so the save throws a
   * `ValidationError` naming the property, including a save that changes
   * only other columns of a record loaded with such a value. A property left
   * unset is not checked. The check reads no plaintext into the error, and it
   * does not fire `encryption:legacy-key-used` or change the backing column.
   * As for `@deco.JSON`, the check knows only the `ajv-formats` formats and
   * Dream's `decimal`, `bigint`, `clock-time` and `clock-time-tz`, and
   * accepts any value for another `format`, such as one added through
   * Psychic's `ajvOptions.init`.
   *
   * Sync writes the property's TypeScript type from its shape into the
   * generated schema, so `DreamColumn<User, 'mfaSettings'>` is the type of the
   * decrypted value (in the example above, `{ token?: string; [key: string]:
   * unknown }`, or that `| null` when the backing column allows null; see
   * `@deco.JSON` for how a shape is typed), and
   * `new`, `create`, `update` and, in Psychic, `paramsFor` take a value of the
   * shape, where a `date` string also takes a `CalendarDate`, a `date-time`
   * (or `datetime`) string a `DateTime`, a `time` string a `ClockTime` and a
   * `timetz` string a `ClockTimeTz`. When STI children declare one property
   * with different shapes, its type is the union of theirs. Re-run sync after
   * adding `@deco.Encrypted` or changing its shape.
   *
   * @param columnOrOptions - Either the backing column's name, or an options object:
   * - `column` — the backing column's name; if omitted, then 'encrypted' is prepended to the Pascal cased version of the decorated field
   * - `openapi` — the OpenAPI shape of the decorated property's value; if omitted, the property's shape is a string (see above)
   * @returns An Encrypted decorator
   */
  public Encrypted(
    this: Decorators<TD>,
    columnOrOptions?: DreamColumnNames<T> | EncryptedOptions<DreamColumnNames<T>>
  ) {
    return Encrypted(columnOrOptions)
  }

  /**
   * Declares the OpenAPI shape of a json, jsonb, json[] or jsonb[] column, once,
   * on the model. Every reader of the column's shape uses this declaration:
   * the `declaredShape` validation every save runs (see below), serializer
   * `.attribute` and `.delegatedAttribute` (which then need no `openapi`
   * option, and accept only a `description` in it) and, in Psychic,
   * request-body OpenAPI and `Params.for`.
   *
   * ```ts
   * class User extends ApplicationModel {
   *   @deco.JSON({
   *     type: 'object',
   *     properties: { theme: { type: 'string', enum: ['light', 'dark'] }, fontSize: 'integer' },
   *   })
   *   public preferences: DreamColumn<User, 'preferences'>
   * }
   *
   * // in the serializer, the shape comes from the model
   * DreamSerializer(User, user).attribute('preferences')
   * ```
   *
   * The shape describes the column's non-null value; whether the column may be
   * null comes from the column itself, so the shape may not include `null` (a
   * nullable column renders as the shape or null). On a json[] or jsonb[]
   * column, the shape describes each element of the array, and may include
   * `null` for an element that may be null.
   *
   * Every save (and `isValid`) checks the value the column would store against
   * the shape, with no coercion, whoever writes it (a request, the console, a
   * job, a seed or a factory). A string given for the column is stored as
   * already-encoded JSON text, so it is checked as the value it encodes, and
   * text that is not JSON fails. A value that does not match fails the
   * `declaredShape` validation, so the save throws a `ValidationError` naming
   * the column, including a save that changes only other columns of a record
   * loaded with such a value. A column left unset on a new record is not
   * checked, so its database default applies. `Query#update` with
   * `skipHooks: true`, which runs no validations, does not check it.
   *
   * The shape may not admit a string, on any column, including through an
   * `anyOf` or `oneOf` branch: Dream stores a string given for a json/jsonb
   * value as already-encoded JSON text, so a string value cannot be saved and
   * read back as that string. On a json[] or jsonb[] column, a string inside
   * an element that is an array is refused too, at any depth: such an array
   * is sent to the database as a further dimension of the column's array.
   * Declare an object, array, number, integer or boolean shape, or wrap the
   * string in an object. A shape whose own type is a string (`'string'`,
   * `{ type: 'string' }`, or a shorthand that expands to one: `'date'`,
   * `'date-time'`, `'datetime'`, `'time'`, `'timetz'`, `'bigint'`, `'uuid'`)
   * is a compile error, and every shape that admits a string is an error when
   * the app boots.
   *
   * Only a json/jsonb column may be decorated: decorating any other property is
   * a compile error, and, should one get past the types, an error when the
   * app boots (`DreamApp.init` checks the models against the generated
   * schema), as is a shape that includes `null` on a column that is not an
   * array. The commands that regenerate the schema (`sync`, `db:migrate`,
   * `g:migration`) skip that check, so a column can be added in a migration
   * and decorated in the same change. A property that is not a column
   * declares its shape with `@deco.Virtual` instead.
   *
   * The shape must compile into the validator (JSON Schema 2020-12, strict
   * types) Dream checks the column's value with: a `pattern` must be a valid
   * regular expression under the `u` flag, more than one non-null type is
   * declared with `anyOf` rather than a `type` array, and `properties` is
   * a map of property names to shapes. `DreamApp.init` compiles every
   * declared shape and throws on one that does not compile; the commands that
   * regenerate the schema skip that compile, and the error is then thrown when
   * the shape is first checked. The validator knows the `ajv-formats` formats
   * (`date`, `date-time`, `email`, `uuid`, …) and Dream's `decimal`,
   * `bigint`, `clock-time` (a time of day as `ClockTime` renders it, such as
   * `14:30:45.123456`) and `clock-time-tz` (the same with an optional `Z` or
   * `±HH:MM` offset, read as UTC without one); any other `format` is treated
   * as an annotation and accepts any value, including one an app adds through
   * Psychic's `ajvOptions.init`, which only the request and response
   * validators of that OpenAPI document or `@OpenAPI` endpoint check.
   *
   * The shape may not contain a reference (`$serializer`, `$serializable`,
   * `$schema` or `$ref`) at any depth: that is a compile error, and, should one
   * get past the types, an error when the models load at boot. To render the
   * column with a reference, leave it undecorated and declare its shape in the
   * serializer's `.attribute(column, { openapi })` and, in Psychic, the request
   * body's `combining`.
   *
   * Every type name in the shape, at any depth, must be one of Dream's
   * shorthands (`openapiShorthandPrimitiveTypes`, each also nullable as
   * `['<name>', 'null']`), and an object shape's `type` may also be
   * `'object'` or `'array'`. Any other name, such as a misspelled
   * `'interger'`, is a compile error, and, should one get past the types, an
   * error when the models load at boot that names the closest shorthand.
   *
   * The shape is required: a missing shape, or a value that is not one
   * (`null`, a number or a boolean), is a compile error, and, should one get
   * past the types, an error when the models load at boot.
   *
   * On an STI model, declare `@deco.JSON` on the STI base: the column belongs
   * to the table the base and its children share, so it has one shape, which
   * the base and every child use. Declaring `@deco.JSON` on an STI child throws
   * when the child class is defined.
   *
   * Sync writes the column's TypeScript type from the shape, into
   * `types/db.ts` and `types/dream.ts`, so the shape types the property
   * (`DreamColumn<User, 'preferences'>`), `new`, `create`, `update`,
   * `where`, a raw Kysely query of the column and, in Psychic, `paramsFor`.
   * The type follows the shape as the save checks it: an object's properties
   * are optional unless `required` lists them, and an object takes keys it
   * does not declare unless it declares `additionalProperties: false`; an
   * `enum` is a union of its values; `anyOf` and `oneOf` are unions and
   * `allOf` an intersection; a nullable column adds `| null`. A `date`,
   * `date-time` (or `datetime`), `time` or `timetz` string reads back as a
   * string (the value is stored as JSON), and a write also takes a
   * `CalendarDate` for a `date`, a `DateTime` for a `date-time`, a
   * `ClockTime` for a `time` and a `ClockTimeTz` for a `timetz`; a json[] or
   * jsonb[] column keeps an assigned value as that
   * JSON, as a json/jsonb column keeps JSON text, so the string reads back
   * before a save as well as after one. The readers that bypass the getter
   * (`getAttribute`, `getAttributes`, `changedAttributes`, `changes`,
   * `previousValueForAttribute`, `dirtyAttributes`) return the JSON text a
   * json/jsonb column's attribute holds, so they type the column as a string.
   * A raw Kysely write of JSON text takes a cast, and a raw Kysely write of a
   * top-level array must be JSON text, since node-postgres sends a JavaScript
   * array as a Postgres array, which a json/jsonb column refuses.
   *
   * After adding or removing `@deco.JSON`, or changing its shape, re-run sync
   * so the generated types and the serializer types follow it.
   *
   * @param shape - The OpenAPI shape (shorthand allowed) of the column's value, or of each element for an array column
   * @returns A JSON decorator
   */
  public JSON(
    this: Decorators<TD>,
    shape: JSONColumnShape
  ): JSONColumnDecorator<JsonDreamColumnNames<T> & string> {
    return JSONDecorator(shape)
  }

  /**
   * The Scope decorator decorates a static method that accepts
   * and returns a Dream Query.
   *
   * ```ts
   * class Collar {
   *   @deco.Scope({ default: true })
   *   public static hideHiddenCollars(query: Query<Collar>) {
   *     return query.where({ hidden: false })
   *   }
   * }
   * ```
   *
   * @param opts — optional options
   * @param opts.default - boolean: if true, then this scope will be applied to all queries involving this model
   * @returns A Scope decorator
   */
  public Scope(
    this: Decorators<TD>,
    opts: {
      /**
       * If `true`, this scope will be applied automatically to all queries involving this model.
       * Defaults to `false`.
       */
      default?: boolean
    } = {}
  ) {
    return Scope(opts)
  }

  /**
   * Marks an integer column as a sortable position: Dream keeps the positions of
   * every record in a sort scope contiguous, starting at 1, as records are
   * created, moved, destroyed and undestroyed. A concurrent write racing a
   * cascaded destroy or undestroy, under **Cascaded destroy and undestroy**
   * below, is the one thing that can leave a scope with a gap;
   * `Model.resort('position')` closes it.
   *
   * ```ts
   * class Post extends ApplicationModel {
   *   @deco.Sortable({ scope: 'user' })
   *   public position: number
   * }
   *
   * await post.update({ position: 2 }) // the records at 2 and above shift up
   * ```
   *
   * A position past the end of the scope is clamped to the end, and a position
   * below 1 — or none at all — lands the record at the end.
   *
   * **A save that changes the sort scope ignores a position given alongside it.**
   * The record lands at the end of the scope it moves into, whatever position the
   * same `update` supplied:
   *
   * ```ts
   * await post.update({ user: otherUser, position: 1 })
   * // post is now the last record in otherUser's scope, not the first
   * ```
   *
   * Move it in two saves to place it: `await post.update({ user: otherUser })`,
   * then `await post.update({ position: 1 })`.
   *
   * Sortable requires a query driver that supports advisory transaction locks —
   * the `PostgresQueryDriver` does — since a position write serializes the
   * writers of its sort scope on one, apart from the cascades described below.
   * This concurrency guarantee first shipped
   * in Dream 2.28.0 and begins only after every writer is running a lock-aware
   * release. During the first rolling deployment, older processes take no
   * advisory locks and can still race the upgraded processes.
   *
   * All participating Dream writers of one hot scope serialize. Ordinary saves
   * and destroys with `skipHooks`, direct query writes, raw SQL, and older
   * pre-lock Dream processes bypass Sortable maintenance and do not participate
   * in its locking protocol; a cascaded destroy or undestroy performs its
   * maintenance but does not participate either. A direct undestroy still
   * performs stabilized Sortable maintenance and acquires scope locks with
   * `skipHooks: true`; locked query
   * batches likewise acquire their scope locks during preflight, before any
   * per-record callbacks, even when those callbacks skip hooks. A waiter that
   * enters the protocol holds a pooled connection until the holder finishes or
   * `sortableScopeLockTimeout` expires; sustained contention can therefore
   * produce latency waves, timeouts, and pool starvation. Keep database work
   * inside the lock window short, and avoid cross-region database latency for
   * hot scopes.
   *
   * **Cascaded destroy and undestroy take no scope lock.** A record destroyed or
   * undestroyed because its owner was — reached through a `dependent: 'destroy'`
   * association, or through the undestroy that restores one — does its position
   * work without the advisory lock, so a cascade holds no lock per sort scope it
   * touches, however many scopes that is. Calling `destroy()` or `undestroy()`
   * on a record yourself is unchanged. Where the cascade is destroying the owner
   * of a sort scope — a `HasMany` whose foreign key is one of the field's scope
   * columns, with no condition and not `through`, not polymorphic, whose target
   * is not an STI child and declares no default scope other than
   * `@deco.SoftDelete` — every row of that scope goes with it, and the cascade
   * neither reads nor compacts it. Any other cascaded destroy compacts the
   * scope it vacates, and every cascaded undestroy appends at the end of its
   * scope, exactly as the direct operations do, only without the lock.
   *
   * Without the lock, a writer of the same sort scope during the cascade — a
   * create, a move, a destroy, a `resort` — is not kept out, which costs one of
   * two things. A gap: positions stay unique and correctly ordered, and
   * `Model.resort('position')` closes it. Or two live rows sharing a position,
   * which the deferrable unique constraint refuses when the later of the two
   * transactions reaches COMMIT — as a unique violation, or as a deadlock when
   * both reach it together — so nothing half-done commits and no commit hook
   * runs. A `destroy()` or `undestroy()` whose transaction Dream opened runs the
   * whole operation again on such a refusal, up to three times, before letting
   * the adapter's error escape. Inside a transaction you opened, that error is
   * your COMMIT failing: retry the transaction from the beginning, as for a
   * deadlock. The other writer can lose the same race and fail at its own
   * COMMIT instead, an ordinary `create` or `update` included, and Dream does
   * not run those again: a bounded, occasional failed request in one contended
   * scope is the deliberate price of cascades that hold no locks, where the
   * lock count would otherwise be set by the data. A sort scope with a
   * nullable column has no such backstop unless its constraint is declared
   * `NULLS NOT DISTINCT`, since a plain unique constraint never sees two NULLs
   * as equal.
   *
   * `SortableScopeDidNotStabilize` and `SortableScopeLockWaitTimedOut` are the
   * expected Dream errors an application may choose to retry. Database deadlocks
   * remain native adapter errors (for example PostgreSQL code `40P01` or MySQL
   * errno `1213`) so their driver fields and stacks remain intact. A database
   * deadlock aborts the whole transaction: retry by starting the transaction
   * again from the beginning, never by continuing it or retrying only the failed
   * statement. Recurrent deadlocks call for shorter transactions or a consistent
   * multi-resource acquisition order; they do not by themselves prove Sortable
   * caused the cycle.
   *
   * ```ts
   * import {
   *   SortableScopeDidNotStabilize,
   *   SortableScopeLockWaitTimedOut,
   * } from '@rvoh/dream/errors'
   *
   * const runTransaction = async () =>
   *   await ApplicationModel.transaction(async txn => {
   *     // bind every operation in the attempt to txn
   *   })
   *
   * try {
   *   await runTransaction()
   * } catch (error) {
   *   const adapterDeadlock =
   *     (error as { code?: string }).code === '40P01' ||
   *     (error as { errno?: number }).errno === 1213
   *   const retryable =
   *     error instanceof SortableScopeDidNotStabilize ||
   *     error instanceof SortableScopeLockWaitTimedOut ||
   *     adapterDeadlock
   *   if (!retryable) throw error
   *
   *   await runTransaction() // one whole-transaction retry
   * }
   * ```
   *
   * NOTE: the Sortable decorator may be used on an STI base class, but not on
   * an STI child: positions are kept across every row of the table the base
   * and its children share, so declaring `@deco.Sortable` on an STI child
   * throws when the child class is defined. For a separate position list per
   * STI type, declare it on the base with `scope: 'type'`.
   *
   * @param opts - Configuration options for the sortable decorator
   * @param opts.scope - The column, association, or combination thereof which you would like to restrict the incrementing logic to. Can be a single column name, a single belongs-to association name, or an array of column/association names
   * @returns A Sortable decorator
   */
  public Sortable(this: Decorators<TD>, opts?: SortableOptions<T>) {
    return Sortable(opts)
  }

  /**
   * The Validate decorator decorates a method to run
   * before saving a model to the database.
   *
   *
   * ```ts
   * class Sandbag {
   *   @deco.Validate()
   *   public validateWeight(this: Sandbag) {
   *     if (!this.weight) return
   *
   *     const undefinedOrNull: any[] = [undefined, null]
   *     if (!undefinedOrNull.includes(this.weightKgs))
   *       this.addError('weight', 'cannot include weightKgs AND weight')
   *     if (!undefinedOrNull.includes(this.weightTons))
   *       this.addError('weight', 'cannot include weightTons AND weight')
   *   }
   * }
   * ```
   *
   * @returns A Validate decorator
   */
  public Validate(this: Decorators<TD>) {
    return Validate()
  }

  /**
   * The Validates decorator decorates a field to validate
   * according to the specified validator and options.
   *
   *
   * ```ts
   * class Balloon {
   *   @deco.Validates('numericality', { min: 0, max: 100 })
   *   public volume: DreamColumn<Balloon, 'volume'>
   * }
   * ```
   *
   * `'declaredShape'` and `'requiredBelongsTo'` are not declared here:
   * `@deco.JSON` and `@deco.Encrypted` register `'declaredShape'`, checking
   * the property's value against the shape they declare, and a
   * `@deco.BelongsTo` registers `'requiredBelongsTo'` unless it is declared
   * `optional: true` (to require the association, drop `optional: true`).
   * Declaring either is a compile error, and, should one get past the types,
   * an error when the models load at boot.
   *
   * @param type — the type of validation
   * @param args — optional arguments specific to the type of validation
   * @returns A Validates decorator
   */
  public Validates<
    VT extends DeclarableValidationType,
    VTArgs extends VT extends 'numericality'
      ? {
          /** The minimum allowed value (inclusive). */
          min?: number
          /** The maximum allowed value (inclusive). */
          max?: number
        }
      : VT extends 'length'
        ? {
            /** The minimum allowed length (inclusive). */
            min: number
            /** The maximum allowed length (inclusive). */
            max?: number
          }
        : VT extends 'contains'
          ? string | RegExp
          : never,
  >(this: Decorators<TD>, type: VT, args?: VTArgs): any {
    return Validates(type, args)
  }

  /**
   * The Virtual decorator enables setting of fields as if they
   * corresponded to columns in the model's table so they can
   * be passed to new, create, and update.
   *
   * For example, in the first example, below, one could call
   * `await bodyMeasurement.update({ lbs 180.1 })`, and `180.1` will be
   * passed into the `lbs` setter, which then translates lbs
   * to grams to be stored in the `grams` column in the metrics
   * table.
   *
   * And in the second example, below, one could call
   * `await user.update({ password })`, and, in the BeforeSave
   * lifecycle hook, the password would be hashed into
   * `hashedPassword`. (This is just an example to illustrate
   * using the Virtual decorator on a simple field; it might be
   * better design to use the getter/setter pattern for password,
   * with the getter simply returning `undefined`.)
   *
   *
   * ```ts
   * class BodyMeasurement {
   *   @deco.Virtual('number')
   *   public get lbs() {
   *     const self: User = this
   *     return gramsToLbs(self.getAttribute('grams') ?? 0)
   *   }
   *
   *   public set lbs(lbs: number) {
   *     const self: User = this
   *     self.setAttribute('grams', lbsToGrams(lbs))
   *   }
   *
   *   @deco.Virtual('number')
   *   public get kilograms() {
   *     const self: User = this
   *     return gramsToKilograms(self.getAttribute('grams') ?? 0)
   *   }
   *
   *   public set kilograms(kg: number) {
   *     const self: User = this
   *     self.setAttribute('grams', kilogramsToGrams(kg))
   *   }
   * }
   * ```
   *
   *
   * ```ts
   * class User {
   *   @deco.Virtual('string')
   *   public password: string
   *
   *   @deco.BeforeSave()
   *   public hasPassword() {
   *     this.setAttribute('hashedPassword', preferredHashingAlgorithm(this.password))
   *   }
   * }
   * ```
   *
   * The shape must compile into the validator (JSON Schema 2020-12, strict
   * types) Dream checks the property's value with: a `pattern` must be a valid
   * regular expression under the `u` flag, more than one non-null type is
   * declared with `anyOf` rather than a `type` array, and `properties` is
   * a map of property names to shapes. `DreamApp.init` compiles every
   * declared shape and throws on one that does not compile; the commands that
   * regenerate the schema skip that compile, and the error is then thrown when
   * the shape is first checked.
   *
   * The shape may not contain a reference (`$serializer`, `$serializable`,
   * `$schema` or `$ref`) at any depth: that is a compile error, and, should one
   * get past the types, an error when the models load at boot. To render the
   * property with a reference, declare a shape without one here (such as
   * `'json'`) and the shape that uses the reference in the serializer's
   * `.attribute(name, { openapi })` and, in Psychic, the request body's
   * `combining`.
   *
   * Every type name in the shape, at any depth, must be one of Dream's
   * shorthands (`openapiShorthandPrimitiveTypes`, each also nullable as
   * `['<name>', 'null']`), and an object shape's `type` may also be
   * `'object'` or `'array'`. Any other name, such as a misspelled
   * `'interger'`, is a compile error, and, should one get past the types, an
   * error when the models load at boot that names the closest shorthand.
   *
   * The shape is required: a missing shape, or a value that is not one
   * (`null`, a number or a boolean), is a compile error, and, should one get
   * past the types, an error when the models load at boot.
   *
   * @param openapi - Required. The OpenAPI shape that defines both the serializer OpenAPI shape and request body OpenAPI shape (in Psychic)
   * @returns A Virtual decorator
   */
  public Virtual(this: Decorators<TD>, openapi: VirtualAttributeShape) {
    return Virtual(openapi)
  }

  /**
   * BeforeCreate decorator
   *
   * Runs the decorated method when a new record is saved, before any
   * BeforeSave hooks and before the save-time validation check. A hook
   * can therefore set a value a validation requires, such as a required
   * BelongsTo foreign key, and the save succeeds. Saving with
   * `skipHooks: true` skips the hook but still validates.
   *
   * `isValid` and `isInvalid` run no hooks, so they can report invalid
   * for a record this hook would complete.
   *
   * ```ts
   * class User {
   *   @deco.BeforeCreate()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * @returns The BeforeCreate decorator
   *
   */
  public BeforeCreate(this: Decorators<TD>, opts?: BeforeHookOpts<T>) {
    return BeforeCreate<T>(opts)
  }

  /**
   * BeforeSave decorator
   *
   * Runs the decorated method when a record is saved, whether new or
   * already persisted, after any BeforeCreate or BeforeUpdate hooks and
   * before the save-time validation check. A hook can therefore set a
   * value a validation requires, such as a required BelongsTo foreign
   * key, and the save succeeds. Saving with `skipHooks: true` skips the
   * hook but still validates.
   *
   * `isValid` and `isInvalid` run no hooks, so they can report invalid
   * for a record this hook would complete.
   *
   * ```ts
   * class User {
   *   @deco.BeforeSave()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * @returns The BeforeSave decorator
   *
   */
  public BeforeSave(this: Decorators<TD>, opts?: BeforeHookOpts<T>) {
    return BeforeSave<T>(opts)
  }

  /**
   * BeforeUpdate decorator
   *
   * Runs the decorated method when an already-persisted record is saved,
   * before any BeforeSave hooks and before the save-time validation
   * check. A hook can therefore set a value a validation requires, such
   * as a required BelongsTo foreign key, and the save succeeds. Saving
   * with `skipHooks: true` skips the hook but still validates.
   *
   * `isValid` and `isInvalid` run no hooks, so they can report invalid
   * for a record this hook would complete.
   *
   * ```ts
   * class User {
   *   @deco.BeforeUpdate()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * @returns The BeforeUpdate decorator
   *
   */
  public BeforeUpdate(this: Decorators<TD>, opts?: BeforeHookOpts<T>) {
    return BeforeUpdate<T>(opts)
  }

  /**
   * BeforeDestroy decorator
   *
   * ```ts
   * class User {
   *   @deco.BeforeDestroy()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * @returns The BeforeDestroy decorator
   */
  public BeforeDestroy(this: Decorators<TD>) {
    return BeforeDestroy()
  }

  /**
   * AfterCreate decorator
   *
   * ```ts
   * class User {
   *   @deco.AfterCreate()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * @returns The AfterCreate decorator
   *
   */
  public AfterCreate(this: Decorators<TD>, opts?: AfterHookOpts<T>) {
    return AfterCreate<T>(opts)
  }

  /**
   * AfterCreateCommit decorator
   *
   * ```ts
   * class User {
   *   @deco.AfterCreateCommit()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * The decorated method is called with no argument, once the
   * transaction has committed, so declaring a parameter on it is a
   * compile error. A subclass override of the method that is not itself
   * decorated is not checked; it is still called with no argument.
   *
   * @returns The AfterCreateCommit decorator
   */
  public AfterCreateCommit(this: Decorators<TD>, opts?: AfterHookOpts<T>) {
    return AfterCreateCommit<T>(opts)
  }

  /**
   * AfterSave decorator
   *
   * ```ts
   * class User {
   *   @deco.AfterSave()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * @returns The AfterSave decorator
   *
   */
  public AfterSave(this: Decorators<TD>, opts?: AfterHookOpts<T>) {
    return AfterSave<T>(opts)
  }

  /**
   * AfterSaveCommit decorator
   *
   * ```ts
   * class User {
   *   @deco.AfterSaveCommit()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * The decorated method is called with no argument, once the
   * transaction has committed, so declaring a parameter on it is a
   * compile error. A subclass override of the method that is not itself
   * decorated is not checked; it is still called with no argument.
   *
   * @returns The AfterSaveCommit decorator
   *
   */
  public AfterSaveCommit(this: Decorators<TD>, opts?: AfterHookOpts<T>) {
    return AfterSaveCommit<T>(opts)
  }

  /**
   * AfterUpdate decorator
   *
   * ```ts
   * class User {
   *   @deco.AfterUpdate()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * @returns The AfterUpdate decorator
   *
   */
  public AfterUpdate(this: Decorators<TD>, opts?: AfterHookOpts<T>) {
    return AfterUpdate<T>(opts)
  }

  /**
   * AfterUpdateCommit decorator
   *
   * ```ts
   * class User {
   *   @deco.AfterUpdateCommit()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * The decorated method is called with no argument, once the
   * transaction has committed, so declaring a parameter on it is a
   * compile error. A subclass override of the method that is not itself
   * decorated is not checked; it is still called with no argument.
   *
   * @returns The AfterUpdateCommit decorator
   *
   */
  public AfterUpdateCommit(this: Decorators<TD>, opts?: AfterHookOpts<T>) {
    return AfterUpdateCommit<T>(opts)
  }

  /**
   * AfterDestroy decorator
   *
   * ```ts
   * class User {
   *   @deco.AfterDestroy()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * @returns The AfterDestroy decorator
   *
   */
  public AfterDestroy(this: Decorators<TD>) {
    return AfterDestroy()
  }

  /**
   * AfterDestroyCommit decorator
   *
   * ```ts
   * class User {
   *   @deco.AfterDestroyCommit()
   *   public doSomething() {
   *     console.log('hi!')
   *   }
   * }
   * ```
   *
   * The decorated method is called with no argument, once the
   * transaction has committed, so declaring a parameter on it is a
   * compile error. A subclass override of the method that is not itself
   * decorated is not checked; it is still called with no argument.
   *
   * @returns The AfterDestroyCommit decorator
   *
   */
  public AfterDestroyCommit(this: Decorators<TD>) {
    return AfterDestroyCommit()
  }
}
