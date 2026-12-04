/* Sparkle bursts: a handful of glowing points thrown from a spot that fall (or float) and fade. A hatch's burst, the glint of a
   growth pulse, a new trinket. Each burst is removed once it has faded; nothing here is part of the world's layout. */
import type { EngineContext } from "./context.ts";
import type { Three, ThreeKit } from "./kit.ts";

/** A soft round white dot (32 px), for points, halos and glows. */
export function softDotTexture(kit: ThreeKit): Three.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.35, "rgba(255,255,255,0.75)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 32, 32);
  }
  return new kit.THREE.CanvasTexture(canvas);
}

export interface BurstOptions {
  /** upward speed range, units per second */
  rise?: [number, number];
  /** outward speed range */
  spread?: [number, number];
  /** pull down (negative floats up) */
  gravity?: number;
  /** seconds until gone */
  life?: number;
  /** point size in scene units */
  size?: number;
}

export interface Sparkles {
  /** throw `count` points from `at`, coloured in turn from `colors` */
  burst(
    at: Three.Vector3,
    colors: Three.ColorRepresentation[],
    count: number,
    options?: BurstOptions,
  ): void;
  /** advance by `dt` seconds */
  step(dt: number): void;
  /** bursts still on screen */
  readonly active: number;
}

interface Burst {
  points: Three.Points;
  velocities: Float32Array;
  age: number;
  life: number;
  gravity: number;
}

export function createSparkles(ctx: EngineContext): Sparkles {
  const { THREE } = ctx.kit;
  const bursts: Burst[] = [];
  let dot: Three.CanvasTexture | null = null;
  const dotTexture = (): Three.CanvasTexture =>
    (dot ??= softDotTexture(ctx.kit));
  function burst(
    at: Three.Vector3,
    colors: Three.ColorRepresentation[],
    count: number,
    options: BurstOptions = {},
  ): void {
    const rise = options.rise ?? [1.2, 2.2];
    const spread = options.spread ?? [0.4, 1.0];
    const positions = new Float32Array(count * 3);
    const tints = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.8;
      const out = spread[0] + Math.random() * (spread[1] - spread[0]);
      positions.set([at.x, at.y, at.z], i * 3);
      velocities.set(
        [
          Math.cos(angle) * out,
          rise[0] + Math.random() * (rise[1] - rise[0]),
          Math.sin(angle) * out,
        ],
        i * 3,
      );
      color.set(colors[i % colors.length] ?? 0xffffff);
      tints.set([color.r, color.g, color.b], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(tints, 3));
    const material = new THREE.PointsMaterial({
      size: options.size ?? 0.09,
      map: dotTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    ctx.scene.add(points);
    bursts.push({
      points,
      velocities,
      age: 0,
      life: options.life ?? 0.9,
      gravity: options.gravity ?? 3.5,
    });
  }
  function step(dt: number): void {
    for (let b = bursts.length - 1; b >= 0; b--) {
      const item = bursts[b];
      if (!item) continue;
      item.age += dt;
      const geometry = item.points.geometry;
      const material = item.points.material as Three.PointsMaterial;
      if (item.age >= item.life) {
        ctx.scene.remove(item.points);
        geometry.dispose();
        material.dispose();
        bursts.splice(b, 1);
        continue;
      }
      const position = geometry.attributes["position"];
      if (!position) continue;
      const velocities = item.velocities;
      for (let i = 0; i < position.count; i++) {
        const vy = (velocities[i * 3 + 1] ?? 0) - item.gravity * dt;
        velocities[i * 3 + 1] = vy;
        position.setXYZ(
          i,
          position.getX(i) + (velocities[i * 3] ?? 0) * dt,
          position.getY(i) + vy * dt,
          position.getZ(i) + (velocities[i * 3 + 2] ?? 0) * dt,
        );
      }
      position.needsUpdate = true;
      material.opacity = 1 - item.age / item.life;
    }
  }
  return {
    burst,
    step,
    get active() {
      return bursts.length;
    },
  };
}
