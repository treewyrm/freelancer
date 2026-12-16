/**
 * RDL, the markup inside an infocard: one flat list of instructions, read as `common.dll` reads it.
 * What each one does is in `docs/refs/RDL.md`; getting the text out of a DLL is `./resource`.
 */
export {
  type Alignment,
  type JustifyNode,
  type ParagraphNode,
  type PopNode,
  type PositionNode,
  type PushNode,
  type RDLNode,
  type RDLNodeOf,
  type StyleNode,
  type StyleReferenceNode,
  type TextNode,
} from './types.js'
export { readRDL } from './read.js'
export { mergeStyle, packTextStyle, unpackTextStyle, type TextStyle } from './style.js'
