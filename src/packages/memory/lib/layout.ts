/* Where each note sits on the map. Ported from franchise-hq's vault map (hq/src/tools/map.js): one cluster per store
   on a ring, notes seeded on a sunflower spiral in their cluster, then a fixed number of force steps (repulsion,
   springs along links, a pull home). Deterministic: the same notes always land in the same places. */
import { compareStores, neighboursOf, type MemoryGraph } from "./graph.ts";

export interface Point {
  x: number;
  y: number;
}
export interface Cluster {
  store: string;
  cx: number;
  cy: number;
  r: number;
}
export interface MapLayout {
  width: number;
  height: number;
  pos: ReadonlyMap<string, Point>;
  clusters: readonly Cluster[];
}

const STEPS = 300;

export function layoutMap(
  graph: MemoryGraph,
  width: number,
  height: number,
): MapLayout {
  const stores = [...new Set(graph.notes.map((n) => n.store))].sort(
    compareStores,
  );
  const centre = new Map<string, Point>(),
    ring = stores.length > 1 ? stores.slice(1) : [];
  /* the first store (account) sits in the middle; the rest on a ring around it */
  if (stores[0]) centre.set(stores[0], { x: width / 2, y: height / 2 });
  ring.forEach((s, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / ring.length;
    centre.set(s, {
      x: width / 2 + Math.cos(a) * width * 0.34,
      y: height / 2 + Math.sin(a) * height * 0.34,
    });
  });
  const seen = new Map<string, number>();
  const P = graph.notes.map((n) => {
    const j = seen.get(n.store) ?? 0;
    seen.set(n.store, j + 1);
    const c = centre.get(n.store) ?? { x: width / 2, y: height / 2 },
      r = 15 * Math.sqrt(j + 0.4),
      a = j * 2.4;
    return {
      id: n.id,
      store: n.store,
      x: c.x + Math.cos(a) * r,
      y: c.y + Math.sin(a) * r,
      vx: 0,
      vy: 0,
    };
  });
  const index = new Map(P.map((p, i) => [p.id, i]));
  const margin = 28;
  for (let it = 0; it < STEPS; it++) {
    const cool = 1 - it / STEPS;
    for (let i = 0; i < P.length; i++)
      for (let j = i + 1; j < P.length; j++) {
        const a = P[i],
          b = P[j];
        if (!a || !b) continue;
        const dx = a.x - b.x,
          dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        if (d2 > 52000) continue;
        d2 = Math.max(d2, 36);
        const d = Math.sqrt(d2),
          f = (a.store === b.store ? 1500 : 900) / d2;
        a.vx += (dx / d) * f;
        a.vy += (dy / d) * f;
        b.vx -= (dx / d) * f;
        b.vy -= (dy / d) * f;
      }
    for (const [s, t] of graph.edges) {
      const a = P[index.get(s) ?? -1],
        b = P[index.get(t) ?? -1];
      if (!a || !b) continue;
      const same = a.store === b.store,
        dx = b.x - a.x,
        dy = b.y - a.y,
        d = Math.sqrt(dx * dx + dy * dy) || 1,
        f = (d - (same ? 44 : 170)) * (same ? 0.05 : 0.004);
      a.vx += (dx / d) * f;
      a.vy += (dy / d) * f;
      b.vx -= (dx / d) * f;
      b.vy -= (dy / d) * f;
    }
    for (const p of P) {
      const c = centre.get(p.store) ?? { x: width / 2, y: height / 2 };
      p.vx += (c.x - p.x) * 0.04;
      p.vy += (c.y - p.y) * 0.04;
      const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (sp > 9) {
        p.vx *= 9 / sp;
        p.vy *= 9 / sp;
      }
      p.x += p.vx * 0.8 * (0.3 + cool);
      p.y += p.vy * 0.8 * (0.3 + cool);
      p.vx *= 0.5;
      p.vy *= 0.5;
      p.x = Math.max(margin, Math.min(width - margin, p.x));
      p.y = Math.max(margin + 10, Math.min(height - margin, p.y));
    }
  }
  const clusters = stores.map((store) => {
    const m = P.filter((p) => p.store === store),
      cx = m.reduce((s, p) => s + p.x, 0) / m.length,
      cy = m.reduce((s, p) => s + p.y, 0) / m.length;
    return {
      store,
      cx,
      cy,
      r: Math.max(0, ...m.map((p) => Math.hypot(p.x - cx, p.y - cy))) + 22,
    };
  });
  return {
    width,
    height,
    pos: new Map(P.map((p) => [p.id, { x: p.x, y: p.y }])),
    clusters,
  };
}

/** One note in the middle and every note it links with on a ring around it (franchise-hq notes.js's neighbourhood). */
export function neighbourRing(
  graph: MemoryGraph,
  id: string,
  width: number,
  height: number,
): MapLayout {
  const around = neighboursOf(graph, id),
    cx = width / 2,
    cy = height / 2,
    r = Math.min(width, height) * 0.36,
    pos = new Map<string, Point>([[id, { x: cx, y: cy }]]);
  around.forEach((n, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, around.length);
    pos.set(n, { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  });
  return { width, height, pos, clusters: [] };
}
