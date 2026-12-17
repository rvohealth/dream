import Dream from '../../Dream.js'
import DreamSerializerBuilder from '../builders/DreamSerializerBuilder.js'
import ObjectSerializerBuilder from '../builders/ObjectSerializerBuilder.js'
import type { SerializerRendererOpts } from '../SerializerRenderer.js'

/**
 * @internal
 *
 * A Dream model or view model found by `renderSerializerBuilders`, with its
 * path inside the data it was given.
 */
export interface UnrenderedSerializerValue {
  /**
   * where the value sits inside the data (e.g. `results[0].user`, or
   * `results[0]["odd key"]` for a key that is not an identifier), starting
   * from the path given; empty when it is the data itself and no path was
   * given. A quoted key escapes control characters, line and paragraph
   * separators and bidirectional text controls as `\uXXXX`, so the path
   * reads in a log as the keys it names.
   */
  path: string
  value: object
}

/**
 * @internal
 *
 * Renders every serializer builder in the data, whether it is the data itself
 * or nested at any depth inside plain objects (whose prototype is
 * `Object.prototype` or `null`) and arrays, with the given passthrough data
 * and render options. A rendered builder's output is not walked: the
 * serializer renderer refuses a model in an attribute's value, so a render
 * never holds one.
 *
 * The data given is not changed: a plain object or array is copied only when
 * something inside it was rendered, and anything else is returned as is. A
 * plain object or array reached more than once, through a shared reference or
 * a cycle, is walked once.
 *
 * A Dream model, or a view model (an object other than a plain object or
 * array with truthy `serializers`), found in the data is not rendered: the
 * first one found is returned as `unrendered`, for the caller to refuse.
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

  const walk: Walk = { passthrough, renderOpts, path, keys: [], walked: null, unrendered: null }
  const rendered = walkData(data, walk)
  return { data: rendered, unrendered: walk.unrendered }
}

// the state of one call to renderSerializerBuilders; the walk is a module
// function rather than a closure, so a call allocates no function
interface Walk {
  passthrough: object
  renderOpts: SerializerRendererOpts
  path: string
  // the keys and indexes leading to the value being walked; joined into a
  // path only when a model is found, so a walk that finds none builds no path
  keys: (string | number)[]
  // created on the first plain object or array: maps each one walked to the
  // result of its walk (to itself while that walk is unfinished, i.e. in a
  // cycle, which JSON-encoding refuses anyway)
  walked: Map<object, unknown> | null
  unrendered: UnrenderedSerializerValue | null
}

// a plain object or array whose walk is unfinished
interface Frame {
  value: object
  // the keys of a plain object, or null for an array
  keys: string[] | null
  // where in `keys`, or in the array, the walk goes next
  next: number
  // the copy made when something inside was rendered
  copy: unknown[] | Record<string, unknown> | null
}

// returned by `enter` for a plain object or array, whose walk it has started
const ENTERED = Symbol('entered')

// walks with a stack of its own rather than by recursion, so data nested as
// deep as JSON-encoding accepts does not overflow the call stack
function walkData(data: object, walk: Walk): unknown {
  const stack: Frame[] = []
  const result = enter(data, walk, stack)
  if (result !== ENTERED) return result

  for (;;) {
    const frame = stack[stack.length - 1]!
    const size = frame.keys ? frame.keys.length : (frame.value as unknown[]).length

    if (frame.next < size) {
      const key = frame.keys ? frame.keys[frame.next]! : frame.next
      frame.next++
      const element = (frame.value as Record<string | number, unknown>)[key]
      if (element === null || typeof element !== 'object') continue

      walk.keys.push(key)
      const elementResult = enter(element, walk, stack)
      if (walk.unrendered) return data
      // the key stays on the path until the walk entered finishes
      if (elementResult === ENTERED) continue
      walk.keys.pop()
      place(frame, key, element, elementResult)
      continue
    }

    stack.pop()
    const frameResult = frame.copy ?? frame.value
    walk.walked!.set(frame.value, frameResult)
    if (stack.length === 0) return frameResult

    walk.keys.pop()
    const parent = stack[stack.length - 1]!
    const key = parent.keys ? parent.keys[parent.next - 1]! : parent.next - 1
    place(parent, key, frame.value, frameResult)
  }
}

// returns the result for a value that is not a plain object or array, or what
// an earlier walk of a plain object or array gave; otherwise starts its walk
function enter(value: object, walk: Walk, stack: Frame[]): unknown {
  const isArray = Array.isArray(value)

  // a plain object or array is none of the classes checked here, so they are
  // checked only for any other object
  if (!isArray && !isPlainObject(value)) {
    if (value instanceof DreamSerializerBuilder || value instanceof ObjectSerializerBuilder)
      return (value as DreamSerializerBuilder<any, any>).render(walk.passthrough, walk.renderOpts)

    if (value instanceof Dream || (value as { serializers?: unknown }).serializers)
      walk.unrendered = { path: walk.keys.reduce<string>(joinPath, walk.path), value }
    return value
  }

  walk.walked ??= new Map()
  if (walk.walked.has(value)) return walk.walked.get(value)
  walk.walked.set(value, value)

  stack.push({ value, keys: isArray ? null : Object.keys(value), next: 0, copy: null })
  return ENTERED
}

// puts the result of walking an element into its container's copy, making the
// copy the first time an element's result differs from the element
function place(frame: Frame, key: string | number, element: unknown, result: unknown) {
  if (result === element) return

  if (frame.keys === null) {
    const copy = (frame.copy ??= [...(frame.value as unknown[])]) as unknown[]
    copy[key as number] = result
    return
  }

  const copy = (frame.copy ??= copyOfPlainObject(frame.value as Record<string, unknown>)) as Record<
    string,
    unknown
  >
  // defined, not assigned, so a key named `__proto__` stays a key
  Object.defineProperty(copy, key, {
    value: result,
    writable: true,
    enumerable: true,
    configurable: true,
  })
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
