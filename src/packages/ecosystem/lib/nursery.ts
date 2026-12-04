/* The nursery (SPEC.md "Daily egg"): today's egg in a nest on the ground at the front left, what is left of yesterday's beside
   it, and the trinkets left by hatches that found the biome full. All procedural, rebuilt with each world and tinted from the
   biome's water or sky colour. Rarity is the finish: common plain matte, rare speckled with a sheen, exotic gold with a halo and
   shimmer. A waiting egg wobbles; a hatch seen on this page (waiting -> hatched) plays once the scene is on screen: it wobbles
   harder, cracks, bursts and leaves an open shell. Reduced motion shows each state still. Its random draws come from its own
   seeded generators, never the world's (the world's layout depends on the order of those). */
import type { EngineContext } from "./context.ts";
import { LOOKS } from "./frames.ts";
import { disposer, positionsOf, type Three } from "./kit.ts";
import {
  createSeededRandom,
  groundHeight,
  NURSERY_SPOT,
  smoothstep,
  TRINKET_CAP,
  trinketSpots,
  YESTERDAY_SPOT,
  type EggView,
  type SceneView,
} from "./rules.ts";
import { softDotTexture, type Sparkles } from "./sparkles.ts";

/** Where a hatchling comes out of today's egg, and from when (frame clock seconds; Infinity while the hatch waits to be seen). */
export interface Hatchling {
  at: Three.Vector3;
  opensAt(): number;
}

export interface NurseryDebug {
  /** shown: the egg (or its open shell) is in the scene */
  egg: {
    outcome: EggView["outcome"];
    rarity: EggView["rarity"];
    shown: boolean;
  } | null;
  eggYesterday: "hatched" | "lost" | null;
  /** trinkets drawn */
  trinkets: number;
  /** a hatch waiting to be seen, or playing */
  hatch: "waiting to be seen" | "playing" | null;
}

export interface Nursery {
  /** build the props into the world just built (its group, palette, colliders) and show the last state applied */
  build(): void;
  /** follow the view's eggs and trinkets; today's egg going from waiting to hatched queues the hatch */
  apply(view: SceneView | null): void;
  /** per frame: `seconds` = the frame clock, `onScreen` = the viewer can see the scene */
  step(seconds: number, reduce: boolean, onScreen: boolean): void;
  /** today's egg has hatched: where its hatchling comes out; else null */
  hatchling(): Hatchling | null;
  debug(): NurseryDebug;
}

const EGG_HEIGHT = 0.5;
const EGG_WIDTH = 0.185;
/** the egg's bottom sits this far up, in the nest */
const EGG_LIFT = 0.03;
/** where the shell splits, from the egg's bottom */
const CRACK_Y = EGG_HEIGHT * 0.58;
/** half the height of the crack's teeth */
const TOOTH = 0.03;
/** round the egg; even, so the teeth close up at the seam */
const SEGMENTS = 22;
/* hatch timeline, seconds from its start */
const CRACK_AT = 0.7;
const OPEN_AT = 1.05;
const HATCH_END = 1.85;
/** on screen this long before a hatch plays */
const SEEN_FOR = 0.6;

export function createNursery(
  ctx: EngineContext,
  sparkles: Sparkles,
  options: { reduce(): boolean },
): Nursery {
  const { THREE } = ctx.kit;
  const { Vector3 } = THREE;
  const { patch } = ctx.shading;

  /* the egg's outline: wider at the bottom, y from 0 (bottom) to EGG_HEIGHT */
  const profile = (theta: number): Three.Vector2 =>
    new THREE.Vector2(
      EGG_WIDTH * Math.sin(theta) * (1 + 0.12 * Math.cos(theta)),
      (EGG_HEIGHT * (1 - Math.cos(theta))) / 2,
    );
  const thetaAt = (y: number): number =>
    Math.acos(Math.min(1, Math.max(-1, 1 - (2 * y) / EGG_HEIGHT)));
  const tooth = (i: number): number => (i % 2 ? TOOTH : -TOOTH);
  /* a lathe of the outline from `from` to `to`; `rim` = which end is the crack, cut in teeth that match the other half's */
  function shellPart(
    from: number,
    to: number,
    rim: "top" | "bottom" | null,
  ): Three.BufferGeometry {
    const steps = 18;
    const points = Array.from({ length: steps + 1 }, (_, k) =>
      profile(from + ((to - from) * k) / steps),
    );
    if (rim === "top") points.push(profile(thetaAt(CRACK_Y)));
    if (rim === "bottom") points.unshift(profile(thetaAt(CRACK_Y)));
    const geometry = new THREE.LatheGeometry(points, SEGMENTS);
    if (rim) {
      const position = positionsOf(geometry);
      const ring = rim === "top" ? points.length - 1 : 0;
      for (let i = 0; i <= SEGMENTS; i++) {
        const phi = (i / SEGMENTS) * Math.PI * 2;
        const y = CRACK_Y + tooth(i);
        const radius = profile(thetaAt(y)).x;
        position.setXYZ(
          i * points.length + ring,
          radius * Math.sin(phi),
          y,
          radius * Math.cos(phi),
        );
      }
      geometry.computeVertexNormals();
    }
    return geometry;
  }

  const canvasTexture = (
    width: number,
    height: number,
    draw: (context: CanvasRenderingContext2D) => void,
  ): Three.CanvasTexture => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (context) draw(context);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    return texture;
  };
  /* rare: bold blotches and fine dots (u runs round the egg, v up it), big enough to read at card size */
  const speckleTexture = (spot: Three.Color): Three.CanvasTexture =>
    canvasTexture(256, 128, (context) => {
      const random = createSeededRandom(71);
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, 256, 128);
      context.fillStyle = `#${spot.getHexString()}`;
      const blot = (x: number, y: number, rx: number, ry: number): void => {
        for (const shift of [-256, 0, 256]) {
          context.beginPath();
          context.ellipse(
            x + shift,
            y,
            rx,
            ry,
            random.between(0, 3),
            0,
            Math.PI * 2,
          );
          context.fill();
        }
      };
      for (let i = 0; i < 34; i++)
        blot(
          random.between(0, 256),
          random.between(14, 116),
          random.between(3.5, 9),
          random.between(3, 7),
        );
      for (let i = 0; i < 70; i++)
        blot(
          random.between(0, 256),
          random.between(8, 122),
          random.between(1, 2),
          random.between(1, 2),
        );
    });
  /* lost: a dark crack across the side that faces the camera (u = 0 faces +z) */
  const crackTexture = (): Three.CanvasTexture =>
    canvasTexture(128, 64, (context) => {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, 128, 64);
      context.strokeStyle = "#3a2e24";
      context.lineWidth = 2.5;
      context.lineJoin = "bevel";
      for (const shift of [0, 128]) {
        context.beginPath();
        context.moveTo(shift - 30, 30);
        for (const [x, y] of [
          [-22, 24],
          [-15, 33],
          [-8, 25],
          [0, 34],
          [7, 26],
          [14, 35],
          [22, 28],
          [30, 31],
        ] as const)
          context.lineTo(shift + x, y);
        context.moveTo(shift + 7, 26);
        context.lineTo(shift + 11, 17);
        context.lineTo(shift + 9, 11);
        context.stroke();
      }
    });

  let built = false;
  const { own, disposeAll } = disposer();
  /* today's egg: `today` stands on the ground at the nursery spot; `pivot` rocks the egg about its bottom */
  let today: Three.Group | null = null;
  let pivot: Three.Group | null = null;
  let intact: Three.Mesh | null = null;
  let cup: Three.Mesh | null = null;
  let cap: Three.Mesh | null = null;
  let exoticExtras: Three.Object3D[] = [];
  let shimmer: Three.Points | null = null;
  let finishes: Record<EggView["rarity"] | "lost", Three.Material> | null =
    null;
  let capRest = { position: new Vector3(), quaternion: new THREE.Quaternion() };
  let shellColor = new THREE.Color();
  let yesterdayShell: Three.Group | null = null;
  let yesterdayLost: Three.Group | null = null;
  let trinketMesh: Three.InstancedMesh | null = null;
  const spots = trinketSpots(TRINKET_CAP);

  /* the first apply sets what is already there; later ones can show a change (a new trinket, a hatch) */
  let applied = false;
  let egg: EggView | null = null;
  let yesterday: "hatched" | "lost" | null = null;
  let trinkets = 0;
  let shown: "none" | "egg" | "open" | "lost" = "none";
  /* a hatch seen on this page: start = frame clock seconds once it plays, null while it waits for the viewer */
  let hatch: { start: number | null; burst: boolean } | null = null;
  let onScreenSince = 0;

  /* the lowest point of `geometry` turned by `rotation`, so a piece can be set down on the ground */
  const lowest = (
    geometry: Three.BufferGeometry,
    rotation: Three.Quaternion,
  ): number => {
    const position = positionsOf(geometry);
    const point = new Vector3();
    let low = Infinity;
    for (let i = 0; i < position.count; i++)
      low = Math.min(
        low,
        point.fromBufferAttribute(position, i).applyQuaternion(rotation).y,
      );
    return low;
  };

  function build(): void {
    const group = ctx.world.group;
    if (!group) return;
    disposeAll();
    const world = ctx.world;
    const water = world.medium === "water";
    const look = LOOKS[world.sceneKey ?? "reef"] ?? LOOKS["reef"];
    const shallow = new THREE.Color(
      world.frameOverride.water?.[0] ?? look?.shallow ?? 0x3fd0e4,
    );
    const deep = new THREE.Color(
      world.frameOverride.water?.[1] ?? look?.deep ?? 0x0a5a86,
    );
    /* the egg takes the hue of the biome's water or sky, light enough to stand out on a dark floor and deep enough on a pale one */
    const srgb = THREE.SRGBColorSpace;
    const groundLight = new THREE.Color(world.frame.ground).getHSL(
      { h: 0, s: 0, l: 0 },
      srgb,
    ).l;
    const hue = shallow.getHSL({ h: 0, s: 0, l: 0 }, srgb).h;
    const common = new THREE.Color().setHSL(
      hue,
      0.55,
      groundLight > 0.4 ? 0.55 : 0.78,
      srgb,
    );
    shellColor = common.clone();
    const dot = own(softDotTexture(ctx.kit));

    finishes = {
      common: own(
        patch(
          new THREE.MeshStandardMaterial({
            color: common,
            roughness: 0.92,
            side: THREE.DoubleSide,
          }),
        ),
      ),
      rare: own(
        patch(
          new THREE.MeshPhysicalMaterial({
            color: new THREE.Color().setHSL(
              hue,
              0.45,
              groundLight > 0.4 ? 0.7 : 0.84,
              srgb,
            ),
            map: own(
              speckleTexture(deep.clone().lerp(new THREE.Color(0x24160c), 0.6)),
            ),
            roughness: 0.32,
            clearcoat: 1,
            clearcoatRoughness: 0.12,
            sheen: 0.6,
            sheenColor: new THREE.Color(0xffffff),
            sheenRoughness: 0.3,
            side: THREE.DoubleSide,
          }),
        ),
      ),
      exotic: own(
        patch(
          new THREE.MeshStandardMaterial({
            color: 0xf2b630,
            metalness: 0.9,
            roughness: 0.26,
            emissive: 0xff9a1c,
            emissiveIntensity: 0.55,
            side: THREE.DoubleSide,
          }),
        ),
      ),
      lost: own(
        patch(
          new THREE.MeshStandardMaterial({
            color: common.clone().lerp(new THREE.Color(0x7d776c), 0.55),
            map: own(crackTexture()),
            roughness: 1,
            side: THREE.DoubleSide,
          }),
        ),
      ),
    };
    const intactGeometry = own(shellPart(0, Math.PI, null));
    const cupGeometry = own(shellPart(0, thetaAt(CRACK_Y - TOOTH), "top"));
    const capGeometry = own(
      shellPart(thetaAt(CRACK_Y + TOOTH), Math.PI, "bottom"),
    );
    capGeometry.translate(0, -CRACK_Y, 0);
    const shellMesh = (
      geometry: Three.BufferGeometry,
      material: Three.Material,
    ): Three.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    };

    /* today */
    const [x, z] = NURSERY_SPOT;
    const base = groundHeight(x, z);
    today = new THREE.Group();
    today.position.set(x, base, z);
    today.add(nest(water));
    pivot = new THREE.Group();
    pivot.position.y = EGG_LIFT;
    intact = shellMesh(intactGeometry, finishes.common);
    cup = shellMesh(cupGeometry, finishes.common);
    cap = shellMesh(capGeometry, finishes.common);
    pivot.add(intact, cup, cap);
    today.add(pivot);
    /* the cap's rest: tipped over beside the nest, set down on the ground there */
    {
      const quaternion = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0.45, 0.3, -2.25),
      );
      const restX = 0.31;
      const restZ = 0.16;
      const y =
        groundHeight(x + restX, z + restZ) -
        base -
        EGG_LIFT -
        lowest(capGeometry, quaternion) -
        0.01;
      capRest = { position: new Vector3(restX, y, restZ), quaternion };
    }
    /* exotic: a soft halo round the egg, a glow on the ground, gold motes rising */
    const halo = new THREE.Sprite(
      own(
        new THREE.SpriteMaterial({
          map: dot,
          color: 0xffcf5a,
          transparent: true,
          opacity: 0.6,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    halo.scale.setScalar(0.78);
    halo.position.y = EGG_LIFT + EGG_HEIGHT * 0.5;
    const glow = new THREE.Mesh(
      own(new THREE.CircleGeometry(0.5, 24)),
      own(
        new THREE.MeshBasicMaterial({
          map: dot,
          color: 0xffb840,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.02;
    shimmer = shimmerPoints(dot);
    exoticExtras = [halo, glow, shimmer];
    today.add(halo, glow, shimmer);
    group.add(today);
    /* creatures keep out of the nest while it holds an egg (keepClear skips a hidden one) */
    world.colliders.push({
      kind: "nursery",
      center: new Vector3(x, base + 0.22, z),
      radii: new Vector3(0.3, 0.26, 0.3),
      object: today,
    });

    /* yesterday: an empty shell on its side with its cap upturned beside it, or the egg knocked over, cracked and dull */
    const [yx, yz] = YESTERDAY_SPOT;
    const yesterdayBase = groundHeight(yx, yz);
    const plain = own(
      patch(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(0xf3efe6).lerp(shallow, 0.2),
          roughness: 0.85,
          side: THREE.DoubleSide,
        }),
      ),
    );
    const setDown = (
      mesh: Three.Mesh,
      euler: Three.Euler,
      dx: number,
      dz: number,
    ): Three.Mesh => {
      mesh.quaternion.setFromEuler(euler);
      mesh.position.set(
        dx,
        groundHeight(yx + dx, yz + dz) -
          yesterdayBase -
          lowest(mesh.geometry, mesh.quaternion) -
          0.015,
        dz,
      );
      return mesh;
    };
    yesterdayShell = new THREE.Group();
    yesterdayShell.position.set(yx, yesterdayBase, yz);
    yesterdayShell.add(
      setDown(
        shellMesh(cupGeometry, plain),
        new THREE.Euler(0, 0.9, 1.35),
        0,
        0,
      ),
      setDown(
        shellMesh(capGeometry, plain),
        new THREE.Euler(Math.PI, 0.4, 0.15),
        0.26,
        0.12,
      ),
    );
    yesterdayLost = new THREE.Group();
    yesterdayLost.position.set(yx, yesterdayBase, yz);
    yesterdayLost.add(
      setDown(
        shellMesh(intactGeometry, finishes.lost),
        new THREE.Euler(0, 0.35, 1.5),
        0,
        0,
      ),
    );
    {
      const flake = own(new THREE.CircleGeometry(0.035, 3));
      flake.rotateX(-Math.PI / 2);
      [
        [0.24, 0.1, 0.4],
        [0.2, -0.14, 1.9],
        [-0.05, 0.22, 3.1],
      ].forEach(([dx = 0, dz = 0, turn = 0]) => {
        const piece = new THREE.Mesh(flake, finishes?.lost ?? plain);
        piece.position.set(
          dx,
          groundHeight(yx + dx, yz + dz) - yesterdayBase + 0.012,
          dz,
        );
        piece.rotation.y = turn;
        yesterdayLost?.add(piece);
      });
    }
    group.add(yesterdayShell, yesterdayLost);

    /* trinkets: pearls round the nest, the first `trinkets` of the fixed spots */
    const pearl = new THREE.Color(0xfbf8f2).lerp(shallow, 0.25);
    trinketMesh = new THREE.InstancedMesh(
      own(new THREE.SphereGeometry(0.06, 14, 10)),
      own(
        patch(
          new THREE.MeshPhysicalMaterial({
            color: pearl,
            roughness: 0.16,
            clearcoat: 1,
            clearcoatRoughness: 0.08,
            iridescence: 0.9,
            iridescenceIOR: 1.6,
            emissive: pearl,
            emissiveIntensity: 0.12,
          }),
        ),
      ),
      TRINKET_CAP,
    );
    const dummy = new THREE.Object3D();
    spots.forEach(([px, pz], i) => {
      dummy.position.set(px, groundHeight(px, pz) + 0.045, pz);
      dummy.updateMatrix();
      trinketMesh?.setMatrixAt(i, dummy.matrix);
    });
    trinketMesh.receiveShadow = true;
    trinketMesh.frustumCulled = false;
    group.add(trinketMesh);

    built = true;
    hatch = null;
    showToday();
    showYesterday();
    showTrinkets(trinkets);
  }

  /* a ring the egg sits in: pebbles under water, a twig nest on land and in the air */
  function nest(water: boolean): Three.Object3D {
    const random = createSeededRandom(53);
    if (water) {
      const frame = ctx.world.frame;
      const color = new THREE.Color(frame.rock[0]).lerp(
        new THREE.Color(frame.ground),
        0.3,
      );
      const count = 11;
      const pebbles = new THREE.InstancedMesh(
        own(new THREE.IcosahedronGeometry(1, 1)),
        own(patch(new THREE.MeshStandardMaterial({ color, roughness: 0.9 }))),
        count,
      );
      const dummy = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + random.between(-0.15, 0.15);
        const radius = random.between(0.045, 0.07);
        dummy.position.set(
          Math.cos(angle) * 0.23,
          radius * 0.4,
          Math.sin(angle) * 0.23,
        );
        dummy.scale.set(
          radius,
          radius * 0.6,
          radius * random.between(0.8, 1.2),
        );
        dummy.rotation.set(0, random.between(0, 6), 0);
        dummy.updateMatrix();
        pebbles.setMatrixAt(i, dummy.matrix);
      }
      pebbles.castShadow = pebbles.receiveShadow = true;
      return pebbles;
    }
    const geometry = own(new THREE.TorusGeometry(0.21, 0.07, 7, 28));
    geometry.rotateX(-Math.PI / 2);
    geometry.scale(1, 0.55, 1);
    const position = positionsOf(geometry);
    const colors: number[] = [];
    const light = new THREE.Color(0x9a7448);
    const dark = new THREE.Color(0x5a3e24);
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(
        i,
        position.getX(i) + random.between(-0.012, 0.012),
        position.getY(i) + random.between(-0.01, 0.01) + 0.035,
        position.getZ(i) + random.between(-0.012, 0.012),
      );
      const tone = light.clone().lerp(dark, random.next());
      colors.push(tone.r, tone.g, tone.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const twigs = new THREE.Mesh(
      geometry,
      own(
        patch(
          new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
        ),
      ),
    );
    twigs.castShadow = twigs.receiveShadow = true;
    return twigs;
  }

  const SHIMMER_COUNT = 14;
  const shimmerSeeds = Array.from({ length: SHIMMER_COUNT }, (_, i) => {
    const random = createSeededRandom(90 + i);
    return {
      angle: random.between(0, 6.283),
      height: random.between(0, 0.75),
      speed: random.between(0.7, 1.3),
      phase: random.between(0, 6.283),
    };
  });
  function shimmerPoints(dot: Three.Texture): Three.Points {
    const geometry = own(new THREE.BufferGeometry());
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(SHIMMER_COUNT * 3), 3),
    );
    geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(SHIMMER_COUNT * 3), 3),
    );
    const points = new THREE.Points(
      geometry,
      own(
        new THREE.PointsMaterial({
          size: 0.06,
          map: dot,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    points.frustumCulled = false;
    return points;
  }
  const GOLD = new THREE.Color(0xffd36a);
  function moveShimmer(seconds: number): void {
    if (!shimmer) return;
    const position = shimmer.geometry.attributes["position"];
    const color = shimmer.geometry.attributes["color"];
    if (!position || !color) return;
    shimmerSeeds.forEach((seed, i) => {
      const angle = seed.angle + seconds * 0.45 * seed.speed;
      const radius = 0.2 + 0.07 * Math.sin(angle * 2 + seed.phase);
      const y =
        EGG_LIFT + 0.05 + ((seed.height + seconds * 0.16 * seed.speed) % 0.75);
      position.setXYZ(i, Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      const bright =
        0.25 +
        0.75 *
          Math.max(0, Math.sin(seconds * 3.2 * seed.speed + seed.phase)) *
          (1 - smoothstep(0.55, 0.8, y));
      color.setXYZ(i, GOLD.r * bright, GOLD.g * bright, GOLD.b * bright);
    });
    position.needsUpdate = true;
    color.needsUpdate = true;
  }

  const setCapClosed = (): void => {
    cap?.position.set(0, CRACK_Y, 0);
    cap?.quaternion.identity();
  };
  /* today's egg as it stands (no animation) */
  function showToday(): void {
    if (!today || !pivot || !intact || !cup || !cap || !finishes) return;
    const outcome = egg?.outcome ?? null;
    today.visible = !!outcome;
    shown =
      outcome === "waiting"
        ? "egg"
        : outcome === "hatched"
          ? "open"
          : outcome === "lost"
            ? "lost"
            : "none";
    if (!egg) return;
    const finish = outcome === "lost" ? finishes.lost : finishes[egg.rarity];
    intact.material = cup.material = cap.material = finish;
    pivot.position.set(0, EGG_LIFT, 0);
    pivot.rotation.set(0, 0, 0);
    intact.visible = outcome !== "hatched";
    cup.visible = cap.visible = outcome === "hatched";
    cap.position.copy(capRest.position);
    cap.quaternion.copy(capRest.quaternion);
    if (outcome === "lost") {
      /* knocked over, lying across the nest */
      pivot.rotation.set(0, 0.35, 1.45);
      pivot.position.set(0.2, EGG_WIDTH * 0.9, -0.07);
    }
    exoticExtras.forEach((extra) => {
      extra.visible = egg?.rarity === "exotic" && outcome === "waiting";
    });
    moveShimmer(3);
  }
  function showYesterday(): void {
    if (yesterdayShell) yesterdayShell.visible = yesterday === "hatched";
    if (yesterdayLost) yesterdayLost.visible = yesterday === "lost";
  }
  function showTrinkets(previous: number): void {
    if (!trinketMesh) return;
    const count = Math.min(TRINKET_CAP, trinkets);
    trinketMesh.count = count;
    trinketMesh.instanceMatrix.needsUpdate = true;
    if (options.reduce()) return;
    for (let i = Math.min(TRINKET_CAP, previous); i < count; i++) {
      const spot = spots[i];
      if (spot)
        sparkles.burst(
          new Vector3(spot[0], groundHeight(spot[0], spot[1]) + 0.08, spot[1]),
          [0xffffff, shellColor],
          10,
          {
            rise: [0.6, 1.2],
            spread: [0.1, 0.35],
            gravity: 1.2,
            life: 0.8,
            size: 0.06,
          },
        );
    }
  }

  function apply(view: SceneView | null): void {
    const before = egg;
    const next = view?.egg ?? null;
    egg = next ? { rarity: next.rarity, outcome: next.outcome } : null;
    yesterday = view?.eggYesterday ?? null;
    const previousTrinkets = applied
      ? trinkets
      : Math.max(0, Math.floor(view?.trinkets ?? 0));
    trinkets = Math.max(0, Math.floor(view?.trinkets ?? 0));
    applied = true;
    if (!built) return;
    if (
      before?.outcome === "waiting" &&
      egg?.outcome === "hatched" &&
      shown === "egg" &&
      !options.reduce()
    ) {
      /* keep showing the whole egg until the viewer sees it hatch */
      hatch = { start: null, burst: false };
      onScreenSince = 0;
    } else if (!(hatch && egg?.outcome === "hatched")) {
      hatch = null;
      showToday();
    }
    showYesterday();
    showTrinkets(previousTrinkets);
  }

  function playHatch(elapsed: number): void {
    if (!today || !pivot || !intact || !cup || !cap || !egg || !hatch) return;
    if (elapsed < OPEN_AT) {
      const cracked = elapsed >= CRACK_AT;
      intact.visible = !cracked;
      cup.visible = cap.visible = cracked;
      setCapClosed();
      const strength = cracked ? 0.32 : 0.06 + 0.22 * (elapsed / CRACK_AT);
      const rate = cracked ? 30 : 20;
      pivot.rotation.set(
        Math.sin(elapsed * rate * 0.7 + 1) * strength * 0.35,
        0,
        Math.sin(elapsed * rate) * strength,
      );
      pivot.position.y =
        EGG_LIFT + Math.abs(Math.sin(elapsed * 13)) * (cracked ? 0.045 : 0.015);
      return;
    }
    if (!hatch.burst) {
      hatch.burst = true;
      const top = today.position
        .clone()
        .add(new Vector3(0, EGG_LIFT + CRACK_Y + 0.05, 0));
      const glints =
        egg.rarity === "exotic"
          ? [0xffd36a, 0xfff2c0]
          : egg.rarity === "rare"
            ? [0xffffff, 0xcfe8ff]
            : [0xffffff];
      sparkles.burst(top, [shellColor, ...glints, shellColor], 30, {
        rise: [1.0, 2.0],
        spread: [0.35, 0.9],
        gravity: 3.2,
        life: 1.0,
        size: 0.085,
      });
      exoticExtras.forEach((extra) => {
        extra.visible = false;
      });
    }
    const progress = Math.min(1, (elapsed - OPEN_AT) / (HATCH_END - OPEN_AT));
    intact.visible = false;
    cup.visible = cap.visible = true;
    const settle = 1 - smoothstep(0, 0.35, progress);
    pivot.rotation.set(pivot.rotation.x * settle, 0, pivot.rotation.z * settle);
    pivot.position.y = EGG_LIFT;
    /* the cap flies up and off in an arc, tumbling, and lands at its rest */
    const eased = smoothstep(0, 1, progress);
    cap.position.set(0, CRACK_Y, 0).lerp(capRest.position, eased);
    cap.position.y += Math.sin(Math.PI * progress) * 0.38;
    cap.quaternion.identity().slerp(capRest.quaternion, eased);
    cap.rotateX(Math.sin(Math.PI * progress) * 1.6);
    if (elapsed >= HATCH_END) {
      hatch = null;
      showToday();
    }
  }

  function step(seconds: number, reduce: boolean, onScreen: boolean): void {
    if (!built || !pivot) return;
    if (hatch && reduce) {
      hatch = null;
      showToday();
    }
    if (hatch && hatch.start == null) {
      if (!onScreen) onScreenSince = 0;
      else {
        if (!onScreenSince) onScreenSince = seconds;
        if (seconds - onScreenSince >= SEEN_FOR) hatch.start = seconds;
      }
    }
    if (hatch?.start != null) playHatch(seconds - hatch.start);
    else if (shown === "egg") {
      /* a gentle rock while it waits for the ring */
      const sway = reduce ? 0 : 1;
      pivot.rotation.set(
        sway * 0.035 * Math.sin(seconds * 1.7 + 1),
        0,
        sway *
          0.07 *
          Math.sin(seconds * 1.25) *
          (0.6 + 0.4 * Math.sin(seconds * 0.31)),
      );
    }
    if (egg?.rarity === "exotic" && shown === "egg" && !reduce)
      moveShimmer(seconds);
  }

  return {
    build,
    apply,
    step,
    hatchling() {
      if (!built || !today || egg?.outcome !== "hatched") return null;
      const at = today.position
        .clone()
        .add(new Vector3(0, EGG_LIFT + EGG_HEIGHT * 0.3, 0));
      return {
        at,
        opensAt: () =>
          hatch ? (hatch.start == null ? Infinity : hatch.start + OPEN_AT) : 0,
      };
    },
    debug: () => ({
      egg: egg
        ? {
            outcome: egg.outcome,
            rarity: egg.rarity,
            shown: built && !!today?.visible,
          }
        : null,
      eggYesterday: yesterday,
      trinkets: built && trinketMesh ? trinketMesh.count : 0,
      hatch: hatch
        ? hatch.start == null
          ? "waiting to be seen"
          : "playing"
        : null,
    }),
  };
}
