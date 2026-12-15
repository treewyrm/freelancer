import { deepStrictEqual, ok, strictEqual, throws } from 'node:assert/strict'
import { describe, it } from 'node:test'
import { raw, skip } from '#/corpus.js'
import { decode, encode } from '#/utility/encoding.js'
import { Behavior, BEHAVIOR_NAMES } from './behavior.js'
import {
  getStateGraph,
  readStateGraphLibrary,
  writeStateGraphLibrary,
  type StateGraph,
} from './library.js'

const blank = (name: string, type: StateGraph['type'] = 'leader'): StateGraph => ({
  name,
  type,
  weights: BEHAVIOR_NAMES.map(() => BEHAVIOR_NAMES.map(() => 0)),
})

const roundTrip = (graphs: StateGraph[]) => readStateGraphLibrary(writeStateGraphLibrary(graphs))

describe('state graphs', () => {
  it('names every behavior', () => {
    strictEqual(BEHAVIOR_NAMES.length, Behavior.Delay + 1)
    strictEqual(BEHAVIOR_NAMES[Behavior.LargeShip], 'Large Ship (move)')
  })

  it('reads back what it writes, finer weights than retail included', () => {
    const graph = blank('SCOUT', 'escort')
    graph.weights[Behavior.Buzz]![Behavior.Evade] = 1
    graph.weights[Behavior.Evade]![Behavior.Buzz] = 0.125
    graph.weights[Behavior.Idle]![Behavior.Trail] = 1e-9

    deepStrictEqual(roundTrip([graph]), [graph])
  })

  it('reads words wherever the lines break', () => {
    const text = decode(writeStateGraphLibrary([blank('A')])).replace(/\s+/g, '\n')

    deepStrictEqual(readStateGraphLibrary(encode(text)), [blank('A')])
  })

  it('finds by name without case, and by type', () => {
    const library = [blank('FIGHTER'), blank('FIGHTER', 'escort'), blank('fighter')]

    strictEqual(getStateGraph(library, 'Fighter'), library[0])
    strictEqual(getStateGraph(library, 'fighter', 'escort'), library[1])
    strictEqual(getStateGraph(library, 'CRUISER'), undefined)
  })

  it('rejects what the game would not load', () => {
    const text = decode(writeStateGraphLibrary([blank('A')]))

    throws(
      () => readStateGraphLibrary(encode(text.replace('behavior_count 21', 'x 20'))),
      RangeError,
    )
    throws(() => readStateGraphLibrary(encode(text.slice(0, -20))), /end before/)
    throws(() => readStateGraphLibrary(encode(text.replace('0.00', 'zero'))), /Invalid weight/)
  })

  it('refuses to write a name or a table the game would misread', () => {
    throws(() => writeStateGraphLibrary([blank('')]), RangeError)
    throws(() => writeStateGraphLibrary([blank('TWO WORDS')]), RangeError)
    throws(() => writeStateGraphLibrary([blank('X'.repeat(64))]), RangeError)
    throws(() => writeStateGraphLibrary([{ ...blank('A'), weights: [[0]] }]), RangeError)

    const graph = blank('A')
    graph.weights[0]![0] = NaN
    throws(() => writeStateGraphLibrary([graph]), RangeError)
  })
})

describe('retail state graphs', { skip }, () => {
  const [file] = raw('db')
  const library = file ? readStateGraphLibrary(file.data) : []

  it('are ten, in one file that writes back byte for byte', () => {
    strictEqual(raw('db').length, 1)
    ok(Buffer.from(file!.data).equals(new Uint8Array(writeStateGraphLibrary(library).bytes)))

    deepStrictEqual(
      library.map(({ name, type }) => `${name} ${type}`),
      [
        'NOTHING leader',
        'PLAYER leader',
        'FIGHTER leader',
        'FIGHTER escort',
        'TRANSPORT leader',
        'TRANSPORT escort',
        'GUNBOAT leader',
        'GUNBOAT escort',
        'CRUISER leader',
        'CRUISER escort',
      ],
    )
  })

  it('force these transitions and no others', () => {
    const forced = library.flatMap(({ name, type, weights }) =>
      weights.flatMap((row, from) =>
        row.flatMap((weight, to) =>
          weight === 1 ? [`${name} ${type}: ${Behavior[from]} > ${Behavior[to]}`] : [],
        ),
      ),
    )

    deepStrictEqual(forced, [
      'FIGHTER leader: Buzz > Evade',
      'FIGHTER escort: Null > Formation',
      'FIGHTER escort: Buzz > Evade',
      'TRANSPORT escort: Null > Formation',
      'TRANSPORT escort: Idle > Formation',
      'GUNBOAT escort: Null > Formation',
      'GUNBOAT escort: Idle > Formation',
      'CRUISER leader: Null > LargeShip',
      'CRUISER leader: Goto > LargeShip',
      'CRUISER leader: Idle > LargeShip',
      'CRUISER leader: LargeShip > LargeShip',
      'CRUISER escort: Null > Formation',
      'CRUISER escort: Idle > Formation',
    ])
  })

  it('give these behaviors no weight in any row', () => {
    const used = new Set(
      library.flatMap(({ weights }) =>
        weights.flatMap((row) => row.flatMap((w, to) => (w ? [to] : []))),
      ),
    )

    deepStrictEqual(
      BEHAVIOR_NAMES.map((_, id) => id).filter((id) => !used.has(id)),
      [
        Behavior.Null,
        Behavior.Idle,
        Behavior.Cruise,
        Behavior.Guide,
        Behavior.DrasticEvade,
        Behavior.FreeFlight,
        Behavior.Delay,
      ],
    )
  })
})
