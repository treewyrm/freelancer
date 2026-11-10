import BufferView from '#/utility/bufferview.js'
import { expandRGB } from './misc.js'

/**
 * Decoded Targa pixel data.
 *
 * 24- and 32-bit images are channel-swapped out of Targa's BGR order. A 16-bit image keeps its
 * stored pixels, little-endian X1R5G5B5 (A1R5G5B5 with one attribute bit), as retail's
 * `GetTgaSourceFormat` reads them. A colour map always resolves to 24 or 32 bits.
 */
export interface TargaPixels {
  /** Image width. */
  width: number

  /** Image height. */
  height: number

  /** Image color depth: 16, 24 or 32. */
  depth: number

  /** Image bitmap. */
  bitmap: Uint8Array
}

/** {@link TargaPixels} plus the vertical origin the image descriptor declared. */
export interface TargaBitmap extends TargaPixels {
  /**
   * First row of the bitmap is the top of the image rather than the bottom, per bit 5 of the
   * image descriptor. Targa defaults to a bottom-left origin; 84 images in retail set this bit.
   * Reported as read — the rows are never reordered here.
   */
  flip: boolean

  /** Attribute (alpha) bits per pixel, the descriptor's low nibble. */
  attributes: number
}

/**
 * Targa image type, from the header's second byte. Only `COLORMAP` and `RGB` occur in retail; the
 * run-length forms are listed for completeness and are rejected by the reader.
 */
export enum ImageType {
  None = 0,
  ColorMap = 1,
  RGB = 2,
  Greyscale = 3,
  RLEColorMap = 9,
  RLERGB = 10,
  RLEGreyscale = 11,
  CompressedColorMap = 32,
  CompressedColorMapQuad = 33,
}

/**
 * Swaps blue and and red channel in 24 and 32 bit depth bitmaps.
 * @param array Input bitmap array
 * @param depth Bitmap color depth
 * @returns
 */
export const swapBGRtoRGB = (array: Uint8Array, depth: number) => {
  if (depth !== 24 && depth !== 32) throw new RangeError(`Invalid color depth`)

  const stride = depth >> 3
  const bitmap = new Uint8Array(array.length)

  for (let i = 0; i < array.byteLength; i += stride) {
    bitmap[i + 0] = array[i + 2]!
    bitmap[i + 1] = array[i + 1]!
    bitmap[i + 2] = array[i + 0]!

    if (stride === 4) bitmap[i + 3] = array[i + 3]!
  }

  return bitmap
}

/**
 * Reads uncompressed color map.
 * @param view Input buffer view
 * @param width Image width
 * @param height Image height
 * @param indexDepth Indices bit depth (usually 8)
 * @param paletteCount Palette color count
 * @param paletteDepth Palette bit depth
 * @returns
 */
function readUncompressedColorMap(
  view: BufferView,
  width: number,
  height: number,
  indexDepth: number,
  paletteCount: number,
  paletteDepth: number,
): TargaPixels {
  const pixelCount = width * height

  // Read the palette and normalise it to RGB(A) order up front, so expanding the indices
  // below is a straight copy. Retail only ever uses 256 entries of BGR-888.
  let palette = new Uint8Array((paletteCount * paletteDepth) >> 3)
  view.readBuffer(palette)

  switch (paletteDepth) {
    case 16: // BGRA-5551 -> RGB-888
      palette = expandRGB(palette, paletteCount, 1, 24, 0x7c00, 0x3e0, 0x1f)
      paletteDepth = 24
      break
    case 24: // BGR-888 -> RGB-888
    case 32: // BGRA-8888 -> RGBA-8888
      palette = swapBGRtoRGB(palette, paletteDepth)
      break
    default:
      throw new RangeError(`Invalid color map palette bit depth: ${paletteDepth}`)
  }

  // Read index map.
  let indices: Uint8Array | Uint16Array

  switch (indexDepth) {
    case 8:
      indices = new Uint8Array(pixelCount)
      break
    case 16:
      indices = new Uint16Array(pixelCount)
      break
    default:
      throw new RangeError(`Invalid color map index bit depth: ${indexDepth}`)
  }

  view.readBuffer(indices)

  // Construct image.
  const stride = paletteDepth >> 3
  const bitmap = new Uint8Array(pixelCount * stride)

  for (let i = 0, b = 0, t = 0; i < pixelCount; i++) {
    t = indices[i]! * stride

    for (let c = 0; c < stride; c++) bitmap[b++] = palette[t + c]!
  }

  return { width, height, depth: paletteDepth, bitmap }
}

/**
 * Reads uncompressed RGB(A) image.
 * @param view Input buffer view
 * @param width Image width
 * @param height Image height
 * @param depth Image bit depth
 * @returns
 */
function readUncompressedRGB(
  view: BufferView,
  width: number,
  height: number,
  depth: number,
): TargaPixels {
  let bitmap = new Uint8Array((width * height * depth) >> 3)
  view.readBuffer(bitmap)

  switch (depth) {
    case 16: // Kept as stored: retail uploads the 5-bit channels themselves.
      break
    case 24: // BGR-888 -> RGB-888
      bitmap = swapBGRtoRGB(bitmap, 24)
      break
    case 32: // BGRA-8888 -> RGBA-8888
      bitmap = swapBGRtoRGB(bitmap, 32)
      break
  }

  return {
    width,
    height,
    depth,
    bitmap,
  }
}

/** Fixed 18-byte header preceding the image identification, colour map and pixel data. */
const TARGA_HEADER_LENGTH = 18

/** Bit 5 of the image descriptor: rows run top to bottom rather than bottom to top. */
const TARGA_TOP_ORIGIN = 0x20

/**
 * Writes an uncompressed RGB(A) Targa.
 *
 * Only the RGB image type is written. Colour-mapped images decode to plain RGB on read — the
 * palette is not carried on {@link TargaPixels} — and re-quantizing 16.7M colours back down to
 * 256 is a lossy operation this library has no business guessing at. Retail's 16-, 24- and
 * 32-bit chains round-trip byte for byte; its 11,351 colour-mapped levels come back as RGB of the
 * same pixels, in a larger file.
 *
 * The image identification field is empty and the origin is 0,0, as they are throughout retail.
 * @param bitmap Image to write: 16-bit as stored, 24- and 32-bit in RGB(A) order
 * @returns
 */
export function writeTargaImage({
  width,
  height,
  depth,
  bitmap,
  flip,
  attributes = 0,
}: TargaPixels & { flip: boolean; attributes?: number }): BufferView {
  if (depth !== 16 && depth !== 24 && depth !== 32)
    throw new RangeError(`Cannot write a ${depth}-bit targa image, only 16, 24 and 32`)
  if (attributes < 0 || attributes > 0xf)
    throw new RangeError(`Invalid attribute bits: ${attributes}`)

  const expected = (width * height * depth) >> 3

  if (bitmap.byteLength !== expected)
    throw new RangeError(`Bitmap is ${bitmap.byteLength} bytes, expected ${expected}`)

  const view = BufferView.allocate(TARGA_HEADER_LENGTH + expected)

  view
    .writeUint8(0) // Image identification length.
    .writeUint8(0) // Colour map absent.
    .writeUint8(ImageType.RGB)
    .writeUint16(0) // Colour map offset.
    .writeUint16(0) // Colour map length.
    .writeUint8(0) // Colour map entry depth.
    .writeUint16(0) // Origin X.
    .writeUint16(0) // Origin Y.
    .writeUint16(width)
    .writeUint16(height)
    .writeUint8(depth)
    .writeUint8((flip ? TARGA_TOP_ORIGIN : 0) | attributes)
    .writeBuffer(depth === 16 ? bitmap : swapBGRtoRGB(bitmap, depth))

  return view.rewind()
}

/**
 * Reads bitmap from targa file.
 * @param view Input buffer view
 * @returns
 */
export function readTargaImage(view: BufferView): TargaBitmap {
  /** Text section length. */
  const textLength = view.readUint8()

  /** Color map presence flag. */
  const colorMapType = view.readUint8()

  /** Image data type. */
  const imageType: ImageType = view.readUint8()

  /** Color map palette offset. */
  const _paletteOffset = view.readUint16()

  /** Color map palette count. */
  const paletteCount = view.readUint16()

  /** Color map palette color depth. */
  const paletteDepth = view.readUint8()

  /** Image offset X. */
  const _originX = view.readUint16()

  /** Image offset Y. */
  const _originY = view.readUint16()

  /** Image width. */
  const width = view.readUint16()

  /** Image height. */
  const height = view.readUint16()

  /** Unmapped color bit depth or color map bit depth if present. */
  const depth = view.readUint8()

  /** Descriptor flag: low nibble is the attribute bit count, bit 5 the vertical origin. */
  const descriptor = view.readUint8()

  // Skip text section.
  view.offset += textLength

  /** Bit 5 clear (the default) puts the origin at the bottom left, so row 0 is the last row. */
  const flip = (descriptor & 0x20) !== 0
  const attributes = descriptor & 0xf

  switch (imageType) {
    case ImageType.ColorMap:
      if (!colorMapType) throw new RangeError('Color-mapped image is missing color map type flag')

      return {
        ...readUncompressedColorMap(view, width, height, depth, paletteCount, paletteDepth),
        flip,
        attributes,
      }
    case ImageType.RGB:
      return { ...readUncompressedRGB(view, width, height, depth), flip, attributes }
    default:
      throw new RangeError(`Unsupported targa image type: ${imageType}`)
  }
}
