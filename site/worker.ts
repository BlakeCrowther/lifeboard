/* The board's server on a ChatGPT Site (a Workers-style fetch handler): the db API and ChatGPT's tools from the db
   package's site server, every other path from the Site's static files (`pnpm site build` writes them). Bindings:
   DB, the Site's SQL database; ASSETS, its static files. */
import {
  createDocStore,
  createSiteServer,
  type Body,
  type SqlDb,
} from "../src/packages/db/server.ts";

/** The docs an empty database starts with, as JSON: the demo board with `pnpm site build --demo`, else undefined. */
declare const LIFEBOARD_SEED: string | undefined;

interface Env {
  DB: SqlDb;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

let handler: ReturnType<typeof createSiteServer> | null = null;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    handler ??= createSiteServer(
      createDocStore(
        env.DB,
        typeof LIFEBOARD_SEED === "string"
          ? () =>
              JSON.parse(LIFEBOARD_SEED) as Record<string, Record<string, Body>>
          : undefined,
      ),
    );
    return (await handler(request)) ?? env.ASSETS.fetch(request);
  },
};
