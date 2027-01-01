// The board on a ChatGPT Site, bundled to dist/site-db.js: stands in for claude.ai's `window.claude` with the http
// adapter (its `db`; the other capabilities are missing, so the page takes its fallbacks). Only `pnpm site build`
// loads it, before dist/app.js. Never published to the artifact.
import { DB_PATH, createHttpDb } from "./packages/db/http.ts";

const db = createHttpDb({
  url: DB_PATH,
  fetch: (input, init) => fetch(input, init),
  storage: (() => {
    try {
      return localStorage;
    } catch {
      return null;
    }
  })(),
  isHidden: () => document.visibilityState === "hidden",
  onWake: (poll) => {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") poll();
    });
    window.addEventListener("online", poll);
  },
});
window.claude = {
  use: (capability) => Promise.resolve(capability === "db" ? db : null),
};
