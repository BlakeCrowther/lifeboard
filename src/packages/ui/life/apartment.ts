/* The 3D apartment build, shown live and small on Life › Home & Pets. The link lives in the board's db
   (checks/home_build.value.url), never in the repo. The page redraws <main> often and moving an embed reloads it, so the
   embed lives in one fixed host outside <main> that is laid over the card's empty slot (syncApartment, after every
   render and scroll). It sits under the top bar and tab bar (z-index 20), so scrolling slides it beneath them. */
import { escapeHtml } from "../shared/format.ts";
import { model, viewState } from "../shared/state.ts";

interface EmbedCapability {
  render(
    el: HTMLElement,
    call: { server: string; tool: string; input: { slug: string } },
  ): Promise<unknown>;
}

const HEIGHT = 220;

/** The saved link to the build, or "" when the board has none. */
export function apartmentUrl(): string {
  const v = model.checks["home_build"]?.value as { url?: unknown } | undefined;
  return typeof v?.url === "string" && /^https:\/\/claude\.ai\//.test(v.url)
    ? v.url
    : "";
}

let host: HTMLElement | null = null;
let started = false;

function ensureHost(url: string): HTMLElement {
  if (host) return host;
  const el = document.createElement("div");
  el.id = "aptHost";
  el.title = "3D apartment";
  el.hidden = true;
  el.style.cssText = `position:fixed;z-index:20;left:0;top:0;height:${String(HEIGHT)}px;border-radius:12px;overflow:hidden`;
  el.innerHTML = `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">Open the 3D apartment</a>`;
  document.body.appendChild(el);
  host = el;
  return el;
}

function startEmbed(el: HTMLElement, url: string): void {
  if (started) return;
  started = true;
  const claude = (
    window as unknown as {
      claude?: { use?: (c: string) => Promise<unknown> };
    }
  ).claude;
  if (!claude?.use) return;
  void (async () => {
    try {
      const embed = (await claude.use?.("embed")) as EmbedCapability | null;
      await embed?.render(el, {
        server: "Artifacts",
        tool: "render_artifact",
        input: { slug: url },
      });
    } catch {
      /* the link inside the host stays */
    }
  })();
}

/** Lays the host over the card's slot, or hides it when the slot isn't on screen. Call after every render and scroll. */
export function syncApartment(): void {
  const url = apartmentUrl();
  const slot = document.getElementById("aptSlot");
  if (!url || !slot || viewState.tab !== "life") {
    if (host) host.hidden = true;
    return;
  }
  const el = ensureHost(url);
  const r = slot.getBoundingClientRect();
  el.style.left = `${String(r.left)}px`;
  el.style.top = `${String(r.top)}px`;
  el.style.width = `${String(r.width)}px`;
  el.hidden = false;
  startEmbed(el, url);
}

/** The card on the Home tab: an empty slot the live preview is laid over, and a plain link. */
export function apartmentCard(): string {
  const url = apartmentUrl();
  if (!url) return "";
  return `<section class="sec"><div class="card pad"><h3 style="margin:0;font-size:17px">3D apartment</h3><p class="small muted" style="margin:4px 0 10px">Live. Drag to turn it.</p><div id="aptSlot" style="height:${String(HEIGHT)}px"></div><p class="small" style="margin:10px 0 0"><a class="link" href="${escapeHtml(url)}" target="_blank" rel="noopener">Open on its own</a></p></div></section>`;
}
