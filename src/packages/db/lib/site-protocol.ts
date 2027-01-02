/* What the page and the site server agree on: the db route, the write header and how a refusal is coded. */
export const DB_PATH = "/api/db";
/** Page writes carry it set to "1": a form post from another site can't set a header, so it can't write. */
export const WRITE_HEADER = "x-lifeboard";

/** A refusal with a code (unavailable, invalid_argument, not_found, ...), on either side of the wire. */
export class DbError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
