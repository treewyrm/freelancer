import { deepStrictEqual, ok, strictEqual, throws } from 'node:assert/strict'
import { describe, it } from 'node:test'
import { load, skip } from '#/corpus.js'
import Directory from '#/utf/directory.js'
import File from '#/utf/file.js'
import { readRigidModel, writeRigidModel } from './rigid.js'
import { readTriMesh, writeTriMesh, type TriMesh } from './trimesh.js'

/** A quad whose corners share normals and colours but not coordinates. */
const quad = (): TriMesh => ({
  type: 'trimesh',
  groups: [
    {
      material: 'plain',
      primitive: 'list',
      indices: new Uint16Array([0, 1, 2, 2, 1, 3]),
      edges: [{ a: 1, b: 2, angle: 0.5 }],
    },
    { material: 'strip', primitive: 'strip', indices: new Uint16Array([0, 1, 2, 3]) },
  ],
  geometry: {
    indices: new Uint32Array([0, 1, 2, 3]),
    points: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]),
    normals: { indices: new Uint32Array(4), normals: new Float32Array([0, 0, 1]) },
    uv0: {
      indices: new Uint32Array([0, 1, 2, 3]),
      coordinates: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    },
    uv1: { indices: new Uint32Array(4), coordinates: new Float32Array([0.5, 0.5]) },
    colors: {
      indices: new Uint32Array([0, 1, 1, 0]),
      colors: new Uint32Array([0xff000000, 0xffffffff]),
    },
    uvAnimation: {
      targets: new Int32Array([3, -1]),
      frames: new Float32Array([1, 1, 0, 0, 2, 2, 0, 0, 1, 1, 0, 0]),
      rate: 30,
      interpolate: true,
    },
  },
})

const part = (mesh: TriMesh) => new Directory(undefined, [writeTriMesh(mesh)])

describe('TriMesh', () => {
  it('reads back what it writes, through bytes', () => {
    deepStrictEqual(readTriMesh(Directory.read(part(quad()).write())), quad())
  })

  it('leaves absent attributes off the record', () => {
    const mesh = quad()
    const { indices, points } = mesh.geometry
    mesh.geometry = { indices, points }

    deepStrictEqual(readTriMesh(part(mesh)), mesh)
  })

  it('is undefined for a part with no Mesh', () => {
    strictEqual(readTriMesh(new Directory()), undefined)
  })

  it('rejects half an attribute and index lists of different lengths', () => {
    const half = part(quad())
    half.delete('Mesh', 'Geometry', 'UV0_indices')
    throws(() => readTriMesh(half), /Missing UV0_indices/)

    const short = part(quad())
    short.getFile('Mesh', 'Geometry', 'Color0_indices')!.setIntegers(0, 1)
    throws(() => readTriMesh(short), RangeError)

    const mesh = quad()
    mesh.geometry.normals!.indices = new Uint32Array(3)
    throws(() => writeTriMesh(mesh), RangeError)
  })

  it('rejects a UV animation that is not whole frames', () => {
    const cut = part(quad())
    cut.getFile('Mesh', 'Geometry', 'UV0_frame_count')!.setIntegers(4)
    throws(() => readTriMesh(cut), RangeError)

    const mesh = quad()
    mesh.geometry.uvAnimation!.frames = new Float32Array(5)
    throws(() => writeTriMesh(mesh), RangeError)
  })

  it('is a rigid part source, after a VMeshPart', () => {
    const model = readRigidModel(part(quad()))

    ok(model.type === 'rigid')
    deepStrictEqual(model.part, quad())
    deepStrictEqual(readRigidModel(writeRigidModel(model)), model)
  })
})

describe('retail TriMesh', { skip }, () => {
  it('is in tlrtube.3db alone', () => {
    const paths = load('cmp', '3db')
      .filter(({ root }) =>
        [root, ...root.directories].some((directory) => directory.getDirectory('Mesh')),
      )
      .map(({ path }) => path.toLowerCase())

    strictEqual(paths.length, 1)
    ok(/tlrtube\.3db$/.test(paths[0]!))
  })

  it('writes back byte for byte', () => {
    const { root } = load('3db').find(({ path }) => /tlrtube\.3db$/i.test(path))!
    const mesh = readTriMesh(root)
    ok(mesh)

    const { geometry, groups } = mesh
    strictEqual(geometry.indices.length, 57)
    strictEqual(groups[0]!.indices.length, 216)
    strictEqual(geometry.uvAnimation!.frames.length, 151 * 57 * 2)

    const files = (directory: Directory, prefix = ''): [string, string][] =>
      directory.children.flatMap((child) =>
        child instanceof File
          ? [
              [
                prefix + child.name,
                Buffer.from(
                  child.buffer as ArrayBuffer,
                  child.byteOffset,
                  child.byteLength,
                ).toString('hex'),
              ],
            ]
          : files(child, `${prefix}${child.name}/`),
      )

    deepStrictEqual(files(writeTriMesh(mesh)), files(root.getDirectory('Mesh')!))
  })
})
