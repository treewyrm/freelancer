---
name: effect
description: Creates and edits Freelancer Alchemy particle effects (.ale) from a description — engine trails, explosions, glows, sparks, smoke, muzzle flashes — by dumping retail or existing effects to an editable JSON spec, composing or changing it, and building a checked .ale with its [VisEffect] lines. Use when the user asks for a new effect, a variation of an existing one (colour, size, speed, lifetime, texture), to combine effects, or to change an .ale in their mod.
argument-hint: <description of the effect>
---

# Alchemy effect from a description

An `.ale` holds a **node library** (emitters, appearances and fields, each a typed parameter block)
and an **effect library** (named trees that place those nodes). `docs/modules/ALCHEMY.md` is the
reference: every property, its default, and what `alchemy.dll` does with it. Read its "Known names"
section before setting values. A name like `BasicApp_Size` does not say that it is a
*half*-extent.

## Workflow

1. **Start from something that works.**
   - To make something like an existing effect, find the closest retail one. Effects live under
     `DATA/FX/{ENGINES,EXPLOSIONS,WEAPONS,SHIELDS,HULL_HITS,EQUIPMENT,MISC,SPACE}`, and each
     folder's `*_ale.ini` lists them. Use the inspect skill on candidates to see their trees and
     textures, then dump the one you want.
   - From scratch, copy `${CLAUDE_SKILL_DIR}/starter.json`: one cone emitter feeding one additive
     sprite, under a control root.
2. **Edit the spec.** Rename *every* effect and node name to the user's own prefix (a mod prefix,
   not `gf_`). Change the instance refs and targets that name them too. Then set the properties
   the request is about.
3. **Make the textures** the effect names with the texture skill, or reuse retail ones (inspect a
   `DATA/FX/*.txm` to see what each holds).
4. **Build**, passing every texture library the effect will load, and relay the warnings and the
   INI.

```sh
cd "${CLAUDE_SKILL_DIR}/../.." && node --no-deprecation --import tsx skills/effect/scripts/effect.ts \
  dump "/abs/retail.ale" [more .ale…] [--effect NAME]... --out "/abs/spec.json" [--force]

cd "${CLAUDE_SKILL_DIR}/../.." && node --no-deprecation --import tsx skills/effect/scripts/effect.ts \
  build "/abs/spec.json" --out "/abs/DATA/FX/MYMOD/my_effect.ale" --textures "/abs/x.txm"... [--force]
```

**Every path must be absolute.** If `node_modules/tsx` is missing in the repository root, tell the
user, and with their agreement run `npm ci` there first. Keep the spec in the session's scratch
space or beside the output, as the user prefers.

`dump` writes only the nodes the named effects place, and merges several files into one spec. A
node name present in two files with different contents is refused: rename one first.

## The spec

```jsonc
{
  "nodeVersion": 1.1, "effectVersion": 1.1,
  "effects": [{ "name": "my_fx", "tree": [
    { "root": true, "children": [                                // the control root
      { "node": "my_fx.emt", "targets": ["my_fx.app"] },         // emitter → its appearance
      { "node": "my_fx.app", "targets": ["my_fx.wind"] },        // appearance → a field
      { "node": "my_fx.wind" } ] } ] }],
  "nodes": [{ "type": "FxConeEmitter", "name": "my_fx.emt", "properties": { "Emitter_Frequency": 30 } }]
}
```

- **Instances** are `{ "node": name }`, `{ "root": true }` (a folder carrying the control root),
  or `{ "folder": flags, "crc": n }` (any other folder). Each may have `children` and `targets`.
- **Targets** name instances by `ref`, which defaults to the node name. When one node is placed
  twice in an effect, give the targeted instance an explicit `"ref"`.
- **Properties** are keyed by name, with the type fixed by the name. Names retail never writes
  take `{ "$type": …, "value": … }`. A name `alchemy.dll` does not know is refused.
- **Values:**

| Type            | Write                                                        | Notes                          |
| --------------- | ------------------------------------------------------------ | ------------------------------ |
| `float`         | `2.5`, `"Infinity"`                                          | `Node_LifeSpan` infinite = never expires |
| `blending`      | `["SourceAlpha", "One"]`                                     | `D3DBLEND` names; that pair is additive |
| `animatedFloat` | `1.5` · `{ "ease": "Linear", "keys": [[0, 1], [1, 0]] }`     | keys are `[t, value]`          |
| `animatedColor` | `[1, 0.5, 0]` · `{ "ease": "Linear", "keys": [[0, [1, 1, 1]], [1, [1, 0, 0]]] }` | RGB 0…1 |
| `animatedCurve` | `30` · `{ "curve": [[t, value, inTangent, outTangent], …], "before": "Hold", "after": "Cycle" }` | Hermite |
| `transform`     | `"identity"` · `{ "position": [x, y, z], "rotation": […], "scale": […] }` | each a curve; rotation in degrees |

Each animated type also has a long form, `{ "easing", "levels": [{ "key", … }] }`: one inner
list per *sparam* level, which the host supplies. A dump uses it wherever the short forms would
lose something. Easing names: `Step Linear QuadIn QuadOut Smooth Auto AutoInverse`. Wrap modes:
`Hold Cycle CycleOffset Oscillate Linear`.

## What the values do

Read off retail `alchemy.dll` (ALCHEMY.md). Easy to get wrong from the names alone:

- **Two clocks.** An *appearance's* curves run over each particle's **age, 0…1 of its life**. An
  *emitter's or field's* curves run over the node's own time, in seconds.
- **Emitters** fire along their local **+Y**.
  - `Emitter_Frequency` is particles per second, but frame-rate dependent: 100 at 60 Hz gives 60.
  - `Emitter_EmitCount` is a list of **bursts**, not a rate.
  - `Emitter_InitLifeSpan` is each particle's life in seconds.
  - `Emitter_Pressure` is the launch speed.
  - Spreads are in degrees off +Y.
- **`BasicApp_Size` is a half-extent** on the quad. `BasicApp_Rotate` is in **radians**.
- **`BasicApp_Alpha` wraps past 1**, with no clamp: keep it within 0…1.
- **`BasicApp_BlendInfo`:** `SourceAlpha`/`One` is additive (glows, fire). `SourceAlpha`/
  `InverseSourceAlpha` is ordinary transparency (smoke).
- **`Node_LifeSpan`** is how long a node *works*, from the effect's start. Use `"Infinity"` for
  continuous effects (engines, ambient), and a few seconds for one-shots (explosions).
- **Particles live in their appearance's frame.** The emitter's transform reaches a particle once,
  at birth. Moving the appearance carries every live particle.
- **Placement reaches only the control root**: put everything under it. Appearances draw before
  fields, emitters and folders beside them, whatever the file order.
- **`FxMeshAppearance` crashes the game** when it spawns. Do not use it.

## Build output

JSON with each effect's `effect_crc`, any `warnings`, and `ini`: the `[VisEffect]` block, with
`alchemy` relative to `DATA` when the `.ale` sits under a `DATA` folder. Give that to the user for
an `*_ale.ini` the game loads. An `[Effect]` in `effects.ini` then names it:

```ini
[Effect]
nickname = my_fx
effect_type = EFT_MISC_DUST    ; an [EffectType] from FX/effect_types.ini: culling radius, LOD, run time
vis_effect = my_fx
```

The `[VisEffect]` must load before the `[Effect]` that names it.

**Warnings** are things that make a valid file wrong in the game:
- an emitter feeding nothing, or an appearance nothing feeds;
- no control root, or more than one;
- a texture in none of the `--textures` libraries;
- a particle effect that isn't in the file;
- unplaced nodes.

Fix them, or tell the user why one stands. A line starting `effect:` is a refusal with the exact
place in the spec.

The builder writes the file, reads it back, and requires the result to be the spec it was given.
It cannot show what the effect looks like. Only the game, or a renderer, can.
