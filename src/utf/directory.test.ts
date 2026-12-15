import Directory, { isUTF } from './directory.js'
import { getResourceId } from '#/hash.js'
import File from './file.js'
import { SIGNATURE, VERSION_BYTE_LENGTH } from './data.js'
import BufferView from '#/utility/bufferview.js'
import { describe, it } from 'node:test'
import * as assert from 'node:assert/strict'

describe('Directory constructor', () => {
  it('defaults to backslash name and empty children', () => {
    const d = new Directory()
    assert.equal(d.name, '\\')
    assert.equal(d.children.length, 0)
  })

  it('stores a custom name', () => {
    const d = new Directory('MyDir')
    assert.equal(d.name, 'MyDir')
  })

  it('accepts pre-populated children', () => {
    const child = new Directory('child')
    const d = new Directory('root', [child])
    assert.equal(d.children.length, 1)
    assert.equal(d.children[0], child)
  })
})

describe('Directory.directories / .files', () => {
  it('returns only Directory children', () => {
    const root = new Directory()
    root.children.push(new Directory('sub'), new File('f.txt'))
    assert.equal(root.directories.length, 1)
    assert.equal(root.directories[0]!.name, 'sub')
  })

  it('returns only File children', () => {
    const root = new Directory()
    root.children.push(new Directory('sub'), new File('f.txt'))
    assert.equal(root.files.length, 1)
    assert.equal(root.files[0]!.name, 'f.txt')
  })
})

describe('Directory.ensureDirectory', () => {
  it('creates a single-level directory', () => {
    const root = new Directory()
    const sub = root.ensureDirectory('Sub')
    assert.ok(sub instanceof Directory)
    assert.equal(sub.name, 'Sub')
    assert.equal(root.directories.length, 1)
  })

  it('creates nested directories in one call', () => {
    const root = new Directory()
    const deep = root.ensureDirectory('A', 'B', 'C')
    assert.ok(deep instanceof Directory)
    assert.equal(deep.name, 'C')
    assert.equal(root.getDirectory('A', 'B', 'C'), deep)
  })

  it('returns an existing directory without duplicating', () => {
    const root = new Directory()
    const first = root.ensureDirectory('Sub')
    const second = root.ensureDirectory('Sub')
    assert.equal(first, second)
    assert.equal(root.directories.length, 1)
  })
})

describe('Directory.getDirectory', () => {
  it('finds an existing nested directory', () => {
    const root = new Directory()
    const created = root.ensureDirectory('A', 'B')
    assert.equal(root.getDirectory('A', 'B'), created)
  })

  it('returns undefined for a missing path segment', () => {
    const root = new Directory()
    root.ensureDirectory('A')
    assert.equal(root.getDirectory('A', 'B'), undefined)
  })

  it('returns undefined for a fully missing path', () => {
    const root = new Directory()
    assert.equal(root.getDirectory('Missing'), undefined)
  })

  it('returns self when called with no arguments', () => {
    const root = new Directory()
    assert.equal(root.getDirectory(), root)
  })
})

describe('Directory.ensureFile', () => {
  it('creates a file at the root level', () => {
    const root = new Directory()
    const f = root.ensureFile('data.bin')
    assert.ok(f instanceof File)
    assert.equal(f.name, 'data.bin')
    assert.equal(root.files.length, 1)
  })

  it('creates intermediate directories as needed', () => {
    const root = new Directory()
    const f = root.ensureFile('A', 'B', 'data.bin')
    assert.ok(f instanceof File)
    assert.ok(root.getDirectory('A', 'B') instanceof Directory)
  })

  it('returns an existing file without duplicating', () => {
    const root = new Directory()
    const first = root.ensureFile('data.bin')
    const second = root.ensureFile('data.bin')
    assert.equal(first, second)
    assert.equal(root.files.length, 1)
  })

  it('throws RangeError when no name is provided', () => {
    const root = new Directory()
    assert.throws(() => root.ensureFile(), RangeError)
  })
})

describe('Directory.getFile', () => {
  it('finds an existing file', () => {
    const root = new Directory()
    const created = root.ensureFile('A', 'data.bin')
    assert.equal(root.getFile('A', 'data.bin'), created)
  })

  it('returns undefined when the file is missing', () => {
    const root = new Directory()
    root.ensureDirectory('A')
    assert.equal(root.getFile('A', 'missing.bin'), undefined)
  })

  it('returns undefined when the parent directory is missing', () => {
    const root = new Directory()
    assert.equal(root.getFile('No', 'data.bin'), undefined)
  })

  it('returns undefined when called with no arguments', () => {
    const root = new Directory()
    assert.equal(root.getFile(), undefined)
  })
})

describe('Directory.delete', () => {
  it('removes a file by name', () => {
    const root = new Directory()
    root.ensureFile('data.bin')
    root.delete('data.bin')
    assert.equal(root.files.length, 0)
  })

  it('removes a directory', () => {
    const root = new Directory()
    root.ensureDirectory('Sub')
    root.delete('Sub')
    assert.equal(root.directories.length, 0)
  })

  it('removes a nested entry', () => {
    const root = new Directory()
    root.ensureFile('A', 'data.bin')
    root.delete('A', 'data.bin')
    assert.equal(root.getDirectory('A')!.files.length, 0)
  })

  it('is case-insensitive', () => {
    const root = new Directory()
    root.ensureFile('Data.bin')
    root.delete('DATA.BIN')
    assert.equal(root.files.length, 0)
  })

  // Compared as the lookups compare, so what getFile finds, delete removes — by CRC included.
  it('takes a CRC the way getFile does', () => {
    const root = new Directory()
    root.ensureFile('Data.bin')
    root.delete(getResourceId('data.bin'))
    assert.equal(root.files.length, 0)
  })

  it('is a no-op for a missing entry', () => {
    const root = new Directory()
    assert.doesNotThrow(() => root.delete('ghost'))
  })

  it('returns this for chaining', () => {
    const root = new Directory()
    assert.equal(root.delete('x'), root)
  })
})

describe('Directory.set', () => {
  it('adds a new child entry', () => {
    const root = new Directory()
    root.set(new File('data.bin'))
    assert.equal(root.files.length, 1)
  })

  it('replaces an existing child with the same name', () => {
    const root = new Directory()
    const original = new File('data.bin')
    original.setIntegers(1)
    root.set(original)

    const replacement = new File('data.bin')
    replacement.setIntegers(99)
    root.set(replacement)

    assert.equal(root.files.length, 1)
    assert.deepEqual([...root.files[0]!.readIntegers()], [99])
  })

  it('returns this for chaining', () => {
    const root = new Directory()
    assert.equal(root.set(new File('x')), root)
  })
})

describe('isUTF', () => {
  it('recognises what Directory.write emits', () => {
    assert.equal(isUTF(new Directory().write()), true)
    assert.equal(isUTF(new Directory().write().buffer), true)
  })

  it('rejects a buffer too short or signed otherwise', () => {
    assert.equal(isUTF(new Uint8Array(4)), false)
    assert.equal(isUTF(new TextEncoder().encode('BINI\u0001\u0000\u0000\u0000')), false)
  })
})

// ===========================================================================
// Directory write → read round-trip
// ===========================================================================

describe('Directory write / read round-trip', () => {
  it('preserves root directory name', () => {
    const root = new Directory('\\')
    const restored = Directory.read(root.write())
    assert.equal(restored.name, '\\')
    assert.equal(restored.children.length, 0)
  })

  it('preserves a single file and its integer data', () => {
    const root = new Directory()
    root.ensureFile('config').setIntegers(42, -7)

    const restored = Directory.read(root.write())
    const file = restored.getFile('config')

    assert.ok(file instanceof File)
    assert.deepEqual([...file.readIntegers()], [42, -7])
  })

  it('preserves nested directory structure', () => {
    const root = new Directory()
    root.ensureDirectory('A', 'B', 'C')

    const restored = Directory.read(root.write())
    assert.ok(restored.getDirectory('A', 'B', 'C') instanceof Directory)
  })

  it('preserves float data in files', () => {
    const root = new Directory()
    root.ensureFile('mesh', 'vertices').setFloats(1.0, 2.0, 3.0)

    const restored = Directory.read(root.write())
    const values = [...restored.getFile('mesh', 'vertices')!.readFloats()]

    assert.equal(values.length, 3)
    assert.ok(Math.abs(values[0]! - 1.0) < 1e-6)
    assert.ok(Math.abs(values[1]! - 2.0) < 1e-6)
    assert.ok(Math.abs(values[2]! - 3.0) < 1e-6)
  })

  it('preserves string data in files', () => {
    const root = new Directory()
    root.ensureFile('names').setStrings('alpha', 'beta', 'gamma')

    const restored = Directory.read(root.write())
    assert.deepEqual([...restored.getFile('names')!.readStrings()], ['alpha', 'beta', 'gamma'])
  })

  it('handles same entry name in different directories', () => {
    const root = new Directory()
    root.ensureFile('A', 'data').setIntegers(1)
    root.ensureFile('B', 'data').setIntegers(2)

    const restored = Directory.read(root.write())
    assert.deepEqual([...restored.getFile('A', 'data')!.readIntegers()], [1])
    assert.deepEqual([...restored.getFile('B', 'data')!.readIntegers()], [2])
  })

  it('preserves a complex mixed tree', () => {
    const root = new Directory()
    root
      .ensureFile('Cmpnd', 'Root', 'Transform')
      .setFloats(...Array.from({ length: 16 }, (_, i) => i))
    root.ensureFile('Cmpnd', 'Root', 'Children').setStrings('Part_1', 'Part_2')
    root.ensureFile('MultiLevel', 'Level0', 'VMeshData').setIntegers(1, 2, 3)

    const restored = Directory.read(root.write())

    assert.equal([...restored.getFile('Cmpnd', 'Root', 'Transform')!.readFloats()].length, 16)
    assert.deepEqual(
      [...restored.getFile('Cmpnd', 'Root', 'Children')!.readStrings()],
      ['Part_1', 'Part_2'],
    )
    assert.deepEqual(
      [...restored.getFile('MultiLevel', 'Level0', 'VMeshData')!.readIntegers()],
      [1, 2, 3],
    )
  })
})

// ===========================================================================
// Directory.read error handling
// ===========================================================================

describe('Directory.read error handling', () => {
  it('throws on an invalid signature', () => {
    const view = BufferView.allocate(8)
    view.writeUint32(0xdeadbeef) // wrong signature
    view.writeUint32(0x00000000)
    assert.throws(() => Directory.read(new Uint8Array(view.buffer)), Error)
  })

  it('throws on an invalid version', () => {
    const view = BufferView.allocate(8)
    view.writeUint32(SIGNATURE)
    view.writeUint32(0x00000000) // wrong version
    assert.throws(() => Directory.read(new Uint8Array(view.buffer)), RangeError)
  })

  it('rejects a payload that runs past the input, whether or not the buffer is larger', () => {
    const root = new Directory('\\')
    root.children.push(new File('a', new Uint8Array([1, 2, 3])))
    const bytes = root.write()

    // The file data is last, so cutting the tail truncates it.
    const padded = new Uint8Array(bytes.length + 8)
    padded.set(bytes)
    assert.throws(() => Directory.read(bytes.slice(0, -2)), RangeError)
    assert.throws(() => Directory.read(padded.subarray(0, bytes.length - 2)), RangeError)
    assert.deepEqual(
      [...new Uint8Array(Directory.read(padded.subarray(0, bytes.length)).files[0]!.data.buffer)],
      [1, 2, 3],
    )
  })
})

// ===========================================================================
// Header free entry list offset
// ===========================================================================

describe('Directory.read header free offset', () => {
  // The uint32 after treeSize is the head of the free entry list, not the root
  // entry. The root always sits at tree offset 0. Files written by the original
  // Freelancer tools leave a non-zero value here.
  const freeOffsetAt = VERSION_BYTE_LENGTH + 8

  it('ignores a non-zero free offset and reads the root from tree offset 0', () => {
    const root = new Directory()
    root.ensureDirectory('Nested').ensureFile('Payload').setIntegers(1, 2, 3)

    const buffer = root.write()
    const view = BufferView.from(buffer)

    assert.equal(view.getUint32(freeOffsetAt, true), 0)
    view.setUint32(freeOffsetAt, 0xe8, true) // point at an unrelated tree entry

    const restored = Directory.read(buffer)
    assert.equal(restored.name, '\\')
    assert.deepEqual([...restored.getFile('Nested', 'Payload')!.readIntegers()], [1, 2, 3])
  })

  it('writes zero for the free offset', () => {
    const view = BufferView.from(new Directory().write())
    assert.equal(view.getUint32(freeOffsetAt, true), 0)
  })
})

describe('Directory compact entries', () => {
  const tree = () =>
    new Directory('\\', [
      new Directory('Empty'),
      new Directory('Parts', [
        new File('One', new Uint8Array([1, 2, 3])),
        new Directory('Nested', [new File('One', new Uint8Array([4]))]),
        new File('Two', new Uint8Array([])),
      ]),
      new File('Last', new Uint8Array([5, 6])),
    ])

  const plain = (entry: Directory | File): unknown =>
    entry instanceof Directory
      ? [entry.name, entry.children.map(plain)]
      : [entry.name, ...new Uint8Array(entry.buffer, entry.byteOffset, entry.byteLength)]

  it('reads back the tree the full form does', () => {
    const compact = tree().write({ compact: true })

    assert.strictEqual(new DataView(compact.buffer).getUint32(0x14, true), 12)
    assert.deepStrictEqual(plain(Directory.read(compact)), plain(tree()))
    assert.deepStrictEqual(plain(Directory.read(tree().write())), plain(tree()))
  })

  it('writes the 44-byte form unless asked', () => {
    assert.strictEqual(new DataView(tree().write().buffer).getUint32(0x14, true), 44)
  })

  it('lays children out as one run and points an empty directory at the root', () => {
    const view = new DataView(tree().write({ compact: true }).buffer)
    const entry = (index: number) =>
      [0, 4, 8].map((field) => view.getUint32(0x38 + index * 12 + field, true))

    const [root, empty, parts] = [entry(0), entry(1), entry(2)]

    assert.ok(root[0]! >= 0x80000000)
    assert.deepStrictEqual(root.slice(1), [12, 3])
    assert.deepStrictEqual(empty.slice(1), [0, 0])
    assert.deepStrictEqual(parts.slice(1), [48, 3])
  })

  it('rejects a directory that contains itself and a run past the tree', () => {
    const looped = tree().write({ compact: true })
    new DataView(looped.buffer).setUint32(0x38 + 2 * 12 + 4, 0, true)
    assert.throws(() => Directory.read(looped), RangeError)

    const long = tree().write({ compact: true })
    new DataView(long.buffer).setUint32(0x38 + 2 * 12 + 8, 100, true)
    assert.throws(() => Directory.read(long), RangeError)
  })

  it('rejects any other entry size', () => {
    const output = tree().write()
    new DataView(output.buffer).setUint32(0x14, 16, true)
    assert.throws(() => Directory.read(output), RangeError)
  })
})
