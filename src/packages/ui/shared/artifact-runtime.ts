/* The claude.ai artifact runtime the page asks for capabilities: `db` (the store's DbAdapter), `mcp` (connectors:
   Google Calendar, Claude Code Remote), `sample` (Claude in the page) and `desktop` (the board installed as an app,
   for Settings → Break). Outside claude.ai it is absent, unless dist/fake-db.js stands in for `db`. Only the parts
   the page uses are typed. */
import type { DbAdapter } from "../../db/index.ts";

/** A capability call that failed; `code` says why (e.g. not_granted, rate_limited). */
export interface RuntimeError {
  code?: string;
}
export const errorCode = (error: unknown): string | undefined =>
  error &&
  typeof error === "object" &&
  "code" in error &&
  typeof error.code === "string"
    ? error.code
    : undefined;

export interface McpToolResult {
  payload?: unknown;
  cache?: { storedAt?: number };
}
export type McpWatchEvent =
  | { type: "data"; result?: McpToolResult }
  | { type: "error"; error?: RuntimeError };
export interface McpCapability {
  /** Calls the tool now and every refetchInterval ms; returns the unsubscribe. */
  watchTool(
    server: string,
    tool: string,
    input: object,
    onEvent: (event: McpWatchEvent) => void,
    options: { refetchInterval: number },
  ): () => void;
  callTool(
    server: string,
    tool: string,
    input: object,
    options?: { cache?: boolean },
  ): Promise<McpToolResult>;
}

export interface SampleMessage {
  role: "user" | "assistant";
  content: string;
}
export interface SampleCapability {
  (
    messages: SampleMessage[],
    options: {
      cache?: boolean;
      modelTier?: string;
      onText?: (partial: { text: string }) => void;
    },
  ): Promise<{ text: string }>;
  json(prompt: string, options: { modelTier?: string }): Promise<unknown>;
}

/** The parts of the `desktop` capability the board uses (Settings → Break). Outside the board's desktop app only
    `install` exists; `fs`, `childProcess` and `os` need the "full-access" permission (index.html's manifest tag). */
export type DesktopPermission = "granted" | "prompt" | "denied" | "unavailable";
export interface DesktopChild {
  on(event: "exit", listener: (code: number | null) => void): void;
  on(event: "error", listener: (error: Error) => void): void;
}
export interface DesktopCapability {
  install: {
    state(): Promise<"available" | "installed" | "unavailable">;
    request(): Promise<string>;
    open?(): Promise<string>;
  };
  permissions?: {
    state(name: "full-access"): Promise<DesktopPermission>;
    request(names: ["full-access"]): Promise<Record<string, DesktopPermission>>;
    manage(): Promise<void>;
  };
  fs?: { readFile(path: string, encoding: "utf8"): Promise<string> };
  childProcess?: {
    exec(
      command: string,
      options?: { timeout?: number },
    ): Promise<{ stdout: string; code: number | null }>;
    spawn(command: string, args: string[]): DesktopChild;
  };
  os?: { platform(): Promise<string> };
}

interface ArtifactRuntime {
  use(capability: string): Promise<unknown>;
}

declare global {
  interface Window {
    claude?: ArtifactRuntime;
  }
}

function use(capability: string): Promise<unknown> | null {
  return window.claude?.use ? window.claude.use(capability) : null;
}
export const useDb = (): Promise<DbAdapter | null> | null =>
  use("db") as Promise<DbAdapter | null> | null;
export const useMcp = (): Promise<McpCapability | null> | null =>
  use("mcp") as Promise<McpCapability | null> | null;
export const useDesktop = (): Promise<DesktopCapability | null> | null =>
  use("desktop") as Promise<DesktopCapability | null> | null;
export const useSample = (): Promise<SampleCapability | null> | null =>
  use("sample") as Promise<SampleCapability | null> | null;
/** Claude in the page, or null when this view has none (or asking for it failed). */
export async function sampleOrNull(): Promise<SampleCapability | null> {
  try {
    return (await useSample()) ?? null;
  } catch {
    return null;
  }
}
