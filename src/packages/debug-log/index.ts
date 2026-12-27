/* The board's debug log (collection debug_log): problems the page hit, scrubbed of the owner's words, for a Claude
   session to read on a live board. Pure: no DOM, no db. */
export {
  KEEP,
  PER_LOAD,
  createDebugLog,
  problemFromConsole,
  type DebugLog,
  type DebugLogEntry,
  type DebugLogOptions,
  type Problem,
} from "./lib/log.ts";
export { MESSAGE_MAX, privateTexts, scrub, stackFrames } from "./lib/scrub.ts";
