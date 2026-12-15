/* Shared boilerplate for the Playwright checks: the repo root, Chromium (chromePath(), as the model tools find it), and a static server
   over the repo on a free port. */
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";
import { chromePath } from "../../models/shared/tools/headless-page.ts";
import { createStaticServer } from "../../models/shared/tools/static-server.ts";

export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

export const launchChromium = async (): Promise<Browser> => {
  const executablePath = await chromePath();
  return chromium.launch(executablePath ? { executablePath } : {});
};

/** Serves ROOT on 127.0.0.1 at a free port; `base` is its origin, `close` stops it. */
export async function startServer(): Promise<{
  base: string;
  close: () => void;
}> {
  const server = createStaticServer(ROOT);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    base: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
    close: () => {
      server.close();
    },
  };
}

/** Fails the run loudly instead of hanging: exits 1 with `<name>: FAIL, timed out after <s>s`. */
export const failAfter = (name: string, seconds: number): void => {
  setTimeout(() => {
    console.error(`${name}: FAIL, timed out after ${String(seconds)}s`);
    process.exit(1);
  }, seconds * 1000).unref();
};
