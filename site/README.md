# Lifeboard on a ChatGPT Site

The same board as the claude.ai artifact, hosted as a ChatGPT Site. Only the database differs: the page talks to the
site server over HTTP instead of `window.claude.use('db')`, and ChatGPT reads and writes the board through the same
server's tools, installed as the Site's plugin. Which ChatGPT feature stands in for which Claude one, feature by
feature: [docs/agent-support.md](../docs/agent-support.md).

## What runs where

| Piece                   | Code                                                                                                                         | On the Site                                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| The page                | `index.html`, `dist/` (the artifact build, unchanged)                                                                        | static files, with `dist/site-db.js` loaded first                                                                                      |
| The page's db           | `src/packages/db/http.ts` (`createHttpDb`, a `DbAdapter`)                                                                    | `src/site-db-page.ts` (`dist/site-db.js`) hands it to the page as `window.claude.use('db')`, as `dist/fake-db.js` does for the preview |
| Docs in SQL             | `src/packages/db/server.ts` (`createDocStore`)                                                                               | the Site's database (D1): tables `lb_docs`, `lb_seq`, made on first use                                                                |
| Db API, `/api/db`       | `createSiteServer` (same entry)                                                                                              | `site/worker.ts`, a Workers-style fetch handler                                                                                        |
| ChatGPT's tools, `/mcp` | `createSiteServer`: `list_collections`, `describe_collection`, `list_docs`, `get_doc`, `set_doc`, `update_doc`, `delete_doc` | the Site's plugin (MCP over HTTP)                                                                                                      |

**Live updates: polling.** An open page asks `GET /api/db?since=<n>` every 4 seconds while it is in view, and at once
when it comes back into view or online. Every write takes the next number of one counter, so the answer is only
what changed. Polling works on any host and needs no long-lived connection; a page out of view costs nothing.
**Offline copy:** the last confirmed copy is kept in the browser's `localStorage`, so a return visit shows the board
at once (marked unconfirmed, as the artifact db's cache is) and fetches only what changed. Writes made while the
server can't be reached are refused and undone on the page, the same as when the artifact db refuses a write.

**Checks.** The page's writes are stored as sent, as the artifact db does (the store validates on the page). The
tools check every doc against the collection's schema in `src/packages/db/lib/schemas.ts` (and a `checks` doc's value
against its shape) before they save it; a doc that fails is not saved and the tool says why.

**Access** is the Site's job: publish it to its owner only. Page writes must carry an `x-lifeboard: 1` header and tool
calls must be `application/json`, so a page on another site can't write to the board with the owner's sign-in (both
need a preflight, which the server never answers).

**Concurrent writes.** An update (the page's merge, or `update_doc`) reads, merges and writes only if the doc is still
the one it read, else merges again, so a chat and the page changing one doc at once both land.

## Build, preview, publish

```sh
pnpm build                 # the page, as for the artifact
pnpm site build            # site/out/: public/ (page, dist/, starter models), worker.js, schema.sql
pnpm site build --demo     # the same, and an empty database starts as the demo board (a demo Site)
pnpm site serve            # the demo build, served locally over node:sqlite (PORT, default 8766)
```

`site/out/worker.js` is `site/worker.ts` bundled. With `--demo` it carries the demo board, dated from the build day,
and fills an empty database with it once, in one transaction, on the first request; a real board's build starts empty
and the page seeds its starter tasks, as on claude.ai. Deploy `site/out/public` as the Site's static files and `site/out/worker.js` as its
server, with the Site's database bound as `DB` and its static files as `ASSETS`; point the plugin at `/mcp`. Publish
the Site to its owner only.

`tests/e2e/site-smoke.ts` (in `pnpm verify`) checks the local build: the demo board loads, every tab opens, a tick
on the page saves, and a tool write shows on the open page without a reload. `src/packages/db/tests/site-db.test.ts`
covers the adapter and the tools.

## Not on a Site (yet)

Claude in the page (`sample`), connectors (`mcp`: calendar, Duet), `desktop` (Settings › Break) and `embed` are
missing there, so the page takes the fallbacks it already has for a view without them.
