/* Claude's memory as the board's Memory view shows it: notes from memory_notes snapshots, their links and
   backlinks, store names, and the map's layout. Pure: no DOM, no db. */
export {
  buildGraph,
  compareStores,
  linksInBody,
  neighboursOf,
  storeLabel,
  type MemoryGraph,
  type MemoryNote,
  type NoteKind,
  type StoreLabel,
} from "./lib/graph.ts";
export {
  layoutMap,
  neighbourRing,
  type Cluster,
  type MapLayout,
  type Point,
} from "./lib/layout.ts";
