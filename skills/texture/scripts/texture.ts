/**
 * Turns images into `Texture library` entries: a new `.txm`, or entries added to the library of an
 * existing UTF file (`.txm`, `.mat`, `.3db`, `.cmp`).
 *
 * Run from the repository root, with absolute paths:
 *
 *   node --no-deprecation --import tsx skills/texture/scripts/texture.ts <image>... --out <file>
 *     [--name N] [--size N | WxH] [--no-mips] [--force]
 *
 * Each image becomes one entry: an uncompressed Targa mip chain (`MIP0`…), RGBA where the image
 * has transparency and RGB where it has none, every level bottom row first. The file is read back
 * and every level compared before the script reports success.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { parseArgs } from 'node:util'
import { getResourceId } from '#/hash.js'
import { Directory, isUTF } from '#/utf/index.js'
import { readTextureLibrary, writeTexture, type Texture } from '#/texture/index.js'
import { dataPath, fail as refuse, isPlainName, requireAbsolute } from '../../_shared/cli.js'
import {
  halve,
  hasAlpha,
  isPowerOfTwo,
  readImage,
  readImageAt,
  toBitmap,
  type Pixels,
} from '../../_shared/image.js'

/** Largest side this writes. */
const MAX_SIDE = 2048

/** Retail's largest side: 3,858 textures sit at it and none above. Past it is untested in game. */
const RETAIL_SIDE = 256

function fail(message: string): never {
  return refuse('texture', message)
}

const { values: options, positionals: inputs } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    name: { type: 'string' },
    size: { type: 'string' },
    'no-mips': { type: 'boolean', default: false },
    force: { type: 'boolean', default: false },
  },
})

if (!inputs.length || !options.out)
  fail('usage: texture.ts <image>... --out <file> [--name N] [--size N|WxH] [--no-mips] [--force]')
requireAbsolute('texture', options.out, ...inputs)
for (const input of inputs) if (!existsSync(input)) fail(`no such image: ${input}`)
if (options.name && inputs.length > 1) fail('--name names one entry; pass one image with it')

const target = options.out

/** Nearest power of two to `value`, by ratio rather than difference. */
const nearestPowerOfTwo = (value: number): number =>
  Math.min(MAX_SIDE, 2 ** Math.max(0, Math.round(Math.log2(value))))

/** The size asked for, or the image's own rounded to powers of two. */
function sizeFor(image: Pixels): { width: number; height: number } {
  if (!options.size)
    return { width: nearestPowerOfTwo(image.width), height: nearestPowerOfTwo(image.height) }

  const match = /^(\d+)(?:x(\d+))?$/.exec(options.size)
  if (!match) fail(`size is N or WxH, not ${options.size}`)

  const width = Number(match[1])
  const height = Number(match[2] ?? match[1])
  if (!isPowerOfTwo(width) || !isPowerOfTwo(height) || Math.max(width, height) > MAX_SIDE)
    fail(`size must be powers of two up to ${MAX_SIDE}, not ${options.size}`)

  return { width, height }
}

/** One entry from one image. */
function build(input: string): { texture: Texture; source: Pixels } {
  const name = options.name ?? basename(input, extname(input))
  if (!isPlainName(name)) fail(`"${name}" is not usable as a name (pass --name)`)

  let image: Pixels
  let source: Pixels
  try {
    source = readImage(input)
    const { width, height } = sizeFor(source)
    image = readImageAt(input, width, height)
  } catch (error) {
    fail(`${input}: ${(error as Error).message}`)
  }

  const alpha = hasAlpha(image)
  const channels = alpha ? 4 : 3
  const levels = [toBitmap(image, channels)]

  if (!options['no-mips'])
    for (let level = image; level.width > 1 || level.height > 1;) {
      level = halve(level)
      levels.push(toBitmap(level, channels))
    }

  return {
    source,
    texture: {
      name,
      type: 'image',
      storage: 'targa',
      format: alpha ? 'rgba32_8888' : 'rgb24_888',
      width: image.width,
      height: image.height,
      flip: false,
      levels,
    },
  }
}

const built = inputs.map(build)

// Names resolve by case-folded CRC, so two that differ only in case are one texture to the game.
const ids = new Map<number, string>()
for (const { texture } of built) {
  const id = getResourceId(texture.name)
  if (ids.has(id)) fail(`"${texture.name}" and "${ids.get(id)}" are the same name to the game`)
  ids.set(id, texture.name)
}

let root: Directory
const existed = existsSync(target)

if (existed) {
  if (!options.force) fail(`${target} exists (pass --force to add to or replace in it)`)
  const bytes = new Uint8Array(readFileSync(target))
  if (!isUTF(bytes)) fail(`${target} is not a UTF file`)
  root = Directory.read(bytes)
} else root = new Directory()

// Retail spells it `Texture library` in all but one file; find whichever spelling is there.
let library = root.directories.find(({ name }) => name.toLowerCase() === 'texture library')
if (!library) {
  library = new Directory('Texture library')
  root.children.push(library)
}

const replaced: string[] = []
for (const { texture } of built) {
  const id = getResourceId(texture.name)
  const at = library.children.findIndex(({ name }) => getResourceId(name) === id)
  const entry = writeTexture(texture)
  if (at < 0) library.children.push(entry)
  else {
    replaced.push(library.children[at]!.name)
    library.children[at] = entry
  }
}

writeFileSync(target, root.write())

// Read back and compare every level of every entry written.
const back = readTextureLibrary(Directory.read(new Uint8Array(readFileSync(target))))
for (const { texture } of built) {
  const found = back.find(({ name }) => name === texture.name)
  const same =
    found?.type === 'image' &&
    found.width === texture.width &&
    found.height === texture.height &&
    found.format === texture.format &&
    !found.flip &&
    found.levels.length === texture.levels.length &&
    found.levels.every((level, i) => level.every((value, j) => value === texture.levels[i]![j]))
  if (!same) fail(`wrote ${target}, but "${texture.name}" did not come back as written`)
}

console.log(
  JSON.stringify(
    {
      file: target,
      created: !existed,
      replaced,
      entries: built.map(({ texture, source }) => ({
        name: texture.name,
        size: `${texture.width}x${texture.height}`,
        from: `${source.width}x${source.height}`,
        format: texture.format,
        levels: texture.levels.length,
      })),
      library: back.map(({ name }) => name),
      textures: dataPath(target),
      warnings: built
        .filter(({ texture }) => Math.max(texture.width, texture.height) > RETAIL_SIDE)
        .map(({ texture }) => `${texture.name} is larger than any retail texture (${RETAIL_SIDE})`),
    },
    null,
    2,
  ),
)
