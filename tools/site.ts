// The board as a ChatGPT Site: the same page as the artifact, served with the site server (src/packages/db/server.ts)
// in front of a SQL database instead of the artifact db.
//   node tools/site.ts build [--demo] [--today YYYY-MM-DD]   writes site/out/: public/ (the page, its dist/ files and the
//                          starter models) and worker.js (site/worker.ts); --demo seeds an empty database with the demo
//                          board, its dates resolved against --today (default: today in the seed's time zone)
//   node tools/site.ts serve [--db <file>]   builds with --demo, then serves site/out/ locally over node:sqlite (PORT,
//                          default 8766; --db keeps the data in a file, else in memory)
// The page gets its db from dist/site-db.js, which only this build loads; the artifact build is unchanged.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { nodeSqlite } from "../src/packages/db/node-sqlite.ts";
import {
  SCHEMA_SQL,
  createDocStore,
  createSiteServer,
  type Body,
} from "../src/packages/db/server.ts";
import { resolveModelFile } from "../models/shared/tools/model-files.ts";
import {
  TYPES,
  beforeAppScript,
  localFileFor,
} from "../models/shared/tools/static-server.ts";
import { buildDocs, loadSeed, mockData, todayIn } from "./demo-seed.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "site", "out");
const publicDir = path.join(out, "public");
const SITE_SCRIPT = '<script src="dist/site-db.js"></script>';

/** The demo board's docs, dates resolved against `today`: collection -> id -> doc. */
function demoDocs(today?: string): Record<string, Record<string, Body>> {
  const { seed } = loadSeed();
  return mockData(buildDocs(seed, today ?? todayIn(seed.profile["tz"])));
}

/** Published model paths (under models/) the starter roster needs, with the local file each comes from. */
function starterModelFiles(): [string, string][] {
  const models = path.join(root, "models");
  const find = (rel: string): string => {
    const file = resolveModelFile(rel, models, { starterOnly: true });
    if (!file) throw new Error(`models/${rel}: not found in the starter set`);
    return file;
  };
  const roster = JSON.parse(readFileSync(find("roster.json"), "utf8")) as {
    models: { js: string; spec?: string }[];
  };
  const rels = [
    "roster.json",
    "biomes.json",
    ...roster.models.flatMap((m) => [m.js, ...(m.spec ? [m.spec] : [])]),
  ];
  return [...new Set(rels)].map((rel) => [rel, find(rel)]);
}

/** `demo`: the worker fills an empty database with the demo board (a demo Site); otherwise it starts empty. */
export async function buildSite(
  options: { demo?: boolean; today?: string } = {},
): Promise<void> {
  if (!existsSync(path.join(root, "dist", "app.js")))
    throw new Error("dist/app.js is missing: run pnpm build first");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(publicDir, { recursive: true });
  writeFileSync(
    path.join(publicDir, "index.html"),
    beforeAppScript(
      readFileSync(path.join(root, "index.html"), "utf8"),
      SITE_SCRIPT,
    ),
  );
  cpSync(path.join(root, "dist"), path.join(publicDir, "dist"), {
    recursive: true,
    filter: (src) => !path.basename(src).startsWith("fake-db."),
  });
  for (const [rel, file] of starterModelFiles()) {
    const dest = path.join(publicDir, "models", rel);
    mkdirSync(path.dirname(dest), { recursive: true });
    cpSync(file, dest);
  }
  writeFileSync(path.join(out, "schema.sql"), SCHEMA_SQL.join(";\n") + ";\n");
  await build({
    entryPoints: [path.join(root, "site", "worker.ts")],
    outfile: path.join(out, "worker.js"),
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2023",
    minify: true,
    define: options.demo
      ? {
          LIFEBOARD_SEED: JSON.stringify(
            JSON.stringify(demoDocs(options.today)),
          ),
        }
      : { LIFEBOARD_SEED: "undefined" },
    logLevel: "warning",
  });
  const files = readdirSync(publicDir, { recursive: true }).length;
  console.log(
    `site/out: public/ (${String(files)} entries), worker.js, schema.sql`,
  );
}

/** The built Site served locally: the site server over node:sqlite, files from site/out/public. */
export function serveSite(dbFile = ":memory:"): http.Server {
  const handle = createSiteServer(
    createDocStore(nodeSqlite(dbFile), () => demoDocs()),
  );
  return http.createServer((req, res) => {
    void (async () => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = Buffer.concat(chunks);
      const request = new Request(
        `http://${req.headers.host ?? "localhost"}${req.url ?? "/"}`,
        {
          method: req.method ?? "GET",
          headers: Object.entries(req.headers).flatMap(([k, v]) =>
            typeof v === "string" ? [[k, v] as [string, string]] : [],
          ),
          ...(body.length ? { body } : {}),
        },
      );
      const answer = await handle(request);
      if (answer) {
        res.writeHead(answer.status, Object.fromEntries(answer.headers));
        res.end(Buffer.from(await answer.arrayBuffer()));
        return;
      }
      const file = localFileFor(
        publicDir,
        new URL(request.url).pathname.replace(/\/$/, "/index.html"),
      );
      if (!file) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      });
      res.end(readFileSync(file));
    })().catch((e: unknown) => {
      console.error(e);
      res.writeHead(500);
      res.end();
    });
  });
}

async function main(argv: string[]): Promise<number> {
  const arg = (name: string): string | undefined => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const cmd = argv[0];
  if (cmd === "build") {
    const today = arg("--today");
    await buildSite({
      demo: argv.includes("--demo"),
      ...(today ? { today } : {}),
    });
    return 0;
  }
  if (cmd === "serve") {
    await buildSite({ demo: true });
    const port = Number(process.env["PORT"] ?? "8766");
    serveSite(arg("--db")).listen(port, "127.0.0.1", () => {
      console.log(`Site preview on http://127.0.0.1:${String(port)}/`);
    });
    return -1;
  }
  console.error(
    "usage: site.ts build [--today YYYY-MM-DD] | serve [--db <file>]",
  );
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = await main(process.argv.slice(2));
  if (code >= 0) process.exitCode = code;
}
