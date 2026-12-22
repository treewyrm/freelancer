/**
 * Builds an inventory/shop icon `.3db` from an image, laid out as the retail icons under
 * `DATA/EQUIPMENT/MODELS/COMMODITIES/NN_ICONS` are: one textured quad, one `DcDt` (or `DcDtOcOt`)
 * material, one uncompressed Targa `MIP0`.
 *
 * Run from the repository root, with absolute paths:
 *
 *   node --no-deprecation --import tsx skills/item-icon/scripts/build.ts <image> --out <dir> [--name N] [--size 64] [--force]
 *
 * The image is scaled so its longer side is `size` (see `_shared/image.ts` for the converters),
 * padded square, stored bottom row first, written, then read back and checked.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { getResourceId } from '#/hash.js'
import { Directory } from '#/utf/index.js'
import { readRigidModel, writeRigidModel, type Rigid } from '#/rigid/index.js'
import {
  Primitive,
  readVMeshLibrary,
  VertexFormat,
  setMapCount,
  writeVMeshLibrary,
  type VMeshData,
} from '#/vmesh/index.js'
import { readMaterialLibrary, writeMaterialLibrary, type Material } from '#/material/index.js'
import { readTextureLibrary, writeTextureLibrary, type Texture } from '#/texture/index.js'
import { dataPath, fail as refuse, requireAbsolute } from '../../_shared/cli.js'
import {
  hasAlpha,
  pad,
  readImage,
  readImageAt,
  toBitmap,
  type Pixels,
} from '../../_shared/image.js'

/** Half extents of the retail quad: the 69 icons sharing the majority layout, exporter noise dropped. */
const HALF_WIDTH = 0.035523
const HALF_HEIGHT = 0.034072

/** The majority's UV inset, keeping bilinear filtering off the opposite edge. */
const UV_LOW = 0.0005
const UV_HIGH = 0.9995

/** `Dt_flags` on every retail quad icon. */
const DIFFUSE_FLAGS = 64

/** Group padding as the retail exporter left it (`0xCC`), on every retail quad icon. */
const GROUP_PADDING = 0xcc

/** The four edges, in the order 78 of the 98 retail quads list them. */
const WIRE_INDICES = [0, 1, 2, 3, 1, 3, 2, 0]

const usage = 'usage: build.ts <image> --out <absolute dir> [--name <name>] [--size 64] [--force]'

function fail(message: string): never {
  return refuse('item-icon', message)
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    name: { type: 'string' },
    size: { type: 'string', default: '64' },
    force: { type: 'boolean', default: false },
  },
})

const [input] = positionals
if (!input || !options.out) fail(usage)
requireAbsolute('item-icon', input, options.out)
if (!existsSync(input)) fail(`no such image: ${input}`)

const name = options.name ?? basename(input, extname(input))
if (!/^[A-Za-z0-9_-]+$/.test(name))
  fail(`"${name}" is not usable as a name: use letters, digits, _ and - (pass --name)`)

const size = Number(options.size)
if (!Number.isInteger(size) || size < 8 || size > 512 || (size & (size - 1)) !== 0)
  fail(`size must be a power of two from 8 to 512, not ${options.size}`)

const target = join(options.out, `${name}.3db`)
if (existsSync(target) && !options.force) fail(`${target} exists (pass --force to replace it)`)

// Scale so the longer side is `size`, then centre on the square: transparent where the image has
// alpha, black where it has none, as retail icon backgrounds are.
let scaled: Pixels
try {
  const source = readImage(input)
  const scale = size / Math.max(source.width, source.height)
  scaled = readImageAt(
    input,
    Math.max(1, Math.round(source.width * scale)),
    Math.max(1, Math.round(source.height * scale)),
  )
} catch (error) {
  fail((error as Error).message)
}

const image = pad(scaled, size, size, hasAlpha(scaled))
const alpha = hasAlpha(image)

// Bottom row first, as every retail icon Targa is stored: then V = 0 is the bottom of the picture,
// which is where the quad's UVs put it.
const bitmap = toBitmap(image, alpha ? 4 : 3)

const meshName = `data.equipment.models.commodities.nn_icons.${name.toLowerCase()}.lod0-112.vms`
const materialName = name
const textureName = `${name}.tga`
const meshId = getResourceId(meshName)

const texture: Texture = {
  name: textureName,
  type: 'image',
  storage: 'targa',
  format: alpha ? 'rgba32_8888' : 'rgb24_888',
  width: size,
  height: size,
  flip: false,
  levels: [bitmap],
}

const material: Material = {
  name: materialName,
  type: alpha ? 'DcDtOcOt' : 'DcDt',
  diffuseTexture: { name: textureName, flags: DIFFUSE_FLAGS },
}

// Position, normal, one UV: the 0x112 every retail icon uses.
const format = setMapCount(VertexFormat.Position | VertexFormat.Normal, 1)
const corners: [x: number, y: number, u: number, v: number][] = [
  [HALF_WIDTH, -HALF_HEIGHT, UV_HIGH, UV_LOW],
  [HALF_WIDTH, HALF_HEIGHT, UV_HIGH, UV_HIGH],
  [-HALF_WIDTH, -HALF_HEIGHT, UV_LOW, UV_LOW],
  [-HALF_WIDTH, HALF_HEIGHT, UV_LOW, UV_HIGH],
]
const vertices = new Float32Array(corners.flatMap(([x, y, u, v]) => [x, y, 0, 0, 0, 1, u, v]))

const mesh: VMeshData = {
  name: meshName,
  version: 1,
  primitive: Primitive.TriangleList,
  format,
  groups: [
    {
      materialId: getResourceId(materialName),
      vertexStart: 0,
      vertexEnd: 3,
      elementCount: 6,
      padding: GROUP_PADDING,
    },
  ],
  indices: new Uint16Array([0, 1, 2, 1, 3, 2]),
  vertices: new Uint8Array(vertices.buffer),
}

const rigid: Rigid = {
  type: 'rigid',
  hardpoints: [],
  part: {
    type: 'vmeshpart',
    reference: {
      meshId,
      vertexStart: 0,
      vertexCount: 4,
      indexStart: 0,
      indexCount: 6,
      groupStart: 0,
      groupCount: 1,
      boundingBox: {
        min: { x: -HALF_WIDTH, y: -HALF_HEIGHT, z: 0 },
        max: { x: HALF_WIDTH, y: HALF_HEIGHT, z: 0 },
      },
      boundingSphere: { center: { x: 0, y: 0, z: 0 }, radius: Math.hypot(HALF_WIDTH, HALF_HEIGHT) },
    },
  },
  wireframe: {
    meshId,
    vertexStart: 0,
    vertexCount: 4,
    vertexRange: 4,
    indices: new Uint16Array(WIRE_INDICES),
  },
}

// Retail order: VMeshLibrary, VMeshPart, VMeshWire, Material library, Texture library.
const root = writeRigidModel(rigid)
root.children = [
  writeVMeshLibrary([mesh]),
  ...root.children,
  writeMaterialLibrary([material]),
  writeTextureLibrary([texture]),
]

const bytes = root.write()
writeFileSync(target, bytes)

// Read the file back and follow every reference the game follows.
const back = Directory.read(new Uint8Array(readFileSync(target)))
const model = readRigidModel(back)
const meshes = readVMeshLibrary(back)
const materials = readMaterialLibrary(back)
const textures = readTextureLibrary(back)
const problems: string[] = []

if (model.type !== 'rigid' || model.part?.type !== 'vmeshpart') problems.push('root is not a part')
else {
  const ref = model.part.reference
  const found = meshes.find(({ name }) => getResourceId(name) === ref.meshId)
  if (!found) problems.push('VMeshRef does not resolve to the library mesh')
  else {
    if (found.vertices.byteLength !== 4 * 32) problems.push('mesh does not hold four vertices')
    for (const group of found.groups) {
      const used = materials.find(({ name }) => getResourceId(name) === group.materialId)
      if (!used) problems.push('group material does not resolve')
      else if (!textures.some(({ name }) => name === used.diffuseTexture?.name))
        problems.push('Dt_name does not resolve to the texture library')
    }
  }
  if (model.wireframe?.meshId !== ref.meshId) problems.push('VMeshWire names another mesh')
}

const stored = textures[0]
if (stored?.type !== 'image' || stored.width !== size || stored.height !== size || stored.flip)
  problems.push('texture did not come back as stored')
else if (!stored.levels[0]?.every((value, i) => value === bitmap[i]))
  problems.push('texture pixels changed on the way through')

if (problems.length)
  fail(`wrote ${target}, but it fails its own check:\n  ${problems.join('\n  ')}`)

// The path relative to the DATA folder, when the file lands under one, is what item_icon takes.

console.log(
  JSON.stringify(
    {
      file: target,
      bytes: bytes.byteLength,
      texture: `${size}x${size} ${texture.format}`,
      material: `${materialName} (${material.type})`,
      mesh: meshName,
      padded: scaled.width !== scaled.height,
      item_icon: dataPath(target),
    },
    null,
    2,
  ),
)
