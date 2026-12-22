/**
 * Says what a Freelancer file is and what it holds, read with the library.
 *
 * Run from the repository root, with an absolute path:
 *
 *   node --no-deprecation --import tsx skills/inspect/scripts/inspect.ts <file> [--json] [--tree]
 *     [--with <file>]... [--id N]
 *
 * - UTF (`.3db` `.cmp` `.ale` `.mat` `.txm` `.vms` `.dfm` `.anm` `.sph` …): what each library in it
 *   holds, with every hash resolved to the name it stands for where the file carries that name.
 *   `--with <file>` (repeatable) lends the material and mesh names of a companion `.mat` or `.vms`.
 *   `--tree` adds the raw directory tree.
 * - INI, BINI and `.fl` saves: the document as text INI.
 * - THN, as Lua source or compiled: the script as Lua source.
 * - Resource DLLs: string and infocard counts and id range; `--id N` prints one, by local id.
 * - RIFF/WAVE: encoding, rate, length, and the slice the game plays.
 * - `.sur`: parts, hulls and bounds. `state_graph.db`: the graphs.
 *
 * Read-only: nothing is written anywhere.
 */
import { readFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { getResourceId } from '#/hash.js'
import BufferView from '#/utility/bufferview.js'
import { Directory, File, isUTF } from '#/utf/index.js'
import { CONTROL_ROOT_ID, readAlchemy, type NodeInstance } from '#/alchemy/index.js'
import { readMaterialLibrary } from '#/material/index.js'
import { readTextureLibrary } from '#/texture/index.js'
import { readVMeshLibrary, vertexByteLength, type VMeshData } from '#/vmesh/index.js'
import { readRigidModel, type RigidModel, type RigidPart } from '#/rigid/index.js'
import { isCompound, type CompoundNode } from '#/compound/index.js'
import { getScriptDuration, readAnimationLibrary } from '#/animation/index.js'
import { Document, formatOf as iniFormatOf, save } from '#/ini/index.js'
import * as iniText from '#/ini/text/index.js'
import * as thn from '#/thn/index.js'
import * as resource from '#/resource/index.js'
import { getDecodedLength, getPlayedRange, isWave, readWave, readWaveform } from '#/wave/index.js'
import { readSurfaceLibrary } from '#/surface/index.js'
import { BEHAVIOR_NAMES, readStateGraphLibrary } from '#/stategraph/index.js'
import { fail as refuse, requireAbsolute } from '../../_shared/cli.js'
import { shortest, stringify } from '../../_shared/json.js'

function fail(message: string): never {
  return refuse('inspect', message)
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    json: { type: 'boolean', default: false },
    tree: { type: 'boolean', default: false },
    id: { type: 'string' },
    with: { type: 'string', multiple: true, default: [] },
  },
})

const path = positionals[0] ?? fail('usage: inspect.ts <file> [--json] [--tree] [--id N]')
requireAbsolute('inspect', path)

let bytes: Uint8Array
try {
  bytes = new Uint8Array(readFileSync(path))
} catch (error) {
  fail((error as Error).message)
}

const extension = extname(path).toLowerCase()

/** A report is a title, then named sections of lines or nested values. */
type Report = Record<string, unknown>

/** Prints a report: JSON with `--json`, otherwise indented text. Text passes through as-is. */
function emit(kind: string, report: Report | string): never {
  if (typeof report === 'string') {
    if (options.json) console.log(stringify({ kind, text: report }))
    else process.stdout.write(report.endsWith('\n') ? report : report + '\n')
    process.exit(0)
  }

  if (options.json) {
    console.log(stringify({ kind, ...report }))
    process.exit(0)
  }

  const lines: string[] = [kind]
  const render = (value: unknown, indent: string): void => {
    if (Array.isArray(value)) for (const item of value) render(item, indent)
    else if (value && typeof value === 'object')
      for (const [key, item] of Object.entries(value)) {
        if (item === undefined) continue
        if (item && typeof item === 'object') {
          lines.push(`${indent}${key}:`)
          render(item, indent + '  ')
        } else
          lines.push(`${indent}${key}: ${String(typeof item === 'number' ? shortest(item) : item)}`)
      }
    else lines.push(`${indent}${String(value)}`)
  }
  render(report, '  ')
  console.log(lines.join('\n'))
  process.exit(0)
}

/** Runs one reader, turning a throw into a line of the report rather than the end of it. */
function attempt<T>(read: () => T): T | { error: string } {
  try {
    return read()
  } catch (error) {
    return { error: (error as Error).message }
  }
}

/** A long list cut to its first `keep` items and a count of the rest. */
const cap = (items: string[], keep = 8): string[] =>
  items.length > keep + 2 ? [...items.slice(0, keep), `… ${items.length - keep} more`] : items

const hex = (value: number) => '0x' + (value >>> 0).toString(16).padStart(8, '0')

// ── UTF ────────────────────────────────────────────────────────────────────────────────────────

function tree(directory: Directory, indent = ''): string[] {
  const lines: string[] = []
  for (const child of directory.children)
    if (child instanceof File) lines.push(`${indent}${child.name} (${child.data.byteLength} B)`)
    else {
      lines.push(`${indent}${child.name}/`)
      // A library of hundreds of entries says nothing more at entry 400 than at entry 4.
      const nested = tree(child, indent + '  ')
      lines.push(
        ...(nested.length > 60
          ? [...nested.slice(0, 40), `${indent}  … ${nested.length - 40} more lines`]
          : nested),
      )
    }
  return lines
}

function meshes(root: Directory, materials: Map<number, string>): Report[] {
  return readVMeshLibrary(root).map((mesh: VMeshData) => ({
    [mesh.name]: {
      crc: hex(getResourceId(mesh.name)),
      primitive: mesh.primitive,
      format: hex(mesh.format),
      vertices: mesh.vertices.byteLength / vertexByteLength(mesh.format),
      indices: mesh.indices.length,
      groups: cap(
        mesh.groups.map(
          (group) =>
            `material ${materials.get(group.materialId) ?? hex(group.materialId)}, vertices ${group.vertexStart}–${group.vertexEnd}, ${group.elementCount} indices`,
        ),
      ),
    },
  }))
}

function part(part: RigidPart, meshNames: Map<number, string>): Report {
  if (part.type !== 'rigid') return { kind: part.type }
  const report: Report = {}
  const source = part.part
  if (source?.type === 'vmeshpart') {
    const ref = source.reference
    report.mesh = `${meshNames.get(ref.meshId) ?? hex(ref.meshId)} (vertices ${ref.vertexStart}+${ref.vertexCount}, groups ${ref.groupStart}+${ref.groupCount})`
  } else if (source?.type === 'multilevel')
    report.levels = source.levels.map((level) =>
      level && level.type === 'vmeshpart'
        ? (meshNames.get(level.reference.meshId) ?? hex(level.reference.meshId))
        : 'empty',
    )
  else if (source?.type === 'trimesh') report.mesh = 'TriMesh, held in the part'
  if (part.hardpoints.length)
    report.hardpoints = cap(
      part.hardpoints.map((hardpoint) => `${hardpoint.name} (${hardpoint.type})`),
      16,
    )
  if (part.wireframe) report.wireframe = `${part.wireframe.indices.length / 2} lines`
  return report
}

function model(model: RigidModel, meshNames: Map<number, string>): Report {
  if (model.type !== 'compound') return part(model, meshNames)
  const walk = (node: CompoundNode<RigidPart>): Report => ({
    [`${node.name} (${node.filename}${node.joint ? `, ${node.joint.type}` : ''})`]: {
      ...part(node.part, meshNames),
      ...(node.children?.length ? { children: node.children.map(walk) } : {}),
    },
  })
  return walk(model)
}

function alchemy(root: Directory): Report | undefined {
  const library = readAlchemy(root)
  if (!library) return

  // Node CRCs are case-sensitive: the one place the game does not fold case.
  const nodes = new Map<number, { name: string; type: string }>()
  for (const node of library.nodes.nodes) {
    const name = node.properties.find((p) => p.name === 'Node_Name')
    if (name?.type === 'string')
      nodes.set(getResourceId(name.value, true), { name: name.value, type: node.type })
  }

  const textures = new Set<string>()
  const lives = new Set<string>()
  for (const node of library.nodes.nodes)
    for (const property of node.properties)
      if (property.type === 'string' && property.value) {
        if (property.name === 'BasicApp_TexName') textures.add(property.value)
        if (property.name === 'ParticleApp_LifeName' || property.name === 'ParticleApp_DeathName')
          lives.add(property.value)
      }

  const used = new Set<number>()
  const label = (instance: NodeInstance): string => {
    if (instance.flags)
      return instance.crc === CONTROL_ROOT_ID ? '(root)' : `(folder ${hex(instance.crc)})`
    used.add(instance.crc)
    const node = nodes.get(instance.crc)
    return node ? `${node.name} [${node.type}]` : `unresolved ${hex(instance.crc)}`
  }
  const walk = (instance: NodeInstance): Report | string => {
    const text = label(instance)
    const targets = instance.targets.map((target) => '→ ' + label(target))
    const children = instance.children.map(walk)
    return targets.length || children.length ? { [text]: [...targets, ...children] } : text
  }

  return {
    versions: `nodes ${library.nodes.version.toFixed(2)}, effects ${library.effects.version.toFixed(2)}`,
    effects: library.effects.effects.map((effect) => ({
      [effect.name]: {
        effect_crc: getResourceId(effect.name, true) | 0,
        tree: effect.children.map(walk),
      },
    })),
    nodes: `${library.nodes.nodes.length}, ${[...nodes.keys()].filter((crc) => !used.has(crc)).length} placed in no effect`,
    textures: [...textures].sort(),
    'particle effects named': lives.size ? [...lives].sort() : undefined,
  }
}

function utf(): never {
  const root = Directory.read(bytes)
  const report: Report = {}

  const materials = attempt(() => readMaterialLibrary(root))
  const materialNames = new Map<number, string>()
  if (!('error' in materials))
    for (const material of materials) materialNames.set(getResourceId(material.name), material.name)

  const meshNames = new Map<number, string>()
  const library = attempt(() => readVMeshLibrary(root))
  if (!('error' in library))
    for (const mesh of library) meshNames.set(getResourceId(mesh.name), mesh.name)

  // A model's materials and meshes often live in a shared .mat or .vms beside it; --with names them.
  for (const companion of options.with) {
    requireAbsolute('inspect', companion)
    let other: Directory
    try {
      other = Directory.read(new Uint8Array(readFileSync(companion)))
    } catch (error) {
      fail(`--with ${companion}: ${(error as Error).message}`)
    }
    for (const material of readMaterialLibrary(other))
      materialNames.set(getResourceId(material.name), material.name)
    for (const mesh of readVMeshLibrary(other)) meshNames.set(getResourceId(mesh.name), mesh.name)
  }

  const fx = attempt(() => alchemy(root))
  if (fx) report.alchemy = fx

  if (root.getDirectory('VMeshLibrary')) report.meshes = attempt(() => meshes(root, materialNames))

  const isModel =
    isCompound(root) ||
    ['VMeshPart', 'MultiLevel', 'TriMesh', 'Camera', 'Sphere'].some((name) =>
      root.getDirectory(name),
    )
  if (isModel && extension !== '.dfm')
    report.model = attempt(() => model(readRigidModel(root), meshNames))
  if (extension === '.dfm')
    report.model = 'deformable: see docs/modules/DEFORMABLE.md, read with readDeformableModel'

  if (!('error' in materials) && materials.length)
    report.materials = materials.map((material) => ({
      [material.name]: [
        material.type,
        ...(
          [
            'diffuseTexture',
            'emissionTexture',
            'detailTexture',
            'nomadTexture',
            'maskTexture',
          ] as const
        )
          .map(
            (slot) =>
              material[slot] && `${slot}: ${material[slot].name} (flags ${material[slot].flags})`,
          )
          .filter(Boolean),
      ],
    }))
  else if ('error' in materials) report.materials = materials

  const textures = attempt(() => readTextureLibrary(root))
  if ('error' in textures) report.textures = textures
  else if (textures.length)
    report.textures = textures.map((texture) => {
      switch (texture.type) {
        case 'image':
          return `${texture.name}: ${texture.width}x${texture.height} ${texture.format}, ${texture.storage}, ${texture.levels.length} levels`
        case 'cube':
          return `${texture.name}: cubemap ${texture.width}x${texture.height} ${texture.format}`
        case 'animated':
          return `${texture.name}: animated`
      }
    })

  if (root.getDirectory('Animation'))
    report.animation = attempt(() =>
      readAnimationLibrary(root).map(
        (script) =>
          `${script.name}: ${getScriptDuration(script).toFixed(3)} s, ${script.maps.length} maps`,
      ),
    )

  const known = new Set([
    'vmeshlibrary',
    'vmeshpart',
    'vmeshwire',
    'multilevel',
    'trimesh',
    'cmpnd',
    'hardpoints',
    'material library',
    'texture library',
    'animation',
    'alchemynodelibrary',
    'aleffectlib',
    'exporter version',
    'camera',
    'sphere',
  ])
  const other = root.children
    .map(({ name }) => name)
    .filter((name) => !known.has(name.toLowerCase()))
  if (other.length) report['other entries at the root'] = other
  if (options.tree) report.tree = tree(root)

  emit(`UTF ${basename(path)}`, report)
}

// ── Everything else ────────────────────────────────────────────────────────────────────────────

/**
 * The DLL's library index, when `freelancer.ini` sits beside it: `resources.dll` is 0, loaded
 * first and listed nowhere, then each `[Resources] DLL` in order from 1 (RESOURCE.md).
 */
function libraryIndex(): number | undefined {
  const name = basename(path).toLowerCase()
  if (name === 'resources.dll') return 0
  try {
    const ini = Document.read(new Uint8Array(readFileSync(join(dirname(path), 'freelancer.ini'))))
    const listed = ini
      .filterSections('Resources')
      .flatMap((section) => section.filterProperties('DLL'))
      .map((property) => String(property.values[0]?.value ?? '').toLowerCase())
    const at = listed.indexOf(name)
    return at < 0 ? undefined : at + 1
  } catch {
    return undefined
  }
}

function dll(): never {
  const resources = resource.read(bytes)
  const strings = resource.readStrings(resources)
  const cards = resource.readInfocards(resources)
  const index = libraryIndex()

  if (options.id !== undefined) {
    // A global id carries its library in the top bits: check it names this DLL, then drop it.
    const asked = Number(options.id)
    if (!Number.isInteger(asked) || asked < 0) fail(`--id takes a whole number, not ${options.id}`)
    if (asked > 0xffff && index !== undefined && asked >>> 16 !== index)
      fail(
        `global id ${asked} is in library ${asked >>> 16}; ${basename(path)} is library ${index}`,
      )
    const id = asked & 0xffff
    const found = strings.get(id) ?? cards.get(id)
    if (found === undefined) fail(`no string or infocard with local id ${id}`)
    emit(`resource ${id}`, found)
  }

  const range = (map: Map<number, string>) => {
    if (!map.size) return 'none'
    const low = Math.min(...map.keys())
    const high = Math.max(...map.keys())
    const global =
      index === undefined ? '' : `, global ${index * 0x10000 + low}–${index * 0x10000 + high}`
    return `${map.size}, local ids ${low}–${high}${global}`
  }

  emit(`resource DLL ${basename(path)}`, {
    strings: range(strings),
    infocards: range(cards),
    library:
      index === undefined
        ? 'index unknown (no freelancer.ini beside it lists it); global id = index × 65536 + local id'
        : `${index}; global id = ${index} × 65536 + local id`,
  })
}

function wave(): never {
  const waveform = readWaveform(readWave(bytes))
  const { encoding } = waveform
  const decoded = getDecodedLength(waveform)
  const played = getPlayedRange(waveform, decoded)
  emit(`WAVE ${basename(path)}`, {
    encoding: `tag ${encoding.tag}, ${encoding.channels} channel(s), ${encoding.sampleRate} Hz`,
    'decoded frames': decoded ?? 'not known from the headers',
    played: `frames ${played.start}+${played.count} (${(played.count / encoding.sampleRate).toFixed(3)} s)`,
  })
}

function surface(): never {
  const parts = readSurfaceLibrary(BufferView.from(bytes))
  emit(`surface ${basename(path)}`, {
    parts: parts.map((part) => ({
      [hex(part.id)]: {
        radius: part.radius,
        points: part.points.length,
        fixed: part.fixed,
        hardpoints: part.hardpoints.length,
      },
    })),
  })
}

function stategraph(): never {
  const graphs = readStateGraphLibrary(bytes)
  emit(`state graphs ${basename(path)}`, {
    behaviours: BEHAVIOR_NAMES.length,
    graphs: graphs.map((graph) => `${graph.name}: ${graph.type}`),
  })
}

function ini(): never {
  const format = iniFormatOf(bytes)
  const document = format === 'save' ? save.read(bytes) : Document.read(bytes)
  emit(`INI (${format}) ${basename(path)}`, iniText.write(document))
}

function script(): never {
  emit(`THN (${thn.formatOf(bytes)}) ${basename(path)}`, thn.text.write(thn.read(bytes)))
}

if (isUTF(bytes)) utf()
if (resource.isImage(bytes)) dll()
if (isWave(bytes)) wave()
if (extension === '.sur') surface()
if (extension === '.db' && /state_graph/i.test(basename(path))) stategraph()
if (thn.formatOf(bytes) === 'bytecode' || ['.thn', '.lua'].includes(extension)) script()
if (iniFormatOf(bytes) !== 'text' || ['.ini', '.fl'].includes(extension)) ini()
fail(`${basename(path)}: not a format this knows (UTF, INI, BINI, save, THN, DLL, WAVE, SUR)`)
