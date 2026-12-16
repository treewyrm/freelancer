/**
 * The little XML an infocard needs, as events. The game reads one with MSXML's SAX parser, which
 * stops at the first error having already reported everything before it, and so does this.
 */
export interface XMLHandler {
  start: (name: string, attributes: [name: string, value: string][]) => void
  end: (name: string) => void
  text: (text: string) => void
}

const NAME = '[A-Za-z_\\u0080-\\uffff][\\w.\\-\\u0080-\\uffff]*(?::[\\w.\\-\\u0080-\\uffff]+)?'
const START = new RegExp(`<(${NAME})((?:\\s+${NAME}\\s*=\\s*(?:"[^"<]*"|'[^'<]*'))*)\\s*(/?)>`, 'y')
const END = new RegExp(`</(${NAME})\\s*>`, 'y')
const ATTRIBUTE = new RegExp(`(${NAME})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'g')
const CDATA = /<!\[CDATA\[([\s\S]*?)\]\]>/y
// Nothing in one reaches the handler. No card has a DOCTYPE, so one with an internal subset isn't read.
const SKIPPED = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*>/y
const REFERENCE = /&(?:#x([0-9a-fA-F]+)|#([0-9]+)|(\w+));|&/g

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** The text with its references resolved, or `undefined` if one can't be. */
const decode = (text: string): string | undefined => {
  let valid = true

  const result = text.replace(REFERENCE, (_, hex?: string, decimal?: string, name?: string) => {
    const point = hex ? parseInt(hex, 16) : decimal ? parseInt(decimal, 10) : undefined

    if (point !== undefined && point > 0 && point <= 0x10ffff) return String.fromCodePoint(point)
    if (name !== undefined && Object.hasOwn(ENTITIES, name)) return ENTITIES[name]!
    valid = false
    return ''
  })

  return valid ? result : undefined
}

/** A name without its namespace prefix, as SAX's `getLocalName` gives it. */
const localName = (name: string): string => name.slice(name.indexOf(':') + 1)

/** Reports a document to `handler`, and whether it was well formed to the end. */
export const parseXML = (source: string, handler: XMLHandler): boolean => {
  const text = source.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  const open: string[] = []
  let rooted = false
  let at = 0

  const match = (pattern: RegExp): RegExpExecArray | undefined => {
    pattern.lastIndex = at
    const found = pattern.exec(text) ?? undefined
    if (found) at = pattern.lastIndex
    return found
  }

  while (at < text.length) {
    if (text[at] !== '<') {
      const next = text.indexOf('<', at)
      const run = text.slice(at, next === -1 ? text.length : next)

      at += run.length
      if (!open.length) {
        if (run.trim()) return false
        continue
      }

      const decoded = decode(run)
      if (decoded === undefined) return false
      handler.text(decoded)
      continue
    }

    if (match(SKIPPED)) continue

    const data = match(CDATA)
    if (data) {
      if (!open.length) return false
      handler.text(data[1]!)
      continue
    }

    const end = match(END)
    if (end) {
      if (open.pop() !== end[1]) return false
      handler.end(localName(end[1]!))
      continue
    }

    const start = match(START)
    if (!start || (!open.length && rooted)) return false

    const attributes: [string, string][] = []

    for (const [, name, double, single] of start[2]!.matchAll(ATTRIBUTE)) {
      const value = decode(double ?? single ?? '')
      if (value === undefined) return false
      attributes.push([localName(name!), value])
    }

    rooted = true
    handler.start(localName(start[1]!), attributes)
    if (start[3]) handler.end(localName(start[1]!))
    else open.push(start[1]!)
  }

  return rooted && !open.length
}
