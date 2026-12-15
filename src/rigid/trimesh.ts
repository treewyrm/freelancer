import Directory from '#/utf/directory.js'
import File from '#/utf/file.js'
import {
  readFloat32Array,
  readInt32Array,
  readUint32Array,
  writeFloat32Array,
  writeUint32Array,
} from '#/utf/arrays.js'
import { readFaceGroup, writeFaceGroup, type FaceGroup } from '#/deformable/facegroup.js'
import { type Mapping } from '#/deformable/geometry.js'

/** Normals of a {@link TriMesh}, indexed apart from its points. */
export interface TriMeshNormals {
  /** `Vertex_normal_indices`, one per corner. */
  indices: Uint32Array

  /** `Vertex_normals`, three floats per normal. */
  normals: Float32Array
}

/** Vertex colours of a {@link TriMesh}, indexed apart from its points. */
export interface TriMeshColors {
  /** `Color0_indices`, one per corner. */
  indices: Uint32Array

  /** `Color0`, one `0xAARRGGBB` per colour. */
  colors: Uint32Array
}

/**
 * Frame-by-frame replacement of a mesh's first texture coordinate set.
 *
 * Frame `f` writes `frames[(f * targets.length + i) * 2]` and the float after it over coordinate
 * `targets[i]` of `uv0.coordinates`. The last frame is only ever interpolated towards, so a loop
 * lasts `(frames - 1) / rate` seconds. The game divides by that `frames - 1` (`rendcomp.dll`
 * `0x6c29402`), so it crashes on an animation of one frame.
 */
export interface UVAnimation {
  /** `UV0_anim_lookup` — the UV0 coordinate each entry of a frame replaces, or -1 for none. */
  targets: Int32Array

  /**
   * `UV0_anim` — two floats per target, frame after frame. `UV0_frame_count` states how many frames
   * that is and is derived rather than carried.
   */
  frames: Float32Array

  /** `UV0_fps` — frames per second. */
  rate: number

  /** `UV0_interpolate` — whether coordinates blend between frames or jump at each. */
  interpolate: boolean
}

/**
 * The vertices of a {@link TriMesh}.
 *
 * A vertex to draw is a *corner*: position `i` in every index list at once. The lists are therefore
 * all of one length, while the pools they index into each have their own.
 */
export interface TriMeshGeometry {
  /** `Point_indices` — one entry per corner, indexing {@link points} by triples. */
  indices: Uint32Array

  /** `Points` — three floats per point. */
  points: Float32Array

  /** `Vertex_normal_indices` and `Vertex_normals`. */
  normals?: TriMeshNormals

  /** `UV0_indices` and `UV0`. */
  uv0?: Mapping

  /** `UV1_indices` and `UV1`. */
  uv1?: Mapping

  /** `Color0_indices` and `Color0`. */
  colors?: TriMeshColors

  /** The five `UV0_*` animation files. Replaces coordinates of {@link uv0}. */
  uvAnimation?: UVAnimation
}

/**
 * A mesh held in the part itself rather than referenced from a mesh library, under `Mesh`.
 *
 * `rendcomp.dll` loads one from a part that has no `VMeshPart`, and retail ships a single file with
 * one. See [TriMesh](../../docs/modules/RIGID.md#trimesh).
 */
export interface TriMesh {
  type: 'trimesh'

  /** `Face_groups`, whose `indices` select corners and whose edges join points. */
  groups: FaceGroup[]

  /** `Geometry`. */
  geometry: TriMeshGeometry
}

function required(parent: Directory, name: string): File {
  const file = parent.getFile(name)
  if (!file) throw new Error(`Missing ${name} in ${parent.name}`)

  return file
}

/**
 * Reads the index list and value pool of one vertex attribute. The game draws from the pool through
 * the index list without checking for either, so half a pair is damage rather than an absence.
 */
function readPair(
  parent: Directory,
  indexName: string,
  valueName: string,
  corners: number,
): { indices: Uint32Array; values: File } | undefined {
  if (!parent.getFile(indexName) && !parent.getFile(valueName)) return

  const indices = readUint32Array(required(parent, indexName))
  if (indices.length !== corners)
    throw new RangeError(`${indexName} holds ${indices.length} corners, not ${corners}`)

  return { indices, values: required(parent, valueName) }
}

function readUVAnimation(parent: Directory): UVAnimation | undefined {
  const lookup = parent.getFile('UV0_anim_lookup')
  if (!lookup) return

  const targets = readInt32Array(lookup)
  const frames = readFloat32Array(required(parent, 'UV0_anim'))

  const [count] = required(parent, 'UV0_frame_count').readIntegers()
  const [rate] = required(parent, 'UV0_fps').readFloats()
  const [interpolate] = required(parent, 'UV0_interpolate').readIntegers()

  if (count === undefined || rate === undefined || interpolate === undefined)
    throw new Error(`Empty UV0 animation field in ${parent.name}`)
  if (frames.length !== count * targets.length * 2)
    throw new RangeError(`UV0_anim does not hold ${count} frames of ${targets.length} coordinates`)

  return { targets, frames, rate, interpolate: interpolate !== 0 }
}

function readTriMeshGeometry(parent: Directory): TriMeshGeometry {
  const indices = readUint32Array(required(parent, 'Point_indices'))
  const geometry: TriMeshGeometry = {
    indices,
    points: readFloat32Array(required(parent, 'Points')),
  }

  const pair = (indexName: string, valueName: string) =>
    readPair(parent, indexName, valueName, indices.length)

  const normals = pair('Vertex_normal_indices', 'Vertex_normals')
  if (normals)
    geometry.normals = { indices: normals.indices, normals: readFloat32Array(normals.values) }

  const uv0 = pair('UV0_indices', 'UV0')
  if (uv0) geometry.uv0 = { indices: uv0.indices, coordinates: readFloat32Array(uv0.values) }

  const uv1 = pair('UV1_indices', 'UV1')
  if (uv1) geometry.uv1 = { indices: uv1.indices, coordinates: readFloat32Array(uv1.values) }

  const colors = pair('Color0_indices', 'Color0')
  if (colors) geometry.colors = { indices: colors.indices, colors: readUint32Array(colors.values) }

  const uvAnimation = readUVAnimation(parent)
  if (uvAnimation) geometry.uvAnimation = uvAnimation

  return geometry
}

/**
 * Reads the `Mesh` directory of a part fragment. `undefined` when the part has none, so a caller can
 * probe for it the way it does for a `VMeshPart`.
 * @param parent The part directory holding `Mesh`, not the `Mesh` directory itself
 * @throws Error when the face groups, the geometry or half of an attribute pair is missing.
 * @throws RangeError when the index lists differ in length, or the UV animation is cut short.
 */
export function readTriMesh(parent: Directory): TriMesh | undefined {
  const directory = parent.getDirectory('Mesh')
  if (!directory) return

  const groups = directory.getDirectory('Face_groups')
  if (!groups) throw new Error('Missing Face_groups in Mesh')

  const geometry = directory.getDirectory('Geometry')
  if (!geometry) throw new Error('Missing Geometry in Mesh')

  return {
    type: 'trimesh',
    groups: groups.directories.map((group) => readFaceGroup(group)),
    geometry: readTriMeshGeometry(geometry),
  }
}

function writeTriMeshGeometry(geometry: TriMeshGeometry): Directory {
  const { indices, points, normals, uv0, uv1, colors, uvAnimation } = geometry

  for (const list of [normals, uv0, uv1, colors])
    if (list && list.indices.length !== indices.length)
      throw new RangeError(`Index lists differ: ${list.indices.length} and ${indices.length}`)

  const directory = new Directory('Geometry', [writeUint32Array('Point_indices', indices)])
  const { children } = directory

  if (normals) children.push(writeUint32Array('Vertex_normal_indices', normals.indices))
  if (uv0) children.push(writeUint32Array('UV0_indices', uv0.indices))
  if (uv1) children.push(writeUint32Array('UV1_indices', uv1.indices))
  if (colors) children.push(writeUint32Array('Color0_indices', colors.indices))

  children.push(writeFloat32Array('Points', points))

  if (normals) children.push(writeFloat32Array('Vertex_normals', normals.normals))
  if (uv0) children.push(writeFloat32Array('UV0', uv0.coordinates))
  if (uv1) children.push(writeFloat32Array('UV1', uv1.coordinates))
  if (colors) children.push(writeUint32Array('Color0', colors.colors))

  if (uvAnimation) {
    const { targets, frames, rate, interpolate } = uvAnimation
    const count = frames.length / (targets.length * 2)

    if (!Number.isInteger(count))
      throw new RangeError(`UV animation is not whole frames of ${targets.length} coordinates`)

    children.push(
      writeUint32Array('UV0_anim_lookup', targets),
      new File('UV0_frame_count').setIntegers(count),
      writeFloat32Array('UV0_anim', frames),
      new File('UV0_fps').setFloats(rate),
      new File('UV0_interpolate').setIntegers(interpolate ? 1 : 0),
    )
  }

  return directory
}

/**
 * Writes a `Mesh` directory, in the file order of the one retail mesh. `Count` is derived from the
 * groups.
 * @throws RangeError when the index lists differ in length, or the UV animation is not whole frames.
 */
export function writeTriMesh({ groups, geometry }: TriMesh): Directory {
  return new Directory('Mesh', [
    new Directory('Face_groups', [
      new File('Count').setIntegers(groups.length),
      ...groups.map((group, index) => writeFaceGroup(group, index)),
    ]),
    writeTriMeshGeometry(geometry),
  ])
}
