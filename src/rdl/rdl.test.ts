import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { describe, it } from 'node:test'
import * as corpus from '#/corpus.js'
import { isImage, read } from '#/resource/read.js'
import { readInfocards } from '#/resource/infocards.js'
import { RETAIL_LIBRARIES } from '#/resource/library.js'
import type { RDLNode, StyleNode } from './types.js'
import { readRDL } from './read.js'
import { mergeStyle, packTextStyle, unpackTextStyle } from './style.js'
import { parseXML } from './xml.js'

const card = (body: string): RDLNode[] => readRDL(`<RDL>${body}</RDL>`)
const style = (attributes: string): Omit<StyleNode, 'type'> => {
  const [node] = card(`<TRA ${attributes}/>`)
  const { type, ...rest } = node as StyleNode
  strictEqual(type, 'style')
  return rest
}

describe('RDL', () => {
  it('reads the document of RDL.md', () => {
    const markup = `﻿<?xml version="1.0" encoding="UTF-16"?><RDL><PUSH/><TRA data="1" mask="1" def="-2"/><JUST loc="center"/><TEXT>BERYLLIUM</TEXT><PARA/><POP/></RDL>`

    deepStrictEqual(readRDL(markup), [
      { type: 'push' },
      { type: 'style', data: 1, mask: 1, defaults: 0xfffffffe },
      { type: 'justify', alignment: 'center' },
      { type: 'text', text: 'BERYLLIUM' },
      { type: 'paragraph' },
      { type: 'pop' },
    ])
  })

  it('matches names by prefix, in the order the game compares them', () => {
    deepStrictEqual(
      card('<P/><PU/><PO/>').map(({ type }) => type),
      ['paragraph', 'push', 'position'],
    )
    // `d` is `def` before it is `data`.
    deepStrictEqual(style('d="1"'), { data: 0, mask: 0, defaults: 1 })
    deepStrictEqual(card('<para/><PARAGRAPH/>'), [])
  })

  it('keeps text only in a run still last in the list', () => {
    deepStrictEqual(card('lost<TEXT>a<PARA/>b</TEXT>lost'), [
      { type: 'text', text: 'a' },
      { type: 'paragraph' },
    ])
    deepStrictEqual(card('<TEXT>a<TEXT>b</TEXT>c</TEXT>'), [{ type: 'text', text: 'ab' }])
    deepStrictEqual(card('<TEXT> &lt;&amp;&#65;&#x42; <![CDATA[<c>]]></TEXT><TEXT/>'), [
      { type: 'text', text: ' <&AB <c>' },
      { type: 'text', text: '' },
    ])
  })

  it('reads numbers as wcstol does, clamping what overflows', () => {
    strictEqual(style('mask="-32"').mask, 0xffffffe0)
    strictEqual(style('mask="4294967264"').mask, 0x7fffffff)
    strictEqual(style('mask="0xFFFFFFE0"').mask, 0xffffffe0)
    strictEqual(style('mask="0XFF"').mask, 0)
  })

  it('applies named attributes in document order', () => {
    deepStrictEqual(style('bold="true" mask="0"'), { data: 0, mask: 0, defaults: 0 })
    deepStrictEqual(style('mask="0" bold="true"'), { data: 1, mask: 1, defaults: 0 })
    deepStrictEqual(style('italic="default" underline="no"'), { data: 0, mask: 6, defaults: 2 })
    deepStrictEqual(style('font="2" bold="true"'), { data: 0b1001, mask: 0xf9, defaults: 0 })
    strictEqual(style('font="0"').data, 0xf8)
  })

  it("reads a color's digits swapped, its names by the game's palette", () => {
    const color = (value: string) => unpackTextStyle(style(`color="${value}"`).data).color

    strictEqual(color('#804020'), 0x080402)
    strictEqual(color('#00bf00'), 0x00fb00)
    strictEqual(color('#fff'), 0xffffff)
    strictEqual(color('aqua'), 0x87c3e0)
    strictEqual(color('g'), 0x808080)
    strictEqual(color('black'), 0xffffff)
    strictEqual(color('1'), 0)
    strictEqual(color('0'), 0xffffff)
  })

  it('aligns by the first letter, and moves the cursor in decimal only', () => {
    deepStrictEqual(
      ['Centre', 'r', 'justify', ''].map((loc) => card(`<JUST loc="${loc}"/>`)[0]),
      ['center', 'right', 'left', 'left'].map((alignment) => ({ type: 'justify', alignment })),
    )
    deepStrictEqual(card('<POS h="12" v="0x10" relH="true"/><STYLE id="0x1d5ec" name="x"/>'), [
      { type: 'position', h: 12, v: 0, relativeH: true, relativeV: false },
      { type: 'styleReference', id: 0xd5ec },
    ])
  })

  it('keeps what came before an error', () => {
    const text = { type: 'text', text: 'a' }

    deepStrictEqual(card('<TEXT>a</TEXT><TEXT>b</WRONG>').slice(0, 1), [text])
    deepStrictEqual(readRDL('<RDL><TEXT>a</TEXT>&nbsp;<PARA/></RDL>'), [text])
    deepStrictEqual(readRDL('<RDL><TEXT>a</TEXT></RDL><RDL><PARA/></RDL>'), [text])
    deepStrictEqual(readRDL(''), [])
  })

  it('packs a style and merges one over another', () => {
    const plain = { color: 0x87c3e0, font: 3, bold: false, italic: true, underline: false }

    strictEqual(packTextStyle(plain), 0xe0c3871a)
    deepStrictEqual(unpackTextStyle(0xe0c3871a), plain)
    // `data="65280"` is red.
    strictEqual(unpackTextStyle(65280).color, 0xff0000)

    const bold = { data: 1, mask: 1, defaults: 0 }
    strictEqual(mergeStyle(bold, 0xe0c3871a, 0), 0xe0c3871b)
    strictEqual(mergeStyle({ ...bold, defaults: 1 }, 0xe0c3871b, 0), 0xe0c3871a)
  })
})

describe('retail infocards', { skip: corpus.skip }, () => {
  const cards = corpus
    .glob(corpus.executables, '*.dll')
    .filter(
      ({ path, data }) =>
        isImage(data) && RETAIL_LIBRARIES.some((name) => name.toLowerCase() === path.toLowerCase()),
    )
    .flatMap(({ data }) => [...readInfocards(read(data)).values()])

  it('are 5,307, all well formed, each one PUSH first and one POP last', () => {
    const silent = { start: () => {}, end: () => {}, text: () => {} }

    strictEqual(cards.length, 5307)
    for (const markup of cards) {
      ok(parseXML(markup, silent), markup)

      const nodes = readRDL(markup)
      strictEqual(nodes[0]?.type, 'push')
      strictEqual(nodes.at(-1)?.type, 'pop')
      strictEqual(nodes.filter(({ type }) => type === 'push' || type === 'pop').length, 2)
    }
  })

  it('hold 3,123 TRA, 1,756 JUST and no POS or STYLE, and no empty run', () => {
    const nodes = cards.flatMap(readRDL)
    const count = (type: RDLNode['type']) => nodes.filter((node) => node.type === type).length

    strictEqual(count('style'), 3123)
    strictEqual(count('justify'), 1756)
    strictEqual(count('position'), 0)
    strictEqual(count('styleReference'), 0)
    strictEqual(nodes.filter((node) => node.type === 'text' && !node.text).length, 0)
    strictEqual(nodes.filter((node) => node.type === 'text' && !node.text.trim()).length, 3820)
  })
})
