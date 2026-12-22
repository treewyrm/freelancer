/**
 * Getting a user's image in: decode, scale, pad, and lay out as the game stores a Targa level.
 *
 * Format conversion and scaling go through the platform's converter — `sips` on macOS, ImageMagick
 * `magick` elsewhere — which writes a Targa this module decodes. `sips` writes run-length Targas,
 * which the library's reader rejects by design (retail has none), so the decoding needed to get an
 * image *in* lives here rather than in the library.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** An image as 8-bit RGBA, top row first. */
export interface Pixels {
  width: number
  height: number
  rgba: Uint8Array
}

/**
 * Decodes an uncompressed (2) or run-length (10) true-colour Targa, 24- or 32-bit, into RGBA top
 * row first.
 * @throws Error on any other kind of Targa.
 */
export function decodeTarga(bytes: Uint8Array): Pixels {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = bytes[2]
  const width = view.getUint16(12, true)
  const height = view.getUint16(14, true)
  const depth = bytes[16]!
  const descriptor = bytes[17]!

  if (type !== 2 && type !== 10) throw new Error(`unsupported Targa image type ${type}`)
  if (depth !== 24 && depth !== 32) throw new Error(`unsupported Targa depth ${depth}`)
  if (descriptor & 0x10) throw new Error('right-to-left Targa is not supported')

  const stride = depth >> 3
  const count = width * height
  const raw = new Uint8Array(count * stride)
  let at = 18 + bytes[0]! + (bytes[1] ? view.getUint16(5, true) * Math.ceil(bytes[7]! / 8) : 0)

  if (type === 2) raw.set(bytes.subarray(at, at + raw.length))
  else
    for (let pixel = 0; pixel < count;) {
      const header = bytes[at++]!
      const run = (header & 0x7f) + 1
      if (header & 0x80) {
        for (let i = 0; i < run; i++) raw.set(bytes.subarray(at, at + stride), (pixel + i) * stride)
        at += stride
      } else {
        raw.set(bytes.subarray(at, at + run * stride), pixel * stride)
        at += run * stride
      }
      pixel += run
    }

  const topFirst = (descriptor & 0x20) !== 0
  const rgba = new Uint8Array(count * 4)

  for (let y = 0; y < height; y++) {
    const row = topFirst ? y : height - 1 - y
    for (let x = 0; x < width; x++) {
      const from = (row * width + x) * stride
      const to = (y * width + x) * 4
      rgba[to] = raw[from + 2]!
      rgba[to + 1] = raw[from + 1]!
      rgba[to + 2] = raw[from]!
      rgba[to + 3] = stride === 4 ? raw[from + 3]! : 255
    }
  }

  return { width, height, rgba }
}

/**
 * Has the platform's converter write the image as a Targa, scaled to exactly `size` when given,
 * and decodes it.
 * @throws Error when there is no converter, or it fails.
 */
function convert(path: string, size?: { width: number; height: number }): Pixels {
  const scratch = mkdtempSync(join(tmpdir(), 'fl-skill-'))
  const out = join(scratch, 'image.tga')

  try {
    if (process.platform === 'darwin') {
      const scale = size ? ['-z', String(size.height), String(size.width)] : []
      execFileSync('sips', ['-s', 'format', 'tga', ...scale, path, '--out', out], {
        stdio: 'ignore',
      })
    } else {
      const scale = size ? ['-resize', `${size.width}x${size.height}!`] : []
      try {
        execFileSync('magick', [path, ...scale, out], { stdio: 'ignore' })
      } catch {
        throw new Error('no image converter: install ImageMagick (`magick`), or supply a .tga')
      }
    }

    return decodeTarga(new Uint8Array(readFileSync(out)))
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

/** Reads an image at its own size. A `.tga` is decoded directly; anything else is converted. */
export function readImage(path: string): Pixels {
  if (/\.tga$/i.test(path)) return decodeTarga(new Uint8Array(readFileSync(path)))
  return convert(path)
}

/**
 * Reads an image scaled to exactly `width` × `height`, resampled by the converter from the original
 * file rather than from an already decoded copy. No scaling, no converter.
 */
export function readImageAt(path: string, width: number, height: number): Pixels {
  const image = readImage(path)
  if (image.width === width && image.height === height) return image

  const scaled = convert(path, { width, height })
  if (scaled.width !== width || scaled.height !== height)
    throw new Error(`converter produced ${scaled.width}x${scaled.height}, not ${width}x${height}`)

  return scaled
}

/** Whether any pixel is less than fully opaque. */
export const hasAlpha = ({ rgba }: Pixels): boolean => {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) return true
  return false
}

/** Centres the image on a `width` × `height` canvas: transparent if `transparent`, else black. */
export function pad(image: Pixels, width: number, height: number, transparent: boolean): Pixels {
  if (image.width === width && image.height === height) return image

  const rgba = new Uint8Array(width * height * 4)
  if (!transparent) for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255

  const left = (width - image.width) >> 1
  const top = (height - image.height) >> 1

  for (let y = 0; y < image.height; y++)
    rgba.set(
      image.rgba.subarray(y * image.width * 4, (y + 1) * image.width * 4),
      ((top + y) * width + left) * 4,
    )

  return { width, height, rgba }
}

/**
 * The next level of a mip chain: each pixel the plain average of the 2 × 2 block above it, a side
 * of 1 staying 1.
 */
export function halve({ width, height, rgba }: Pixels): Pixels {
  const w = Math.max(1, width >> 1)
  const h = Math.max(1, height >> 1)
  const out = new Uint8Array(w * h * 4)
  const sx = width > 1 ? 2 : 1
  const sy = height > 1 ? 2 : 1

  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 4; c++) {
        let sum = 0
        for (let dy = 0; dy < sy; dy++)
          for (let dx = 0; dx < sx; dx++)
            sum += rgba[((y * sy + dy) * width + x * sx + dx) * 4 + c]!
        out[(y * w + x) * 4 + c] = Math.round(sum / (sx * sy))
      }

  return { width: w, height: h, rgba: out }
}

/**
 * One Targa level as the library's `writeMIP` takes it: RGB or RGBA, **bottom row first**, which is
 * how every retail Targa level is stored and what a texture with `flip: false` declares. V = 0 is
 * then the bottom of the picture.
 */
export function toBitmap({ width, height, rgba }: Pixels, channels: 3 | 4): Uint8Array {
  const bitmap = new Uint8Array(width * height * channels)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const from = ((height - 1 - y) * width + x) * 4
      const to = (y * width + x) * channels
      for (let c = 0; c < channels; c++) bitmap[to + c] = rgba[from + c]!
    }
  return bitmap
}

/** Whether `value` is a power of two. */
export const isPowerOfTwo = (value: number): boolean =>
  Number.isInteger(value) && value > 0 && (value & (value - 1)) === 0
