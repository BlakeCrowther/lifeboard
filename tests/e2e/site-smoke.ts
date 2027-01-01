/* The board as a ChatGPT Site, locally: `pnpm site build`'s files over the site server and node:sqlite (tools/site.ts).
   Checks the page loads the demo board through the http adapter, every tab opens, a tick on the page reaches the db,
   and a write through ChatGPT's tools (MCP) shows on the open page without a reload. Needs dist/ (pnpm build). */
import type { AddressInfo } from "node:net";
import { failAfter, launchChromium } from "./browser.ts";
import { buildSite, serveSite } from "../../tools/site.ts";

const TABS = ["today", "plan", "lists", "life", "grow"];
const errors: string[] = [];
failAfter("site-smoke", 180);
await buildSite({ demo: true });
const server = serveSite();
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
const browser = await launchChromium();
const tool = async (
  name: string,
  args: object,
): Promise<Record<string, unknown>> => {
  const res = await fetch(`${base}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const out = (await res.json()) as {
    result: { isError?: boolean; structuredContent?: Record<string, unknown> };
  };
  if (out.result.isError) throw new Error(`${name} refused`);
  return out.result.structuredContent ?? {};
};
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 844 } });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("response", (r) => {
    if (r.url().startsWith(base) && r.status() >= 400)
      errors.push(`${String(r.status())} ${r.url().slice(base.length)}`);
  });
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#main .task", { timeout: 15000 });
  for (const tab of TABS) {
    await page.click(`[data-act="tab"][data-val="${tab}"]`);
    await page.waitForTimeout(300);
    if (!(await page.locator("#main").innerText()).trim())
      errors.push(`${tab}: empty`);
  }
  await page.click('[data-act="tab"][data-val="today"]');

  const tick = page
    .locator('#main .task [data-act="toggle"][aria-pressed="false"]')
    .first();
  const id = await tick.getAttribute("data-id");
  await tick.click();
  await page.waitForTimeout(1000);
  const saved = id ? await tool("get_doc", { collection: "tasks", id }) : {};
  if (saved["status"] !== "done")
    errors.push(
      `a tick on the page should save the task done, got ${String(saved["status"])}`,
    );

  const title = "Return the library books";
  await tool("set_doc", {
    collection: "tasks",
    doc: {
      title,
      status: "open",
      due_date: await page.evaluate(() =>
        new Date().toLocaleDateString("en-CA"),
      ),
    },
  });
  await page.waitForFunction(
    (t) => document.querySelector("#main")?.textContent.includes(t),
    title,
    {
      timeout: 15000,
    },
  );
  console.log(
    "site-smoke: 5 tabs, a tick saved, a tool write shown without a reload",
  );
} catch (e) {
  errors.push(e instanceof Error ? e.message : String(e));
} finally {
  await browser.close();
  server.close();
}
if (errors.length) {
  console.error(
    `site-smoke: ${String(errors.length)} problem(s):\n- ${errors.join("\n- ")}`,
  );
  process.exit(1);
}
console.log("site-smoke: ok");
