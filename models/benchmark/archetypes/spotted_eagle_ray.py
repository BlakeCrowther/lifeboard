"""Archetype: spotted_eagle_ray: a flat, diamond-shaped ray that flies through the water: a thick central disc with
wide, pointed wings that flap in a travelling wave, a raised head with a flat duck-bill snout sticking out ahead of the
wings, a white-spotted dark back over a white belly, and a very long, thin whip tail with a tiny dorsal fin at its base.
Based on: streamlined_swimmer (structure, mouth/eye/skin/animate helpers); the body plan is new (flat disc, wing chains).
Examples: spotted eagle ray, manta-ish, stingray-ish. Everything is parametric from the spec; nothing species-specific is
hardcoded outside the proportion tables below.

Spec fields used (all optional except size/palette/motion):
  size.length_m (snout tip -> whip tail tip)
  pattern.density (spot cells across one length, default 13), pattern.spot_size (0..1 of a cell radius, default 0.23)
  palette.main [back, spots, belly], palette.accent (bill tip), palette.lip
  motion.idle {frames, cycles, amp_deg, chain_lag_frames}, motion.feed {frames, reach_ratio}, motion.sulk {...}
Contract: head +X, up +Z, meters, origin at body center (see models/creature/CONTRACT.md)."""

import math
import os
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(__file__), "..", "..", "shared", "blender")
)
import lib
from mathutils import Vector

NOSE, TAIL_TIP = 0.5, -0.5  # x extent in units of L
SEG = 20  # body ring segments

# body cage: (x, half-width, half-height, centre z), all in units of L. Flat duck-bill snout (x > 0.38), raised head
# dome (0.26-0.35), thick disc (0.22 .. -0.1) that tapers into the tail root.
BODY = [
    (0.490, 0.020, 0.008, 0.000),
    (0.470, 0.040, 0.012, 0.000),
    (0.440, 0.052, 0.015, 0.002),
    (0.410, 0.056, 0.017, 0.004),
    (0.380, 0.052, 0.020, 0.008),
    (0.350, 0.056, 0.030, 0.016),
    (0.320, 0.066, 0.043, 0.026),
    (0.290, 0.076, 0.050, 0.030),
    (0.260, 0.086, 0.052, 0.030),
    (0.220, 0.098, 0.050, 0.028),
    (0.150, 0.105, 0.048, 0.026),
    (0.080, 0.105, 0.046, 0.025),
    (0.010, 0.095, 0.040, 0.021),
    (-0.050, 0.075, 0.032, 0.016),
    (-0.100, 0.048, 0.024, 0.011),
    (-0.140, 0.026, 0.017, 0.007),
]
BODY_CAP_FRONT = (0.503, 0.0, 0.0)
BODY_CAP_BACK = (-0.172, 0.0, 0.004)

# wing outline (x, lateral span) in L, for one wing; root chain first (sunk in the body), then trailing edge out to the
# pointed tip, then the leading edge back to the front of the root
WING_ROOT = [(0.26, 0.0), (0.15, 0.0), (0.02, 0.0), (-0.10, 0.0)]
WING_EDGE = [
    (-0.105, 0.045),
    (-0.115, 0.105),
    (-0.100, 0.175),
    (-0.072, 0.250),
    (-0.030, 0.325),  # tip
    (0.030, 0.290),
    (0.100, 0.215),
    (0.170, 0.125),
    (0.230, 0.050),
]
WING_PIVOT_X = 0.08  # flap pivot line along the body (x, units of L)
WING_JOINTS = (0.02, 0.13, 0.23, 0.325)  # bone joints along the span (units of L)
WING_TH = 0.040  # wing root thickness (x L)
RIM = 0.006

TAIL_X0 = -0.13  # tube starts inside the body
TAIL_R = [
    0.0165,
    0.0135,
    0.0105,
    0.0078,
    0.0055,
    0.0040,
    0.0030,
]  # radius (x L) along the tube


def _dims(spec):
    return spec["size"]["length_m"]


def _tail_path(L):
    n = 26
    pts, rad = [], []
    for i in range(n):
        s = i / (n - 1)
        x = TAIL_X0 + (TAIL_TIP + 0.004 - TAIL_X0) * s
        z = 0.007 - 0.018 * s * s  # a slight droop towards the tip
        pts.append((x * L, 0.0, z * L))
        t = s * (len(TAIL_R) - 1)
        a = min(int(t), len(TAIL_R) - 2)
        rad.append(L * (TAIL_R[a] + (TAIL_R[a + 1] - TAIL_R[a]) * (t - a)))
    return pts, rad


def _body_rings(L):
    rings = []
    for x, hw, hh, zc in BODY:
        rings.append(
            [
                (
                    x * L,
                    math.cos(2 * math.pi * k / SEG) * hw * L,
                    (zc + math.sin(2 * math.pi * k / SEG) * hh) * L,
                )
                for k in range(SEG)
            ]
        )
    return rings


def _body(L, sub):
    b = lib.loft(
        "body",
        _body_rings(L),
        cap_front=tuple(c * L for c in BODY_CAP_FRONT),
        cap_back=tuple(c * L for c in BODY_CAP_BACK),
    )
    if sub:
        lib.subsurf(b, sub)
    return b


def _wing_outline(L):
    return [(x * L, z * L) for x, z in WING_ROOT + WING_EDGE]


def blockout(spec):
    """Primitive proportions only: unsubdivided body cage, flat wing plates, the tail tube, for the silhouette check."""
    L = _dims(spec)
    parts = {"body": _body(L, 0)}
    pts = _wing_outline(L)
    for side, rot in (("wingL", -math.pi / 2), ("wingR", math.pi / 2)):
        parts[side] = lib.flat_part(side, pts, WING_TH * L * 0.5, rot=(rot, 0, 0))
    path, rad = _tail_path(L)
    parts["tail"] = lib.tube("tail", path, rad, 5)
    return parts


def model(spec):
    L = _dims(spec)
    parts = {}
    body = _body(L, 1)
    parts["body"] = body
    # wings: flat membranes that thin from the thick central disc to the pointed tips. The outline is built in the XZ
    # plane (z = span) and laid flat; the root chain sits inside the body.
    pts = _wing_outline(L)
    for side, rot in (("wingL", -math.pi / 2), ("wingR", math.pi / 2)):
        parts[side] = lib.flat_part(
            side,
            pts,
            WING_TH * L,
            at=(0, 0, 0),
            rot=(rot, 0, 0),
            rim=RIM * L,
            root=len(WING_ROOT) - 1,
            edge=0.1,
            rings=4,
            smooth=3,
        )
    # whip tail
    path, rad = _tail_path(L)
    parts["tail"] = lib.tube("tail", path, rad, 6)
    # tiny dorsal fin on the tail base
    fin = [
        (-0.150 * L, 0.008 * L),
        (-0.215 * L, 0.008 * L),
        (-0.205 * L, 0.030 * L),
        (-0.165 * L, 0.046 * L),
    ]
    parts["dorsal"] = lib.flat_part(
        "dorsal", fin, 0.010 * L, rim=0.003 * L, root=1, edge=0.15, rings=3, smooth=2
    )
    # eyes on the sides of the raised head (shared STYLE eye), sunk into the surface a little
    ex = 0.312
    for side, sgn in (("eyeL", 1), ("eyeR", -1)):
        hit, n = lib.surface_hit(body, (ex * L, sgn * 0.3 * L, 0.036 * L), (0, -sgn, 0))
        d = 0.12 * 0.16 * L
        parts[side] = lib.eye(side, 0.16 * L, tuple(hit - n * 0.25 * d), 0.12)
    # mouth (shared STYLE mouth): dark slit across the front of the duck-bill, facing forward and slightly down
    hit, n = lib.surface_hit(body, (0.6 * L, 0, -0.0 * L), (-1, 0, 0))
    parts["mouth"] = lib.mouth(
        spec,
        tuple(hit),
        (1, 0, -0.2),
        0.12 * L,
        width=0.62,
        gape=0.15,
        protrude=0.45,
    )
    return parts


def material(spec, parts):
    L = _dims(spec)
    pal = spec["palette"]
    main = [lib.hex_rgba(c) for c in pal["main"]]
    back = main[0]
    spot = main[1] if len(main) > 1 else (0.95, 0.95, 0.92, 1)
    belly = main[2] if len(main) > 2 else spot
    acc = lib.hex_rgba(pal.get("accent", "#111111"))
    pat = spec.get("pattern", {})
    m, nt, b = lib.principled("skin", back, 0.35, 0.3)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])

    def op(kind, a, bb):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = kind
        for i, v in enumerate((a, bb)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                nt.links.new(v, n.inputs[i])
        return n.outputs[0]

    def mix(fac, a, bb):
        n = nt.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA"
        nt.links.new(fac, n.inputs["Factor"])
        for sock, v in (("A", a), ("B", bb)):
            if isinstance(v, tuple):
                n.inputs[sock].default_value = v
            else:
                nt.links.new(v, n.inputs[sock])
        return n.outputs["Result"]

    # white spots on the back of the disc: 2D voronoi cells seen from above, a constant ramp cuts round dots
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.voronoi_dimensions = "2D"
    vor.inputs["Scale"].default_value = pat.get("density", 13) / L
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    r = nt.nodes.new("ShaderNodeValToRGB")
    cr = r.color_ramp
    cr.interpolation = "CONSTANT"
    cr.elements[0].color = spot
    cr.elements[1].position = pat.get("spot_size", 0.23)
    cr.elements[1].color = back
    nt.links.new(vor.outputs["Distance"], r.inputs[0])
    in_disc = op("GREATER_THAN", sep.outputs[0], (TAIL_X0 + 0.0) * L)
    on_top = op("GREATER_THAN", sep.outputs[2], 0.0)
    spots_on = op("MULTIPLY", in_disc, on_top)
    belly_on = op("MULTIPLY", in_disc, op("SUBTRACT", 1.0, on_top))
    col = mix(spots_on, back, r.outputs[0])
    col = mix(belly_on, col, belly)
    nt.links.new(col, b.inputs["Base Color"])
    # warm accent on the very tip of the duck-bill
    lib.accent_line(nt, b, acc, 0.468 * L, 0.0, 0.022 * L)
    rim, _, _ = lib.principled("rim", back, 0.4, 0.2)
    for n, o in parts.items():
        if o.data.materials:
            continue  # eyes and mouth come with their own materials
        o.data.materials.append(m)
        if n in ("wingL", "wingR", "dorsal"):
            o.data.materials.append(rim)  # flat parts: index 1 = rim faces


def _bones(L):
    z0 = 0.02 * L
    X = lambda u: u * L  # noqa: E731
    bones = [
        ("root", (X(0.0), 0, z0), (X(0.2), 0, z0), None),
        ("head", (X(0.28), 0, z0), (X(NOSE), 0, z0), "root"),
    ]
    for side, sgn in (("L", 1), ("R", -1)):
        prev = "root"
        for i in range(3):
            n = f"wing{side}{i + 1}"
            bones.append(
                (
                    n,
                    (X(WING_PIVOT_X), sgn * X(WING_JOINTS[i]), 0),
                    (X(WING_PIVOT_X), sgn * X(WING_JOINTS[i + 1]), 0),
                    prev,
                )
            )
            prev = n
    xs = [-0.12, -0.21, -0.31, -0.41, TAIL_TIP]
    prev = "root"
    for i in range(4):
        n = f"tail{i + 1}"
        bones.append((n, (X(xs[i]), 0, 0.005 * L), (X(xs[i + 1]), 0, 0.004 * L), prev))
        prev = n
    bones.append(lib.jaw_bone("head"))
    bones += lib.mouth_corner_bones()
    return bones


def _smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def rig(spec, mesh):
    L = _dims(spec)
    arm = lib.armature(spec["id"] + "_rig", _bones(L))
    tail_stations = [
        (-0.145 * L, "tail1"),
        (-0.235 * L, "tail2"),
        (-0.335 * L, "tail3"),
        (-0.435 * L, "tail4"),
    ]

    def wf(co, parts):
        if parts & {"eyeL", "eyeR"}:
            return {"head": 1.0}
        if "mouth" in parts:
            return lib.mouth_weights(co)
        if parts & {"tail", "dorsal"}:
            return lib.lerp_weights(co.x, tail_stations)
        # body and wings: across the span the weight runs root -> wing1 -> wing2 -> wing3, then the head blends in at
        # the front and the tail root at the back
        side = "L" if co.y >= 0 else "R"
        ay = abs(co.y)
        st = [
            (0.30 * L, f"wing{side}3"),
            (0.20 * L, f"wing{side}2"),
            (0.10 * L, f"wing{side}1"),
            (0.04 * L, "root"),
        ]
        w = lib.lerp_weights(ay, st)
        if "body" in parts:  # the thick body flexes less than the thin wing
            w = {k: (v * 0.6 if k.startswith("wing") else v) for k, v in w.items()}
            w["root"] = w.get("root", 0.0) + (1 - sum(w.values()))
        hw = _smooth((co.x - 0.27 * L) / (0.05 * L))
        tw = _smooth((-0.07 * L - co.x) / (0.07 * L))
        out = {k: v * (1 - hw) * (1 - tw) for k, v in w.items()}
        out["head"] = hw
        out["tail1"] = tw * (1 - hw)
        return out

    lib.skin(mesh, arm, wf)
    mouth = lib.empty("mouth", lib.MOUTHS[-1]["tip"], "head", arm)
    return arm, mouth


Z, Y, Xax = (0, 0, 1), (0, 1, 0), (1, 0, 0)
WING_GAIN = (
    0.5,
    0.85,
    1.0,
)  # per-bone share of the flap amplitude; the chain adds up to the tip's swing
TAIL = ["tail1", "tail2", "tail3", "tail4"]


def _wings(angles):
    """rots for both wings from three angles (radians, positive = up): the right wing mirrors the left."""
    rots = {}
    for side, sgn in (("L", 1), ("R", -1)):
        for i, a in enumerate(angles):
            rots[f"wing{side}{i + 1}"] = [(Xax, sgn * a)]
    return rots


def _idle_pose(spec, f):
    mi = spec["motion"]["idle"]
    N, k = mi["frames"], mi["cycles"]
    amp = math.radians(mi.get("amp_deg", 17))
    lag = mi.get("chain_lag_frames", 3)
    w = lambda kk, ff, ph=0.0: math.sin(2 * math.pi * kk * ff / N + ph)  # noqa: E731
    # wings: a flap that rolls out from the body to the tip (each bone lags its parent), with a slower upstroke
    angs = []
    for i in range(3):
        ph = k * (f - lag * (i + 1))
        angs.append(
            WING_GAIN[i] * amp * (w(1, ph) + 0.16 * w(2, ph, 0.9))
        )  # whole cycles only
    rots = _wings(angs)
    rots["root"] = [
        (Y, math.radians(3.0) * w(k, f, -1.4)),
        (Xax, math.radians(1.5) * w(1, f, 0.7)),
    ]
    rots["head"] = [(Y, -math.radians(2.5) * w(k, f, -0.6))]
    for i, bn in enumerate(
        TAIL
    ):  # lazy S: a slow sway down the whip, each bone lagging its parent
        a = math.radians(5.5) * (1.28**i)
        ph = 2 * math.pi * (f - 5 * i) / N
        rots[bn] = [
            (
                Z,
                a * math.sin(ph)
                + 0.3 * a * math.sin(2 * math.pi * k * (f - 4 * i) / N),
            ),
            (Y, math.radians(2) * math.sin(2 * math.pi * k * (f - 6 * i) / N)),
        ]
    return rots


def _idle_locs(spec, f):
    """Body heave with each wing beat: whole cycles, zero at f=0 (feed starts/ends there), no net root motion."""
    mi = spec["motion"]["idle"]
    N, k = mi["frames"], mi["cycles"]
    L = spec["size"]["length_m"]
    return {"root": Vector((0, 0, L * 0.022 * math.sin(2 * math.pi * k * f / N)))}


def animate(spec, arm):
    L = _dims(spec)
    acts = []
    mi = spec["motion"]["idle"]
    N = mi["frames"]
    idle = lib.new_action(arm, "idle")
    for f in range(0, N + 1):
        lib.key_pose(arm, 1 + f, _idle_pose(spec, f), _idle_locs(spec, f))
    lib.ease_all(idle)
    acts.append(idle)
    mf = spec["motion"]["feed"]
    M = mf["frames"]
    reach = mf.get("reach_ratio", 0.12) * L
    amp = math.radians(mi.get("amp_deg", 17))
    base = _idle_pose(spec, 0)
    feed = lib.new_action(arm, "feed")
    # beats: t, root dx, nose-down pitch (deg), wing offset (x amp, + up), head pitch (deg), tail sweep
    #  anticipate: wings flare up, nose lifts, pulls back; strike: one hard downstroke, body surges, nose down;
    #  bite twice with the duck-bill on the sand; chew; settle slowly
    beats = [
        (0.0, 0.0, 0, 0.0, 0, 0.0),
        (0.14, -0.2 * reach, -6, 1.3, -4, 0.3),
        (0.26, -0.25 * reach, -8, 1.6, -5, 0.4),
        (0.38, reach, 20, -1.7, 8, -0.5),
        (0.46, reach, 24, -0.6, 12, -0.2),
        (0.54, 0.95 * reach, 22, 0.1, 9, 0.0),
        (0.62, 0.92 * reach, 24, -0.3, 12, 0.1),
        (0.72, 0.85 * reach, 18, 0.2, 6, 0.0),
        (0.84, 0.4 * reach, 8, 0.1, 2, 0.0),
        (1.0, 0.0, 0, 0.0, 0, 0.0),
    ]
    for t, dx, pitch, wing, hp, sweep in beats:
        rots = {bn: list(v) for bn, v in base.items()}
        extra = _wings([wing * amp * g * 0.8 for g in WING_GAIN])
        for bn, v in extra.items():
            rots[bn] = rots.get(bn, []) + v
        rots["root"] = rots.get("root", []) + [(Y, math.radians(pitch))]
        rots["head"] = rots.get("head", []) + [(Y, math.radians(hp))]
        for i, bn in enumerate(TAIL):
            rots[bn] = rots.get(bn, []) + [
                (Z, sweep * math.radians(10) * (1 + 0.3 * i))
            ]
        lib.key_pose(arm, 1 + round(t * M), rots, {"root": Vector((dx, 0, 0))})
    lib.key_mouth(
        arm,
        [
            (0.0, 0),
            (0.34, 0),
            (0.38, 1.0),
            (0.46, 1.0),
            (0.5, 0),
            (0.57, 0),
            (0.61, 0.9),
            (0.66, 0.9),
            (0.7, 0),
            (0.74, 0),
            (0.78, 0.3),
            (0.84, 0),
            (1.0, 0),
        ],
        frames=M,
    )
    lib.ease_all(feed)
    acts.append(feed)
    acts.append(_sulk(spec, arm))
    return acts


SULK_DROOP_MIN = 24  # degrees the wings fall (summed over the chain with WING_GAIN); the silhouette check needs a clear pose


def _sulk(spec, arm):
    """Mope loop (runtime plays it instead of idle while sad): wings droop steeply down like a closed cloak, nose
    tipped down, whip tail limp, a slow tired wing twitch, sunk a little, mouth corners down. Whole cycles only, so it
    loops seamlessly; max speed far below idle's."""
    L = _dims(spec)
    mi = spec["motion"]["idle"]
    ms = spec["motion"]["sulk"]
    N, k = ms["frames"], ms["cycles"]
    amp = math.radians(mi.get("amp_deg", 17)) * ms.get("energy", 0.35)
    droop = math.radians(max(ms.get("droop_deg", SULK_DROOP_MIN), SULK_DROOP_MIN))
    w = lambda kk, f, ph=0.0: math.sin(2 * math.pi * kk * f / N + ph)  # noqa: E731
    act = lib.new_action(arm, "sulk")
    for f in range(0, N + 1):
        angs = [
            -droop * (0.55, 0.8, 1.0)[i] + amp * WING_GAIN[i] * w(k, f - 6 * i)
            for i in range(3)
        ]
        rots = _wings(angs)
        rots["root"] = [
            (Y, math.radians(16) + math.radians(1.5) * w(1, f))
        ]  # nose down, slow sigh
        rots["head"] = [(Y, math.radians(10))]
        for i, bn in enumerate(TAIL):  # limp: hangs down, drifts a little
            rots[bn] = [
                (Y, -math.radians(7)),
                (Z, math.radians(4) * (1 + 0.3 * i) * w(k, f - 5 * i)),
            ]
        locs = {"root": Vector((0, 0, -L * (0.05 + 0.008 * w(1, f))))}
        locs.update(lib.frown_locs(ms.get("frown", 1.0)))
        lib.key_pose(arm, 1 + f, rots, locs)
    lib.ease_all(act)
    return act
