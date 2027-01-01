// The board's db over HTTP, for a board hosted outside claude.ai (a ChatGPT Site): polls the site server for changes.
export { createHttpDb, type HttpDbOptions } from "./lib/http-db.ts";
export { DB_PATH, DbError } from "./lib/site-protocol.ts";
