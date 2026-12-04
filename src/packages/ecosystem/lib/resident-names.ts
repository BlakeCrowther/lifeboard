/* Resident names over the Ecosystem (SPEC.md Residents): one label per living resident, a button laid over its creature
   (projected from the scene after each frame). A label shows while names are always on, for a few seconds after a tap or
   a naming, and while it has keyboard focus. Tapping a creature, or activating its label, calls the tap handler.
   Keyboard: the labels are one toolbar (one Tab stop); arrow keys move between residents. A creature's holder carries its
   resident id in userData.resident (creatures.ts). */
import type { EngineContext } from "./context.ts";
import type { Three } from "./kit.ts";
import type { SceneView } from "./rules.ts";

export interface ResidentNames {
  /** a creature was tapped, or its label activated (click, Enter, Space) */
  onTap(handler: (id: string) => void): void;
  /** keep every label on */
  setAlways(on: boolean): void;
  /** show one resident's label for a few seconds */
  flash(id: string): void;
  /** after each rendered frame: move the labels over their creatures */
  step(): void;
}

const FLASH_MS = 4000;
/** a tap counts within this many CSS pixels of a creature's outline, so small creatures can be hit on a phone */
const TAP_SLACK = 14;
/** a pointer that moved further than this between down and up was a drag (looking around), not a tap */
const DRAG_PX = 8;

interface Placed {
  holder: Three.Object3D;
  /** at holder scale 1: the top of the creature above its holder, and a radius round its middle */
  top: number;
  radius: number;
}

/** `camera`: the one the scene is drawn with (the zoomed view), so labels and taps land where the creatures show. */
export function createResidentNames(
  ctx: EngineContext,
  camera: Three.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  view: () => SceneView | null,
  speciesName: (species: string) => string,
): ResidentNames {
  const { THREE } = ctx.kit;
  const stage = canvas.parentElement ?? canvas;
  const bar = document.createElement("div");
  bar.className = "hab-tags";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "Residents");
  stage.appendChild(bar);
  let always = false;
  let tapped: ((id: string) => void) | null = null;
  const flashed = new Map<string, number>();
  const measured = new Map<Three.Object3D, Placed>();
  const point = new THREE.Vector3();
  const box = new THREE.Box3();
  let labelsKey = "";
  let current = "";

  /* the labels syncLabels last made, in bar order */
  let tags: HTMLButtonElement[] = [];
  const labels = (): HTMLButtonElement[] => tags;
  const open = (id: string): void => {
    flash(id);
    tapped?.(id);
  };

  /* the label set follows the living residents and their names */
  function syncLabels(): void {
    const living = view()?.residents?.living ?? [];
    const shown = living.map((resident) => ({
      id: resident.id,
      text: resident.name?.trim() || speciesName(resident.species),
    }));
    const key = JSON.stringify(shown);
    if (key === labelsKey) return;
    labelsKey = key;
    const focused =
      document.activeElement instanceof HTMLElement &&
      bar.contains(document.activeElement)
        ? document.activeElement.dataset["resident"]
        : undefined;
    tags = shown.map(({ id, text }) => {
      const label = document.createElement("button");
      label.type = "button";
      label.className = "hab-tag";
      label.dataset["resident"] = id;
      label.textContent = text;
      label.setAttribute("aria-label", `${text}: open its card`);
      label.hidden = true;
      return label;
    });
    bar.replaceChildren(...tags);
    if (!shown.some((entry) => entry.id === current))
      current = shown[0]?.id ?? "";
    paint();
    if (focused)
      labels()
        .find((label) => label.dataset["resident"] === focused)
        ?.focus({ preventScroll: true });
  }

  function paint(): void {
    const now = performance.now();
    for (const [id, until] of flashed) if (until <= now) flashed.delete(id);
    for (const label of labels())
      label.classList.toggle(
        "on",
        always || flashed.has(label.dataset["resident"] ?? ""),
      );
    tabStop();
  }
  /* one Tab stop: the last resident moved to, else the first one on screen */
  function tabStop(): void {
    const all = labels();
    const stop =
      all.find(
        (label) => !label.hidden && label.dataset["resident"] === current,
      ) ?? all.find((label) => !label.hidden);
    for (const label of all) label.tabIndex = label === stop ? 0 : -1;
  }

  function flash(id: string): void {
    flashed.set(id, performance.now() + FLASH_MS);
    paint();
    setTimeout(paint, FLASH_MS + 50);
  }

  /* each resident's creature on screen, measured once at full size */
  function creatures(): Map<string, Placed> {
    const out = new Map<string, Placed>();
    for (const holder of ctx.scene.children) {
      const resident: unknown = holder.userData["resident"];
      if (typeof resident !== "string" || !holder.visible) continue;
      let placed = measured.get(holder);
      const scale = holder.scale.y;
      if (!placed && scale > 0.05) {
        holder.updateMatrixWorld(true);
        box.setFromObject(holder);
        const size = box.getSize(point);
        placed = {
          holder,
          top: (box.max.y - holder.position.y) / scale,
          radius: Math.max(size.x, size.y, size.z) / 2 / scale,
        };
        measured.set(holder, placed);
      }
      if (placed) out.set(resident, placed);
    }
    for (const holder of measured.keys())
      if (holder.parent !== ctx.scene) measured.delete(holder);
    return out;
  }

  /** a point in the scene -> CSS pixels in the canvas, or null behind the camera */
  function toScreen(
    x: number,
    y: number,
    z: number,
  ): { x: number; y: number } | null {
    point.set(x, y, z).project(camera);
    if (point.z > 1) return null;
    return {
      x: ((point.x + 1) / 2) * canvas.clientWidth,
      y: ((1 - point.y) / 2) * canvas.clientHeight,
    };
  }

  function step(): void {
    syncLabels();
    camera.updateMatrixWorld();
    const placed = creatures();
    for (const label of labels()) {
      const creature = placed.get(label.dataset["resident"] ?? "");
      const at = creature
        ? toScreen(
            creature.holder.position.x,
            creature.holder.position.y + creature.top * creature.holder.scale.y,
            creature.holder.position.z,
          )
        : null;
      const inside =
        !!at &&
        at.x >= 0 &&
        at.x <= canvas.clientWidth &&
        at.y >= 0 &&
        at.y <= canvas.clientHeight;
      if (!at || !inside) {
        if (document.activeElement !== label) label.hidden = true;
        continue;
      }
      label.hidden = false;
      const transform = `translate(${String(Math.round(at.x))}px, ${String(Math.round(at.y))}px)`;
      if (label.style.transform !== transform)
        label.style.transform = transform;
    }
    tabStop();
  }

  /* a tap on the scene: the nearest resident whose outline (plus slack) holds the point */
  function residentAt(clientX: number, clientY: number): string | null {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    /* pixels per unit at distance 1, from the projection itself so it holds when zoomed */
    const focal =
      (camera.projectionMatrix.elements[5] * canvas.clientHeight) / 2;
    let best: { id: string; distance: number } | null = null;
    camera.updateMatrixWorld();
    for (const [id, creature] of creatures()) {
      const { holder } = creature;
      const middle = toScreen(
        holder.position.x,
        holder.position.y,
        holder.position.z,
      );
      if (!middle) continue;
      const depth = Math.max(0.1, camera.position.distanceTo(holder.position));
      const reach =
        (creature.radius * holder.scale.y * focal) / depth + TAP_SLACK;
      const distance = Math.hypot(middle.x - x, middle.y - y);
      if (distance <= reach && (!best || distance < best.distance))
        best = { id, distance };
    }
    return best?.id ?? null;
  }

  let down: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (event) => {
    down = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener("click", (event) => {
    const start = down;
    down = null;
    if (
      !tapped ||
      (start &&
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRAG_PX)
    )
      return;
    const id = residentAt(event.clientX, event.clientY);
    if (!id) return;
    /* the card opens instead of the scene going full screen */
    event.stopPropagation();
    current = id;
    open(id);
  });
  bar.addEventListener("click", (event) => {
    const label = (event.target as Element | null)?.closest<HTMLElement>(
      ".hab-tag",
    );
    event.stopPropagation();
    const id = label?.dataset["resident"];
    if (!id) return;
    current = id;
    open(id);
  });
  bar.addEventListener("keydown", (event) => {
    const visible = labels().filter((label) => !label.hidden);
    const at = visible.findIndex((label) => label === document.activeElement);
    const moves: Readonly<Record<string, number>> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
    };
    let next: HTMLButtonElement | undefined;
    if (event.key in moves)
      next =
        visible[
          (at + (moves[event.key] ?? 0) + visible.length) % visible.length
        ];
    else if (event.key === "Home") next = visible[0];
    else if (event.key === "End") next = visible[visible.length - 1];
    if (!next) return;
    event.preventDefault();
    current = next.dataset["resident"] ?? current;
    paint();
    next.focus({ preventScroll: true });
  });

  return {
    onTap(handler) {
      tapped = handler;
    },
    setAlways(on) {
      if (always === on) return;
      always = on;
      paint();
    },
    flash,
    step,
  };
}
