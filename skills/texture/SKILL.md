---
name: texture
description: Turns images the user supplies into Freelancer textures — a new .txm texture library, or entries added to the Texture library of an existing .txm, .mat, .3db or .cmp — as uncompressed Targa mip chains the game reads. Use when the user wants a texture, sprite or effect texture for their mod from a picture, wants to replace or add a texture in a model or material file, or needs the texture an effect's BasicApp_TexName or a material's Dt_name will resolve to.
argument-hint: "<image>... [name] [size]"
---

# Texture from an image

```sh
cd "${CLAUDE_SKILL_DIR}/../.." && node --no-deprecation --import tsx skills/texture/scripts/texture.ts \
  "/abs/image.png" [more images…] --out "/abs/out.txm" [--name NAME] [--size N | WxH] [--no-mips] [--force]
```

**Every path must be absolute.** If `node_modules/tsx` is missing in the repository root, tell the
user, and with their agreement run `npm ci` there first.

Each image becomes one entry:
- an uncompressed Targa chain, `MIP0` down to 1 × 1, every level bottom row first as retail
  stores them;
- `rgba32_8888` when the image has any transparency, `rgb24_888` when it has none.

The file is read back and every level compared before the script reports success.

## Defaults

| Input  | Default                                                       |
| ------ | ------------------------------------------------------------- |
| name   | the image's file name without extension (`--name` with one image) |
| size   | each side rounded to the nearest power of two                 |
| mips   | a full chain; `--no-mips` writes `MIP0` alone                 |
| output | a new file; an existing one needs `--force`                   |

**Naming depends on what will use the texture:**
- An effect's `BasicApp_TexName` names entries without an extension (`planetflare`), as all
  retail effect textures are named.
- A material's `Dt_name` usually carries `.tga` (`bh_elite.tga`). Pass `--name` with the
  extension when the texture is for a model.

Lookup folds case, so `Glow` and `glow` are the same texture to the game. The script refuses two
such names in one run. With `--force` it replaces an existing entry of that name and keeps every
other entry and every other part of the file.

**Size:**
- Retail's largest texture side is 256: 3,858 textures sit at it and none are larger. Up to 2048
  is written, with a warning, because larger is untested in the game.
- `--size N` makes the texture N × N.
- `--size WxH` makes it W × H.

The image is scaled with `sips` on macOS, or `magick` elsewhere.

## Read the result

JSON with each entry (`name`, size, source size, format, levels) and every entry the library now
holds. When the file is under a `DATA` folder it also gives the `textures` value, which is what a
`[VisEffect]` `textures =` line or a `material_library` takes.

Any line starting `texture:` is a refusal or a failed read-back, with the reason.

## Not covered

- DXT compression. Retail stores most model textures as DXT `MIPS`. Uncompressed Targa is
  larger, but the game reads it the same way.
- Animated textures and frame tables (`BasicApp_TexFrame` atlases), and cubemaps. See
  `docs/modules/TEXTURE.md`.
