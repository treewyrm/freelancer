import type { Alignment, PositionNode, RDLNode, StyleNode, TextNode } from './types.js'
import { parseXML } from './xml.js'

type Attributes = [name: string, value: string][]

const BOLD_BITS = 0x1
const ITALIC_BITS = 0x2
const UNDERLINE_BITS = 0x4
const FONT_BITS = 0xf8
const COLOR_BITS = 0xffffff00
const WHITE = 0xffffff

/** In the game's order, since a name matches the first it is a prefix of. */
const ELEMENTS = ['RDL', 'TRA', 'TEXT', 'PARA', 'POS', 'STYLE', 'JUST', 'PUSH', 'POP'] as const
const STYLE_ATTRIBUTES = [
  'mask',
  'def',
  'data',
  'color',
  'font',
  'bold',
  'italic',
  'underline',
] as const
const POSITION_ATTRIBUTES = ['v', 'h', 'relV', 'relH'] as const

/** The names `color` takes, as the `0xBBGGRR` the style word holds (`0x63ed98c`). */
const COLORS: readonly (readonly [name: string, value: number])[] = [
  ['gray', 0x808080],
  ['blue', 0xe04848],
  ['green', 0x1dbf3b],
  ['aqua', 0xe0c387],
  ['red', 0x1d1dbf],
  ['fuchsia', 0xc20088],
  ['yellow', 0x52eaf5],
  ['white', WHITE],
]

/** `wcsncmp(name, KEY, length of name)`: the first key `name` is a prefix of, an empty one the first. */
const matchKey = <T extends string>(keys: readonly T[], name: string): T | undefined =>
  keys.find((key) => key.startsWith(name))

/** `wcstol` in base 10: what digits lead, held to 32 bits signed, or 0. */
const readDecimal = (value: string): number =>
  Math.min(Math.max(Number(/^\s*([+-]?\d+)/.exec(value)?.[1] ?? 0), -0x80000000), 0x7fffffff)

/** A number as every attribute but `POS`'s is read: hex after a lowercase `0x`. Unsigned. */
const readNumber = (value: string): number =>
  value.length > 2 && value.startsWith('0x')
    ? Math.min(parseInt(/^0x([0-9a-f]+)/i.exec(value)?.[1] ?? '0', 16), 0xffffffff)
    : readDecimal(value) >>> 0

/** `true`, `false` or anything else, which is false. */
const readBoolean = (value: string): boolean => 'true'.startsWith(value)

const isDefault = (value: string): boolean => 'default'.startsWith(value)

/** A `#RRGGBB`, a name or a number, as `0xBBGGRR`. Each byte's two digits are read swapped. */
const readColor = (value: string): number => {
  if (value.startsWith('#')) {
    if (value.length !== 7) return WHITE

    // `#RRGGBB` reversed is `BBGGRR` with each pair swapped.
    const digits = [...value.slice(1)].reverse()
    return digits.reduce(
      (sum, digit) => sum * 16 + (/[0-9a-f]/i.test(digit) ? parseInt(digit, 16) : 0),
      0,
    )
  }

  if (/^\d/.test(value)) return (readNumber(value) - 1) & WHITE
  return COLORS.find(([name]) => name.startsWith(value))?.[1] ?? WHITE
}

const readStyle = (attributes: Attributes): StyleNode => {
  let data = 0
  let mask = 0
  let defaults = 0

  /** Sets one named attribute's bits, or marks them as the defaults'. */
  const set = (bits: number, value: string, read: (value: string) => number): void => {
    mask |= bits
    if (isDefault(value)) defaults |= bits
    else data = (data & ~bits) | (read(value) & bits)
  }
  const flag = (value: string) => (readBoolean(value) ? -1 : 0)

  for (const [name, value] of attributes)
    switch (matchKey(STYLE_ATTRIBUTES, name)) {
      case 'mask':
        mask = readNumber(value)
        break
      case 'def':
        defaults = readNumber(value)
        break
      case 'data':
        data = readNumber(value)
        break
      case 'color':
        set(COLOR_BITS, value, (color) => readColor(color) << 8)
        break
      case 'font':
        // Counted from 1.
        set(FONT_BITS, value, (font) => (readNumber(font) - 1) << 3)
        break
      case 'bold':
        set(BOLD_BITS, value, flag)
        break
      case 'italic':
        set(ITALIC_BITS, value, flag)
        break
      case 'underline':
        set(UNDERLINE_BITS, value, flag)
        break
    }

  return { type: 'style', data: (data & mask) >>> 0, mask: mask >>> 0, defaults: defaults >>> 0 }
}

const readPosition = (attributes: Attributes): PositionNode => {
  const node: PositionNode = { type: 'position', h: 0, v: 0, relativeH: false, relativeV: false }

  for (const [name, value] of attributes)
    switch (matchKey(POSITION_ATTRIBUTES, name)) {
      case 'v':
        node.v = readDecimal(value)
        break
      case 'h':
        node.h = readDecimal(value)
        break
      case 'relV':
        node.relativeV = readBoolean(value)
        break
      case 'relH':
        node.relativeH = readBoolean(value)
        break
    }

  return node
}

/** By the first letter alone. */
const readAlignment = (value: string): Alignment =>
  /^c/i.test(value) ? 'center' : /^r/i.test(value) ? 'right' : 'left'

/**
 * Reads an infocard into its instructions, in document order (`XMLReader::read_buffer`, `0x632ac30`).
 *
 * As lenient and as strict as the game: element and attribute names match by prefix and by case,
 * unknown ones are skipped, and **a card that isn't well-formed XML gives what came before the
 * error**, which is what the game shows of it.
 *
 * @param markup The card's text, as `readCard` gives it.
 */
export const readRDL = (markup: string): RDLNode[] => {
  const nodes: RDLNode[] = []
  let textOpen = false

  const last = (attributes: Attributes, key: string): string | undefined =>
    attributes.filter(([name]) => key.startsWith(name)).at(-1)?.[1]

  parseXML(markup, {
    start: (name, attributes) => {
      switch (matchKey(ELEMENTS, name)) {
        case 'TRA':
          nodes.push(readStyle(attributes))
          break
        case 'TEXT':
          // One inside another is ignored.
          if (!textOpen) nodes.push({ type: 'text', text: '' })
          textOpen = true
          break
        case 'PARA':
          nodes.push({ type: 'paragraph' })
          break
        case 'POS':
          nodes.push(readPosition(attributes))
          break
        case 'STYLE':
          nodes.push({
            type: 'styleReference',
            id: readNumber(last(attributes, 'id') ?? '') & 0xffff,
          })
          break
        case 'JUST':
          nodes.push({ type: 'justify', alignment: readAlignment(last(attributes, 'loc') ?? '') })
          break
        case 'PUSH':
          nodes.push({ type: 'push' })
          break
        case 'POP':
          nodes.push({ type: 'pop' })
          break
      }
    },
    end: (name) => {
      if (matchKey(ELEMENTS, name) === 'TEXT') textOpen = false
    },
    text: (text) => {
      const node = nodes.at(-1)
      // Only into a run still last in the list: what follows a child element is lost.
      if (textOpen && node?.type === 'text') (node as TextNode).text += text
    },
  })

  return nodes
}
