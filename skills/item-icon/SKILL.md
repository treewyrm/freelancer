---
name: item-icon
description: Turns an image the user supplies (PNG, JPEG, TGA, anything sips or ImageMagick reads) into a Freelancer inventory/shop icon — the `.3db` a `[Good]` section's `item_icon` names — laid out like the retail icons in DATA/EQUIPMENT/MODELS/COMMODITIES/NN_ICONS. Use when the user asks for an equipment, commodity or ship icon, an item_icon model, or a dealer/inventory icon from a picture.
argument-hint: <image> [name] [size]
---

# Item icon from an image

Builds a single-quad `.3db`, the shape of 98 of the 134 retail icons:

- one quad, about 0.071 × 0.068 units, facing +Z, in `VMeshLibrary` / `VMeshPart` / `VMeshWire`;
- one material, `DcDt`, or `DcDtOcOt` when the image has transparency, with `Dt_flags` 64;
- one uncompressed Targa `MIP0`, stored bottom row first, as every retail icon texture is.

The builder reads the file back after writing it and follows every reference the game follows (mesh
id, material id, `Dt_name`). It cannot tell you how the icon looks in the dealer screen. Only the
game can.

## Defaults

| Input  | Default                                         | Notes                                                         |
| ------ | ----------------------------------------------- | ------------------------------------------------------------- |
| name   | the image's file name without its extension     | letters, digits, `_` and `-`; becomes file, material, texture |
| size   | 64                                              | power of two, 8–512; retail is mostly 64, some 256            |
| output | the session's working directory                 | refuses to overwrite unless `--force`                          |

Ask only when the image's file name is not usable as a name (spaces, non-ASCII). Otherwise use the
defaults and say which were used.

A name ends up in three places the game resolves by hash: the mesh
(`data.equipment.models.commodities.nn_icons.<name>.lod0-112.vms`), the material (`<name>`) and the
texture (`<name>.tga`). Mesh names resolve across every loaded file, not per file
(`docs/modules/VMESH.md`, "Resolution is global, not per file"). A name a retail icon already uses
(`COMMOD_chemicals`, `bh_elite` …) collides with it, so suggest a mod prefix when the name is generic.

## Run

The script runs from the repository root, so tsx resolves the library's `#/` imports to `src/`.
**Every path must be absolute.**

```sh
cd "${CLAUDE_SKILL_DIR}/../.." && node --no-deprecation --import tsx skills/item-icon/scripts/build.ts \
  "/abs/path/image.png" --out "/abs/output/dir" [--name NAME] [--size 64] [--force]
```

If `node_modules/tsx` is missing in that root (for example a fresh clone or plugin install), the
library's dev dependencies are not installed. Tell the user, and with their agreement run `npm ci`
there first. No build step is needed.

The image is scaled so its longer side is `size` with `sips` on macOS, or `magick` elsewhere. A
`.tga` already at `size` needs neither. A non-square image is centred on the square: black where the
image is opaque, transparent where it has alpha.

## Read the result

The script prints JSON: the file, texture size and format, material and type, mesh name, whether it
padded, and, when the output lies under a `DATA` folder, the `item_icon` value relative to it. Hand
that to the user as the line for their `[Good]` section in `goods.ini`:

```ini
item_icon = equipment\models\commodities\nn_icons\my_icon.3db
```

Without a `DATA` folder in the path, say the value is the file's path relative to the mod's `DATA`.

Any line starting `item-icon:` is a refusal or a failed self-check, with the reason. Relay it and do
not hand over the file.

## Not covered

- Icons that are small 3D meshes (36 of the retail icons): this builds only the quad.
- The `Exporter Version` file retail icons carry: a 3ds Max exporter timestamp the builder does not
  invent.
- Paletted Targas: retail stores many icons 8-bit paletted. This writes 24- or 32-bit, which retail
  also uses.
