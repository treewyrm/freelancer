import { deepStrictEqual, notStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, it } from 'node:test'
import { list, load, skip, type TreeAsset as Asset } from '#/corpus.js'
import { getResourceId } from '#/hash.js'
import BufferView from '#/utility/bufferview.js'
import {
  CONTROL_ROOT_ID,
  readEffectLibrary,
  readEntry,
  readPair,
  writeEffectLibrary,
  type NodeInstance,
  type Pair,
} from './effect.js'
import { readArray, readString } from './misc.js'
import { colorAt, curveAt, floatAt, transformAt } from './evaluation.js'
import { getNodeName, readNodeLibrary, writeNodeLibrary, type Node } from './node.js'
import {
  DEFAULT_TRANSFORM_ORDER,
  EaseType,
  type LoopAnimation,
  type VectorKeyframe,
} from './animation.js'
import type { PropertyType } from './property.js'

const assets = () => load('ale')

const bytes = ({ buffer, byteOffset, byteLength }: ArrayBufferView) =>
  new Uint8Array(buffer, byteOffset, byteLength)

const same = (a: Uint8Array, b: Uint8Array) =>
  a.byteLength === b.byteLength && a.every((value, index) => value === b[index])

/** Every `.ale` holds exactly these two files, each in a directory of the same name. */
const nodeFile = ({ root }: Asset) =>
  root.getDirectory('AlchemyNodeLibrary')?.getFile('AlchemyNodeLibrary')

const effectFile = ({ root }: Asset) => root.getDirectory('ALEffectLib')?.getFile('ALEffectLib')

const nodes = (asset: Asset) => readNodeLibrary(BufferView.from(nodeFile(asset)!))

const effects = (asset: Asset) => readEffectLibrary(BufferView.from(effectFile(asset)!))

/** Each effect's `Pair` records as the file stores them, with no tree built from them. */
function rawPairs(view: BufferView): Pair[][] {
  const version = view.readFloat32()

  return Array.from({ length: view.readUint32() }, () => {
    readString(view)
    if (version > 1) view.offset += 16

    readArray(view, readEntry, view.readInt32())
    return readArray(view, readPair, view.readInt32())
  })
}

/** Targets per source, in the order the records name them. */
function bySource(pairs: Pair[]): Map<number, number[]> {
  const sources = new Map<number, number[]>()

  for (const { sourceId, targetId } of pairs) {
    const targets = sources.get(sourceId) ?? []

    targets.push(targetId)
    sources.set(sourceId, targets)
  }

  return sources
}

function* walk(instances: NodeInstance[]): Generator<NodeInstance> {
  for (const instance of instances) {
    yield instance
    yield* walk(instance.children)
  }
}

/** Only Freelancer's own two node types carry properties absent from the Alchemy name list. */
const unresolvedProperties = new Map([
  ['0x1C65B7B9', { type: 'boolean', owner: 'FLBeamAppearance' }],
  ['0x03503B61', { type: 'boolean', owner: 'FLBeamAppearance' }],
  ['0x0ABE0402', { type: 'boolean', owner: 'FLBeamAppearance' }],
  ['0x0BA0B3BB', { type: 'transform', owner: 'FLBeamAppearance' }],
  ['0xE63AA248', { type: 'animatedCurve', owner: 'FLDustField' }],
])

describe('retail asset corpus', { skip }, () => {
  it('finds assets to read, each holding both libraries and nothing else', () => {
    const found = assets()

    strictEqual(found.length, list('ale').length)
    ok(found.length > 500, `expected the full effect corpus, found ${found.length}`)

    for (const asset of found) {
      deepStrictEqual(
        asset.root.children.map(({ name }) => name).sort(),
        ['ALEffectLib', 'AlchemyNodeLibrary'],
        asset.path,
      )
      ok(nodeFile(asset) && effectFile(asset), asset.path)
    }
  })

  describe('AlchemyNodeLibrary', () => {
    // One FxConeEmitter in gf_explosion_br_large01.ale carries a Node_Name of '', hashing to
    // zero. No instance anywhere references it, so it is authoring debris rather than a form
    // the reader has to resolve — but it does mean a name cannot be assumed non-empty.
    it('reads every node, all of them named, uniquely within their library', () => {
      let count = 0
      let blank = 0

      for (const asset of assets()) {
        const seen = new Set<string>()

        for (const node of nodes(asset).nodes) {
          const name = getNodeName(node)

          notStrictEqual(name, undefined, `${asset.path}: ${node.type} has no Node_Name`)
          if (name === '') blank++
          else {
            ok(!seen.has(name!), `${asset.path}: duplicate node name ${name}`)
            seen.add(name!)
          }
          count++
        }
      }

      strictEqual(count, 5575)
      strictEqual(blank, 1)
    })

    it('is always version 1.1', () => {
      for (const asset of assets())
        strictEqual(Math.fround(nodes(asset).version), Math.fround(1.1), asset.path)
    })

    it('only uses node types the reader knows about', () => {
      const seen = new Set<string>()

      for (const asset of assets()) for (const { type } of nodes(asset).nodes) seen.add(type)

      deepStrictEqual([...seen].sort(), [
        'FLBeamAppearance',
        'FLBeamField',
        'FLDustAppearance',
        'FLDustField',
        'FxAirField',
        'FxBasicAppearance',
        'FxCollideField',
        'FxConeEmitter',
        'FxCubeEmitter',
        'FxGravityField',
        'FxMeshAppearance',
        'FxParticleAppearance',
        'FxPerpAppearance',
        'FxRadialField',
        'FxRectAppearance',
        'FxSphereEmitter',
        'FxTurbulenceField',
      ])
    })

    // Retail encodes the empty string two ways: a prefix of 1 followed by a NUL and its
    // padding byte, and a bare zero prefix carrying no payload at all. Both decode to '' and
    // the game reads either. The writer emits the four-byte form, which is what all but two
    // files use, so those two come back two bytes longer. Nothing else about them changes.
    it('re-serialises every library byte for byte, bar two empty-string encodings', () => {
      const short: string[] = []

      for (const asset of assets()) {
        const original = bytes(nodeFile(asset)!)
        const written = bytes(writeNodeLibrary(nodes(asset)))

        if (same(written, original)) continue

        strictEqual(written.byteLength, original.byteLength + 2, asset.path)
        short.push(asset.path)
      }

      deepStrictEqual(short, ['FX/WEAPONS/flashgrenade.ale', 'FX/MISC/rtc_vanceimpact.ale'])
    })

    // Three things in this data used to break evaluation, all of them fixed in `evaluation.ts`
    // and covered singly in `evaluation.test.ts`: a curve of one keyframe spans no range and
    // divided by zero (10831 of the 26617 curves and 1155 of the 1289 enabled transforms came
    // back NaN), nine keyframes carry an easing byte outside the enum, and seven eased lists
    // are empty, which threw. Nothing here should now be anything but a finite number.
    it('evaluates every animated property to a finite number', () => {
      let curves = 0
      let transforms = 0

      const finite = (value: number, where: string) => ok(Number.isFinite(value), where)

      for (const asset of assets())
        for (const node of nodes(asset).nodes)
          for (const property of node.properties) {
            const where = `${asset.path}: ${node.type}/${property.name}`

            for (const p of [0, 0.5, 1])
              for (const t of [0, 0.5, 1, 2]) {
                switch (property.type) {
                  case 'animatedFloat':
                    finite(floatAt(property.value, p, t), where)
                    break

                  case 'animatedColor': {
                    const { x, y, z } = colorAt(property.value, p, t)
                    for (const value of [x, y, z]) finite(value, where)
                    break
                  }

                  case 'animatedCurve':
                    finite(curveAt(property.value, p, t), where)
                    if (!p && !t) curves++
                    break

                  case 'transform': {
                    const { position, rotation, scale } = transformAt(property.value, p, t)
                    for (const { x, y, z } of [position, rotation, scale])
                      for (const value of [x, y, z]) finite(value, where)
                    if (!p && !t && property.value.curves) transforms++
                    break
                  }
                }
              }
          }

      strictEqual(curves, 26617)
      strictEqual(transforms, 1289)
    })

    // The easing byte indexes alchemy.dll's table of seven functions. Seven keyframes hold a byte
    // past it, and every one is on a list of a single keyframe, which never calls an easing — see
    // [Easing] in ALCHEMY.md. The two 6s, once counted here, are the table's seventh entry.
    it('keeps easing within the table bar seven single-keyframe lists in one file', () => {
      const stray: {
        path: string
        node: string | undefined
        property: string
        easing: number
        keyframes: number
      }[] = []

      for (const asset of assets())
        for (const node of nodes(asset).nodes)
          for (const property of node.properties)
            switch (property.type) {
              // Only these two nest an eased list inside each keyframe; a curve nests a
              // looped one, which wraps by flags instead of easing.
              case 'animatedFloat':
              case 'animatedColor':
                for (const { easing, keyframes } of property.value.keyframes)
                  if (!(easing in EaseType))
                    stray.push({
                      path: asset.path,
                      node: getNodeName(node),
                      property: property.name,
                      easing,
                      keyframes: keyframes.length,
                    })

              // falls through
              case 'animatedCurve':
                ok(
                  property.value.easing in EaseType,
                  `${asset.path}: outer easing ${property.value.easing}`,
                )
            }

      // Junk in a slot nothing reads. Every value has its low three bits clear and
      // bit 3 set, every list holds a single keyframe, and all seven are in one unused effect.
      const junk = stray.filter(({ keyframes }) => keyframes === 1)

      deepStrictEqual(
        junk.map(({ path, node, easing }) => [path, node, easing]),
        [
          ['FX/WEAPONS/gf_bolt01.ale', 'gf_bolt01.app', 120],
          ['FX/WEAPONS/gf_bolt01.ale', 'gf_bolt01.app', 120],
          ['FX/WEAPONS/gf_bolt01.ale', 'gf_bolt01.app', 120],
          ['FX/WEAPONS/gf_bolt01.ale', 'gf_bolt01.app', 8],
          ['FX/WEAPONS/gf_bolt01.ale', 'gf_bolt01.app', 136],
          ['FX/WEAPONS/gf_bolt01.ale', 'gf_bolt01.app', 8],
          ['FX/WEAPONS/gf_bolt01.ale', 'gf_bolt01_Cone.emt', 248],
        ],
      )

      for (const { easing } of junk)
        strictEqual(easing & 0b1111, 0b1000, `0x${easing.toString(16)}`)

      strictEqual(stray.length, junk.length, 'every byte past the table is on a single keyframe')
    })

    // `AutoInverse` (6) and `FLDustAppearance` imply one another across the whole corpus: the
    // node type has exactly two instances and both use it, and no other node type uses it
    // anywhere. Every other dust in the game — icedust, leedsdust, snowdust and the rest — builds
    // the same effect out of `FxBasicAppearance` with `Smooth` over an identically configured
    // emitter.
    it('confines AutoInverse to the two FLDustAppearance nodes', () => {
      const dust: { path: string; easing: number[] }[] = []
      const elsewhere: string[] = []

      for (const asset of assets())
        for (const node of nodes(asset).nodes) {
          if (node.type !== 'FLDustAppearance') {
            for (const property of node.properties)
              if (
                (property.type === 'animatedFloat' || property.type === 'animatedColor') &&
                property.value.keyframes.some(({ easing }) => easing === EaseType.AutoInverse)
              )
                elsewhere.push(`${asset.path}/${property.name}`)

            continue
          }

          const alpha = node.properties.find(({ name }) => name === 'BasicApp_Alpha')
          ok(alpha?.type === 'animatedFloat', `${asset.path}: alpha is not animated`)

          dust.push({ path: asset.path, easing: alpha.value.keyframes.map(({ easing }) => easing) })
        }

      deepStrictEqual(dust, [
        { path: 'FX/SPACE/dust.ale', easing: [EaseType.AutoInverse] },
        { path: 'FX/SPACE/motionblur_dust.ale', easing: [EaseType.AutoInverse] },
      ])
      deepStrictEqual(elsewhere, [])
    })

    // The wrap word is two four-bit modes (alchemy.dll 0x6246b00, 0x6246c2f), and retail uses
    // six words. Only 0x01 and 0x10 mean what the bitfield reading once took them for; 0x20,
    // 0x30 and 0x33 sit on eight curves that span a range, all but one a `Node_Transform`. The
    // high byte is zero on all 39,355 lists, so none carries `reserved`.
    it('uses six wrap words, none past oscillate', () => {
      const words = new Map<number, number>()
      const count = ({ before, after, reserved = 0 }: LoopAnimation<VectorKeyframe>) => {
        const word = (reserved << 8) | (after << 4) | before
        words.set(word, (words.get(word) ?? 0) + 1)
      }

      for (const asset of assets())
        for (const node of nodes(asset).nodes)
          for (const property of node.properties) {
            if (property.type === 'animatedCurve') property.value.keyframes.forEach(count)

            if (property.type === 'transform' && property.value.curves) {
              const { position, rotation, scale } = property.value.curves
              for (const point of [position, rotation, scale])
                for (const curve of [point.x, point.y, point.z]) curve.keyframes.forEach(count)
            }
          }

      deepStrictEqual(
        [...words].sort(([a], [b]) => a - b),
        [
          [0x00, 38715],
          [0x01, 7],
          [0x10, 623],
          [0x20, 4],
          [0x30, 4],
          [0x33, 2],
        ],
      )
    })

    // A transform opens with three order bytes alchemy.dll never evaluates, and every retail one
    // carries the DLL's own default. Whether curves follow is the fourth byte's sign bit.
    it('gives every transform the default order, and curves to 1289 of them', () => {
      const orders = new Map<string, number>()
      let curves = 0

      for (const asset of assets())
        for (const node of nodes(asset).nodes)
          for (const property of node.properties)
            if (property.type === 'transform') {
              const key = property.value.order.join(' ')
              orders.set(key, (orders.get(key) ?? 0) + 1)
              if (property.value.curves) curves++
            }

      deepStrictEqual([...orders], [[DEFAULT_TRANSFORM_ORDER.join(' '), 5590]])
      strictEqual(curves, 1289)
    })

    // Half of every looped list in the game is empty and most of the rest holds a single
    // keyframe, so the shapes that span no range are the common case rather than the edge one.
    // A looped list carries a fallback for empty; an eased one does not, and evaluates to zero.
    it('spans no range in most of its curves, and none at all in half', () => {
      const lists = { empty: 0, single: 0, sameKey: 0, spanning: 0 }
      const eased: string[] = []

      for (const asset of assets())
        for (const node of nodes(asset).nodes)
          for (const property of node.properties)
            switch (property.type) {
              case 'animatedCurve':
                for (const { keyframes } of property.value.keyframes) {
                  if (!keyframes.length) lists.empty++
                  else if (keyframes.length === 1) lists.single++
                  else if (keyframes[0]!.key === keyframes.at(-1)!.key) lists.sameKey++
                  else lists.spanning++
                }
                break

              case 'animatedFloat':
              case 'animatedColor':
                for (const { keyframes } of property.value.keyframes)
                  if (!keyframes.length) eased.push(`${asset.path}/${property.name}`)
                break
            }

      deepStrictEqual(lists, { empty: 14127, single: 11791, sameKey: 40, spanning: 1704 })
      deepStrictEqual(eased, [
        'FX/MISC/rain_rtc.ale/BasicApp_Rotate',
        'FX/MISC/rain_rtc.ale/BasicApp_Rotate',
        'FX/MISC/standardeffects.ale/BasicApp_Rotate',
        'FX/MISC/standardeffects.ale/BasicApp_Alpha',
        'FX/MISC/standardeffects.ale/BasicApp_Size',
        'FX/MISC/standardeffects.ale/BasicApp_Alpha',
        'FX/MISC/standardeffects.ale/BasicApp_Size',
      ])
    })

    it('confines unnamed property hashes to the two Freelancer-specific node types', () => {
      const seen = new Map<string, { type: PropertyType; owner: string }>()

      for (const asset of assets())
        for (const { type: owner, properties } of nodes(asset).nodes)
          for (const { name, type } of properties) {
            if (!name.startsWith('0x')) continue

            const known = unresolvedProperties.get(name)
            ok(known, `${asset.path}: new unnamed property ${name} on ${owner}`)
            strictEqual(type, known.type, `${name} on ${owner}`)
            strictEqual(owner, known.owner, name)
            seen.set(name, { type, owner })
          }

      strictEqual(seen.size, unresolvedProperties.size)
    })
  })

  describe('ALEffectLib', () => {
    it('is version 1 or 1.1, the latter carrying a bounding sphere per effect', () => {
      let plain = 0
      let extended = 0
      let spheres = 0
      let sphereSet = 0

      for (const asset of assets()) {
        const { version, effects: list } = effects(asset)

        if (version === 1) {
          plain++
          for (const effect of list) strictEqual(effect.bounds, undefined, asset.path)
        } else {
          strictEqual(Math.fround(version), Math.fround(1.1), asset.path)
          extended++

          // A centre and a radius: the radius is never negative, and a centre is never set
          // without one. Most effects leave all four at zero.
          for (const effect of list) {
            const where = `${asset.path}/${effect.name}`
            ok(effect.bounds, where)
            const { center, radius } = effect.bounds

            spheres++
            ok(radius >= 0, where)

            if (radius > 0) sphereSet++
            else deepStrictEqual(center, { x: 0, y: 0, z: 0 }, where)
          }
        }
      }

      strictEqual(plain, 95)
      strictEqual(extended, 501)
      strictEqual(spheres, 972)
      strictEqual(sphereSet, 272)
    })

    // The point of the whole module: alchemy is the one place Freelancer hashes with the
    // character case left alone. Folding it, as every other CRC lookup in this library does,
    // strands nearly half the references — most node names are mixed case.
    it('resolves every instance against its own library, case-sensitively', () => {
      let resolved = 0
      let containers = 0
      let foldedAway = 0

      for (const asset of assets()) {
        const library = nodes(asset).nodes
        const sensitive = new Set(library.map((node) => id(node, true)))
        const folded = new Set(library.map((node) => id(node, false)))

        for (const instance of walk(effects(asset).effects.flatMap(({ children }) => children))) {
          if (instance.crc === CONTROL_ROOT_ID) {
            containers++
            continue
          }

          ok(sensitive.has(instance.crc), `${asset.path}: unresolved 0x${hex(instance.crc)}`)
          resolved++
          if (!folded.has(instance.crc)) foldedAway++
        }
      }

      strictEqual(resolved, 5505)
      strictEqual(containers, 1143)
      strictEqual(foldedAway, 2691)
    })

    // Every effect hangs its instances off one `Control Root` folder, whose CRC names no node.
    it('gives all but 70 effects a single control root', () => {
      let withContainer = 0
      let without = 0

      for (const asset of assets())
        for (const effect of effects(asset).effects) {
          const containers = [...walk(effect.children)].filter(({ crc }) => crc === CONTROL_ROOT_ID)

          if (!containers.length) {
            without++
            continue
          }

          strictEqual(containers.length, 1, `${asset.path}/${effect.name}`)
          const [container] = containers

          ok(effect.children.includes(container!), `${asset.path}/${effect.name}: not a root`)
          strictEqual(container!.flags, 1, `${asset.path}/${effect.name}`)
          strictEqual(container!.targets.length, 0, `${asset.path}/${effect.name}`)

          for (const child of container!.children)
            strictEqual(child.flags, 0, `${asset.path}/${effect.name}`)

          withContainer++
        }

      strictEqual(withContainer, 1143)
      strictEqual(without, 70)
    })

    // The root is what a placement reaches, so a node beside it stays where the effect started. An
    // appearance there keeps its particles in a frame the placement never moves — a trail.
    it('leaves appearances beside the control root in 277 effects', () => {
      let effectsBeside = 0
      let beside = 0
      let under = 0

      for (const asset of assets()) {
        const types = new Map(nodes(asset).nodes.map((node) => [id(node, true), node.type]))
        const appearance = ({ crc }: NodeInstance) => !!types.get(crc)?.endsWith('Appearance')

        for (const { children } of effects(asset).effects) {
          const root = children.find(({ crc }) => crc === CONTROL_ROOT_ID)
          if (!root) continue

          const top = children.filter((instance) => instance !== root && appearance(instance))

          if (top.length) effectsBeside++
          beside += top.length
          under += [...walk(root.children)].filter(appearance).length
        }
      }

      strictEqual(effectsBeside, 277)
      strictEqual(beside, 401)
      strictEqual(under, 2122)
    })

    it('is never itself a link target', () => {
      for (const asset of assets())
        for (const instance of walk(effects(asset).effects.flatMap(({ children }) => children)))
          for (const target of instance.targets)
            notStrictEqual(target.crc, CONTROL_ROOT_ID, asset.path)
    })

    // Entry identifiers are sparse, unordered handles the authoring tool left behind. Of the
    // 1213 effects, 593 use a set other than 1..n and 603 do not list them in ascending order,
    // so they cannot be derived from the tree — they are preserved verbatim on read and reused
    // on write, which is the only reason any effect round-trips at all.
    it('preserves the sparse entry identifiers rather than renumbering them', () => {
      let unordered = 0
      let notDense = 0

      for (const asset of assets())
        for (const effect of effects(asset).effects) {
          // `sort` restores the on-disk entry order, which the identifiers do not follow.
          const ids = [...walk(effect.children)]
            .sort(({ sort: a }, { sort: b }) => a! - b!)
            .map(({ id }) => id)

          for (const value of ids) notStrictEqual(value, undefined, `${asset.path}/${effect.name}`)

          if (ids.some((value, index) => value !== index + 1)) unordered++

          const dense = [...ids].sort((a, b) => a! - b!)
          if (dense.some((value, index) => value !== index + 1)) notDense++
        }

      strictEqual(unordered, 603)
      strictEqual(notDense, 593)
    })

    // Retail pair order follows no rule this corpus can recover: sorting by source, by target,
    // by entry order or by traversal order each explains at most 548 of the 727 effects that
    // carry more than one pair, and none of them explains all. The writer emits pairs in
    // traversal order, which reorders them in 146 files. The links themselves are identical,
    // so re-reading gives back the same model and writing again is a fixed point.
    it('re-serialises every library byte for byte, bar pair ordering in 146 files', () => {
      let reordered = 0

      for (const asset of assets()) {
        const original = bytes(effectFile(asset)!)
        const library = effects(asset)
        const written = writeEffectLibrary(library)

        if (same(bytes(written), original)) continue

        strictEqual(bytes(written).byteLength, original.byteLength, `${asset.path}: size changed`)
        reordered++
      }

      strictEqual(reordered, 146)
    })

    // What the reordering cannot touch: alchemy.dll binds the records in file order (0x621f348),
    // and each binding acts on its source alone — an emitter keeps the last appearance it is
    // given (0x6245b50), an appearance appends its fields. Only each source's own order counts.
    it("keeps every source's targets in file order, which is all the engine reads", () => {
      let count = 0
      let reordered = 0

      for (const asset of assets()) {
        const original = rawPairs(BufferView.from(effectFile(asset)!))
        const written = rawPairs(BufferView.from(writeEffectLibrary(effects(asset))))

        original.forEach((pairs, index) => {
          const other = written[index]!

          count++
          if (
            pairs.some(({ sourceId, targetId }, at) => {
              const pair = other[at]
              return pair?.sourceId !== sourceId || pair.targetId !== targetId
            })
          )
            reordered++

          deepStrictEqual(bySource(other), bySource(pairs), asset.path)
        })
      }

      strictEqual(count, 1213)
      strictEqual(reordered, 201)
    })

    it('reaches a fixed point after one write, model and bytes alike', () => {
      for (const asset of assets()) {
        const library = effects(asset)
        const written = writeEffectLibrary(library)
        const reread = readEffectLibrary(BufferView.from(written))

        deepStrictEqual(reread, library, asset.path)
        ok(same(bytes(writeEffectLibrary(reread)), bytes(written)), `${asset.path}: unstable`)
      }
    })
  })
})

const id = (node: Node, caseSensitive: boolean) =>
  getResourceId(getNodeName(node) ?? '', caseSensitive)

const hex = (value: number) => (value >>> 0).toString(16)
