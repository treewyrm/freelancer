import BufferView from '#/utility/bufferview.js'
import { decode, encode } from '#/utility/encoding.js'
import { formatFloat32 } from '#/utility/number.js'
import { equals } from '#/utility/string.js'
import { BEHAVIOR_NAMES } from './behavior.js'

/** Who a graph is for: a ship on its own or leading, or one following in a formation. */
export type StateGraphType = 'leader' | 'escort'

/**
 * The weights a ship's AI picks its next behaviour by.
 *
 * `weights[from][to]`, each a {@link Behavior}. The game draws one column of the current row at
 * random in proportion to its weight, after two exceptions: **0** is never considered, and **exactly
 * 1** is taken outright whenever that behaviour can run. Rows need not add up to anything.
 *
 * See [The pick](../../docs/modules/STATEGRAPH.md#the-pick).
 */
export interface StateGraph {
  /** What `[NPCShipArch] state_graph` names. Compared without case. */
  name: string

  type: StateGraphType

  /** 21 rows of 21 weights, the numbers as written. The game holds them as `float32`. */
  weights: number[][]
}

/**
 * The graphs of one `state_graph.db`, in file order. The order matters once: the player gets the
 * first, which in retail is the all-zero `NOTHING`.
 */
export type StateGraphLibrary = StateGraph[]

const COUNT = BEHAVIOR_NAMES.length

/** The game scans a name into 64 bytes without a limit, so a longer one overruns the weights. */
const NAME_LENGTH = 63

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i

/**
 * Reads `state_graph.db`: whitespace-separated words, so line breaks mean nothing.
 *
 * Anything past the last graph is ignored, as the game ignores it.
 * @throws RangeError when the behaviour count is not 21, at which the game loads nothing.
 * @throws Error when a word is missing or is not the number it should be.
 */
export function readStateGraphLibrary(data: ArrayBufferView): StateGraphLibrary {
  const words = decode(data).split(/\s+/).filter(Boolean)
  let index = 0

  const word = (what: string): string => {
    const value = words[index++]
    if (value === undefined) throw new Error(`State graphs end before ${what}`)

    return value
  }

  const number = (what: string): number => {
    const value = word(what)
    if (!NUMBER.test(value)) throw new Error(`Invalid ${what} in state graphs: ${value}`)

    return Number(value)
  }

  // Each count follows a label the game skips without comparing.
  word('the graph count')
  const graphs = number('graph count')
  word('the behavior count')
  const behaviors = number('behavior count')

  if (!Number.isInteger(graphs) || graphs < 0)
    throw new RangeError(`Invalid state graph count: ${graphs}`)
  if (behaviors !== COUNT)
    throw new RangeError(`State graphs have ${behaviors} behaviors, the game has ${COUNT}`)

  const library: StateGraphLibrary = []

  for (let i = 0; i < graphs; i++) {
    const name = word('a graph name')
    const type = word(`the type of ${name}`).includes('ESCORT') ? 'escort' : 'leader'
    const weights: number[][] = []

    for (let from = 0; from < COUNT; from++) {
      const row: number[] = []
      for (let to = 0; to < COUNT; to++) row.push(number(`weight of ${name}`))

      weights.push(row)
    }

    library.push({ name, type, weights })
  }

  return library
}

/** At least the two decimals retail writes, and as many more as the `float32` needs. */
const format = (weight: number): string => {
  const text = formatFloat32(Math.fround(weight))
  if (text.includes('e')) return text

  const [whole, fraction = ''] = text.split('.')
  return `${whole}.${fraction.padEnd(2, '0')}`
}

/**
 * Writes `state_graph.db` in retail's layout, which it reproduces byte for byte.
 * @throws RangeError when a graph is not 21 × 21 finite weights, or its name is not a single word of
 * at most 63 characters.
 */
export function writeStateGraphLibrary(library: Iterable<StateGraph>): BufferView {
  const graphs = [...library]
  const lines = ['', `state_graph_count ${graphs.length}`, `behavior_count ${COUNT}`, '']

  for (const { name, type, weights } of graphs) {
    if (!name || /\s/.test(name) || name.length > NAME_LENGTH)
      throw new RangeError(`Invalid state graph name: ${JSON.stringify(name)}`)
    if (
      weights.length !== COUNT ||
      !weights.every((row) => row.length === COUNT && row.every(Number.isFinite))
    )
      throw new RangeError(`State graph ${name} is not ${COUNT} rows of ${COUNT} weights`)

    lines.push(name, type.toUpperCase(), '')
    for (const row of weights) lines.push(row.map((weight) => `${format(weight)} `).join(''))
    lines.push('')
  }

  return BufferView.from(encode(lines.map((line) => `${line}\r\n`).join('')))
}

/** Finds a graph by name and type, the first where several match. */
export const getStateGraph = (
  library: Iterable<StateGraph>,
  name: string,
  type: StateGraphType = 'leader',
): StateGraph | undefined => {
  for (const graph of library) if (graph.type === type && equals(graph.name, name)) return graph

  return
}
