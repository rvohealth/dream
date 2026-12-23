import Dream from '../../Dream.js'
import DreamSerializerBuilder from '../builders/DreamSerializerBuilder.js'
import ObjectSerializerBuilder from '../builders/ObjectSerializerBuilder.js'
import type { SerializerRendererOpts } from '../SerializerRenderer.js'

/**
 * @internal
 *
 * A Dream model or view model found by `renderSerializerBuilders`, described
 * for an error message: where it sits inside the data it was given, what kind
 * of value it is, and its class name. Dream's serializer renderer and Psychic
 * build their errors from these fields, so both describe the same value in
 * the same words.
 */
export interface UnrenderedSerializerValue {
  /**
   * where the value sits inside the data (e.g. `results[0].user`, or
   * `results[0]["odd key"]` for a key that is not an identifier), starting
   * from the path given; empty when it is the data itself and no path was
   * given. A quoted key escapes control characters, line and paragraph
   * separators and bidirectional text controls as `\uXXXX`, so the path
   * reads in a log as the keys it names. Since the keys may be stored or
   * submitted strings, a path longer than 120 characters is cut to its first
   * 120, followed by `…`.
   */
  path: string

  /**
   * what the value is, as an error message says it: `'a Dream model'` for an
   * instance of a Dream model, `'a view model'` for any other object with
   * truthy `serializers`
   */
  kind: 'a Dream model' | 'a view model'

  /**
   * the name of the value's class, without the leading `_` esbuild gives some
   * class names (see `Dream.sanitizedName`), or `'anonymous'` for a class
   * with no name
   */
  className: string

  /**
   * the value itself. Kept for callers that read it; prefer `kind` and
   * `className`, and never log or send it: its own fields are what must not
   * be sent or logged
   */
  value: object
}

/**
 * @internal
 *
 * Renders every serializer builder in the data, whether it is the data itself
 * or nested at any depth inside plain objects (whose prototype is
 * `Object.prototype` or `null`) and arrays, with the given passthrough data
 * and render options. A rendered builder's output is not searched: the
 * serializer renderer refuses a model in an attribute's value, so a render
 * never holds one.
 *
 * The data given is not changed: a plain object or array is copied only when
 * something inside it was rendered, and anything else is returned as is. A
 * plain object or array reached more than once, through a shared reference or
 * a cycle, is searched once. Every place a shared reference reaches gets the
 * same copy; a reference back to an object that holds it (a cycle) keeps the
 * original object.
 *
 * A Dream model, or a view model (an object other than a plain object or
 * array with truthy `serializers`), found in the data is not rendered, and
 * neither is anything else: the data is searched before any builder is
 * rendered, so when it holds a model, no builder renders, the data is
 * returned as given, and the first model found (depth first, in key and index
 * order) is returned as `unrendered`, described by its path, kind and class
 * name (see `UnrenderedSerializerValue`), for the caller to refuse.
 *
 * Any other object, a class instance such as a `DateTime`, `CalendarDate`,
 * `ClockTime` or `Date`, is returned untouched, and what it holds is not
 * looked at.
 *
 * Called by Dream's serializer renderer for each attribute value that is an
 * object, and by Psychic for the data a response is given.
 */
export default function renderSerializerBuilders(
  data: unknown,
  passthrough: object = {},
  renderOpts: SerializerRendererOpts = {},
  path: string = ''
): { data: unknown; unrendered: UnrenderedSerializerValue | null } {
  if (data === null || typeof data !== 'object') return { data, unrendered: null }

  // two loops: the search collects the builders and stops at the first model,
  // rendering and copying nothing; the render loop runs only when the search
  // found builders and no model. Almost all data holds neither, so it is searched and
  // returned as given, without reaching any of the copying code
  const search = searchData(data, path)
  const rendersSomething = search.unrendered === null && search.builders.length > 0
  return {
    data: rendersSomething ? renderFound(data, search, passthrough, renderOpts) : data,
    unrendered: search.unrendered,
  }
}

// an object the search reached, with the record of the plain object or array
// that holds it (null for the data itself) and its key there. Following
// `parent` gives the path from the data down to the object
interface Reached {
  value: object
  parent: Reached | null
  key: string | number
}

interface Search {
  // in the order they were reached, which is the order they are rendered
  builders: Reached[]
  // a plain object or array reached again, through a shared reference or a
  // cycle, in the order reached; its first record is the one whose children
  // were searched, and the revisit pass in `renderFound` reads these
  revisits: Reached[]
  unrendered: UnrenderedSerializerValue | null
}

// the first loop: a depth-first search, with a stack of its own rather than by
// recursion, so data nested as deep as JSON-encoding accepts does not overflow
// the call stack. It renders and copies nothing, and stops at the first model
// it finds, so data holding a model has no builder rendered
function searchData(data: object, path: string): Search {
  const search: Search = { builders: [], revisits: [], unrendered: null }
  const stack: Reached[] = [{ value: data, parent: null, key: '' }]
  // created on the first plain object or array, so data holding none
  // allocates no set
  let visited: Set<object> | null = null

  while (stack.length > 0 && search.unrendered === null) {
    const reached = stack.pop()!
    const value = reached.value

    if (Array.isArray(value) || isPlainObject(value)) {
      visited ??= new Set()
      if (visited.has(value)) search.revisits.push(reached)
      else {
        visited.add(value)
        pushChildren(reached, stack)
      }
    } else if (value instanceof DreamSerializerBuilder || value instanceof ObjectSerializerBuilder) {
      search.builders.push(reached)
    } else if (value instanceof Dream || (value as { serializers?: unknown }).serializers) {
      search.unrendered = describeUnrendered(reached, path)
    }
  }

  return search
}

// the path names keys in the data, which may be stored or submitted strings
const MAX_PATH_LENGTH = 120

// describes the model or view model the search stopped at; built only when one
// is found
function describeUnrendered(reached: Reached, basePath: string): UnrenderedSerializerValue {
  const value = reached.value
  const path = pathTo(reached, basePath)
  const isDream = value instanceof Dream
  const constructor = value.constructor as typeof Dream | undefined
  // a view model's class goes through esbuild as a model's does, so it may
  // carry the same leading `_`, which is stripped as `sanitizedName` strips it.
  // A view model's class is the application's, and a static may make its
  // `name` something other than a string
  const name: unknown = constructor?.name
  const className = isDream
    ? constructor?.sanitizedName
    : typeof name === 'string'
      ? name.replace(/^_/, '')
      : undefined

  return {
    path: path.length > MAX_PATH_LENGTH ? `${path.slice(0, MAX_PATH_LENGTH)}…` : path,
    kind: isDream ? 'a Dream model' : 'a view model',
    className: className || 'anonymous',
    value,
  }
}

// pushes each object a plain object or array holds, last first, so they are
// popped, and searched, in key and index order. A primitive is not pushed:
// there is nothing in it to render
function pushChildren(reached: Reached, stack: Reached[]) {
  const value = reached.value as Record<string | number, unknown>
  const keys: (string | number)[] | null = Array.isArray(value) ? null : Object.keys(value)
  const size = keys ? keys.length : (value as unknown as unknown[]).length

  for (let index = size - 1; index >= 0; index--) {
    const key = keys ? keys[index]! : index
    const child = value[key]
    if (child !== null && typeof child === 'object') stack.push({ value: child, parent: reached, key })
  }
}

// the second loop, run only when the search found builders and no model:
// renders each builder where it was reached, once for each place it was
// reached, and puts its output in copies of the plain objects and arrays on
// the path from the data down to it. Then gives each revisited plain object or
// array that was copied its copy in the places that reached it again
function renderFound(
  data: object,
  search: Search,
  passthrough: object,
  renderOpts: SerializerRendererOpts
): unknown {
  // maps each plain object or array copied to its copy
  const copies = new Map<object, Container>()
  let renderedData: unknown = data

  for (const builder of search.builders) {
    const output = (builder.value as DreamSerializerBuilder<any, any>).render(passthrough, renderOpts)
    if (builder.parent === null) renderedData = output
    else placeUpward(builder, output, copies)
  }

  // the revisit pass. A shared plain object or array was searched, and so
  // copied, only along the path that reached it first; each place that
  // reached it again is given the same copy here, copying the path down to
  // that place as well.
  //
  // One pass, in the order the revisits were reached, is enough. A revisit
  // that comes from outside its value is reached only after the search of
  // that value finished, so every builder and revisit inside the value, which
  // decide whether it has a copy, came before it in this pass or in the
  // builders loop above.
  //
  // A revisit from inside its own value, a cycle's back edge, keeps the
  // original. It is reached before the search of its value finished, so the
  // order above does not hold for it, and whether its value has a copy yet
  // would depend on where in the value the back edge sits. Keeping the
  // original is the same for every back edge, and data with a cycle is
  // refused by JSON-encoding anyway
  for (const revisit of search.revisits) {
    const copy = copies.get(revisit.value)
    if (copy && !isHeldBy(revisit.parent, revisit.value)) placeUpward(revisit, copy, copies)
  }

  return copies.get(data) ?? renderedData
}

type Container = unknown[] | Record<string, unknown>

// puts a replacement in a copy of the plain object or array holding it, and
// that copy in a copy of its holder, on up the path, stopping after the first
// holder that already had a copy: a copy is always put in its holder's copy
// when it is made, so that holder's own holders already hold it
function placeUpward(reached: Reached, replacement: unknown, copies: Map<object, Container>) {
  let child = reached
  let childReplacement = replacement
  let linked = false

  while (child.parent !== null && !linked) {
    const parent = child.parent
    const existing = copies.get(parent.value)
    const copy = existing ?? copyOf(parent.value)
    put(copy, child.key, childReplacement)
    copies.set(parent.value, copy)

    linked = existing !== undefined
    child = parent
    childReplacement = copy
  }
}

// whether `value` is the value of `reached` or of a record on the path above
// it, i.e. whether a revisit of `value` from `reached` is a cycle's back edge
function isHeldBy(reached: Reached | null, value: object) {
  let step = reached
  while (step !== null && step.value !== value) step = step.parent
  return step !== null
}

// the path to a reached value, from its holders' keys (the data itself adds
// no step); built only when a model is found
function pathTo(reached: Reached, base: string) {
  const keys: (string | number)[] = []
  for (let step = reached; step.parent !== null; step = step.parent) keys.push(step.key)
  return keys.reverse().reduce<string>(joinPath, base)
}

function copyOf(container: object): Container {
  return Array.isArray(container)
    ? [...(container as unknown[])]
    : copyOfPlainObject(container as Record<string, unknown>)
}

function put(copy: Container, key: string | number, value: unknown) {
  if (Array.isArray(copy)) copy[key as number] = value
  // defined, not assigned, so a key named `__proto__` stays a key
  else Object.defineProperty(copy, key, { value, writable: true, enumerable: true, configurable: true })
}

// keeps the prototype (`Object.prototype` or `null`) and copies each property
// as defined, never through a setter, so a key named `__proto__` stays a key.
// The copy is the render's own, so it does not keep a frozen or sealed
// object's locks, which would refuse the rendered value
function copyOfPlainObject(record: Record<string, unknown>) {
  const descriptors = Object.getOwnPropertyDescriptors(record)
  for (const descriptor of Object.values(descriptors)) {
    descriptor.configurable = true
    if ('value' in descriptor) descriptor.writable = true
  }
  return Object.create(Object.getPrototypeOf(record) as object | null, descriptors) as Record<string, unknown>
}

function isPlainObject(value: object) {
  const prototype = Object.getPrototypeOf(value) as unknown
  return prototype === Object.prototype || prototype === null
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/

// JSON.stringify escapes the C0 controls; these are the rest of what could add
// a line to a log, or reorder how it reads: DEL and the C1 controls, line and
// paragraph separators, and the bidirectional text controls
const ESCAPED_IN_QUOTED_KEY = /[\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g

function joinPath(path: string, key: string | number) {
  if (typeof key === 'number') return `${path}[${key}]`
  if (IDENTIFIER.test(key)) return path ? `${path}.${key}` : key

  const quoted = JSON.stringify(key).replace(
    ESCAPED_IN_QUOTED_KEY,
    char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`
  )
  return `${path}[${quoted}]`
}
