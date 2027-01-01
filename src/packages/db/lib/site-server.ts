/* The board's server on a ChatGPT Site: the page's database API (what the http adapter calls) and the tools ChatGPT
   uses through the Site's plugin (MCP over HTTP, one JSON answer per request). Both write through one DocStore, so a
   change from a chat reaches open pages on their next poll. Who may call is the host's job: the Site is owner-only. */
import { z } from "zod";
import type { DocRow, DocStore } from "./doc-server.ts";
import { isPlainObject } from "./merge.ts";
import { DB_PATH, DbError, WRITE_HEADER } from "./site-protocol.ts";
import { COLLECTION_SCHEMAS, type CollectionName } from "./schemas.ts";
import { newUlid } from "./ulid.ts";
import { validate, validateCheckValue } from "./validate.ts";

export const MCP_PATH = "/mcp";
const MAX_BODY_BYTES = 1_000_000;

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
const STATUS: Record<string, number> = {
  invalid_argument: 400,
  not_found: 404,
  method_not_allowed: 405,
  too_large: 413,
  permission_denied: 403,
  aborted: 409,
};
const fail = (code: string, message: string): Response =>
  json({ error: { code, message } }, STATUS[code] ?? 500);

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES)
    throw new DbError("too_large", "request body too large");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new DbError("invalid_argument", "body is not JSON");
  }
}
const isJson = (request: Request): boolean =>
  (request.headers.get("content-type") ?? "")
    .split(";")[0]
    ?.trim()
    .toLowerCase() === "application/json";
const wire = (r: DocRow) => ({
  c: r.collection,
  id: r.id,
  body: r.body,
  seq: r.seq,
});

async function handleDb(
  store: DocStore,
  request: Request,
  rest: string[],
): Promise<Response> {
  const [c, id, extra] = rest.map(decodeURIComponent);
  const method = request.method;
  if (extra !== undefined) return fail("not_found", "no such route");
  if (method !== "GET" && request.headers.get(WRITE_HEADER) !== "1")
    return fail("permission_denied", `writes need the ${WRITE_HEADER} header`);
  if (c === undefined) {
    if (method !== "GET") return fail("method_not_allowed", method);
    const since = Number(new URL(request.url).searchParams.get("since") ?? 0);
    if (!Number.isInteger(since) || since < 0)
      return fail("invalid_argument", "bad since");
    const page = await store.changes(since);
    return json({ seq: page.seq, more: page.more, docs: page.docs.map(wire) });
  }
  if (id === undefined) {
    if (method !== "GET") return fail("method_not_allowed", method);
    return json({ docs: (await store.list(c)).map(wire) });
  }
  switch (method) {
    case "GET": {
      const row = await store.get(c, id);
      return json(row ? { exists: true, ...wire(row) } : { exists: false });
    }
    case "PUT":
      return json(wire(await store.set(c, id, await readJson(request))));
    case "PATCH":
      return json(wire(await store.update(c, id, await readJson(request))));
    case "DELETE":
      return json(wire(await store.delete(c, id)));
    default:
      return fail("method_not_allowed", method);
  }
}

/* ---- tools for ChatGPT ---- */

const isKnown = (c: string): c is CollectionName =>
  Object.hasOwn(COLLECTION_SCHEMAS, c);
/** Why `doc` can't be stored, or null; the store's own check, plus the checks collection's value shapes. */
function whyInvalid(c: string, id: string, doc: unknown): string | null {
  const why = validate(c, doc);
  if (why) return why;
  return c === "checks" && isPlainObject(doc)
    ? validateCheckValue(id, doc["value"])
    : null;
}

const collectionArg = {
  type: "string",
  description:
    "A collection name from list_collections (e.g. tasks, habits, checks)",
};
const idArg = { type: "string", description: "The doc's id" };
const docArg = {
  type: "object",
  description:
    "The whole doc, without its id. describe_collection gives its fields.",
  additionalProperties: true,
};
export const TOOLS = [
  {
    name: "list_collections",
    description:
      "The board's collections (tasks, habits, lists, the game's data and the rest) with how many docs each holds. Start here.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: "describe_collection",
    description:
      "The JSON schema a collection's docs must match. Read it before set_doc or update_doc.",
    inputSchema: {
      type: "object",
      properties: { collection: collectionArg },
      required: ["collection"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "list_docs",
    description: "Docs of one collection with their ids, in id order.",
    inputSchema: {
      type: "object",
      properties: {
        collection: collectionArg,
        limit: { type: "integer", minimum: 1, maximum: 500, default: 100 },
        offset: { type: "integer", minimum: 0, default: 0 },
      },
      required: ["collection"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "get_doc",
    description: "One doc by id.",
    inputSchema: {
      type: "object",
      properties: { collection: collectionArg, id: idArg },
      required: ["collection", "id"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "set_doc",
    description:
      "Creates or replaces a whole doc. Checked against the collection's schema; a doc that fails is not saved. Leave id out to create one with a fresh id.",
    inputSchema: {
      type: "object",
      properties: { collection: collectionArg, id: idArg, doc: docArg },
      required: ["collection", "doc"],
    },
    annotations: { destructiveHint: false },
  },
  {
    name: "update_doc",
    description:
      "Merges fields into an existing doc (nested objects merge key by key). The merged doc is checked against the schema before it is saved.",
    inputSchema: {
      type: "object",
      properties: {
        collection: collectionArg,
        id: idArg,
        patch: { type: "object", additionalProperties: true },
      },
      required: ["collection", "id", "patch"],
    },
    annotations: { destructiveHint: false },
  },
  {
    name: "delete_doc",
    description: "Deletes one doc.",
    inputSchema: {
      type: "object",
      properties: { collection: collectionArg, id: idArg },
      required: ["collection", "id"],
    },
    annotations: { destructiveHint: true },
  },
] as const;

class ToolError extends Error {}
const str = (args: Record<string, unknown>, key: string): string => {
  const v = args[key];
  if (typeof v !== "string" || !v) throw new ToolError(`${key} is required`);
  return v;
};
const num = (
  args: Record<string, unknown>,
  key: string,
  dflt: number,
  max: number,
): number => {
  const v = args[key] ?? dflt;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > max)
    throw new ToolError(`bad ${key}`);
  return v;
};
const knownCollection = (args: Record<string, unknown>): CollectionName => {
  const c = str(args, "collection");
  if (!isKnown(c))
    throw new ToolError(`unknown collection ${c}; see list_collections`);
  return c;
};
async function mustGet(
  store: DocStore,
  c: CollectionName,
  id: string,
): Promise<DocRow> {
  const row = await store.get(c, id);
  if (!row) throw new ToolError(`no ${c} doc with that id`);
  return row;
}
const docOut = (r: DocRow) => ({ id: r.id, ...r.body });

async function callTool(
  store: DocStore,
  name: string,
  args: Record<string, unknown>,
  newId: () => string,
): Promise<unknown> {
  switch (name) {
    case "list_collections": {
      const counts = new Map(
        (await store.collections()).map((r) => [r.collection, r.count]),
      );
      return {
        collections: Object.keys(COLLECTION_SCHEMAS).map((c) => ({
          collection: c,
          docs: counts.get(c) ?? 0,
        })),
      };
    }
    case "describe_collection": {
      const c = knownCollection(args);
      return {
        collection: c,
        schema: z.toJSONSchema(COLLECTION_SCHEMAS[c], {
          unrepresentable: "any",
        }),
      };
    }
    case "list_docs": {
      const c = knownCollection(args);
      const limit = num(args, "limit", 100, 500) || 1;
      const offset = num(args, "offset", 0, Number.MAX_SAFE_INTEGER);
      const rows = await store.list(c);
      return {
        collection: c,
        total: rows.length,
        docs: rows.slice(offset, offset + limit).map(docOut),
      };
    }
    case "get_doc": {
      const c = knownCollection(args);
      return docOut(await mustGet(store, c, str(args, "id")));
    }
    case "set_doc": {
      const c = knownCollection(args);
      const id = args["id"] === undefined ? newId() : str(args, "id");
      const doc = args["doc"];
      const why = whyInvalid(c, id, doc);
      if (why) throw new ToolError(`not saved: ${why}`);
      return docOut(await store.set(c, id, doc));
    }
    case "update_doc": {
      const c = knownCollection(args);
      const id = str(args, "id");
      const patch = args["patch"];
      if (!isPlainObject(patch)) throw new ToolError("patch must be an object");
      await mustGet(store, c, id);
      return docOut(
        await store.update(c, id, patch, (merged) => {
          const why = whyInvalid(c, id, merged);
          if (why) throw new ToolError(`not saved: ${why}`);
        }),
      );
    }
    case "delete_doc": {
      const c = knownCollection(args);
      const id = str(args, "id");
      await mustGet(store, c, id);
      await store.delete(c, id);
      return { deleted: true, collection: c, id };
    }
    default:
      throw new ToolError(`unknown tool ${name}`);
  }
}

const PROTOCOL = "2025-06-18";
interface RpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

async function handleRpc(
  store: DocStore,
  msg: RpcRequest,
  newId: () => string,
): Promise<object | null> {
  const id = msg.id ?? null;
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  const err = (code: number, message: string) => ({
    jsonrpc: "2.0",
    id,
    error: { code, message },
  });
  if (msg.id === undefined) return null; // a notification: no answer
  switch (msg.method) {
    case "initialize":
      return ok({
        protocolVersion:
          typeof msg.params?.["protocolVersion"] === "string"
            ? msg.params["protocolVersion"]
            : PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "lifeboard", version: "1" },
        instructions:
          "Lifeboard's board data: tasks, habits, lists, goals, lessons and the game. list_collections, then describe_collection before writing.",
      });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOLS });
    case "tools/call": {
      const name = msg.params?.["name"];
      const args = msg.params?.["arguments"] ?? {};
      if (typeof name !== "string" || !isPlainObject(args))
        return err(-32602, "tools/call needs a name and arguments");
      try {
        const out = await callTool(store, name, args, newId);
        return ok({
          content: [{ type: "text", text: JSON.stringify(out) }],
          structuredContent: out,
        });
      } catch (e) {
        if (!(e instanceof ToolError || e instanceof DbError)) throw e;
        return ok({
          content: [{ type: "text", text: e.message }],
          isError: true,
        });
      }
    }
    default:
      return err(-32601, `unknown method ${String(msg.method)}`);
  }
}

async function handleMcp(
  store: DocStore,
  request: Request,
  newId: () => string,
): Promise<Response> {
  if (request.method !== "POST")
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  /* a page on another site can only send a JSON body after a preflight, which this server never answers */
  if (!isJson(request))
    return fail("permission_denied", "MCP requests must be application/json");
  let body: unknown;
  try {
    body = await readJson(request);
  } catch {
    return json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "parse error" },
      },
      400,
    );
  }
  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]) as RpcRequest[];
  const out = (
    await Promise.all(msgs.map((m) => handleRpc(store, m, newId)))
  ).filter((m) => m !== null);
  if (!out.length) return new Response(null, { status: 202 });
  return json(batch ? out : out[0]);
}

export interface SiteServerOptions {
  /** Fresh doc ids for set_doc without an id; tests set it. */
  newId?: () => string;
}

/** Answers the board's routes (DB_PATH, MCP_PATH); null for any other path, which the host serves as a file. */
export function createSiteServer(
  store: DocStore,
  options: SiteServerOptions = {},
) {
  const newId = options.newId ?? (() => newUlid());
  return async (request: Request): Promise<Response | null> => {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === MCP_PATH) return await handleMcp(store, request, newId);
      if (pathname === DB_PATH || pathname.startsWith(DB_PATH + "/"))
        return await handleDb(
          store,
          request,
          pathname
            .slice(DB_PATH.length + 1)
            .split("/")
            .filter(Boolean),
        );
      return null;
    } catch (e) {
      if (e instanceof DbError) return fail(e.code, e.message);
      console.error("[site] request failed", e);
      return fail("internal", "server error");
    }
  };
}
