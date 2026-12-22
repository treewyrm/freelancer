/**
 * Alchemy effects (`.ale`) to and from the effect spec (see `spec.ts`).
 *
 * Run from the repository root, with absolute paths:
 *
 *   node --no-deprecation --import tsx skills/effect/scripts/effect.ts dump <ale>... [--effect NAME]...
 *     [--out spec.json] [--force]
 *   node --no-deprecation --import tsx skills/effect/scripts/effect.ts build <spec.json> --out <file.ale>
 *     [--textures <txm>]... [--force]
 *
 * `dump` writes the named effects, and only the nodes they place, as one spec; several files merge,
 * so effects can be lifted from more than one. Without `--effect` it writes the whole file.
 *
 * `build` checks the spec against what `alchemy.dll` does with it (ALCHEMY.md), writes the `.ale`,
 * reads it back, and requires the spec it reads to be the spec it was given. It prints the
 * `[VisEffect]` lines for the result.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { getResourceId } from '#/hash.js'
import { Directory, isUTF } from '#/utf/index.js'
import {
  CONTROL_ROOT_ID,
  readAlchemy,
  writeAlchemy,
  type Alchemy,
  type NodeInstance,
} from '#/alchemy/index.js'
import { readTextureLibrary } from '#/texture/index.js'
import { dataPath, fail as refuse, requireAbsolute } from '../../_shared/cli.js'
import { stringify } from '../../_shared/json.js'
import { NODE_ROLES, decodeSpec, encodeSpec, nameOfNode, type Spec, type SpecNode } from './spec.js'

function fail(message: string): never {
  return refuse('effect', message)
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    effect: { type: 'string', multiple: true, default: [] },
    textures: { type: 'string', multiple: true, default: [] },
    force: { type: 'boolean', default: false },
  },
})

const [command, ...inputs] = positionals
requireAbsolute('effect', options.out, ...inputs, ...options.textures)

function readUTF(path: string): Directory {
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(readFileSync(path))
  } catch (error) {
    fail((error as Error).message)
  }
  if (!isUTF(bytes)) fail(`${path} is not a UTF file`)
  return Directory.read(bytes)
}

function save(path: string, data: string | Uint8Array): void {
  if (existsSync(path) && !options.force) fail(`${path} exists (pass --force to replace it)`)
  writeFileSync(path, data)
}

// ── dump ───────────────────────────────────────────────────────────────────────────────────────

function dump(): never {
  if (!inputs.length) fail('usage: effect.ts dump <ale>... [--effect NAME]... [--out spec.json]')

  const merged: Spec = { nodeVersion: 1.1, effectVersion: 1.1, effects: [], nodes: [] }
  const nodes = new Map<string, { node: SpecNode; json: string; from: string }>()
  const wanted = new Set(options.effect)
  const found = new Set<string>()
  let first = true

  for (const path of inputs) {
    const library = readAlchemy(readUTF(path))
    if (!library) fail(`${path} holds no Alchemy libraries`)

    const effects = library.effects.effects.filter(({ name }) => !wanted.size || wanted.has(name))
    effects.forEach(({ name }) => found.add(name))

    // Only the nodes the chosen effects place, unless the whole file was asked for.
    const placed = new Set<number>()
    const walk = (instance: NodeInstance) => {
      if (!instance.flags) placed.add(instance.crc)
      instance.children.forEach(walk)
    }
    effects.forEach((effect) => effect.children.forEach(walk))

    const subset: Alchemy = {
      nodes: {
        version: library.nodes.version,
        nodes: library.nodes.nodes.filter((node) => {
          const name = nameOfNode(node)
          return !wanted.size || (name !== undefined && placed.has(getResourceId(name, true) | 0))
        }),
      },
      effects: { version: library.effects.version, effects },
    }

    const spec = encodeSpec(subset)
    merged.effects.push(...spec.effects)
    // The highest version wins: a 1.0 effect in a 1.1 library gains a zero sphere, which nothing reads.
    merged.nodeVersion = first ? spec.nodeVersion : Math.max(merged.nodeVersion, spec.nodeVersion)
    merged.effectVersion = first
      ? spec.effectVersion
      : Math.max(merged.effectVersion, spec.effectVersion)
    first = false

    for (const node of spec.nodes) {
      const json = JSON.stringify(node)
      const seen = nodes.get(node.name)
      if (!seen) nodes.set(node.name, { node, json, from: path })
      else if (seen.json !== json)
        fail(
          `node "${node.name}" differs between ${seen.from} and ${path}: rename one before merging`,
        )
    }
  }

  const missing = [...wanted].filter((name) => !found.has(name))
  if (missing.length) fail(`no effect named ${missing.map((name) => `"${name}"`).join(', ')}`)

  merged.nodes = [...nodes.values()].map(({ node }) => node)
  const text = stringify(merged) + '\n'

  if (options.out) {
    save(options.out, text)
    console.log(
      stringify({
        spec: options.out,
        effects: merged.effects.map(({ name }) => name),
        nodes: merged.nodes.length,
      }),
    )
  } else process.stdout.write(text)
  process.exit(0)
}

// ── build ──────────────────────────────────────────────────────────────────────────────────────

/** What would make the effect wrong in the game without making the file invalid. */
function review(library: Alchemy, textures: Set<number> | undefined): string[] {
  const warnings: string[] = []
  const byCrc = new Map<number, { name: string; type: string }>()
  for (const node of library.nodes.nodes) {
    const name = nameOfNode(node) ?? ''
    byCrc.set(getResourceId(name, true) | 0, { name, type: node.type })
    if (!(node.type in NODE_ROLES))
      warnings.push(`node "${name}": type ${node.type} is not one alchemy.dll builds`)
    if (node.type === 'FxMeshAppearance')
      warnings.push(
        `node "${name}": every FxMeshAppearance crashes the game when it spawns (ALCHEMY.md)`,
      )

    for (const property of node.properties) {
      if (property.type !== 'string') continue
      if (
        property.name === 'BasicApp_TexName' &&
        property.value &&
        textures &&
        !textures.has(getResourceId(property.value))
      )
        warnings.push(
          `node "${name}": texture "${property.value}" is in none of the --textures libraries`,
        )
      if (property.name === 'ParticleApp_LifeName') {
        if (!property.value)
          warnings.push(`node "${name}": no ParticleApp_LifeName, so no particle is born`)
        else if (!library.effects.effects.some((effect) => effect.name === property.value))
          warnings.push(
            `node "${name}": life effect "${property.value}" is not in this file; it must be loaded from another`,
          )
      }
    }
  }

  const placed = new Set<number>()
  for (const effect of library.effects.effects) {
    const roots: NodeInstance[] = []
    const fed = new Set<NodeInstance>()
    const appearances: NodeInstance[] = []

    const walk = (instance: NodeInstance) => {
      if (instance.flags && instance.crc === CONTROL_ROOT_ID) roots.push(instance)
      const node = instance.flags ? undefined : byCrc.get(instance.crc)
      if (node) placed.add(instance.crc)
      const role = node && NODE_ROLES[node.type]

      if (role === 'appearance') appearances.push(instance)
      for (const target of instance.targets) {
        const goal = target.flags ? undefined : byCrc.get(target.crc)
        const goalRole = goal && NODE_ROLES[goal.type]
        if (role === 'emitter' && goalRole !== 'appearance')
          warnings.push(
            `${effect.name}: emitter "${node!.name}" targets ${goal?.name ?? 'a folder'}, not an appearance`,
          )
        if (role === 'appearance' && goalRole !== 'field')
          warnings.push(
            `${effect.name}: appearance "${node!.name}" targets ${goal?.name ?? 'a folder'}, not a field`,
          )
        if (role === 'emitter') fed.add(target)
      }
      if (role === 'emitter' && !instance.targets.length)
        warnings.push(
          `${effect.name}: emitter "${node!.name}" targets no appearance, so emits into nothing`,
        )
      instance.children.forEach(walk)
    }
    effect.children.forEach(walk)

    if (!roots.length)
      warnings.push(
        `${effect.name}: no control root, so each top-level instance takes the placement alone`,
      )
    if (roots.length > 1)
      warnings.push(
        `${effect.name}: ${roots.length} control roots; only the last is placed, the rest stay at the origin`,
      )
    for (const appearance of appearances)
      if (!fed.has(appearance))
        warnings.push(
          `${effect.name}: appearance "${byCrc.get(appearance.crc)!.name}" is fed by no emitter`,
        )
  }

  for (const [crc, { name }] of byCrc)
    if (!placed.has(crc)) warnings.push(`node "${name}" is placed in no effect`)

  return warnings
}

function build(): never {
  const [path] = inputs
  if (!path || !options.out)
    fail('usage: effect.ts build <spec.json> --out <file.ale> [--textures <txm>]...')

  let spec: Spec
  try {
    spec = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    fail(`${path}: ${(error as Error).message}`)
  }

  let library: Alchemy
  try {
    library = decodeSpec(spec)
  } catch (error) {
    fail((error as Error).message)
  }

  // Instances find nodes by case-sensitive CRC, the effect library finds effects the same way.
  const crcs = new Map<number, string>()
  for (const node of library.nodes.nodes) {
    const name = nameOfNode(node)!
    const crc = getResourceId(name, true)
    if (crcs.has(crc)) fail(`node names "${crcs.get(crc)}" and "${name}" hash alike; rename one`)
    crcs.set(crc, name)
  }
  const effectCrcs = new Map<number, string>()
  for (const { name } of library.effects.effects) {
    const crc = getResourceId(name, true)
    if (effectCrcs.has(crc)) fail(`effect names "${effectCrcs.get(crc)}" and "${name}" hash alike`)
    effectCrcs.set(crc, name)
  }

  let textures: Set<number> | undefined
  if (options.textures.length) {
    textures = new Set()
    for (const library of options.textures)
      for (const texture of readTextureLibrary(readUTF(library)))
        textures.add(getResourceId(texture.name))
  }

  const warnings = review(library, textures)

  // Retail's root order: the effect library, then the node library.
  const root = new Directory()
  root.children.push(...writeAlchemy(library).reverse())
  const bytes = root.write()
  save(options.out, bytes)

  // Read back: the spec of what was written must be the spec of what was asked for.
  const back = readAlchemy(Directory.read(new Uint8Array(readFileSync(options.out))))
  if (!back || stringify(encodeSpec(back)) !== stringify(encodeSpec(library)))
    fail(`wrote ${options.out}, but it does not read back as the spec`)

  const alchemy = dataPath(options.out) ?? '<path of the .ale relative to DATA>'
  const ini = library.effects.effects
    .map(({ name }) =>
      [
        '[VisEffect]',
        `nickname = ${name}`,
        `alchemy = ${alchemy}`,
        `effect_crc = ${getResourceId(name, true) | 0}`,
        ...options.textures.map((texture) => `textures = ${dataPath(texture) ?? texture}`),
      ].join('\n'),
    )
    .join('\n\n')

  console.log(
    stringify({
      file: options.out,
      bytes: bytes.byteLength,
      effects: library.effects.effects.map(({ name }) => ({
        name,
        effect_crc: getResourceId(name, true) | 0,
      })),
      nodes: library.nodes.nodes.length,
      warnings,
      ini,
    }),
  )
  process.exit(0)
}

if (command === 'dump') dump()
if (command === 'build') build()
fail('usage: effect.ts dump <ale>... | effect.ts build <spec.json> --out <file.ale>')
