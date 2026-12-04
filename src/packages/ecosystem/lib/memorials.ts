/* Memorials (SPEC.md Residents, "Hard mode"): what a resident that died leaves in its biome, by the biome's medium (memorialKind):
   an empty shell under water, a fallen feather in the air, small bones on land. Procedural, rebuilt with each world, one per death
   at its seeded spot (memorialSpots), kept for the rest of the biome. A death seen on this page plays once: the creature shudders,
   rolls onto its side and sinks to its memorial's spot, darkening as it fades, and the memorial grows in with a soft glint. Reduced
   motion shows the memorial only. Random draws come from its own seeded generator, never the world's. */
import { SAND_CELLS, SAND_SPAN, type EngineContext } from "./context.ts";
import { disposer, isMesh, positionsOf, type Three } from "./kit.ts";
import {
  createSeededRandom,
  groundHeight,
  MEMORIAL_CAP,
  memorialKind,
  memorialSpots,
  smoothstep,
  type MemorialKind,
  type ResidentsView,
} from "./rules.ts";
import type { Sparkles } from "./sparkles.ts";

export interface MemorialsDebug {
  kind: MemorialKind | null;
  /** memorials drawn */
  shown: number;
  /** deaths playing */
  dying: number;
}

export interface Memorials {
  /** build the memorials into the world just built (its group, medium, colliders) and show the last state applied */
  build(): void;
  /** follow the view: a memorial for each resident that died here, except one whose death has not played on this page yet */
  apply(
    residents: ResidentsView | undefined,
    played: ReadonlySet<string>,
  ): void;
  /** play a resident's death on its creatures (out of the sim, still in the scene); `done` once they are gone and its memorial stands */
  die(resident: string, bodies: Three.Object3D[], done: () => void): void;
  /** per frame: `dt` = seconds since the last */
  step(dt: number): void;
  debug(): MemorialsDebug;
}

/* death timeline, seconds from its start */
const SHUDDER_END = 0.45;
const SINK_END = 2.0;
const FADE_FROM = 1.5;
const REVEAL_AT = 2.1;
const DEATH_END = 2.7;
const GROW_FOR = 0.7;
/** props are modelled at a creature's scale and drawn this much larger, so they read at card size */
const PROP_SCALE = 1.5;
/** one cell of the sand mesh's grid, whose height is sampled from groundHeight at the corners */
const SAND_CELL = SAND_SPAN / SAND_CELLS;
const SAND_HALF = SAND_SPAN / 2;

/* The drawn sand's height at (x, z): the grid corners blended, which follows the mesh closer than groundHeight between them (its
   short ripples fall between corners), so a low prop isn't buried. */
function sandAt(x: number, z: number): number {
  const gx = (x + SAND_HALF) / SAND_CELL;
  const gz = (z + SAND_HALF) / SAND_CELL;
  const x0 = Math.floor(gx) * SAND_CELL - SAND_HALF;
  const z0 = Math.floor(gz) * SAND_CELL - SAND_HALF;
  const tx = gx - Math.floor(gx);
  const tz = gz - Math.floor(gz);
  const near =
    groundHeight(x0, z0) * (1 - tx) + groundHeight(x0 + SAND_CELL, z0) * tx;
  const far =
    groundHeight(x0, z0 + SAND_CELL) * (1 - tx) +
    groundHeight(x0 + SAND_CELL, z0 + SAND_CELL) * tx;
  return near * (1 - tz) + far * tz;
}
/** where a prop `reach` across stands at (x, z): on the highest of the sand under it */
const standAt = (x: number, z: number, reach: number): number =>
  Math.max(
    ...[
      [0, 0],
      [reach, 0],
      [-reach, 0],
      [0, reach],
      [0, -reach],
    ].map(([dx = 0, dz = 0]) => sandAt(x + dx, z + dz)),
  ) + 0.008;

interface Fading {
  material: Three.Material & { color?: Three.Color; opacity: number };
  color: Three.Color | null;
  opacity: number;
}
/** a light on a creature (an exotic's glow) */
interface Glow {
  intensity: number;
}
interface Death {
  resident: string;
  bodies: {
    object: Three.Object3D;
    from: Three.Vector3;
    turn: Three.Quaternion;
    lying: Three.Quaternion;
    lights: { light: Glow; intensity: number }[];
  }[];
  fading: Fading[];
  to: Three.Vector3 | null;
  elapsed: number;
  revealed: boolean;
  done: () => void;
}

export function createMemorials(
  ctx: EngineContext,
  sparkles: Sparkles,
): Memorials {
  const { THREE } = ctx.kit;
  const { Vector3 } = THREE;
  const { patch } = ctx.shading;

  const { own, disposeAll } = disposer();
  let kind: MemorialKind | null = null;
  let spots: [number, number][] = [];
  let props: Three.Group[] = [];
  let tint = new THREE.Color(0xffffff);
  /* the residents that died here, oldest death first, and those whose death this page has not played */
  let ids: string[] = [];
  let unplayed = new Set<string>();
  const dying = new Map<string, Death>();
  const growing = new Map<number, number>();

  /* a scallop: a ribbed fan from its hinge, domed in the middle, lying open side down */
  function shellGeometry(): Three.BufferGeometry {
    const across = 40;
    const along = 12;
    const ribs = 11;
    const reach = 0.2;
    const positions: number[] = [];
    const colors: number[] = [];
    const light = new THREE.Color(0xf8d3bf);
    const dark = new THREE.Color(0xd0775a);
    for (let j = 0; j <= along; j++) {
      const r = j / along;
      for (let i = 0; i <= across; i++) {
        const u = i / across;
        const angle = (u - 0.5) * 2.2;
        const rib = Math.abs(Math.sin(u * Math.PI * ribs));
        const radius = reach * r * (1 + 0.035 * rib * r);
        const dome =
          0.07 *
          Math.sin(Math.PI * Math.min(1, r * 1.05)) *
          (1 - 0.35 * (angle / 1.1) ** 2);
        positions.push(
          Math.sin(angle) * radius,
          dome + 0.012 * rib * r,
          Math.cos(angle) * radius - reach * 0.45,
        );
        const tone = light.clone().lerp(dark, 0.15 + 0.55 * rib * r);
        colors.push(tone.r, tone.g, tone.b);
      }
    }
    const indices: number[] = [];
    for (let j = 0; j < along; j++) {
      for (let i = 0; i < across; i++) {
        const a = j * (across + 1) + i;
        const b = a + across + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  /* a feather: a vane either side of its shaft, widest past the middle, with a dark tip and a bare quill, curling at the edges */
  function featherGeometry(): Three.BufferGeometry {
    const along = 18;
    const length = 0.34;
    const positions: number[] = [];
    const colors: number[] = [];
    const pale = new THREE.Color(0xf3f0ea);
    const tip = new THREE.Color(0x6d6259);
    for (let j = 0; j <= along; j++) {
      const t = j / along;
      const width =
        0.058 *
        Math.sin(Math.PI * Math.min(1, t ** 0.75)) *
        (t < 0.12 ? t / 0.12 : 1);
      const bend = 0.035 * Math.sin(Math.PI * t);
      const x = (t - 0.5) * length;
      for (const side of [-1, 0, 1]) {
        positions.push(
          x,
          0.006 +
            Math.abs(side) * 0.012 * Math.sin(Math.PI * t) +
            (side ? 0 : 0.004),
          bend + side * width,
        );
        const band =
          t > 0.72 ? 0.75 : t > 0.6 && Math.sin(t * 60) > 0.4 ? 0.35 : 0;
        const tone = pale.clone().lerp(tip, band * (side ? 1 : 0.6));
        colors.push(tone.r, tone.g, tone.b);
      }
    }
    const indices: number[] = [];
    for (let j = 0; j < along; j++) {
      for (let k = 0; k < 2; k++) {
        const a = j * 3 + k;
        const b = a + 3;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  /* a part with no colouring of its own takes one flat colour (the material reads vertex colours) */
  const painted = (
    geometry: Three.BufferGeometry,
    color: Three.ColorRepresentation,
  ): Three.BufferGeometry => {
    const tone = new THREE.Color(color);
    const count = positionsOf(geometry).count;
    geometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(
        Array.from({ length: count }, () => [tone.r, tone.g, tone.b]).flat(),
        3,
      ),
    );
    return geometry;
  };

  /* one memorial prop, its bottom at y = 0 */
  function memorialProp(
    memorial: MemorialKind,
    material: Three.Material,
    random: ReturnType<typeof createSeededRandom>,
  ): Three.Group {
    const group = new THREE.Group();
    const mesh = (
      geometry: Three.BufferGeometry,
      materialFor: Three.Material = material,
    ): Three.Mesh => {
      const made = new THREE.Mesh(geometry, materialFor);
      made.castShadow = made.receiveShadow = true;
      return made;
    };
    if (memorial === "shell") {
      group.add(mesh(shared("shell", shellGeometry)));
      const ears = mesh(
        shared("ears", () =>
          painted(new THREE.BoxGeometry(0.07, 0.014, 0.03), 0xe9b49c),
        ),
      );
      ears.position.set(0, 0.007, -0.085);
      group.add(ears);
    } else if (memorial === "feather") {
      group.add(mesh(shared("feather", featherGeometry)));
      const quill = mesh(
        shared("quill", () => {
          const geometry = new THREE.CylinderGeometry(0.004, 0.006, 0.42, 6);
          geometry.rotateZ(Math.PI / 2);
          return painted(geometry, 0xd9d2c4);
        }),
      );
      quill.position.set(-0.03, 0.01, 0);
      group.add(quill);
    } else {
      /* two small bones crossed and one apart */
      const bone = (length: number): Three.Group => {
        const piece = new THREE.Group();
        const shaft = mesh(
          shared(
            `shaft${String(length)}`,
            () => new THREE.CylinderGeometry(0.012, 0.012, length, 8),
          ),
        );
        shaft.rotation.z = Math.PI / 2;
        piece.add(shaft);
        const knob = shared(
          "knob",
          () => new THREE.SphereGeometry(0.02, 10, 8),
        );
        for (const end of [-1, 1]) {
          for (const side of [-1, 1]) {
            const ball = mesh(knob);
            ball.position.set((end * length) / 2, 0, side * 0.013);
            piece.add(ball);
          }
        }
        piece.position.y = 0.02;
        return piece;
      };
      const first = bone(0.2);
      first.rotation.y = 0.55;
      const second = bone(0.18);
      second.rotation.y = -0.6;
      second.position.y = 0.034;
      const third = bone(0.11);
      third.position.set(0.13, 0.02, 0.09);
      third.rotation.y = random.between(0, 3);
      group.add(first, second, third);
    }
    return group;
  }
  const geometries = new Map<string, Three.BufferGeometry>();
  function shared(
    key: string,
    make: () => Three.BufferGeometry,
  ): Three.BufferGeometry {
    let geometry = geometries.get(key);
    if (!geometry) {
      geometry = own(make());
      geometries.set(key, geometry);
    }
    return geometry;
  }

  function build(): void {
    const group = ctx.world.group;
    if (!group) return;
    for (const death of [...dying.values()]) finish(death);
    disposeAll();
    geometries.clear();
    growing.clear();
    kind = memorialKind(ctx.world.medium);
    const keepClear = ctx.world.colliders
      .filter((collider) => collider.kind !== "nursery")
      .map(
        (collider) =>
          [
            collider.center.x,
            collider.center.z,
            Math.max(collider.radii.x, collider.radii.z) + 0.2,
          ] as const,
      );
    spots = memorialSpots(MEMORIAL_CAP, keepClear);
    tint = new THREE.Color(
      kind === "shell" ? 0xf1d6c0 : kind === "feather" ? 0xf3f0ea : 0xeee6d2,
    );
    const material = own(
      patch(
        new THREE.MeshStandardMaterial({
          vertexColors: kind !== "bones",
          color: kind === "bones" ? tint : 0xffffff,
          roughness: kind === "shell" ? 0.55 : 0.85,
          side: THREE.DoubleSide,
        }),
      ),
    );
    const random = createSeededRandom(61);
    props = spots.map(([x, z]) => {
      const prop = memorialProp(kind ?? "shell", material, random);
      prop.position.set(x, standAt(x, z, 0.16 * PROP_SCALE), z);
      /* a shell keeps its hinge at the back, its fan toward the camera */
      prop.rotation.y =
        kind === "shell"
          ? random.between(-0.8, 0.8)
          : random.between(0, Math.PI * 2);
      prop.visible = false;
      group.add(prop);
      return prop;
    });
    show();
  }

  const hidden = (id: string): boolean =>
    unplayed.has(id) || dying.get(id)?.revealed === false;
  function show(): void {
    props.forEach((prop, i) => {
      const id = ids[i];
      prop.visible = !!id && !hidden(id);
      if (!growing.has(i)) prop.scale.setScalar(PROP_SCALE);
    });
  }

  function apply(
    residents: ResidentsView | undefined,
    played: ReadonlySet<string>,
  ): void {
    ids = residents?.memorials ?? [];
    unplayed = new Set(
      (residents?.departing ?? [])
        .filter((resident) => resident.died && !played.has(resident.id))
        .map((resident) => resident.id),
    );
    show();
  }

  function die(
    resident: string,
    bodies: Three.Object3D[],
    done: () => void,
  ): void {
    const index = ids.indexOf(resident);
    const spot = index >= 0 ? spots[index] : undefined;
    const to = spot
      ? new Vector3(
          spot[0],
          standAt(spot[0], spot[1], 0.16 * PROP_SCALE) + 0.06,
          spot[1],
        )
      : null;
    const fading: Fading[] = [];
    const death: Death = {
      resident,
      bodies: [],
      fading,
      to,
      elapsed: 0,
      revealed: false,
      done,
    };
    for (const object of bodies) {
      const yaw = new THREE.Euler().setFromQuaternion(
        object.quaternion,
        "YZX",
      ).y;
      const lights: Death["bodies"][number]["lights"] = [];
      object.traverse((child) => {
        const glow = child as Partial<Glow> & { isLight?: boolean };
        if (glow.isLight && typeof glow.intensity === "number")
          lights.push({ light: glow as Glow, intensity: glow.intensity });
        if (!isMesh(child)) return;
        for (const material of Array.isArray(child.material)
          ? child.material
          : [child.material]) {
          const shaded = material as Fading["material"];
          fading.push({
            material: shaded,
            color: shaded.color ? shaded.color.clone() : null,
            opacity: shaded.opacity,
          });
          shaded.transparent = true;
          shaded.needsUpdate = true;
        }
      });
      death.bodies.push({
        object,
        from: object.position.clone(),
        turn: object.quaternion.clone(),
        lying: new THREE.Quaternion().setFromEuler(
          new THREE.Euler(Math.PI * 0.48, yaw, 0, "YZX"),
        ),
        lights,
      });
    }
    dying.set(resident, death);
    unplayed.delete(resident);
    show();
  }

  const DARK = new THREE.Color(0x2b2a2c);
  function stepDeath(death: Death, dt: number): void {
    const elapsed = (death.elapsed += dt);
    const sink = smoothstep(SHUDDER_END * 0.8, SINK_END, elapsed);
    const shudder =
      elapsed < SHUDDER_END
        ? Math.sin(elapsed * 46) * 0.06 * (1 - elapsed / SHUDDER_END)
        : 0;
    const fade = 1 - smoothstep(FADE_FROM, DEATH_END, elapsed);
    for (const body of death.bodies) {
      const at =
        death.to ??
        new Vector3(
          body.from.x,
          sandAt(body.from.x, body.from.z) + 0.06,
          body.from.z,
        );
      body.object.position.lerpVectors(body.from, at, sink);
      body.object.position.y = body.from.y + (at.y - body.from.y) * sink * sink;
      body.object.quaternion.slerpQuaternions(
        body.turn,
        body.lying,
        smoothstep(SHUDDER_END * 0.6, SINK_END * 0.8, elapsed),
      );
      body.object.rotateZ(shudder);
      body.lights.forEach((entry) => {
        entry.light.intensity = entry.intensity * fade;
      });
    }
    const darken = smoothstep(0.3, SINK_END, elapsed) * 0.7;
    for (const entry of death.fading) {
      if (entry.color && entry.material.color)
        entry.material.color.copy(entry.color).lerp(DARK, darken);
      entry.material.opacity = entry.opacity * fade;
    }
    if (!death.revealed && elapsed >= REVEAL_AT) reveal(death);
    if (elapsed >= DEATH_END) finish(death);
  }
  function reveal(death: Death): void {
    death.revealed = true;
    const index = ids.indexOf(death.resident);
    const prop = props[index];
    if (!prop || !death.to) return;
    growing.set(index, 0);
    prop.scale.setScalar(0.01);
    prop.visible = !unplayed.has(death.resident);
    sparkles.burst(
      death.to.clone().setY(death.to.y + 0.04),
      [0xffffff, tint],
      14,
      {
        rise: [0.35, 0.8],
        spread: [0.08, 0.3],
        gravity: 0.5,
        life: 1.2,
        size: 0.06,
      },
    );
  }
  /* the bodies are gone and the memorial stands (a world rebuilt mid-death ends it at once) */
  function finish(death: Death): void {
    if (!dying.delete(death.resident)) return;
    death.revealed = true;
    for (const body of death.bodies) body.object.removeFromParent();
    death.done();
    show();
  }

  function step(dt: number): void {
    for (const death of [...dying.values()]) stepDeath(death, dt);
    for (const [index, grown] of growing) {
      const next = grown + dt;
      const prop = props[index];
      const t = Math.min(1, next / GROW_FOR);
      /* a little past full size, then settles */
      prop?.scale.setScalar(
        PROP_SCALE *
          Math.max(
            0.01,
            smoothstep(0, 1, t) * (1 + 0.18 * Math.sin(Math.PI * t)),
          ),
      );
      if (t >= 1) {
        growing.delete(index);
        prop?.scale.setScalar(PROP_SCALE);
      } else growing.set(index, next);
    }
  }

  return {
    build,
    apply,
    die,
    step,
    debug: () => ({
      kind,
      shown: props.filter((prop) => prop.visible).length,
      dying: dying.size,
    }),
  };
}
