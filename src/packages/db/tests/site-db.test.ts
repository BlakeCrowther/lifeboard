import { describe, expect, it, vi } from "vitest";
import { createStore, type DbSnapshot } from "../index.ts";
import { createHttpDb } from "../http.ts";
import { nodeSqlite } from "../node-sqlite.ts";
import { createDocStore, createSiteServer } from "../server.ts";

/* One site server over an in-memory SQLite, and pages (http adapters) that reach it through a fetch stand-in. */
function site(seed?: Record<string, Record<string, Record<string, unknown>>>) {
  const docs = createDocStore(nodeSqlite(), seed && (() => seed));
  const handle = createSiteServer(docs, { newId: () => "new1" });
  let down = false;
  const fetch = async (
    input: string,
    init?: RequestInit,
  ): Promise<Response> => {
    if (down) throw new TypeError("Failed to fetch");
    return (
      (await handle(new Request("https://board.test" + input, init))) ??
      new Response("not found", { status: 404 })
    );
  };
  const page = (storage: Storage | null = null) =>
    createHttpDb({
      url: "/api/db",
      fetch,
      storage,
      pollMs: 60_000,
      /* polls wait for the test's own sync(); anything sooner (saving the offline copy) runs at once */
      setTimer: (f, ms) => {
        if (ms < 60_000) f();
      },
    });
  const mcp = async (method: string, params?: object) => {
    const res = await handle(
      new Request("https://board.test/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );
    return (await res?.json()) as {
      result: {
        isError?: boolean;
        structuredContent?: Record<string, unknown>;
        tools?: { name: string }[];
      };
    };
  };
  const tool = async (name: string, args: object) =>
    (await mcp("tools/call", { name, arguments: args })).result;
  return {
    docs,
    handle,
    page,
    mcp,
    tool,
    setDown(on: boolean) {
      down = on;
    },
  };
}

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
  } as Storage;
}

/* the newest delivery a listener heard */
function last(heard: DbSnapshot[]): DbSnapshot {
  const snap = heard.at(-1);
  if (!snap) throw new Error("nothing delivered yet");
  return snap;
}

const bodies = (snap: DbSnapshot) =>
  Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));

/* every delivery a listener hears, in order */
function listen(db: ReturnType<ReturnType<typeof site>["page"]>, c: string) {
  const heard: DbSnapshot[] = [];
  db.collection(c).onSnapshot((s) => heard.push(s));
  return heard;
}

describe("site db (http adapter over the site server)", () => {
  it("sets, merges and deletes docs, and another page hears each change on its next poll", async () => {
    const s = site();
    const a = s.page(),
      b = s.page();
    const heard = listen(b, "tasks");
    await b.sync();
    await a
      .collection("tasks")
      .doc("t1")
      .set({ title: "Water plants", status: "open", meta: { x: 1 } });
    await a
      .collection("tasks")
      .doc("t1")
      .update({ status: "done", meta: { y: 2 } });
    await b.sync();
    expect(bodies(last(heard))).toEqual({
      t1: { title: "Water plants", status: "done", meta: { x: 1, y: 2 } },
    });
    expect(last(heard).metadata).toEqual({
      fromCache: false,
      hasPendingWrites: false,
    });
    await a.collection("tasks").doc("t1").delete();
    await b.sync();
    expect(last(heard).docs).toEqual([]);
    expect((await b.collection("tasks").doc("t1").get()).exists).toBe(false);
  });

  it("shows a page's own write at once as pending, then confirmed", async () => {
    const s = site();
    const a = s.page();
    const heard = listen(a, "habits");
    await a.sync();
    const write = a
      .collection("habits")
      .doc("h1")
      .set({ name: "Run", target_per_week: 3 });
    expect(last(heard).metadata?.hasPendingWrites).toBe(true);
    expect(bodies(last(heard))).toEqual({
      h1: { name: "Run", target_per_week: 3 },
    });
    await write;
    expect(last(heard).metadata?.hasPendingWrites).toBe(false);
  });

  it("undoes a write the server can't take, and rejects with its code", async () => {
    const s = site();
    const a = s.page();
    const heard = listen(a, "tasks");
    await a.sync();
    s.setDown(true);
    await expect(
      a.collection("tasks").doc("t1").set({ title: "x", status: "open" }),
    ).rejects.toMatchObject({
      code: "unavailable",
    });
    expect(last(heard).docs).toEqual([]);
  });

  it("keeps a copy between visits: the next visit shows it as unconfirmed, then confirms it with only what changed", async () => {
    const s = site({ tasks: { t1: { title: "Seeded", status: "open" } } });
    const storage = memoryStorage();
    const first = s.page(storage);
    listen(first, "tasks");
    await first.sync();
    await s.docs.set("tasks", "t2", { title: "From a chat", status: "open" });
    s.setDown(true);
    const again = s.page(storage);
    const heard = listen(again, "tasks");
    await vi.waitFor(() => {
      expect(heard.length).toBe(1);
    });
    expect(last(heard).metadata?.fromCache).toBe(true);
    expect(Object.keys(bodies(last(heard)))).toEqual(["t1"]);
    expect(
      (await again.collection("tasks").doc("t1").get()).metadata?.fromCache,
    ).toBe(true);
    s.setDown(false);
    await again.sync();
    expect(last(heard).metadata?.fromCache).toBe(false);
    expect(Object.keys(bodies(last(heard))).sort()).toEqual(["t1", "t2"]);
  });

  it("refuses writes another site's page could send: a db write without the board's header, a tool call that isn't JSON", async () => {
    const s = site();
    const put = await s.handle(
      new Request("https://board.test/api/db/tasks/t1", {
        method: "PUT",
        body: "{}",
      }),
    );
    expect(put?.status).toBe(403);
    const call = await s.handle(
      new Request("https://board.test/mcp", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "set_doc",
            arguments: {
              collection: "tasks",
              id: "t1",
              doc: { title: "x", status: "open" },
            },
          },
        }),
      }),
    );
    expect(call?.status).toBe(403);
    expect(await s.docs.get("tasks", "t1")).toBeNull();
  });

  it("drops its saved copy when the server's database was replaced", async () => {
    const storage = memoryStorage();
    const old = site({
      tasks: {
        t1: { title: "Old", status: "open" },
        t2: { title: "Older", status: "open" },
      },
    });
    const first = old.page(storage);
    listen(first, "tasks");
    await first.sync();
    const fresh = site({ tasks: { t9: { title: "New", status: "open" } } });
    const again = fresh.page(storage);
    const heard = listen(again, "tasks");
    await again.sync();
    expect(bodies(last(heard))).toEqual({
      t9: { title: "New", status: "open" },
    });
  });

  it("merges again when another write lands between an update's read and its write", async () => {
    const s = site({ tasks: { t1: { title: "Call mum", status: "open" } } });
    let raced = false;
    const row = await s.docs.update("tasks", "t1", { status: "done" }, () => {
      if (raced) return;
      raced = true;
      void s.docs.set("tasks", "t1", {
        title: "Call mum back",
        status: "open",
      });
    });
    expect(row.body).toEqual({ title: "Call mum back", status: "done" });
  });

  it("loads the store through it", async () => {
    const s = site({
      tasks: { t1: { title: "Water plants", status: "open" } },
    });
    const store = createStore({
      connect: () => s.page(),
      warn: () => undefined,
    });
    store.start(() => undefined);
    await vi.waitFor(() => {
      expect(store.state.status).toBe("ready");
    });
    expect(store.all("tasks")).toEqual([
      { id: "t1", title: "Water plants", status: "open" },
    ]);
  });
});

describe("site tools (MCP)", () => {
  it("lists its tools", async () => {
    const s = site();
    const { result } = await s.mcp("tools/list");
    expect(result.tools?.map((t) => t.name)).toEqual([
      "list_collections",
      "describe_collection",
      "list_docs",
      "get_doc",
      "set_doc",
      "update_doc",
      "delete_doc",
    ]);
  });

  it("saves only docs that match the collection's schema, and an open page hears the ones it saves", async () => {
    const s = site();
    const page = s.page();
    const heard = listen(page, "tasks");
    await page.sync();
    const bad = await s.tool("set_doc", {
      collection: "tasks",
      doc: { status: "open" },
    });
    expect(bad.isError).toBe(true);
    const good = await s.tool("set_doc", {
      collection: "tasks",
      doc: { title: "Dentist", status: "open" },
    });
    expect(good.structuredContent).toEqual({
      id: "new1",
      title: "Dentist",
      status: "open",
    });
    const merged = await s.tool("update_doc", {
      collection: "tasks",
      id: "new1",
      patch: { status: "done" },
    });
    expect(merged.structuredContent).toMatchObject({
      status: "done",
      title: "Dentist",
    });
    const wrong = await s.tool("update_doc", {
      collection: "tasks",
      id: "new1",
      patch: { status: "later" },
    });
    expect(wrong.isError).toBe(true);
    await page.sync();
    expect(bodies(last(heard))).toEqual({
      new1: { title: "Dentist", status: "done" },
    });
  });

  it("checks a checks doc's value against that check's shape", async () => {
    const s = site();
    const res = await s.tool("set_doc", {
      collection: "checks",
      id: "riddles",
      doc: { value: [{ text: 5 }] },
    });
    expect(res.isError).toBe(true);
  });

  it("refuses unknown collections instead of creating them", async () => {
    const s = site();
    const res = await s.tool("list_docs", { collection: "nope" });
    expect(res.isError).toBe(true);
  });
});
