import type { StyleNode } from './types.js'

/** A packed style word, taken apart. */
export interface TextStyle {
  /** `0xRRGGBB`. The word holds it the other way round. */
  color: number

  /** Index into `DATA/FONTS/rich_fonts.ini`'s `[TrueType]`, 0 to 31. */
  font: number
  bold: boolean
  italic: boolean
  underline: boolean
}

const BOLD = 1
const ITALIC = 2
const UNDERLINE = 4
const FONT_SHIFT = 3
const FONT_MASK = 0x1f
const COLOR_SHIFT = 8

/** Red and blue exchanged: `0xRRGGBB` to a `COLORREF` and back. */
const swapColor = (color: number): number =>
  ((color & 0xff) << 16) | (color & 0xff00) | ((color >>> 16) & 0xff)

export const unpackTextStyle = (word: number): TextStyle => ({
  color: swapColor(word >>> COLOR_SHIFT),
  font: (word >>> FONT_SHIFT) & FONT_MASK,
  bold: (word & BOLD) !== 0,
  italic: (word & ITALIC) !== 0,
  underline: (word & UNDERLINE) !== 0,
})

/** Packs a style into an unsigned word. */
export const packTextStyle = ({ color, font, bold, italic, underline }: TextStyle): number =>
  ((swapColor(color) << COLOR_SHIFT) |
    ((font & FONT_MASK) << FONT_SHIFT) |
    (bold ? BOLD : 0) |
    (italic ? ITALIC : 0) |
    (underline ? UNDERLINE : 0)) >>>
  0

/**
 * The style after a `TRA`, as `TRANode::Execute` (`0x63286c0`) merges it: bits outside `mask` stay as
 * they were.
 *
 * @param current The style word before it.
 * @param defaults The top of the defaults stack, or the caller's own while that is empty.
 */
export const mergeStyle = (
  { data, mask, defaults: inherited }: Pick<StyleNode, 'data' | 'mask' | 'defaults'>,
  current: number,
  defaults: number,
): number => ((current & ~mask) | (mask & ((data & ~inherited) | (defaults & inherited)))) >>> 0
