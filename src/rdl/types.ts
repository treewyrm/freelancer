/** How a line sits in the width it was laid out to. */
export type Alignment = 'left' | 'center' | 'right'

/** `TRA`: changes the current style. See {@link mergeStyle}. */
export interface StyleNode {
  type: 'style'

  /** The packed style word, no bit set outside `mask`. Unsigned, though the file writes it signed. */
  data: number

  /** The bits it changes. */
  mask: number

  /** Those of `mask` it takes from the defaults rather than from `data`: the file's `def`. */
  defaults: number
}

/** `TEXT`: a run in the current style. */
export interface TextNode {
  type: 'text'

  /** Whitespace as written. May be empty. */
  text: string
}

/** `PARA`: ends the line. */
export interface ParagraphNode {
  type: 'paragraph'
}

/** `JUST`: aligns every line from the one being built on. */
export interface JustifyNode {
  type: 'justify'
  alignment: Alignment
}

/** `PUSH`: makes the current style the one `defaults` bits restore. */
export interface PushNode {
  type: 'push'
}

/** `POP`: undoes the last `PUSH`. */
export interface PopNode {
  type: 'pop'
}

/** `POS`: moves the cursor. */
export interface PositionNode {
  type: 'position'
  h: number
  v: number

  /** Whether `h` is from where the cursor is. */
  relativeH: boolean

  /** Whether `v` is from where the cursor is. */
  relativeV: boolean
}

/** `STYLE`: splices in a style registered in code. */
export interface StyleReferenceNode {
  type: 'styleReference'

  /** 16 bits. */
  id: number
}

export type RDLNode =
  | StyleNode
  | TextNode
  | ParagraphNode
  | JustifyNode
  | PushNode
  | PopNode
  | PositionNode
  | StyleReferenceNode

/** The node of one `type`. */
export type RDLNodeOf<T extends RDLNode['type']> = Extract<RDLNode, { type: T }>
