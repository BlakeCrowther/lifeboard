"""Based on: ragged_sea_hare
Species generator: blue_crab (Callinectes sapidus). A legged crawler: wide flat carapace with a granular (bumpy) surface
and a long sharp lateral spine each side, two blue claws held forward (orange finger tips), three bent-kneed walking legs
per side and a rearmost pair of flattened swimming paddles. Front is +X; the body is wider than long, so the spec is
bilateral with size.span_m (CONTRACT "Body plans"; older specs used symmetry "radial" and length_m for the span).

Everything is in units of L, the full spine-to-spine span: the spec's size.span_m (else size.length_m).
Spec fields used (all optional except size/palette/motion):
  parts.carapace {granule (bump height / L, default 0.012)}   parts.spines {length_ratio}
  parts.walking_legs {per_side (3)}   parts.paddles {length_ratio}
  palette.main [carapace, claws, legs, underside], palette.accent (finger tips), palette.lip
  pattern {speckle 0..1, mottle 0..1}
  motion.idle {frames, cycles, amp_deg, chain_lag_frames}, motion.feed {frames, reach_ratio}, motion.sulk {...}
Contract: head +X, up +Z, meters, origin near the bbox centre (see models/creature/CONTRACT.md)."""

import math
import os
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(__file__), "..", "..", "shared", "blender")
)
import lib  # noqa: E402
from mathutils import Vector, noise  # noqa: E402

HAS_FINS = False  # paddles are hand-lofted flat tubes, not lib.flat_part fins

ZC = 0.035  # carapace axis height (x L)
H0 = 0.068  # carapace half-height
XF, XB = 0.17, -0.19  # carapace front / back (x L)
WMAX = 0.30  # carapace half-width at the spine (x L)
WIDTH = [
    (0.0, 0.42),
    (0.1, 0.58),
    (0.25, 0.80),
    (0.38, 1.0),
    (0.52, 0.93),
    (0.7, 0.70),
    (0.85, 0.55),
    (1.0, 0.45),
]
HEIGHT = [(0.0, 0.45), (0.2, 0.8), (0.45, 1.0), (0.75, 0.85), (1.0, 0.5)]
WALK_X = [0.05, -0.03, -0.11]  # hip x of the walking legs (x L)
WALK_YAW = [
    22,
    2,
    -20,
]  # degrees: positive swings the leg's outward direction toward the front
HIP_Y = 0.17
LEG_UP, LEG_OUT_A, LEG_OUT_B, LEG_DROP = 0.085, 0.15, 0.14, 0.165
SPINE_X = XF + 0.38 * (XB - XF)  # x of the lateral spine base (x L)


def _prof(pts, t):
    for (ta, va), (tb, vb) in zip(pts, pts[1:]):
        if ta <= t <= tb:
            f = (t - ta) / (tb - ta or 1)
            return va + (vb - va) * f * f * (3 - 2 * f)
    return pts[-1][1]


def _L(spec):
    return spec["size"].get("span_m") or spec["size"]["length_m"]


def _p(spec, key, field, default):
    v = spec.get("parts", {}).get(key, {})
    return v.get(field, default) if isinstance(v, dict) else default


def _sgn_pow(v, e):
    return math.copysign(abs(v) ** e, v)


def _smooth(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


def _path(a, b, n, bulge=None):
    """n points from a to b (Vectors); bulge adds an arch (Vector) at the middle."""
    out = []
    for i in range(n):
        t = i / (n - 1)
        p = a + (b - a) * t
        if bulge is not None:
            p = p + bulge * math.sin(math.pi * t)
        out.append(p)
    return out


def _flat_tube(name, path, widths, thick, normal=Vector((0, 0, 1)), segs=10):
    """Flattened tube (paddle blade): ring i is an ellipse, half-width widths[i] across the blade (horizontal, side to
    side) and half-thickness `thick` along `normal`; capped with a point at each end."""
    rings = []
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = t.cross(normal).normalized()
        nrm = side.cross(t).normalized()
        rings.append(
            [
                tuple(
                    p
                    + side * math.cos(2 * math.pi * k / segs) * widths[i]
                    + nrm * math.sin(2 * math.pi * k / segs) * thick
                )
                for k in range(segs)
            ]
        )
    t0 = (path[1] - path[0]).normalized()
    t1 = (path[-1] - path[-2]).normalized()
    return lib.loft(
        name,
        rings,
        cap_front=tuple(path[0] - t0 * thick),
        cap_back=tuple(path[-1] + t1 * thick * 1.5),
    )


# ------------------------------------------------------------------ layout (all returns in meters)
def _leg(spec, i, sgn):
    """Walking leg i (0 front) on side sgn: (hip, knee, foot) in meters."""
    L = _L(spec)
    psi = math.radians(WALK_YAW[i])
    o = Vector((math.sin(psi), sgn * math.cos(psi), 0))
    hip = Vector((WALK_X[i], sgn * HIP_Y, ZC - 0.01))
    knee = hip + o * LEG_OUT_A + Vector((0, 0, LEG_UP))
    foot = knee + o * LEG_OUT_B + Vector((0, 0, -LEG_DROP))
    return hip * L, knee * L, foot * L


def _paddle(spec, sgn):
    """Rearmost leg: (hip, knee, tip) in meters; the blade runs knee to tip, back and out, slightly down."""
    L = _L(spec)
    ln = _p(spec, "paddles", "length_ratio", 0.3)
    hip = Vector((-0.13, sgn * 0.13, ZC - 0.01))
    knee = hip + Vector((-0.06, sgn * 0.105, 0.03))
    d = Vector((-0.8, sgn * 0.6, -0.12)).normalized()
    tip = knee + d * (ln - 0.09)
    return hip * L, knee * L, tip * L


def _claw(spec, sgn):
    """Claw joints in meters: shoulder, elbow, hand base, hand end, dactyl pivot, fixed tip, dactyl tip."""
    L = _L(spec)
    dz = (
        0.03 if sgn > 0 else -0.012
    )  # left claw held higher than the right so they don't stack in side view
    s = lambda x, y, z: Vector((x, sgn * y, z + (dz if x > 0.12 else 0))) * L  # noqa: E731
    return {
        "S": s(0.10, 0.17, ZC + 0.01),
        "E": s(0.18, 0.32, ZC + 0.06),
        "W": s(0.26, 0.27, ZC + 0.075),
        "H": s(0.33, 0.215, ZC + 0.075),
        "P": s(0.32, 0.235, ZC + 0.11),
        "Tf": s(0.43, 0.19, ZC + 0.045),
        "Td": s(0.426, 0.105, ZC + 0.105),
    }


def _eye_at(spec, sgn):
    L = _L(spec)
    return (
        Vector((0.15, sgn * 0.075, ZC + 0.05)) * L,
        Vector((0.165, sgn * 0.088, ZC + 0.105)) * L,
    )


def _mouth_at(spec):
    L = _L(spec)
    return Vector((XF + 0.003, 0, ZC - 0.018)) * L, Vector((1, 0, -0.3)).normalized()


BODY_HEIGHT = 0.3  # ground to eye-stalk top (x L), the "body height" the eye size is a fraction of


# ------------------------------------------------------------------ model
def _carapace(spec):
    L = _L(spec)
    gran = _p(spec, "carapace", "granule", 0.012) * L
    seg, nu = 56, 30
    rings = []
    for i in range(nu):
        t = i / (nu - 1)
        x = (XF + (XB - XF) * t) * L
        w = _prof(WIDTH, t) * WMAX * L
        h = _prof(HEIGHT, t) * H0 * L
        ring = []
        for k in range(seg):
            th = 2 * math.pi * k / seg
            c, s = math.cos(th), math.sin(th)
            y = w * _sgn_pow(c, 2 / 2.6)
            z = ZC * L + h * _sgn_pow(s, 2 / 2.6) * (1.0 if s > 0 else 0.55)
            if (
                gran > 0 and s > 0.05
            ):  # granules: voronoi bumps on the top, fading out toward the edge
                f = 1 / (0.045 * L)
                d = noise.voronoi((x * f, y * f, z * f))[0][0]
                bump = _smooth(1 - d * 1.5) ** 1.5
                n = Vector((0, c / max(w, 1e-6), s / max(h, 1e-6))).normalized()
                fade = _smooth(s * 2.5)
                y += n.y * gran * bump * fade
                z += n.z * gran * bump * fade
            ring.append((x, y, z))
        rings.append(ring)
    return lib.loft(
        "carapace",
        rings,
        cap_front=((XF + 0.006) * L, 0, ZC * L),
        cap_back=((XB - 0.006) * L, 0, ZC * L - 0.004 * L),
    )


def model(spec):
    L = _L(spec)
    parts = {"carapace": _carapace(spec)}
    # long sharp lateral spines, sweeping slightly forward
    sl = _p(spec, "spines", "length_ratio", 0.2)
    for sgn, side in ((1, "L"), (-1, "R")):
        y0 = WMAX * 0.82
        path = [
            Vector((SPINE_X + dx, sgn * (y0 + sl * f), ZC + dz)) * L
            for f, dx, dz in (
                (0.0, 0.0, 0.005),
                (0.35, 0.006, 0.007),
                (0.7, 0.017, 0.006),
                (1.1, 0.036, 0.004),
            )
        ]
        parts["spine" + side] = lib.tube(
            "spine" + side, path, [r * L for r in (0.034, 0.025, 0.014, 0.004)], 6
        )
    # walking legs: upper (hip to knee) and lower (knee to foot) tubes with a joint ball at the knee
    nlegs = _p(spec, "walking_legs", "per_side", 3)
    for sgn, side in ((1, "L"), (-1, "R")):
        for i in range(nlegs):
            hip, knee, foot = _leg(spec, i, sgn)
            n = f"leg{side}{i}"
            parts[n + "a"] = lib.tube(
                n + "a",
                _path(hip, knee, 4, Vector((0, 0, 0.012 * L))),
                [r * L for r in (0.03, 0.034, 0.033, 0.03)],
                8,
            )
            parts[n + "k"] = lib.sphere(n + "k", 0.038 * L, knee, 10)
            parts[n + "b"] = lib.tube(
                n + "b",
                _path(knee, foot, 5),
                [r * L for r in (0.022, 0.019, 0.014, 0.009, 0.003)],
                8,
            )
        # swimming leg: round upper segment, flat oval blade
        hip, knee, tip = _paddle(spec, sgn)
        n = f"pad{side}"
        parts[n + "a"] = lib.tube(
            n + "a", _path(hip, knee, 3), [r * L for r in (0.03, 0.032, 0.03)], 8
        )
        parts[n + "k"] = lib.sphere(n + "k", 0.034 * L, knee, 10)
        bl = _path(knee, tip, 7)
        wd = [0.025, 0.055, 0.075, 0.082, 0.07, 0.045, 0.02]
        parts[n + "b"] = _flat_tube(n + "b", bl, [w * L for w in wd], 0.011 * L)
    # claws held forward
    for sgn, side in ((1, "L"), (-1, "R")):
        c = _claw(spec, sgn)
        n = "claw" + side
        parts[n + "a"] = lib.tube(
            n + "a",
            _path(c["S"], c["E"], 4),
            [r * L for r in (0.032, 0.036, 0.035, 0.033)],
            8,
        )
        parts[n + "e"] = lib.sphere(n + "e", 0.037 * L, c["E"], 8)
        parts[n + "w"] = lib.tube(
            n + "w",
            _path(c["E"], c["W"], 3),
            [r * L for r in (0.032, 0.034, 0.04)],
            8,
        )
        hand = _path(c["W"], c["H"] + (c["H"] - c["W"]) * 0.12, 5)
        parts[n + "hand"] = lib.tube(
            n + "hand",
            hand,
            [r * L for r in (0.04, 0.062, 0.072, 0.066, 0.05)],
            10,
        )
        # fixed finger (lower, outer) and dactyl (upper, inner); tips are their own orange parts
        ff = c["H"] + Vector((0, 0, -0.01 * L))
        fpath = _path(ff, c["Tf"], 5, Vector((0, -sgn * 0.012 * L, 0)))
        parts[n + "fix"] = lib.tube(
            n + "fix", fpath[:4], [r * L for r in (0.048, 0.04, 0.03, 0.02)], 8
        )
        parts[n + "ftip"] = lib.tube(
            n + "ftip",
            [fpath[3] - (fpath[4] - fpath[3]) * 0.2, fpath[4]],
            [r * L for r in (0.016, 0.005)],
            8,
        )
        dpath = _path(c["P"], c["Td"], 5, Vector((0, sgn * 0.012 * L, 0.006 * L)))
        parts[n + "dac"] = lib.tube(
            n + "dac", dpath[:4], [r * L for r in (0.044, 0.037, 0.027, 0.018)], 8
        )
        parts[n + "dtip"] = lib.tube(
            n + "dtip",
            [dpath[3] - (dpath[4] - dpath[3]) * 0.2, dpath[4]],
            [r * L for r in (0.015, 0.005)],
            8,
        )
    # eyes on short stalks at the front edge
    bh = BODY_HEIGHT * L
    for sgn, side in ((1, "L"), (-1, "R")):
        base, top = _eye_at(spec, sgn)
        parts["stalk" + side] = lib.tube(
            "stalk" + side,
            _path(base, top, 3),
            [r * L for r in (0.018, 0.016, 0.015)],
            8,
        )
        ec = lib.eye("eye" + side, bh, top, spec.get("eye", {}).get("ratio", 0.12))
        parts["eye" + side] = ec
    at, d = _mouth_at(spec)
    parts["mouth"] = lib.mouth(spec, at, d, 0.3 * L, width=0.4, gape=0.12)
    return parts


# ------------------------------------------------------------------ material
def _mul(c, f):
    return (c[0] * f, c[1] * f, c[2] * f, c[3])


def material(spec, parts):
    pal = spec["palette"]
    main = [lib.hex_rgba(c) for c in pal["main"]]
    acc = lib.hex_rgba(pal.get("accent", "#ff9f43"))
    pat = spec.get("pattern", {})
    rough, coat = lib.gloss_from_spec(spec)
    shell, _, _ = lib.principled("shell", main[0], rough, coat)
    claw, _, _ = lib.principled("claw", main[1], rough, coat)
    tip, _, _ = lib.principled("tip", acc, rough, coat)
    leg, _, _ = lib.principled(
        "leg", main[2] if len(main) > 2 else main[0], rough, coat
    )
    pad, _, _ = lib.principled("paddle", _mul(main[1], 1.25), rough, coat)
    _carapace_shader(spec, shell, main, pat)
    for n, o in parts.items():
        if o.data.materials:
            continue
        o.data.materials.append(
            shell
            if n == "carapace" or n.startswith("spine")
            else tip
            if n.endswith("tip")
            else claw
            if n.startswith("claw")
            else pad
            if n.startswith("pad") and n.endswith("b")
            else leg
        )


def _carapace_shader(spec, mat, main, pat):
    """Olive carapace: noise mottle between the main colour and a darker one, pale speckles (granule tops) and a cream
    underside below the rim."""
    L = _L(spec)
    nt = mat.node_tree
    b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise_n = nt.nodes.new("ShaderNodeTexNoise")
    noise_n.inputs["Scale"].default_value = 5.0 / L
    noise_n.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], noise_n.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    m = pat.get("mottle", 0.6)
    mr.inputs["From Min"].default_value = 0.5 - 0.2 * m
    mr.inputs["From Max"].default_value = 0.5 + 0.2 * m
    nt.links.new(noise_n.outputs["Fac"], mr.inputs["Value"])
    mot = nt.nodes.new("ShaderNodeMix")
    mot.data_type = "RGBA"
    nt.links.new(mr.outputs["Result"], mot.inputs["Factor"])
    mot.inputs["A"].default_value = _mul(main[0], 0.62)
    mot.inputs["B"].default_value = main[0]
    # pale speckles: small discs around voronoi feature points
    vc = nt.nodes.new("ShaderNodeTexVoronoi")
    vc.inputs["Scale"].default_value = 1 / (0.045 * L)
    nt.links.new(tc.outputs["Object"], vc.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.interpolation = "CONSTANT"
    cr.elements[0].position = 0.0
    cr.elements[0].color = (1, 1, 1, 1)
    cr.elements[1].position = 0.2 * pat.get("speckle", 0.5)
    cr.elements[1].color = (0, 0, 0, 0)
    nt.links.new(vc.outputs["Distance"], ramp.inputs["Fac"])
    sp = nt.nodes.new("ShaderNodeMix")
    sp.data_type = "RGBA"
    nt.links.new(ramp.outputs["Color"], sp.inputs["Factor"])
    nt.links.new(mot.outputs["Result"], sp.inputs["A"])
    sp.inputs["B"].default_value = _mul(main[2] if len(main) > 2 else main[0], 1.15)
    # cream underside: below the rim
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    under = nt.nodes.new("ShaderNodeMath")
    under.operation = "LESS_THAN"
    nt.links.new(sep.outputs[2], under.inputs[0])
    under.inputs[1].default_value = (ZC - 0.012) * L
    fin = nt.nodes.new("ShaderNodeMix")
    fin.data_type = "RGBA"
    nt.links.new(under.outputs[0], fin.inputs["Factor"])
    nt.links.new(sp.outputs["Result"], fin.inputs["A"])
    fin.inputs["B"].default_value = main[3] if len(main) > 3 else main[0]
    nt.links.new(fin.outputs["Result"], b.inputs["Base Color"])


# ------------------------------------------------------------------ rig
def _bones(spec):
    L = _L(spec)
    zc = ZC * L
    bones = [
        ("root", (-0.1 * L, 0, zc), (0.05 * L, 0, zc), None),
        ("head", (0.10 * L, 0, zc), (0.17 * L, 0, zc), "root"),
    ]
    for sgn, side in ((1, "L"), (-1, "R")):
        for i in range(_p(spec, "walking_legs", "per_side", 3)):
            hip, knee, foot = _leg(spec, i, sgn)
            bones.append((f"leg{side}{i}a", tuple(hip), tuple(knee), "root"))
            bones.append((f"leg{side}{i}b", tuple(knee), tuple(foot), f"leg{side}{i}a"))
        hip, knee, tip = _paddle(spec, sgn)
        bones.append((f"pad{side}a", tuple(hip), tuple(knee), "root"))
        bones.append((f"pad{side}b", tuple(knee), tuple(tip), f"pad{side}a"))
        c = _claw(spec, sgn)
        bones.append((f"claw{side}a", tuple(c["S"]), tuple(c["E"]), "root"))
        bones.append((f"claw{side}b", tuple(c["E"]), tuple(c["H"]), f"claw{side}a"))
        bones.append((f"claw{side}d", tuple(c["P"]), tuple(c["Td"]), f"claw{side}b"))
    return bones


def rig(spec, mesh):
    bones = _bones(spec) + [lib.jaw_bone("head")] + lib.mouth_corner_bones()
    names = {b[0] for b in bones}
    arm = lib.armature(spec["id"] + "_rig", bones)

    def bone_for(p):
        if p in ("carapace",) or p.startswith("spine"):
            return "root"
        if p.startswith(("stalk", "eye")):
            return "head"
        if p.startswith("leg") or p.startswith("pad"):
            return (
                p[:-1] + ("b" if p[-1] == "k" else p[-1]) if p[-1] in "abk" else "root"
            )
        if p.startswith("claw"):
            side = p[4]
            rest = p[5:]
            if rest in ("a",):
                return f"claw{side}a"
            if rest in ("dac", "dtip"):
                return f"claw{side}d"
            return f"claw{side}b"
        return "root"

    def wf(co, parts):
        for p in parts:
            if p == "mouth":
                return lib.mouth_weights(co)
            b = bone_for(p)
            if b in names:
                return {b: 1.0}
        return {"root": 1.0}

    lib.skin(mesh, arm, wf)
    mouth = lib.empty("mouth", lib.MOUTHS[-1]["tip"], "head", arm)
    return arm, mouth


Z, Y, X = (0, 0, 1), (0, 1, 0), (1, 0, 0)
SULK_SINK = 0.04  # x L: how far the body drops in the sulk, on folded legs


def _idle_pose(spec, f, names):
    mi = spec["motion"]["idle"]
    N, k = mi["frames"], mi["cycles"]
    amp = math.radians(mi.get("amp_deg", 8))
    lag = mi.get("chain_lag_frames", 4)
    w = lambda kk, ff, ph=0: math.sin(2 * math.pi * kk * ff / N + ph)  # noqa: E731
    rots = {}
    nl = _p(spec, "walking_legs", "per_side", 3)
    for sgn, side in ((1, "L"), (-1, "R")):
        for i in range(nl):  # legs shuffle: alternate legs swing and lift in turn
            ph = math.pi * ((i + (0 if sgn > 0 else 1)) % 2)
            rots[f"leg{side}{i}a"] = [(Z, 0.55 * amp * w(k, f, ph))]
            rots[f"leg{side}{i}b"] = [
                (X, sgn * 0.6 * amp * (0.5 + 0.5 * w(k, f, ph + 1.2)))
            ]
        pph = 0 if sgn > 0 else 0.9  # paddles fan fast
        rots[f"pad{side}a"] = [(Z, 0.5 * amp * w(k, f, pph))]
        rots[f"pad{side}b"] = [(Z, 1.5 * amp * w(2 * k, f - lag, pph))]
        cph = 0 if sgn > 0 else 2.1  # claws sway and flex
        rots[f"claw{side}a"] = [
            (Z, sgn * 1.6 * amp * w(k, f, cph)),
            (Y, 0.8 * amp * w(k, f, cph + 1)),
        ]
        rots[f"claw{side}b"] = [
            (Z, sgn * 1.8 * amp * w(k, f - lag, cph)),
            (Y, 1.0 * amp * w(k, f - lag, cph + 1.5)),
        ]
        rots[f"claw{side}d"] = [
            (Z, sgn * math.radians(5) + sgn * 2.2 * amp * w(2 * k, f - 2 * lag, cph))
        ]
    rots["head"] = [(Z, 2.0 * amp * w(k, f, 0.7)), (Y, 0.5 * amp * w(2 * k, f))]
    rots["root"] = [(Y, math.radians(1.2) * w(1, f))]
    return rots


def _locs_idle(L, f, N):
    return {"root": Vector((0, 0, 0.004 * L * math.sin(2 * math.pi * f / N)))}


def animate(spec, arm):
    L = _L(spec)
    names = {b.name for b in arm.data.bones}
    N = spec["motion"]["idle"]["frames"]
    acts = []
    idle = lib.new_action(arm, "idle")
    for f in range(0, N + 1):
        lib.key_pose(arm, 1 + f, _idle_pose(spec, f, names), _locs_idle(L, f, N))
    lib.ease_all(idle)
    acts.append(idle)
    acts.append(_feed(spec, arm, names))
    acts.append(_sulk(spec, arm, names))
    return acts


def _feed(spec, arm, names):
    L = _L(spec)
    mf = spec["motion"]["feed"]
    M = mf["frames"]
    reach = mf.get("reach_ratio", 0.1) * L
    base = _idle_pose(spec, 0, names)
    base_loc = _locs_idle(L, 0, spec["motion"]["idle"]["frames"])
    act = lib.new_action(arm, "feed")
    D = math.radians
    # t, dx (x reach), root pitch (deg, + nose down), spread (claws outward/open), carry (left claw to mouth), close (dactyls)
    beats = [
        (0.00, 0.0, 0, 0.0, 0.0, 0.0),
        (0.14, -1.6, -8, 1.0, 0.0, -0.6),  # anticipate: crouch back, claws spread open
        (0.30, 1.0, 8, 0.3, 0.0, -1.0),  # strike: lunge, claws wide
        (0.40, 0.9, 5, 0.0, 0.0, 1.0),  # grab: dactyls clamp
        (0.56, 0.6, 6, 0.0, 1.0, 1.0),  # carry the food to the mouth
        (0.66, 0.4, 3, 0.0, 1.0, 1.0),
        (0.76, 0.4, 3, 0.0, 1.0, 1.0),
        (0.90, 0.1, 0, 0.0, 0.3, 0.2),
        (1.00, 0.0, 0, 0.0, 0.0, 0.0),
    ]
    for t, dx, pitch, spread, carry, close in beats:
        rots = {bn: list(v) for bn, v in base.items()}
        for sgn, side in ((1, "L"), (-1, "R")):
            c = carry if sgn > 0 else 0.0  # the left claw carries, the right one guards
            rots[f"claw{side}a"] = rots[f"claw{side}a"] + [
                (Z, sgn * D(30) * spread - sgn * D(40) * c),
                (Y, D(6) * c),
            ]
            rots[f"claw{side}b"] = rots[f"claw{side}b"] + [
                (Z, sgn * D(14) * spread - sgn * D(55) * c),
                (Y, D(14) * c),
            ]
            rots[f"claw{side}d"] = rots[f"claw{side}d"] + [
                (Z, sgn * D(20) * close if close > 0 else sgn * D(22) * close)
            ]
            for i in range(_p(spec, "walking_legs", "per_side", 3)):
                rots[f"leg{side}{i}a"] = rots[f"leg{side}{i}a"] + [
                    (X, -sgn * D(5) * abs(math.sin(math.pi * t)))
                ]
        rots["root"] = rots["root"] + [(Y, D(pitch))]
        rots["head"] = rots["head"] + [(Y, D(pitch) * 0.8)]
        dip = -0.05 * L if t in (0.14, 0.3) else 0.0  # crouch
        locs = {"root": base_loc["root"] + Vector((dx * reach, 0, dip))}
        lib.key_pose(arm, 1 + round(t * M), rots, locs)
    lib.key_mouth(
        arm,
        [
            (0.0, 0),
            (0.55, 0),
            (0.62, 1.0),
            (0.68, 0),
            (0.76, 1.0),
            (0.82, 0),
            (1.0, 0),
        ],
        frames=M,
    )
    lib.ease_all(act)
    return act


def _sulk(spec, arm, names):
    """Mope loop: sinks onto splayed, folded legs, claws tucked in under the front, eyestalks dipped, a barely-there
    ripple, mouth corners down."""
    ms = spec["motion"]["sulk"]
    N, k = ms["frames"], ms["cycles"]
    L = _L(spec)
    mi = spec["motion"]["idle"]
    amp = math.radians(mi.get("amp_deg", 8)) * ms.get("energy", 0.3)
    droop = math.radians(max(ms.get("droop_deg", 20), 20))
    D = math.radians
    w = lambda kk, f, ph=0: math.sin(2 * math.pi * kk * f / N + ph)  # noqa: E731
    act = lib.new_action(arm, "sulk")
    for f in range(0, N + 1):
        rots = {
            "root": [(Y, D(10) + D(1) * w(1, f))],
            "head": [(Y, droop), (Z, amp * w(k, f))],
        }
        for sgn, side in ((1, "L"), (-1, "R")):
            for i in range(_p(spec, "walking_legs", "per_side", 3)):
                rots[f"leg{side}{i}a"] = [(X, -sgn * D(22)), (Z, amp * w(k, f, i))]
                rots[f"leg{side}{i}b"] = [(X, sgn * D(34))]
            rots[f"pad{side}a"] = [(X, -sgn * D(10)), (Z, amp * w(k, f, 1.0))]
            rots[f"pad{side}b"] = [(Z, amp * 2 * w(k, f, 2.0))]
            rots[f"claw{side}a"] = [(Z, -sgn * D(20)), (Y, D(20)), (X, sgn * D(10) * 0)]
            rots[f"claw{side}b"] = [(Z, -sgn * D(50)), (Y, D(25))]
            rots[f"claw{side}d"] = [(Z, sgn * D(22))]
        locs = {"root": Vector((0, 0, -SULK_SINK * L - L * 0.003 * (1 + w(1, f))))}
        locs.update(lib.frown_locs(ms.get("frown", 1.0)))
        lib.key_pose(arm, 1 + f, rots, locs)
    lib.ease_all(act)
    return act
