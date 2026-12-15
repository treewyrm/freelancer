/**
 * `DATA/AI/state_graph.db`: the weights a ship's AI picks its next behaviour by, one 21 × 21 table
 * per kind of ship. A text file whose rows and columns are named only in `common.dll`.
 */
export { Behavior, BEHAVIOR_NAMES } from './behavior.js'
export {
  type StateGraph,
  type StateGraphLibrary,
  type StateGraphType,
  getStateGraph,
  readStateGraphLibrary,
  writeStateGraphLibrary,
} from './library.js'
