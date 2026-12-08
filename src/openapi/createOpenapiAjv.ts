import { Ajv2020 } from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'

/**
 * @internal
 *
 * The options `createOpenapiAjv` passes to AJV's constructor, over its
 * defaults.
 */
export type OpenapiAjvOptions = ConstructorParameters<typeof Ajv2020>[0]

/**
 * @internal
 *
 * The AJV instance `createOpenapiAjv` returns.
 */
export type OpenapiAjv = Ajv2020

/**
 * @internal
 *
 * Builds the AJV instance every OpenAPI schema is checked with, Dream's
 * declared-shape checker and Psychic's request and response validators alike,
 * so the formats an OpenAPI shape names are defined once: JSON Schema 2020-12,
 * the `ajv-formats` formats (`date`, `date-time`, `email`, `uuid`, …), and
 * Dream's own formats: `decimal` and `bigint`, which check a string's digits,
 * and `clock-time` and `clock-time-tz`, which check a time of day the way
 * `ClockTime` and `ClockTimeTz` read and render it.
 *
 * `clock-time` accepts `HH:mm`, `HH:mm:ss` and `HH:mm:ss` with one to six
 * fraction digits (hours 00–23, so no `24:00` and no leap second), and no
 * offset, which `ClockTime` would drop. `clock-time-tz` accepts the same,
 * followed optionally by `Z` or a `±HH:MM` offset within Postgres's ±15:59;
 * without one, `ClockTimeTz` reads the time as UTC. Both accept what
 * `toISO()` and `toJSON()` render (for `clock-time-tz`, at an offset in that
 * range); neither accepts the compact `143045` style, and neither changes the
 * `ajv-formats` `time` format.
 *
 * Those are the only formats Dream's declared-shape checker knows. A format an
 * app adds through Psychic's `ajvOptions.init` (on an OpenAPI document or an
 * `@OpenAPI` endpoint) is added only to the instance Psychic builds for that
 * endpoint's request and response validators. Under `strict: false`, AJV
 * treats a format it does not know as an annotation, logging a warning when it
 * compiles the schema, so the declared-shape check accepts any value for it.
 *
 * Defaults: no coercion, no removal of additional properties, defaults
 * applied, the first error only, formats validated, and `strict: false` with
 * `strictTypes: true`, so OpenAPI keywords JSON Schema does not know (such as
 * `example`) are ignored. `options` override them.
 */
export default function createOpenapiAjv(options: OpenapiAjvOptions = {}): OpenapiAjv {
  const ajv = new Ajv2020({
    removeAdditional: false,
    useDefaults: true,
    strict: false,
    coerceTypes: false,
    strictTypes: true,
    allErrors: false,
    validateFormats: true, // Enable format validation for date-time, email, etc.
    ...options,
  })

  // unfortunately, the Node16 resolution does not play
  // nicely with the addFormats function, since it is
  // stuck in commonjs. Typescript cannot resolve types
  // correctly, but after building and being consumed
  // on the other side of a build, this is the only
  // way to actually call the addFormats function without
  // it breaking.
  ;(addFormats as unknown as (ajv: unknown) => void)(ajv)

  ajv.addFormat('decimal', {
    type: 'string',
    validate: data => DECIMAL_REGEX.test(data),
  })

  ajv.addFormat('bigint', {
    type: 'string',
    validate: data => BIGINT_REGEX.test(data),
  })

  ajv.addFormat('clock-time', {
    type: 'string',
    validate: data => CLOCK_TIME_REGEX.test(data),
  })

  ajv.addFormat('clock-time-tz', {
    type: 'string',
    validate: data => CLOCK_TIME_TZ_REGEX.test(data),
  })

  return ajv
}

// Each runs on strings a client submits, so each must match in linear time:
// no digit may be matchable by two adjacent quantifiers (as in `\d+\.?\d*`,
// which backtracks quadratically on a long run of digits that does not match)
const DECIMAL_REGEX = /^-?(\d+(\.\d*)?|\.\d+)$/
const BIGINT_REGEX = /^-?\d+(\.0*)?$/
const CLOCK_TIME_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?$/
const CLOCK_TIME_TZ_REGEX =
  /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?(?:Z|[+-](?:0\d|1[0-5]):[0-5]\d)?$/
