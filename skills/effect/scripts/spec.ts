/**
 * The effect spec: an `.ale` as JSON a person, or Claude, can read and write.
 *
 * It is the library's own typed layer (`readAlchemy` / `writeAlchemy`, ALCHEMY.md) with the three
 * things JSON cannot carry put back in words:
 *
 * - **Instances name their node.** The file stores a case-sensitive CRC of `Node_Name`; the spec
 *   stores the name, and the CRC is taken on the way out.
 * - **Targets name their instance.** The typed layer links instances by object identity; the spec
 *   gives a targeted instance a `ref` (its node name unless two instances share one).
 * - **Enums are names**: `"Smooth"` rather than 4, `["SourceAlpha", "One"]` rather than `{5, 2}`.
 *
 * And it spells the common cases short, each shorthand used only where expanding it gives back
 * exactly what was read — so `decode(encode(x))` writes the same bytes as `x`:
 *
 * | Type            | Shorthand                          | Stands for                                          |
 * | --------------- | ---------------------------------- | --------------------------------------------------- |
 * | `animatedFloat` | `1.5`                              | one sparam level at 0, one key at 0, Smooth both    |
 * | `animatedFloat` | `{ ease, keys: [[t, v], …] }`      | one sparam level at 0, Smooth outer, `ease` inner   |
 * | `animatedColor` | `[r, g, b]`, `{ ease, keys: [[t, [r, g, b]], …] }` | as for `animatedFloat`              |
 * | `animatedCurve` | `10`                               | one level at 0, no keys, `fallback` 10, Hold/Hold   |
 * | `animatedCurve` | `{ curve: [[t, v, in, out], …], fallback?, before?, after? }` | one level at 0, Smooth outer |
 * | `transform`     | `"identity"`                       | no curves, retail's order bytes                     |
 *
 * The long form of each is `{ easing, levels: [...] }`, every level carrying its own `key`.
 */
import { getResourceId } from '#/hash.js'
import {
  BlendingMode,
  CONTROL_ROOT_ID,
  DEFAULT_TRANSFORM_ORDER,
  EaseType,
  WrapMode,
  type Alchemy,
  type AnimatedColor,
  type AnimatedCurve,
  type AnimatedFloat,
  type AnimatedTransform,
  type Effect,
  type Node,
  type NodeInstance,
  type Property,
  type PropertyName,
  type PropertyType,
  type TransformPoint,
} from '#/alchemy/index.js'
import { toNumber } from '../../_shared/json.js'

/**
 * Every property name retail writes, with the one type it is always written as: across all 596
 * retail files no name appears with two types (ALCHEMY.md, "Known names"). Measured from the
 * corpus, the five unnamed hashes included.
 */
export const PROPERTY_TYPES: Record<string, PropertyType> = {
  Node_Name: 'string',
  Node_LifeSpan: 'float',
  Node_Transform: 'transform',
  Appearance_LODCurve: 'animatedFloat',
  BasicApp_TriTexture: 'boolean',
  BasicApp_QuadTexture: 'boolean',
  BasicApp_MotionBlur: 'boolean',
  BasicApp_Color: 'animatedColor',
  BasicApp_Alpha: 'animatedFloat',
  BasicApp_Size: 'animatedFloat',
  BasicApp_HToVAspect: 'animatedFloat',
  BasicApp_Rotate: 'animatedFloat',
  BasicApp_TexName: 'string',
  BasicApp_BlendInfo: 'blending',
  BasicApp_UseCommonTexFrame: 'boolean',
  BasicApp_TexFrame: 'animatedFloat',
  BasicApp_CommonTexFrame: 'animatedCurve',
  BasicApp_FlipTexU: 'boolean',
  BasicApp_FlipTexV: 'boolean',
  Emitter_LODCurve: 'animatedFloat',
  Emitter_InitialParticles: 'integer',
  Emitter_Frequency: 'animatedCurve',
  Emitter_EmitCount: 'animatedCurve',
  Emitter_InitLifeSpan: 'animatedCurve',
  Emitter_Pressure: 'animatedCurve',
  Emitter_VelocityApproach: 'animatedCurve',
  Emitter_MaxParticles: 'animatedCurve',
  ConeEmitter_MinRadius: 'animatedCurve',
  ConeEmitter_MaxRadius: 'animatedCurve',
  ConeEmitter_MinSpread: 'animatedCurve',
  ConeEmitter_MaxSpread: 'animatedCurve',
  SphereEmitter_MinRadius: 'animatedCurve',
  SphereEmitter_MaxRadius: 'animatedCurve',
  CubeEmitter_Width: 'animatedCurve',
  CubeEmitter_Height: 'animatedCurve',
  CubeEmitter_Depth: 'animatedCurve',
  CubeEmitter_MinSpread: 'animatedCurve',
  CubeEmitter_MaxSpread: 'animatedCurve',
  RectApp_Scale: 'animatedFloat',
  RectApp_Length: 'animatedFloat',
  RectApp_Width: 'animatedFloat',
  RectApp_CenterOnPos: 'boolean',
  RectApp_ViewingAngleFade: 'boolean',
  BeamApp_DisablePlaceHolder: 'boolean',
  BeamApp_DupeFirstParticle: 'boolean',
  ParticleApp_LifeName: 'string',
  ParticleApp_DeathName: 'string',
  ParticleApp_UseDynamicRotation: 'boolean',
  ParticleApp_SmoothRotation: 'boolean',
  AirField_Magnitude: 'animatedCurve',
  AirField_Approach: 'animatedCurve',
  GravityField_Gravity: 'animatedCurve',
  RadialField_Radius: 'animatedCurve',
  RadialField_Attenuation: 'animatedFloat',
  RadialField_Magnitude: 'animatedCurve',
  RadialField_Approach: 'animatedCurve',
  TurbulenceField_Magnitude: 'animatedCurve',
  TurbulenceField_Approach: 'animatedCurve',
  CollideField_Reflectivity: 'animatedCurve',
  CollideField_Width: 'animatedCurve',
  CollideField_Height: 'animatedCurve',
  MeshApp_MeshId: 'integer',
  MeshApp_MeshName: 'string',
  MeshApp_UseParticleTransform: 'boolean',
  MeshApp_ParticleTransform: 'transform',
  '0x1C65B7B9': 'boolean',
  '0x03503B61': 'boolean',
  '0x0ABE0402': 'boolean',
  '0x0BA0B3BB': 'transform',
  '0xE63AA248': 'animatedCurve',
}

/**
 * Names the library knows that no retail file sets, so there is no measured type: they need
 * `{ "$type": …, "value": … }`.
 */
const UNTYPED_NAMES = new Set(['OrientedApp_Width', 'OrientedApp_Height', 'BeamApp_LineAppearance'])

/** The node types `alchemy.dll` builds, by role (ALCHEMY.md, "Node library"). */
export const NODE_ROLES: Record<string, 'emitter' | 'appearance' | 'field' | 'folder'> = {
  FxNode: 'folder',
  FxCubeEmitter: 'emitter',
  FxSphereEmitter: 'emitter',
  FxConeEmitter: 'emitter',
  FxBasicAppearance: 'appearance',
  FLDustAppearance: 'appearance',
  FxOrientedAppearance: 'appearance',
  FxParticleAppearance: 'appearance',
  FxMeshAppearance: 'appearance',
  FxRectAppearance: 'appearance',
  FxPerpAppearance: 'appearance',
  FLBeamAppearance: 'appearance',
  FxRadialField: 'field',
  FxCollideField: 'field',
  FxTurbulenceField: 'field',
  FxAirField: 'field',
  FxGravityField: 'field',
  FLDustField: 'field',
  FLBeamField: 'field',
}

// ── Spec types ─────────────────────────────────────────────────────────────────────────────────

export interface SpecInstance {
  /** The node this places, by `Node_Name`. */
  node?: string
  /** A control root: the folder the effect's placement reaches. */
  root?: true
  /** Any other folder: its flags, and its CRC when it is not the root's. */
  folder?: number
  crc?: number
  /** What `targets` elsewhere call this instance. Defaults to `node`. */
  ref?: string
  targets?: string[]
  children?: SpecInstance[]
}

export interface SpecEffect {
  name: string
  bounds?: { center: [number, number, number]; radius: number }
  tree: SpecInstance[]
}

export interface SpecNode {
  type: string
  name: string
  properties: Record<string, unknown>
}

export interface Spec {
  nodeVersion: number
  effectVersion: number
  effects: SpecEffect[]
  nodes: SpecNode[]
}

// ── Enums ──────────────────────────────────────────────────────────────────────────────────────

type NumericEnum = Record<string, string | number>

/** An enum value by its name, or the number itself when it has none (a byte past the table). */
const nameOf = (enumeration: NumericEnum, value: number): string | number =>
  typeof enumeration[value] === 'string' ? (enumeration[value] as string) : value

function valueOf(enumeration: NumericEnum, value: unknown, where: string): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && typeof enumeration[value] === 'number')
    return enumeration[value] as number
  const names = Object.keys(enumeration).filter((key) => Number.isNaN(Number(key)))
  throw new TypeError(`${where}: ${JSON.stringify(value)} is not one of ${names.join(', ')}`)
}

// ── Encoding: library → spec ───────────────────────────────────────────────────────────────────

type Vec = { x: number; y: number; z: number }
const vec = ({ x, y, z }: Vec): [number, number, number] => [x, y, z]

function encodeLevels<T>(
  animation: {
    easing: number
    keyframes: ({ key: number; easing: number } & { keyframes: { key: number; value: T }[] })[]
  },
  value: (value: T) => unknown,
): unknown {
  const smooth = EaseType.Smooth
  const [only] = animation.keyframes
  if (animation.easing === smooth && animation.keyframes.length === 1 && only!.key === 0) {
    const [key] = only!.keyframes
    if (only!.easing === smooth && only!.keyframes.length === 1 && key!.key === 0)
      return value(key!.value)
    return {
      ease: nameOf(EaseType, only!.easing),
      keys: only!.keyframes.map((k) => [k.key, value(k.value)]),
    }
  }
  return {
    easing: nameOf(EaseType, animation.easing),
    levels: animation.keyframes.map((level) => ({
      key: level.key,
      ease: nameOf(EaseType, level.easing),
      keys: level.keyframes.map((k) => [k.key, value(k.value)]),
    })),
  }
}

function encodeCurve(animation: AnimatedCurve): unknown {
  const level = (l: AnimatedCurve['keyframes'][number]) => ({
    ...(l.fallback !== 0 ? { fallback: l.fallback } : {}),
    ...(l.before !== WrapMode.Hold ? { before: nameOf(WrapMode, l.before) } : {}),
    ...(l.after !== WrapMode.Hold ? { after: nameOf(WrapMode, l.after) } : {}),
    ...(l.reserved !== undefined ? { reserved: l.reserved } : {}),
    curve: l.keyframes.map((k) => [k.key, k.value.x, k.value.y, k.value.z]),
  })

  const [only] = animation.keyframes
  if (animation.easing === EaseType.Smooth && animation.keyframes.length === 1 && only!.key === 0) {
    const simple =
      only!.before === WrapMode.Hold &&
      only!.after === WrapMode.Hold &&
      only!.reserved === undefined
    if (simple && only!.keyframes.length === 0) return only!.fallback
    return level(only!)
  }
  return {
    easing: nameOf(EaseType, animation.easing),
    levels: animation.keyframes.map((l) => ({ key: l.key, ...level(l) })),
  }
}

function encodeTransform({ order, curves }: AnimatedTransform): unknown {
  const defaultOrder = order.every((value, i) => value === DEFAULT_TRANSFORM_ORDER[i])
  if (!curves) return defaultOrder ? 'identity' : { order }
  const point = (p: TransformPoint) => [encodeCurve(p.x), encodeCurve(p.y), encodeCurve(p.z)]
  return {
    ...(defaultOrder ? {} : { order }),
    position: point(curves.position),
    rotation: point(curves.rotation),
    scale: point(curves.scale),
  }
}

function encodeValue(property: Property): unknown {
  switch (property.type) {
    case 'boolean':
    case 'integer':
    case 'float':
    case 'string':
      return property.value
    case 'blending':
      return [
        nameOf(BlendingMode, property.value.source),
        nameOf(BlendingMode, property.value.target),
      ]
    case 'transform':
      return encodeTransform(property.value)
    case 'animatedFloat':
      return encodeLevels(property.value, (v: number) => v)
    case 'animatedColor':
      return encodeLevels(property.value, vec)
    case 'animatedCurve':
      return encodeCurve(property.value)
  }
}

/** Node name as `Node_Name` carries it, or `undefined` for a node without one. */
export const nameOfNode = (node: Node): string | undefined => {
  const property = node.properties.find(({ name }) => name === 'Node_Name')
  return property?.type === 'string' ? property.value : undefined
}

export function encodeNode(node: Node): SpecNode {
  const properties: Record<string, unknown> = {}
  for (const property of node.properties) {
    if (property.name === 'Node_Name') continue
    const value = encodeValue(property)
    properties[property.name] =
      PROPERTY_TYPES[property.name] === property.type ? value : { $type: property.type, value }
  }
  return { type: node.type, name: nameOfNode(node) ?? '', properties }
}

/**
 * A 1.1 library stores a sphere for every effect, and 700 of retail's 972 hold four zeros
 * (ALCHEMY.md, "Effect library versions"). The spec leaves those out; {@link decodeSpec} puts them
 * back. The game reads none of it.
 */
const isZeroSphere = ({ center, radius }: { center: Vec; radius: number }) =>
  !center.x && !center.y && !center.z && !radius

export function encodeEffect(effect: Effect, nodeNames: Map<number, string>): SpecEffect {
  // A target is named by its ref; refs default to the node name and are numbered where shared.
  const refs = new Map<NodeInstance, string>()
  const counts = new Map<string, number>()
  const visit = (instance: NodeInstance) => {
    const base = instance.flags
      ? 'folder'
      : (nodeNames.get(instance.crc) ?? `0x${(instance.crc >>> 0).toString(16)}`)
    const count = (counts.get(base) ?? 0) + 1
    counts.set(base, count)
    refs.set(instance, count === 1 ? base : `${base}#${count}`)
    instance.children.forEach(visit)
  }
  effect.children.forEach(visit)

  const targeted = new Set<NodeInstance>()
  const mark = (instance: NodeInstance) => {
    instance.targets.forEach((target) => targeted.add(target))
    instance.children.forEach(mark)
  }
  effect.children.forEach(mark)

  const encode = (instance: NodeInstance): SpecInstance => {
    const spec: SpecInstance = {}
    if (instance.flags === 1 && instance.crc === CONTROL_ROOT_ID) spec.root = true
    else if (instance.flags) {
      spec.folder = instance.flags
      spec.crc = instance.crc
    } else {
      const name = nodeNames.get(instance.crc)
      if (name === undefined) spec.crc = instance.crc
      else spec.node = name
    }
    // A targeted instance states its ref unless its node name says it unambiguously.
    const ref = refs.get(instance)!
    const base = ref.replace(/#\d+$/, '')
    if (targeted.has(instance) && (ref !== spec.node || counts.get(base)! > 1)) spec.ref = ref
    if (instance.targets.length) spec.targets = instance.targets.map((target) => refs.get(target)!)
    if (instance.children.length) spec.children = instance.children.map(encode)
    return spec
  }

  return {
    name: effect.name,
    ...(effect.bounds && !isZeroSphere(effect.bounds)
      ? { bounds: { center: vec(effect.bounds.center), radius: effect.bounds.radius } }
      : {}),
    tree: effect.children.map(encode),
  }
}

// ── Decoding: spec → library ───────────────────────────────────────────────────────────────────

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function triple(value: unknown, where: string): Vec {
  if (!Array.isArray(value) || value.length !== 3)
    throw new TypeError(`${where}: expected [x, y, z]`)
  return {
    x: toNumber(value[0], where),
    y: toNumber(value[1], where),
    z: toNumber(value[2], where),
  }
}

function decodeKeys<T>(keys: unknown, value: (raw: unknown, where: string) => T, where: string) {
  if (!Array.isArray(keys)) throw new TypeError(`${where}: keys must be a list of [key, value]`)
  return keys.map((pair, i) => {
    if (!Array.isArray(pair) || pair.length !== 2)
      throw new TypeError(`${where}[${i}]: expected [key, value]`)
    return { key: toNumber(pair[0], `${where}[${i}]`), value: value(pair[1], `${where}[${i}]`) }
  })
}

function decodeLevels<T>(
  raw: unknown,
  isConstant: (raw: unknown) => boolean,
  value: (raw: unknown, where: string) => T,
  where: string,
) {
  const smooth = EaseType.Smooth
  if (isConstant(raw))
    return {
      easing: smooth,
      keyframes: [{ key: 0, easing: smooth, keyframes: [{ key: 0, value: value(raw, where) }] }],
    }
  if (isRecord(raw) && 'keys' in raw && !('levels' in raw))
    return {
      easing: smooth,
      keyframes: [
        {
          key: 0,
          easing: valueOf(EaseType, raw.ease ?? 'Smooth', `${where}.ease`),
          keyframes: decodeKeys(raw.keys, value, `${where}.keys`),
        },
      ],
    }
  if (isRecord(raw) && Array.isArray(raw.levels))
    return {
      easing: valueOf(EaseType, raw.easing ?? 'Smooth', `${where}.easing`),
      keyframes: raw.levels.map((level: unknown, i: number) => {
        if (!isRecord(level)) throw new TypeError(`${where}.levels[${i}]: expected an object`)
        return {
          key: toNumber(level.key ?? 0, `${where}.levels[${i}].key`),
          easing: valueOf(EaseType, level.ease ?? 'Smooth', `${where}.levels[${i}].ease`),
          keyframes: decodeKeys(level.keys, value, `${where}.levels[${i}].keys`),
        }
      }),
    }
  throw new TypeError(`${where}: not a constant, { ease, keys } or { easing, levels }`)
}

const isNumberLike = (raw: unknown) =>
  typeof raw === 'number' || raw === 'Infinity' || raw === '-Infinity'

function decodeCurve(raw: unknown, where: string): AnimatedCurve {
  const level = (l: Record<string, unknown>, at: string) => {
    if (!Array.isArray(l.curve))
      throw new TypeError(`${at}.curve: expected [[key, value, in, out], …]`)
    return {
      key: toNumber(l.key ?? 0, `${at}.key`),
      fallback: toNumber(l.fallback ?? 0, `${at}.fallback`),
      before: valueOf(WrapMode, l.before ?? 'Hold', `${at}.before`),
      after: valueOf(WrapMode, l.after ?? 'Hold', `${at}.after`),
      ...(l.reserved !== undefined ? { reserved: toNumber(l.reserved, `${at}.reserved`) } : {}),
      keyframes: l.curve.map((k: unknown, i: number) => {
        if (!Array.isArray(k) || k.length !== 4)
          throw new TypeError(`${at}.curve[${i}]: expected [key, value, in, out]`)
        const [key, x, y, z] = k.map((n, j) => toNumber(n, `${at}.curve[${i}][${j}]`))
        return { key: key!, value: { x: x!, y: y!, z: z! } }
      }),
    }
  }

  if (isNumberLike(raw))
    return {
      easing: EaseType.Smooth,
      keyframes: [
        {
          key: 0,
          fallback: toNumber(raw, where),
          before: WrapMode.Hold,
          after: WrapMode.Hold,
          keyframes: [],
        },
      ],
    }
  if (isRecord(raw) && 'curve' in raw)
    return { easing: EaseType.Smooth, keyframes: [level(raw, where)] }
  if (isRecord(raw) && Array.isArray(raw.levels))
    return {
      easing: valueOf(EaseType, raw.easing ?? 'Smooth', `${where}.easing`),
      keyframes: raw.levels.map((l: unknown, i: number) => {
        if (!isRecord(l)) throw new TypeError(`${where}.levels[${i}]: expected an object`)
        return level(l, `${where}.levels[${i}]`)
      }),
    }
  throw new TypeError(`${where}: not a constant, { curve } or { easing, levels }`)
}

function decodeTransform(raw: unknown, where: string): AnimatedTransform {
  const order = (value: unknown): AnimatedTransform['order'] => {
    if (value === undefined) return [...DEFAULT_TRANSFORM_ORDER] as AnimatedTransform['order']
    if (!Array.isArray(value) || value.length !== 3)
      throw new TypeError(`${where}.order: expected [a, b, c]`)
    return value.map((n) => toNumber(n, `${where}.order`)) as AnimatedTransform['order']
  }
  if (raw === 'identity') return { order: order(undefined) }
  if (!isRecord(raw)) throw new TypeError(`${where}: "identity" or { position, rotation, scale }`)
  if (!('position' in raw || 'rotation' in raw || 'scale' in raw))
    return { order: order(raw.order) }

  const point = (value: unknown, name: string, fill: number): TransformPoint => {
    const at = `${where}.${name}`
    const [x, y, z] =
      value === undefined
        ? [fill, fill, fill]
        : Array.isArray(value) && value.length === 3
          ? value
          : []
    if (x === undefined) throw new TypeError(`${at}: expected [x, y, z] curves`)
    return {
      x: decodeCurve(x, `${at}[0]`),
      y: decodeCurve(y, `${at}[1]`),
      z: decodeCurve(z, `${at}[2]`),
    }
  }
  return {
    order: order(raw.order),
    curves: {
      position: point(raw.position, 'position', 0),
      rotation: point(raw.rotation, 'rotation', 0),
      scale: point(raw.scale, 'scale', 1),
    },
  }
}

function decodeValue(type: PropertyType, raw: unknown, where: string): Property['value'] {
  switch (type) {
    case 'boolean':
      if (typeof raw !== 'boolean') throw new TypeError(`${where}: expected true or false`)
      return raw
    case 'integer': {
      const value = toNumber(raw, where)
      if (!Number.isInteger(value)) throw new TypeError(`${where}: expected a whole number`)
      return value
    }
    case 'float':
      return toNumber(raw, where)
    case 'string':
      if (typeof raw !== 'string') throw new TypeError(`${where}: expected a string`)
      return raw
    case 'blending':
      if (!Array.isArray(raw) || raw.length !== 2)
        throw new TypeError(`${where}: expected [source, target]`)
      return {
        source: valueOf(BlendingMode, raw[0], `${where}[0]`),
        target: valueOf(BlendingMode, raw[1], `${where}[1]`),
      }
    case 'transform':
      return decodeTransform(raw, where)
    case 'animatedFloat':
      return decodeLevels(raw, isNumberLike, toNumber, where) as AnimatedFloat
    case 'animatedColor':
      return decodeLevels(
        raw,
        (r) => Array.isArray(r) && r.length === 3 && !Array.isArray(r[0]),
        triple,
        where,
      ) as AnimatedColor
    case 'animatedCurve':
      return decodeCurve(raw, where)
  }
}

export function decodeNode(spec: SpecNode, where: string): Node {
  if (typeof spec.type !== 'string') throw new TypeError(`${where}.type: expected a node type`)
  if (typeof spec.name !== 'string') throw new TypeError(`${where}.name: expected the node's name`)
  const properties: Property[] = [{ name: 'Node_Name', type: 'string', value: spec.name }]
  for (const [given, raw] of Object.entries(spec.properties ?? {})) {
    // A bare hash reads back as the library spells one: 0x and eight upper-case digits.
    const name = /^0x[0-9a-f]{8}$/i.test(given) ? '0x' + given.slice(2).toUpperCase() : given
    const at = `${where} ${spec.name}.${name}`
    if (name === 'Node_Name')
      throw new TypeError(`${at}: the name goes in "name", not in properties`)
    // alchemy.dll finds a property by its CRC. A name it does not know does nothing in the game,
    // and reads back as a bare hash, so only known names and hashes are let through.
    if (!(name in PROPERTY_TYPES) && !UNTYPED_NAMES.has(name) && !/^0x[0-9a-f]{8}$/i.test(name))
      throw new TypeError(`${at}: not a property alchemy.dll knows (ALCHEMY.md, "Known names")`)
    const explicit = isRecord(raw) && typeof raw.$type === 'string'
    const type = (explicit ? raw.$type : PROPERTY_TYPES[name]) as PropertyType | undefined
    if (!type) throw new TypeError(`${at}: unknown property; give it as { "$type": …, "value": … }`)
    const value = decodeValue(type, explicit ? raw.value : raw, at)
    properties.push({ name: name as PropertyName, type, value } as Property)
  }
  return { type: spec.type as Node['type'], properties }
}

/** Builds an effect's instance tree, resolving node names and target refs within it. */
export function decodeEffect(
  spec: SpecEffect,
  nodeNames: Set<string>,
  where: string,
  stored = true,
): Effect {
  if (typeof spec.name !== 'string' || !spec.name)
    throw new TypeError(`${where}.name: expected a name`)
  const at = `${where} ${spec.name}`
  // Explicit refs must be unique. A node name is a ref by default, until two instances share it.
  const explicit = new Map<string, NodeInstance>()
  const implicit = new Map<string, NodeInstance | undefined>()
  const pending: [NodeInstance, string[], string][] = []

  const build = (raw: SpecInstance, path: string): NodeInstance => {
    if (!isRecord(raw as unknown)) throw new TypeError(`${path}: expected an instance object`)
    const instance: NodeInstance = { crc: 0, flags: 0, children: [], targets: [] }
    if (raw.root) {
      instance.flags = 1
      instance.crc = CONTROL_ROOT_ID
    } else if (raw.folder !== undefined) {
      instance.flags = toNumber(raw.folder, `${path}.folder`)
      if (!instance.flags) throw new TypeError(`${path}.folder: a folder's flags are non-zero`)
      instance.crc = raw.crc === undefined ? 0 : toNumber(raw.crc, `${path}.crc`) | 0
    } else if (typeof raw.node === 'string') {
      if (!nodeNames.has(raw.node))
        throw new TypeError(`${path}: no node is named "${raw.node}" (names are case-sensitive)`)
      instance.crc = getResourceId(raw.node, true) | 0
    } else if (raw.crc !== undefined) instance.crc = toNumber(raw.crc, `${path}.crc`) | 0
    else throw new TypeError(`${path}: an instance needs "node", "root" or "folder"`)

    if (raw.ref !== undefined) {
      if (explicit.has(raw.ref)) throw new TypeError(`${path}.ref: "${raw.ref}" is used twice`)
      explicit.set(raw.ref, instance)
    } else if (raw.node !== undefined)
      implicit.set(raw.node, implicit.has(raw.node) ? undefined : instance)
    if (raw.targets) pending.push([instance, raw.targets, path])
    instance.children = (raw.children ?? []).map((child, i) =>
      build(child, `${path}.children[${i}]`),
    )
    return instance
  }

  const children = (spec.tree ?? []).map((raw, i) => build(raw, `${at}.tree[${i}]`))

  for (const [instance, targets, path] of pending)
    for (const ref of targets) {
      const target = explicit.get(ref) ?? implicit.get(ref)
      if (!target && implicit.has(ref))
        throw new TypeError(
          `${path}.targets: "${ref}" names two instances; give the one meant a "ref"`,
        )
      if (!target)
        throw new TypeError(`${path}.targets: no instance in ${spec.name} has ref "${ref}"`)
      instance.targets.push(target)
    }

  const effect: Effect = { name: spec.name, children }
  if (stored) effect.bounds = { center: { x: 0, y: 0, z: 0 }, radius: 0 }
  if (spec.bounds)
    effect.bounds = {
      center: triple(spec.bounds.center, `${at}.bounds.center`),
      radius: toNumber(spec.bounds.radius, `${at}.bounds.radius`),
    }
  return effect
}

export function decodeSpec(spec: Spec): Alchemy {
  if (!isRecord(spec)) throw new TypeError('spec: expected an object')
  const nodes = (spec.nodes ?? []).map((node, i) => decodeNode(node, `nodes[${i}]`))
  const names = new Set(spec.nodes.map(({ name }) => name))
  // Only a library past version 1 stores bounds at all.
  const version = toNumber(spec.effectVersion ?? 1.1, 'effectVersion')
  return {
    nodes: { version: toNumber(spec.nodeVersion ?? 1.1, 'nodeVersion'), nodes },
    effects: {
      version,
      effects: (spec.effects ?? []).map((effect, i) =>
        decodeEffect(effect, names, `effects[${i}]`, version > 1),
      ),
    },
  }
}

export function encodeSpec({ nodes, effects }: Alchemy): Spec {
  const names = new Map<number, string>()
  for (const node of nodes.nodes) {
    const name = nameOfNode(node)
    if (name !== undefined) names.set(getResourceId(name, true), name)
  }
  return {
    nodeVersion: nodes.version,
    effectVersion: effects.version,
    effects: effects.effects.map((effect) => encodeEffect(effect, names)),
    nodes: nodes.nodes.map(encodeNode),
  }
}
