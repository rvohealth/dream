import { openapiShorthandPrimitiveTypes } from '../../dream/constants.js'
import isOpenapiShorthand from '../../openapi/isOpenapiShorthand.js'
import closestName from './closestName.js'

const COMBINATOR_KEYS = ['anyOf', 'oneOf', 'allOf'] as const

/**
 * The names an object shape's `type` may hold besides Dream's shorthands.
 */
const OBJECT_SHAPE_TYPE_NAMES = ['object', 'array'] as const

export interface UnrecognizedOpenapiTypeName {
  /**
   * The name Dream does not recognize, such as `'interger'`
   */
  typeName: string
  /**
   * Where in the shape the name is, e.g. `properties.count.items`, ending in
   * `type` when the name is an object shape's `type`; an empty string for the
   * shape itself.
   */
  path: string
  /**
   * Whether the name is an object shape's `type`, where `'object'` and
   * `'array'` are recognized as well as Dream's shorthands
   */
  inTypeKeyword: boolean
  /**
   * The recognized name nearest the unrecognized one, when one is near
   * enough to be a likely slip (`'integer'` for `'interger'`)
   */
  closestRecognizedName: string | null
}

/**
 * Finds the first type name Dream does not recognize at any depth of a
 * model-declared OpenAPI shape, the runtime counterpart of the shorthand
 * types for a shape that got past them (a cast, an `as const` constant, or
 * JavaScript). Expanding the shape would read such a name as any object, or
 * fail to compile it with a message that does not say what to declare.
 *
 * A type name is recognized when it is one of Dream's OpenAPI shorthands
 * (`openapiShorthandPrimitiveTypes`), read as `isOpenapiShorthand` reads a
 * name; an object shape's `type` may also be `'object'` or `'array'`. A
 * string standing for a whole shape, each member of an array standing for one
 * (a nullable shorthand such as `['integer', 'null']`), and each member of an
 * object shape's `type` array is judged on its own, so an array that names
 * only recognized types but is not a nullable shorthand (`['string',
 * 'integer']`) is left to the expansion and compile, which refuse it.
 *
 * It looks where the expansion reads a shape: the shape itself, each `anyOf`,
 * `oneOf` and `allOf` branch, `items`, `additionalProperties`, and each value
 * of `properties`, whose keys are always property names (a property named
 * `oneOf` is a property, never a composition). A `format` is never a type
 * name.
 */
export default function findUnrecognizedOpenapiTypeName(
  shape: unknown,
  path: string = ''
): UnrecognizedOpenapiTypeName | null {
  if (typeof shape === 'string') return unrecognizedName(shape, path, false)

  if (Array.isArray(shape)) return firstUnrecognizedName(shape, path, false)

  if (!isObject(shape)) return null

  const typePath = joinPath(path, 'type')
  const ownType = shape.type
  const ownTypeProblem =
    typeof ownType === 'string'
      ? unrecognizedName(ownType, typePath, true)
      : Array.isArray(ownType)
        ? firstUnrecognizedName(ownType, typePath, true)
        : null
  if (ownTypeProblem) return ownTypeProblem

  for (const combinatorKey of COMBINATOR_KEYS) {
    const branches = shape[combinatorKey]
    if (!Array.isArray(branches)) continue

    for (let index = 0; index < branches.length; index++) {
      const branchProblem = findUnrecognizedOpenapiTypeName(
        branches[index],
        joinPath(path, `${combinatorKey}[${index}]`)
      )
      if (branchProblem) return branchProblem
    }
  }

  const nestedProblem =
    findUnrecognizedOpenapiTypeName(shape.items, joinPath(path, 'items')) ??
    findUnrecognizedOpenapiTypeName(shape.additionalProperties, joinPath(path, 'additionalProperties'))
  if (nestedProblem) return nestedProblem

  const properties = shape.properties
  if (!isObject(properties)) return null

  for (const [propertyName, propertyShape] of Object.entries(properties)) {
    const propertyProblem = findUnrecognizedOpenapiTypeName(
      propertyShape,
      joinPath(path, `properties.${propertyName}`)
    )
    if (propertyProblem) return propertyProblem
  }

  return null
}

function firstUnrecognizedName(
  names: unknown[],
  path: string,
  inTypeKeyword: boolean
): UnrecognizedOpenapiTypeName | null {
  for (const name of names) {
    if (typeof name !== 'string') continue
    const problem = unrecognizedName(name, path, inTypeKeyword)
    if (problem) return problem
  }
  return null
}

function unrecognizedName(
  name: string,
  path: string,
  inTypeKeyword: boolean
): UnrecognizedOpenapiTypeName | null {
  if (isOpenapiShorthand(name)) return null
  if (inTypeKeyword && (OBJECT_SHAPE_TYPE_NAMES as readonly string[]).includes(name)) return null

  return {
    typeName: name,
    path,
    inTypeKeyword,
    closestRecognizedName: closestName(name, recognizedTypeNames(inTypeKeyword)),
  }
}

/**
 * The type names recognized where a name sits: Dream's shorthands, and, in
 * an object shape's `type`, `'object'` and `'array'` too.
 */
export function recognizedTypeNames(inTypeKeyword: boolean): readonly string[] {
  return inTypeKeyword
    ? [...openapiShorthandPrimitiveTypes, ...OBJECT_SHAPE_TYPE_NAMES]
    : openapiShorthandPrimitiveTypes
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function joinPath(path: string, segment: string) {
  return path === '' ? segment : `${path}.${segment}`
}
