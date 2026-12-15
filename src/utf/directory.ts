import BufferView from '#/utility/bufferview.js'
import Dictionary from '#/utility/dictionary.js'
import File from './file.js'
import { getResource, getResourceId, type Hashable, setResource } from '#/hash.js'
import { fromDOSTimestamp, fromFileTime, toDOSTimestamp, toFileTime } from '#/utility/timestamp.js'
import { toHex } from '#/utility/string.js'
import {
  COMPACT_DIRECTORY_FLAG,
  COMPACT_ENTRY_BYTE_LENGTH,
  COMPACT_NAME_SKIP,
  DIRECTORY_ATTRIBUTE,
  ENTRY_BYTE_LENGTH,
  FILE_ATTRIBUTE,
  HEADER_BYTE_LENGTH,
  SIGNATURE,
  VERSION,
  VERSION_BYTE_LENGTH,
} from './data.js'
import { type Entry, type DirectoryWriteOptions } from './types.js'

/** One pending entry in the breadth-first read, and the directory it belongs under. */
interface ReadQueueItem {
  /** Entry offset. */
  offset: number

  /** Parent directory. */
  parent?: Directory
}

/**
 * One pending node in the breadth-first write. Sibling and child offsets are backfilled through
 * `parent` and `previous` once the entry's own position is known.
 */
interface WriteQueueItem {
  /** Queue iteration value. */
  target: Directory | File

  /** Entry to fill. */
  entry: Partial<Entry>

  /** Parent entry (only for first child). */
  parent?: Partial<Entry>

  /** Previous entry (in subsequent children). */
  previous?: Partial<Entry>
}

/** The tree, names and payloads of a file being written, in either entry form. */
interface Layout {
  entrySize: number
  tree: ArrayBufferView[]
  names: ArrayBufferView[]
  files: File[]
}

/**
 * Lays a tree out in 12-byte entries. A directory's children are one contiguous run, given by the
 * offset of the first and their count, so there are no sibling links to backfill.
 */
function layoutCompact(root: Directory): Layout {
  const names = new Dictionary()
  const files: File[] = []
  const nodes: (Directory | File)[] = [root]
  const targets = new Set<Directory | File>()
  const fields: number[] = []

  let dataSize = 0

  // Appending while walking is what puts each directory's children side by side.
  for (const node of nodes) {
    if (targets.has(node)) throw new Error(`Tree recursion detected on entry: ${node.name}`)
    targets.add(node)

    const nameOffset = names.push(node.name)

    if (node instanceof File) {
      if (!(node.buffer instanceof ArrayBuffer))
        throw new TypeError(`Invalid buffer type in file ${node.name}`)

      fields.push(nameOffset, dataSize, node.byteLength)
      files.push(node)
      dataSize += node.byteLength
    } else {
      const children = node.children.filter(({ name }) => name.length > 0)

      // An empty directory has to point at the root, which is how the game's listing finds its end.
      const firstOffset = children.length ? nodes.length * COMPACT_ENTRY_BYTE_LENGTH : 0

      fields.push(nameOffset + COMPACT_DIRECTORY_FLAG, firstOffset, children.length)
      for (const child of children) nodes.push(child)
    }
  }

  const tree = BufferView.allocate(fields.length * Uint32Array.BYTES_PER_ELEMENT)
  for (const field of fields) tree.writeUint32(field)

  return {
    entrySize: COMPACT_ENTRY_BYTE_LENGTH,
    tree: [tree],
    // The skipped bytes may overlap the name before, so one pad ahead of the block serves them all.
    names: [new Uint8Array(COMPACT_NAME_SKIP), names],
    files,
  }
}

const sizeOf = (views: ArrayBufferView[]): number =>
  views.reduce((size, { byteLength }) => size + byteLength, 0)

/**
 * Whether a buffer starts with the UTF signature and version. Check this, never the file extension.
 * @param data File bytes.
 */
export const isUTF = (data: ArrayBufferView | ArrayBufferLike): boolean => {
  const view = ArrayBuffer.isView(data)
    ? new DataView(data.buffer, data.byteOffset, data.byteLength)
    : new DataView(data)

  return (
    view.byteLength >= VERSION_BYTE_LENGTH &&
    view.getUint32(0, true) === SIGNATURE &&
    view.getUint32(4, true) === VERSION
  )
}

/**
 * UTF structure directory.
 *
 * Lookups (`getDirectory`, `getFile`, `delete`) take names or hashes and compare by
 * {@link getResourceId}, the way the game resolves a UTF name. The methods that create entries
 * (`ensureDirectory`, `ensureFile`) need a name to give them, so they take strings.
 */
export default class Directory {
  constructor(
    /** Directory name. */
    public name = '\\',

    /** Directory children. */
    public children: (Directory | File)[] = [],
  ) {}

  /** Subdirectories. */
  get directories(): Directory[] {
    return this.children.filter((value) => value instanceof Directory)
  }

  /** Files. */
  get files(): File[] {
    return this.children.filter((value) => value instanceof File)
  }

  /**
   * Gets existing directory at path.
   * @param path Path to directory relative to this directory
   * @returns
   */
  getDirectory(...path: Hashable[]): Directory | undefined {
    let parent: Directory = this
    let child: Directory | undefined
    let name: Hashable | undefined

    while (parent && (name = path.shift()))
      if ((child = getResource(parent.directories, ({ name }) => name, name))) parent = child
      else return

    return parent
  }

  /**
   * Gets existing directory or inserts a new directory at path.
   * @param path Path to directory relative to this directory
   * @returns
   */
  ensureDirectory(...path: string[]): Directory {
    let parent: Directory = this
    let name: string | undefined

    while ((name = path.shift())) {
      let child = getResource(parent.directories, ({ name }) => name, name)
      if (!child) parent.children.push((child = new Directory(name)))

      parent = child
    }

    return parent
  }

  /**
   * Gets existing file at path.
   * @param path Path to file relative to this directory
   * @returns
   */
  getFile(...path: Hashable[]): File | undefined {
    const name = path.at(-1)
    if (!name) return

    const parent = this.getDirectory(...path.slice(0, -1))
    if (!parent) return

    return getResource(parent.files, ({ name }) => name, name)
  }

  /**
   * Gets existing file or inserts a new empty file at path.
   * @param path Path to file relative to this directory
   * @returns
   */
  ensureFile(...path: string[]): File {
    const name = path.at(-1)
    if (!name) throw new RangeError('Missing file name')

    const parent = this.ensureDirectory(...path.slice(0, -1))

    let file = getResource(parent.files, ({ name }) => name, name)
    if (!file) parent.children.push((file = new File(name)))

    return file
  }

  /**
   * Deletes every entry at path, compared the way {@link getDirectory} compares.
   * @param path Path to entry relative to this directory
   * @returns
   */
  delete(...path: Hashable[]): this {
    const name = path.at(-1)
    if (name === undefined || name === '') return this

    const parent = this.getDirectory(...path.slice(0, -1))
    if (!parent) return this

    const id = getResourceId(name)
    let index: number

    while ((index = parent.children.findIndex((child) => getResourceId(child.name) === id)) >= 0)
      parent.children.splice(index, 1)

    return this
  }

  /**
   * Sets directories and files, each replacing the existing entry with its name or appending when
   * there is none.
   * @param values
   */
  set(...values: (Directory | File)[]): this {
    for (const value of values) setResource(this.children, ({ name }) => name, value)
    return this
  }

  /**
   * Reads directory hierarchy from Uint8Array, in either entry form. Which one it was is not kept.
   * @param buffer Input buffer
   * @returns Root directory
   */
  static read(input: Uint8Array): Directory {
    const view = BufferView.from(input)
    const signature = view.readUint32()
    const version = view.readUint32()

    if (signature !== SIGNATURE) throw new Error(`Invalid header: ${toHex(signature)}`)
    if (version !== VERSION) throw new RangeError(`Invalid version: ${version}`)

    const treeOffset = view.readUint32()
    const treeSize = view.readUint32()

    // Head of the free entry list, not the root entry: the root always sits at tree offset 0.
    // Read only to advance the header cursor; write() emits 0 here.
    view.readUint32()

    const entrySize = view.readUint32()
    const namesOffset = view.readUint32()
    const namesSizeAllocated = view.readUint32()
    const namesSizeUsed = view.readUint32()
    const dataOffset = view.readUint32()
    const unusedOffset = view.readUint32()
    const unusedSize = view.readUint32()
    const filetime = fromFileTime(view.readBigUint64())

    if (entrySize !== ENTRY_BYTE_LENGTH && entrySize !== COMPACT_ENTRY_BYTE_LENGTH)
      throw new RangeError(`Invalid entry byte length: ${entrySize}`)
    if (treeOffset > view.byteLength)
      throw new RangeError(`Tree offset is out of bounds: ${treeOffset}`)
    if (namesOffset > view.byteLength)
      throw new RangeError(`Dictionary offset is out of bounds: ${namesOffset}`)
    if (dataOffset > view.byteLength)
      throw new RangeError(`Data offset is out of bounds: ${dataOffset}`)

    const names = view.slice(namesOffset, namesOffset + namesSizeUsed)

    /** Copies a file payload out of the data block. */
    const readData = (name: string, offset: number, byteLength: number): Uint8Array => {
      const start = dataOffset + offset
      const end = start + byteLength

      // Sliced from the backing buffer, so a view over part of one would otherwise read past its end.
      if (end > view.byteLength)
        throw new RangeError(
          `Data of ${name} extends beyond the input: ${end} > ${view.byteLength}`,
        )

      return new Uint8Array(view.buffer.slice(view.byteOffset + start, view.byteOffset + end))
    }

    if (entrySize === COMPACT_ENTRY_BYTE_LENGTH) {
      const visited = new Set<number>()

      const readEntry = (offset: number): Directory | File => {
        if (offset + entrySize > treeSize)
          throw new RangeError(`Entry offset is out of bounds: ${offset}`)

        view.offset = treeOffset + offset

        const field = view.readUint32()
        const childOffset = view.readUint32()
        const size = view.readUint32()

        names.offset = (field & ~COMPACT_DIRECTORY_FLAG) + COMPACT_NAME_SKIP
        const name = names.readStringZ()

        if (visited.has(offset)) throw new RangeError(`Tree recursion detected at entry: ${name}`)
        visited.add(offset)

        if (!(field & COMPACT_DIRECTORY_FLAG))
          return new File(name, readData(name, childOffset, size))

        const directory = new this(name)

        for (let index = 0; index < size; index++)
          directory.children.push(readEntry(childOffset + index * entrySize))

        return directory
      }

      const root = readEntry(0)
      if (!(root instanceof Directory)) throw new Error('Root directory not found')
      return root
    }

    /** Entry queue. Root entry is always the first entry in the tree. */
    const queue: ReadQueueItem[] = [{ offset: 0 }]

    /** Root directory. */
    let root: Directory | undefined

    const offsets = new Set<number>()

    while (queue.length > 0) {
      const { offset, parent } = queue.shift()!

      // Read entry from tree.
      if (offset > treeSize) throw new RangeError(`Entry offset is out of bounds: ${offset}`)

      view.offset = treeOffset + offset

      const nextOffset = view.readUint32()
      const nameOffset = view.readUint32()
      const fileAttributes = view.readUint32()
      const sharingAttributes = view.readUint32()
      const childOffset = view.readUint32()
      const dataSizeAllocated = view.readUint32()
      const dataSizeUsed = view.readUint32()
      const dataSizeUncompressed = view.readUint32()
      const createTime = fromDOSTimestamp(view.readUint32())
      const accessTime = fromDOSTimestamp(view.readUint32())
      const modifyTime = fromDOSTimestamp(view.readUint32())

      if (dataSizeUsed > dataSizeAllocated) throw new RangeError('Used data size exceeds allocated')
      if (dataSizeUncompressed > dataSizeUsed) throw new Error('Compression unsupported')

      names.offset = nameOffset
      const name = names.readStringZ()

      if (offsets.has(offset)) throw new RangeError(`Tree recursion detected at entry: ${name}`)
      offsets.add(offset)

      // Add next sibling to queue (excluding root).
      if (parent && nextOffset > 0) queue.push({ offset: nextOffset, parent })

      if (fileAttributes & FILE_ATTRIBUTE && parent) {
        parent.children.push(new File(name, readData(name, childOffset, dataSizeUsed)))
      } else if (fileAttributes & DIRECTORY_ATTRIBUTE) {
        const directory = new this(name)

        // Attach to parent or set root.
        parent ? parent.children.push(directory) : (root ??= directory)

        // Directory has a child.
        if (childOffset > 0) queue.push({ offset: childOffset, parent: directory })
      }
    }

    if (!root) throw new Error('Root directory not found')
    return root
  }

  /**
   * Outputs directory as Uint8Array.
   * @param options Entry form to write.
   * @returns
   */
  write({ compact = false }: DirectoryWriteOptions = {}): Uint8Array {
    const now = new Date()
    const { entrySize, tree, names, files } = compact ? layoutCompact(this) : this.layout(now)

    const treeSize = sizeOf(tree)
    const namesSize = sizeOf(names)

    // Some older files have dictionary preceeding entries tree.

    /** Tree follows version and header. */
    const treeOffset = VERSION_BYTE_LENGTH + HEADER_BYTE_LENGTH

    /** Dictionary follows entry list. */
    const namesOffset = treeOffset + treeSize

    /** Data follows dictionary. */
    const dataOffset = namesOffset + namesSize

    const version = BufferView.allocate(VERSION_BYTE_LENGTH)
      .writeUint32(SIGNATURE)
      .writeUint32(VERSION)

    const header = BufferView.allocate(HEADER_BYTE_LENGTH)
      .writeUint32(treeOffset)
      .writeUint32(treeSize)
      .writeUint32(0)
      .writeUint32(entrySize)
      .writeUint32(namesOffset)
      .writeUint32(namesSize)
      .writeUint32(namesSize)
      .writeUint32(dataOffset)
      .writeUint32(0)
      .writeUint32(0)
      .writeBigUint64(toFileTime(now))

    const result = BufferView.concat([version, header, ...tree, ...names, ...files])
    return new Uint8Array(result.buffer, result.byteOffset, result.byteLength)
  }

  /** Lays the tree out in 44-byte entries, each stamped with the time given. */
  private layout(now: Date): Layout {
    const entrySize = ENTRY_BYTE_LENGTH

    /** Accmulated tree size. */
    let treeSize = 0

    /** Accumulated file data size. */
    let dataSize = 0

    /** Array of arranged tree entries. */
    const entries: Partial<Entry>[] = []

    /** Entry names dictionary. */
    const names = new Dictionary()

    /** Array of arranged files for data block. */
    const files: File[] = []

    /**
     * Queue of entries to process, walked by cursor rather than drained from the front.
     *
     * A directory's first child jumps ahead of whatever siblings are already queued, which as an
     * `unshift` moved the entire queue by one slot per directory. That is quadratic, and it cost
     * seconds apiece on the character animations, whose trees run to 270k entries.
     */
    const queue: WriteQueueItem[] = [{ target: this, entry: {} }]

    /** Index of the entry to process next. */
    let head = 0

    /** Recursion check set. */
    const targets = new Set<Directory | File>()

    while (head < queue.length) {
      const { entry, target, parent, previous } = queue[head++]!

      if (targets.has(target)) throw new Error(`Tree recursion detected on entry: ${target.name}`)
      targets.add(target)

      if (!target.name.length) continue
      entry.nameOffset = names.push(target.name)

      if (target instanceof File) {
        if (!(target.buffer instanceof ArrayBuffer))
          throw new TypeError(`Invalid buffer type in file ${target.name}`)

        entry.fileAttributes = FILE_ATTRIBUTE
        entry.childOffset = dataSize
        entry.dataSizeAllocated =
          entry.dataSizeUsed =
          entry.dataSizeUncompressed =
            target.byteLength

        files.push(target)
        dataSize += target.byteLength
      } else {
        entry.fileAttributes = DIRECTORY_ATTRIBUTE

        let last: Partial<Entry> | undefined

        // First child is childOffset and subsequent children are siblings. The slot the cursor
        // just left holds the first child, so it is read next; the rest go to the back.
        for (const child of target.children)
          last
            ? queue.push({ target: child, previous: last, entry: (last = {}) })
            : (queue[--head] = { target: child, entry: (last = {}), parent: entry })
      }

      // First child updates parent.
      if (parent) parent.childOffset = treeSize

      // Subsequent child updates previous.
      if (previous) previous.nextOffset = treeSize

      treeSize += entrySize
      entries.push(entry)
    }

    const tree = entries.map(
      ({
        nextOffset = 0,
        nameOffset = 0,
        fileAttributes = 0,
        sharingAttributes = 0,
        childOffset = 0,
        dataSizeAllocated = 0,
        dataSizeUsed = 0,
        dataSizeUncompressed = 0,
        createTime = now,
        accessTime = now,
        modifyTime = now,
      }) =>
        BufferView.allocate(entrySize)
          .writeUint32(nextOffset)
          .writeUint32(nameOffset)
          .writeUint32(fileAttributes)
          .writeUint32(sharingAttributes)
          .writeUint32(childOffset)
          .writeUint32(dataSizeAllocated)
          .writeUint32(dataSizeUsed)
          .writeUint32(dataSizeUncompressed)
          .writeUint32(toDOSTimestamp(createTime))
          .writeUint32(toDOSTimestamp(accessTime))
          .writeUint32(toDOSTimestamp(modifyTime)),
    )

    return { entrySize, tree, names: [names], files }
  }
}
