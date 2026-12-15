import Directory from '#/utf/directory.js'
import { readMultiLevel, writeMultiLevel, type MultiLevel } from '#/vmesh/multilevel.js'
import { readVMeshPart, writeVMeshPart, type VMeshPart } from '#/vmesh/part.js'
import { readVMeshWire, writeVMeshWire, type VMeshWire } from '#/vmesh/wireframe.js'
import { isCamera, readCamera, writeCamera, type Camera } from './camera.js'
import { isCompound, type CompoundNode, readCompound, writeCompound } from '#/compound/model.js'
import { readHardpoints, writeHardpoints, type Hardpoint } from '#/compound/hardpoint.js'
import { isSphere, readSphere, writeSphere, type Sphere } from './sphere.js'
import { readTriMesh, writeTriMesh, type TriMesh } from './trimesh.js'

/**
 * What a rigid part hangs its geometry off: one reference, a switch over several, or a mesh held in
 * the part itself.
 */
export type MeshSource = MultiLevel | VMeshPart | TriMesh

/**
 * A geometry part: what it draws, where things attach to it, and its wireframe overlay.
 *
 * `part` is optional — a hierarchy's group nodes carry hardpoints and children but no geometry of
 * their own.
 */
export interface Rigid {
  type: 'rigid'
  hardpoints: Hardpoint[]
  part?: MeshSource
  wireframe?: VMeshWire
}

/** What a `.3db` fragment can be. Only {@link Rigid} carries geometry. */
export type RigidPart = Rigid | Camera | Sphere

/**
 * A rigid model in either form the container allows: a `Cmpnd` hierarchy of parts for a `.cmp`, or
 * the single part a `.3db` or `.sph` writes straight to the file root.
 */
export type RigidModel = CompoundNode<RigidPart> | RigidPart

/**
 * Reads a geometry part: its hardpoints, its mesh source and its wireframe overlay.
 *
 * A part need not have geometry — `part` is absent for the group nodes a hierarchy hangs children
 * off — so nothing here throws on an empty fragment. Where several sources somehow appear, the
 * order is the game's: detail levels, then a reference, then a mesh of the part's own.
 *
 * A piece the fragment does not carry leaves its key off the record rather than setting it to
 * undefined, so the keys a part has are exactly the pieces it was stored with.
 */
function readRigid(parent: Directory): Rigid {
  const rigid: Rigid = { type: 'rigid', hardpoints: readHardpoints(parent) }

  const part = readMultiLevel(parent) ?? readVMeshPart(parent) ?? readTriMesh(parent)
  const wire = readVMeshWire(parent)

  if (part) rigid.part = part
  if (wire) rigid.wireframe = wire

  return rigid
}

/**
 * Writes a geometry part into an unnamed directory, for the caller to name — a compound part takes
 * its name from the fragment filename, a `.3db` root has none.
 *
 * Absent pieces stay absent: no empty `Hardpoints` directory is emitted for a part carrying none.
 */
function writeRigid(rigid: Rigid): Directory {
  const { part, hardpoints, wireframe: wire } = rigid
  const directory = new Directory()

  switch (part?.type) {
    case 'vmeshpart':
      directory.children.push(writeVMeshPart(part))
      break
    case 'multilevel':
      directory.children.push(writeMultiLevel(part))
      break
    case 'trimesh':
      directory.children.push(writeTriMesh(part))
      break
  }

  if (hardpoints.length) directory.children.push(writeHardpoints(hardpoints))
  if (wire) directory.children.push(writeVMeshWire(wire))

  return directory
}

/**
 * Reads one part fragment, dispatching on what the directory holds. Camera and sphere are probed
 * for by name; anything else is geometry, which is the only form with no marker of its own.
 */
function readPart(parent: Directory): RigidPart {
  if (isCamera(parent)) return readCamera(parent)
  if (isSphere(parent)) return readSphere(parent)
  return readRigid(parent)
}

/**
 * Writes one part fragment into an unnamed directory, for the caller to name.
 *
 * A camera fragment is wrapped here, since `writeCamera` returns the inner `Camera` directory and a
 * camera has nothing beside it. `writeRigid` and `writeSphere` already return the part directory,
 * because both carry hardpoints as a sibling — nothing mounts to a camera, which is what makes that
 * asymmetry a statement rather than an oversight.
 */
function writePart(part: RigidPart): Directory {
  switch (part.type) {
    case 'rigid':
      return writeRigid(part)
    case 'camera':
      return new Directory(undefined, [writeCamera(part)])
    case 'sphere':
      return writeSphere(part)
  }
}

/**
 * Reads a rigid model from a file root, either form: a `Cmpnd` hierarchy for a `.cmp`, or the single
 * part a `.3db` or `.sph` carries at the root.
 *
 * `MaterialAnim` is a root-level sibling of `Cmpnd` and is not part of the model — read it from the
 * same root with `readMaterialAnimLibrary`.
 * @param parent File root directory
 */
export function readRigidModel(parent: Directory): RigidModel {
  if (isCompound(parent)) return readCompound(parent, readPart)
  return readPart(parent)
}

/**
 * Writes a rigid model to a file root, in whichever of the two forms the model is — a hierarchy, or
 * a lone part written straight to the root.
 */
export function writeRigidModel(model: RigidModel): Directory {
  switch (model.type) {
    case 'rigid':
      return writeRigid(model)
    case 'compound':
      return writeCompound(model, writePart)
    case 'camera':
    case 'sphere':
      return writePart(model)
  }
}
