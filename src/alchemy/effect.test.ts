import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getResourceId } from '#/hash.js'
import BufferView from '#/utility/bufferview.js'
import {
  CONTROL_ROOT_ID,
  WORLD_ID,
  readEffect,
  readEffectLibrary,
  readEntry,
  readPair,
  writeEffect,
  writeEffectLibrary,
  writeEntry,
  writePair,
  type Effect,
  type Entry,
  type NodeInstance,
  type Pair,
} from './effect.js'
import { writeArray, writeInteger, writeString } from './misc.js'

const bytes = ({ buffer, byteOffset, byteLength }: ArrayBufferView) =>
  new Uint8Array(buffer, byteOffset, byteLength)

/** Builds the on-disk form of an effect, the way the authoring tool laid it out. */
const buffer = (name: string, entries: Entry[], pairs: Pair[] = [], floats?: number[]) =>
  BufferView.join(
    writeString(name),
    ...(floats?.map(writeFloat32) ?? []),
    writeInteger(entries.length),
    writeArray(entries, writeEntry),
    writeInteger(pairs.length),
    writeArray(pairs, writePair),
  )

const writeFloat32 = (value: number) => BufferView.allocate(4).writeFloat32(value)

const instance = (crc: number, rest: Partial<NodeInstance> = {}): NodeInstance => ({
  crc,
  flags: 0,
  children: [],
  targets: [],
  ...rest,
})

/** A container root with two emitters under it, the shape almost every retail effect has. */
const entries: Entry[] = [
  { flags: 1, crc: CONTROL_ROOT_ID, parentId: WORLD_ID, childId: 7 },
  { flags: 0, crc: 0x11111111, parentId: 7, childId: 3 },
  { flags: 0, crc: 0x22222222, parentId: 7, childId: 9 },
]

describe('constants', () => {
  it('holds CONTROL_ROOT_ID signed so it compares against a CRC read as int32', () => {
    strictEqual(CONTROL_ROOT_ID, 0xee223b51 | 0)
    ok(CONTROL_ROOT_ID < 0)
  })

  it('hashes CONTROL_ROOT_ID from "Control Root", case-sensitive', () => {
    strictEqual(getResourceId('Control Root', true), CONTROL_ROOT_ID)
  })

  it('marks roots with a parent of WORLD_ID', () => {
    strictEqual(WORLD_ID, 0x8000)
  })
})

describe('entries and pairs', () => {
  it('stores an entry as four signed 32-bit fields', () => {
    const entry = { flags: 1, crc: CONTROL_ROOT_ID, parentId: WORLD_ID, childId: 2 }
    const view = writeEntry(entry)

    strictEqual(view.byteLength, 16)
    deepStrictEqual(readEntry(view.rewind()), entry)
  })

  it('stores a pair as source and target identifiers', () => {
    const pair = { sourceId: 3, targetId: 9 }
    const view = writePair(pair)

    strictEqual(view.byteLength, 8)
    deepStrictEqual(readPair(view.rewind()), pair)
  })
})

describe('readEffect', () => {
  it('rebuilds the hierarchy from parent identifiers', () => {
    const effect = readEffect(buffer('fx_test', entries))

    strictEqual(effect.name, 'fx_test')
    strictEqual(effect.children.length, 1, 'only the container is a root')

    const [container] = effect.children

    strictEqual(container?.crc, CONTROL_ROOT_ID)
    strictEqual(container!.flags, 1)
    deepStrictEqual(
      container!.children.map(({ crc }) => crc),
      [0x11111111, 0x22222222],
    )
  })

  it('keeps the entry identifiers and records the on-disk order as sort', () => {
    const [container] = readEffect(buffer('fx_test', entries)).children

    strictEqual(container?.id, 7)
    strictEqual(container.sort, 0)
    deepStrictEqual(
      container.children.map(({ id, sort }) => [id, sort]),
      [
        [3, 1],
        [9, 2],
      ],
    )
  })

  it('resolves pairs into references to the instances themselves', () => {
    const effect = readEffect(buffer('fx_test', entries, [{ sourceId: 3, targetId: 9 }]))
    const [container] = effect.children
    const [source, target] = container!.children

    deepStrictEqual(source?.targets, [target])
    deepStrictEqual(target?.targets, [])
  })

  it('drops a pair whose target is not in the effect', () => {
    const effect = readEffect(buffer('fx_test', entries, [{ sourceId: 3, targetId: 99 }]))

    deepStrictEqual(effect.children[0]?.children[0]?.targets, [])
  })

  it('reads a bounding sphere per effect at version 1.1 and none at version 1', () => {
    const extended = readEffect(buffer('fx_test', entries, [], [1, 2, 3, 4]), Math.fround(1.1))

    deepStrictEqual(extended.bounds, { center: { x: 1, y: 2, z: 3 }, radius: 4 })

    const plain = readEffect(buffer('fx_test', entries))

    strictEqual('bounds' in plain, false, 'absent rather than zero, since the file stores none')
  })
})

describe('writeEffect', () => {
  it('writes the entries back byte for byte, identifiers and order included', () => {
    const original = buffer('fx_test', entries, [{ sourceId: 3, targetId: 9 }])

    deepStrictEqual(bytes(writeEffect(readEffect(original))), bytes(original))
  })

  // Retail identifiers are sparse and unordered, so they cannot be derived from the tree. Any
  // instance built by hand still needs one, and gets the lowest number nothing else claims.
  it('numbers instances without an identifier around those that have one', () => {
    const child = instance(0x11111111)
    const effect: Effect = {
      name: 'fx_test',
      children: [instance(CONTROL_ROOT_ID, { id: 2, children: [child] })],
    }

    const written = readEffect(writeEffect(effect))

    deepStrictEqual(
      [...written.children[0]!.children, written.children[0]!].map(({ id }) => id),
      [1, 2],
    )
  })

  it('renumbers a duplicated identifier rather than merging the two instances', () => {
    const effect: Effect = {
      name: 'fx_test',
      children: [
        instance(CONTROL_ROOT_ID, {
          id: 5,
          children: [instance(0x11111111, { id: 5 }), instance(0x22222222, { id: 5 })],
        }),
      ],
    }

    const [container] = readEffect(writeEffect(effect)).children

    strictEqual(container?.id, 5)
    deepStrictEqual(
      container.children.map(({ id }) => id).sort((a, b) => a! - b!),
      [1, 2],
    )
  })

  it('orders entries by sort, not by traversal', () => {
    const effect: Effect = {
      name: 'fx_test',
      children: [
        instance(CONTROL_ROOT_ID, {
          id: 1,
          sort: 2,
          children: [instance(0x11111111, { id: 2, sort: 0 })],
        }),
        instance(0x22222222, { id: 3, sort: 1 }),
      ],
    }

    const view = writeEffect(effect)

    view.offset = writeString('fx_test').byteLength + 4
    deepStrictEqual(
      [readEntry(view), readEntry(view), readEntry(view)].map(({ crc }) => crc),
      [0x11111111, 0x22222222, CONTROL_ROOT_ID],
    )
  })

  // A hand-built tree need not say where each entry goes: the ones that do lead, and the rest
  // follow breadth-first, which is how the writer walks the tree.
  it('places instances without a sort after those with one, breadth-first', () => {
    const effect: Effect = {
      name: 'fx_test',
      children: [
        instance(CONTROL_ROOT_ID, {
          children: [instance(0x11111111), instance(0x22222222, { sort: 0 })],
        }),
        instance(0x33333333),
      ],
    }

    const view = writeEffect(effect)

    view.offset = writeString('fx_test').byteLength + 4
    deepStrictEqual(
      [readEntry(view), readEntry(view), readEntry(view), readEntry(view)].map(({ crc }) => crc),
      [0x22222222, CONTROL_ROOT_ID, 0x33333333, 0x11111111],
    )
  })

  it('writes a pair for every link and skips targets outside the effect', () => {
    const target = instance(0x22222222, { id: 9 })
    const orphan = instance(0x33333333, { id: 4 })

    const effect: Effect = {
      name: 'fx_test',
      children: [
        instance(CONTROL_ROOT_ID, {
          id: 7,
          children: [instance(0x11111111, { id: 3, targets: [target, orphan] }), target],
        }),
      ],
    }

    const view = writeEffect(effect)

    view.offset = writeString('fx_test').byteLength + 4 + 16 * 3

    strictEqual(view.readInt32(), 1, 'the orphan target is not written')
    deepStrictEqual(readPair(view), { sourceId: 3, targetId: 9 })
  })

  it("keeps each source's pairs in file order, so the emitter's last appearance still wins", () => {
    // alchemy.dll binds pairs in file order (0x621f348) and an emitter keeps only the last
    // appearance it is given (0x6245b50); an appearance appends its fields in the same order.
    const scene: Entry[] = [
      ...entries,
      { flags: 0, crc: 0x33333333, parentId: 7, childId: 5 },
      { flags: 0, crc: 0x44444444, parentId: 7, childId: 6 },
    ]

    const pairs: Pair[] = [
      { sourceId: 3, targetId: 5 },
      { sourceId: 9, targetId: 6 },
      { sourceId: 3, targetId: 9 },
      { sourceId: 9, targetId: 5 },
    ]

    const view = writeEffect(readEffect(buffer('fx_test', scene, pairs)))

    view.offset = writeString('fx_test').byteLength + 4 + 16 * scene.length

    const written = Array.from({ length: view.readInt32() }, () => readPair(view))
    const from = (pairs: Pair[], source: number) =>
      pairs.filter(({ sourceId }) => sourceId === source).map(({ targetId }) => targetId)

    deepStrictEqual(from(written, 3), [5, 9])
    deepStrictEqual(from(written, 9), [6, 5])
  })

  it('writes the bounding sphere only at version 1.1', () => {
    const effect = readEffect(buffer('fx_test', entries))

    strictEqual(
      writeEffect(effect, Math.fround(1.1)).byteLength - writeEffect(effect, 1).byteLength,
      16,
    )
  })
})

describe('effect library', () => {
  const library = {
    version: Math.fround(1.1),
    effects: [readEffect(buffer('fx_one', entries, [], [0, 0, 0, 1]), Math.fround(1.1))],
  }

  it('heads the library with a float version and an effect count', () => {
    const view = writeEffectLibrary(library)

    strictEqual(view.readFloat32(), Math.fround(1.1))
    strictEqual(view.readUint32(), 1)
  })

  it('passes its version down to every effect', () => {
    deepStrictEqual(readEffectLibrary(writeEffectLibrary(library)), library)

    const plain = { version: 1, effects: library.effects }
    const reread = readEffectLibrary(writeEffectLibrary(plain))

    deepStrictEqual(
      reread.effects.map(({ bounds }) => bounds),
      [undefined],
      'the bounding sphere is dropped at version 1',
    )
  })

  it('reaches a fixed point after one write', () => {
    const first = writeEffectLibrary(library)
    const second = writeEffectLibrary(readEffectLibrary(first.rewind()))

    deepStrictEqual(bytes(second), bytes(first))
  })
})
