"""Archetype: caribbean_reef_squid: a hovering reef squid: pointed torpedo mantle, a short head with big eyes, a crown of
eight short arms plus two long club-tipped feeding tentacles held between them, and a wide oval fin on each side of the
mantle that ripples front to back. Head (arm crown) +X, mantle tip -X, up +Z.
Based on: streamlined_swimmer (body loft, spine chain, mouth, sulk), soft_glider (tube appendages)

Spec fields used:
  size.length_m (bbox length: mantle + head + the tentacle tips), size.height_ratio, size.width_ratio (mantle)
  shape.profile [[u, r], ...] u: 0 head front -> 1 mantle tip, r: 0..1 of the max half-depth
  shape.fin_width (x L, how far each fin reaches out from the mantle), shape.arm_length, shape.tentacle_length (x L)
  palette.main [sand, blotch, dorsal], palette.accent (flecks, eye ring), palette.fins, palette.lip
  pattern.density / spot_size / flecks; motion.idle / feed / sulk
Contract: head +X, up +Z, meters, origin at body center (models/creature/CONTRACT.md)."""

import math
import os
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(__file__), "..", "..", "shared", "blender")
)
import lib
from mathutils import Vector

XH, BASE = 0.28, -0.5  # head front (x/L) and mantle tip; the tentacle tips reach +0.5 L
TENT_GAP = 0.01  # tentacle roots start this far (m) inside the head front
U_FIN = (0.2, 0.97)  # fin extent along the body (u)
NFIN = 4  # fin bones per side
FIN_SINK = 0.82  # fin root sits this fraction of the way out to the mantle surface
ARM_PHI = [
    22.5 + 45 * k for k in range(8)
]  # crown angles (deg from +Y toward +Z): symmetric about the XZ plane
SPLAY = 0.3  # arms leave the head this far outward (slope)
GATHER_DEG = 15  # inward turn that makes the crown a parallel bundle
Y, Z, X = (0, 1, 0), (0, 0, 1), (1, 0, 0)
TENT_PATH = {}  # side -> path points (model() -> rig())


def _dims(spec):
    s = spec["size"]
    L = s["length_m"]
    hh = s.get("height_ratio", 0.2) * L / 2
    return L, hh, hh * s.get("width_ratio", 0.95)


def _prof(spec):
    return [tuple(p) for p in spec["shape"]["profile"]]


def _r(spec, u):
    """Monotone cubic through the profile (smooth, no overshoot, no plateaus at every point)."""
    pr = _prof(spec)
    xs, ys = [p[0] for p in pr], [p[1] for p in pr]
    n = len(xs)
    d = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n - 1)]
    m = (
        [d[0]]
        + [
            0.0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])
            for i in range(1, n - 1)
        ]
        + [d[-1]]
    )
    u = min(max(u, xs[0]), xs[-1])
    for i in range(n - 1):
        if xs[i] <= u <= xs[i + 1]:
            h = xs[i + 1] - xs[i]
            t = (u - xs[i]) / h
            h00, h10 = 2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t
            h01, h11 = -2 * t**3 + 3 * t**2, t**3 - t**2
            return h00 * ys[i] + h10 * h * m[i] + h01 * ys[i + 1] + h11 * h * m[i + 1]
    return ys[-1]


def _x(u):
    return XH + (BASE - XH) * u


def _rings(spec, nu, seg):
    L, hh, hw = _dims(spec)
    return [
        [
            (
                _x(i / nu) * L,
                math.cos(2 * math.pi * k / seg) * hw * _r(spec, i / nu),
                math.sin(2 * math.pi * k / seg) * hh * _r(spec, i / nu),
            )
            for k in range(seg)
        ]
        for i in range(0, nu)
    ]


def _dome(spec):
    L, hh, hw = _dims(spec)
    return XH * L + 0.5 * hh  # x of the head front's apex (before subdivision)


def blockout(spec):
    L, hh, hw = _dims(spec)
    body = lib.loft(
        "body",
        _rings(spec, 12, 10),
        cap_front=(_dome(spec), 0, 0),
        cap_back=(BASE * L, 0, 0),
    )
    return {"body": body}


def _arm_defs(spec):
    """(name, phi_deg, base, direction, length) for the eight crown arms."""
    L, hh, hw = _dims(spec)
    r0 = _r(spec, 0)
    out = []
    for k, ph in enumerate(ARM_PHI):
        c, s = math.cos(math.radians(ph)), math.sin(math.radians(ph))
        base = Vector((XH * L - 0.004, 0.78 * hw * r0 * c, 0.78 * hh * r0 * s))
        d = Vector((1, SPLAY * c, SPLAY * s)).normalized()
        ln = (
            spec["shape"].get("arm_length", 0.16) * L * (1 - 0.14 * s)
        )  # ventral arms longer
        out.append((f"arm{k}", ph, base, d, ln, Vector((0, c, s))))
    return out


def _arm_path(base, d, ln, out):
    pts = []
    for i in range(5):
        s = i / 4
        pts.append(
            base
            + d * ln * s
            + out * 0.1 * ln * s * s
            - Vector((0, 0, 0.07 * ln * s * s))
        )
    return pts


def _tent_path(spec, sgn):
    L, hh, hw = _dims(spec)
    ln = spec["shape"].get("tentacle_length", 0.26) * L
    x0 = XH * L - TENT_GAP
    y0, z0 = sgn * 0.19 * hw, -0.17 * hh
    n = 7
    pts = []
    run = ln * 0.96
    for i in range(n):
        s = i / (n - 1)
        pts.append(
            Vector(
                (
                    x0 + run * s,
                    y0 + sgn * 0.0012 * math.sin(math.pi * 1.4 * s),
                    z0 + 0.0014 * math.sin(math.pi * 1.1 * s + 0.4),
                )
            )
        )
    return pts


def model(spec):
    L, hh, hw = _dims(spec)
    parts = {}
    body = lib.loft(
        "body",
        _rings(spec, 20, 16),
        cap_front=(_dome(spec), 0, 0),
        cap_back=(BASE * L, 0, 0),
    )
    lib.subsurf(body, 1)
    parts["body"] = body
    # ---- fins: a wide oval skirt on each side of the mantle, outline in the fin's own XZ plane (z = outward) ----
    fw = spec["shape"].get("fin_width", 0.17) * L
    u0, u1 = U_FIN
    nroot, m = NFIN * 2, 9
    root = [
        (
            _x(u0 + (u1 - u0) * i / (nroot - 1)) * L,
            hw * _r(spec, u0 + (u1 - u0) * i / (nroot - 1)) * FIN_SINK,
        )
        for i in range(nroot)
    ]
    free = []
    for k in range(1, m + 1):
        t = k / (m + 1)  # rear -> front
        u = u1 - (u1 - u0) * t
        w = fw * math.sin(math.pi * t**0.85) ** 0.8
        free.append((_x(u) * L, hw * _r(spec, u) * FIN_SINK + w))
    th = 0.011 * L
    for side, sgn in (("finL", 1), ("finR", -1)):
        parts[side] = lib.flat_part(
            side,
            root + free,
            th,
            rot=(-sgn * math.pi / 2, 0, 0),
            root=nroot - 1,
            rings=3,
            smooth=2,
        )
    # ---- arms ----
    arm_r0 = 0.15 * hh
    for name, ph, base, d, ln, out in _arm_defs(spec):
        o = lib.tube(
            name,
            _arm_path(base, d, ln, out),
            [arm_r0 * k for k in (1, 0.92, 0.74, 0.5, 0.25)],
            segs=6,
        )
        lib.subsurf(o, 1)
        parts[name] = o
    # ---- the two long tentacles: thin stalk, flat club at the tip ----
    TENT_PATH.clear()
    for side, sgn in (("tentL", 1), ("tentR", -1)):
        path = _tent_path(spec, sgn)
        TENT_PATH[side] = path
        r = 0.078 * hh
        o = lib.tube(
            side,
            path,
            [r * k for k in (1.15, 0.9, 0.8, 0.8, 0.95, 1.7, 1.3)],
            segs=6,
        )
        lib.subsurf(o, 1)
        parts[side] = o
    # ---- eyes: shared STYLE eye, set in a pale ring so they read big on the short head ----
    eu = 0.095
    for side, sgn in (("eyeL", 1), ("eyeR", -1)):
        ex, ey = _x(eu) * L, sgn * hw * _r(spec, eu)
        parts[side] = lib.eye(
            side,
            2 * hh,
            (ex, ey * 0.95, 0.14 * hh),
            spec.get("eye", {}).get("ratio", 0.12),
            12,
        )
        ring = lib.sphere("ring" + side[-1], 0.0053, (ex, ey * 0.99, 0.14 * hh), 12)
        ring.scale = (1, 0.3, 1)
        parts["ring" + side[-1]] = ring
    # ---- mouth: dark slit at the centre of the crown, facing forward ----
    parts["mouth"] = lib.mouth(
        spec,
        (_dome(spec) - 0.0016, 0, 0.0),
        (1, 0, 0),
        2 * hh * 0.72,
        width=0.27,
        gape=0.1,
        protrude=0.55,
    )
    return parts


def material(spec, parts):
    L, hh, hw = _dims(spec)
    pal = spec["palette"]
    main = [lib.hex_rgba(c) for c in pal["main"]]
    acc = lib.hex_rgba(pal.get("accent", "#ff9f43"))
    pat = spec.get("pattern", {})
    m, nt, b = lib.principled("skin", main[0], 0.35, 0.4)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    # irregular blotches: voronoi cells on a noise-wobbled coordinate
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 90.0
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    sub = nt.nodes.new("ShaderNodeVectorMath")
    sub.operation = "SUBTRACT"
    nt.links.new(nz.outputs["Color"], sub.inputs[0])
    sub.inputs[1].default_value = (0.5, 0.5, 0.5)
    sc = nt.nodes.new("ShaderNodeVectorMath")
    sc.operation = "SCALE"
    sc.inputs["Scale"].default_value = 0.014
    nt.links.new(sub.outputs[0], sc.inputs[0])
    add = nt.nodes.new("ShaderNodeVectorMath")
    add.operation = "ADD"
    nt.links.new(tc.outputs["Object"], add.inputs[0])
    nt.links.new(sc.outputs[0], add.inputs[1])
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = pat.get("density", 7) / L
    nt.links.new(add.outputs[0], vor.inputs["Vector"])
    r = nt.nodes.new("ShaderNodeValToRGB")
    cr = r.color_ramp
    cr.interpolation = "CONSTANT"
    cr.elements[0].color = main[1] if len(main) > 1 else acc
    cr.elements[1].position = pat.get("spot_size", 0.28)
    cr.elements[1].color = main[0]
    nt.links.new(vor.outputs["Distance"], r.inputs[0])
    # darker back (dorsal tint)
    z_out, _ = lib.coord_along(nt, 2, 1.7 / hh, -0.35)
    clamp = nt.nodes.new("ShaderNodeMath")
    clamp.operation = "MULTIPLY"
    clamp.use_clamp = True
    clamp.inputs[1].default_value = 0.9
    nt.links.new(z_out, clamp.inputs[0])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    nt.links.new(clamp.outputs[0], mix.inputs["Factor"])
    nt.links.new(r.outputs[0], mix.inputs["A"])
    mix.inputs["B"].default_value = main[2] if len(main) > 2 else main[1]
    # orange chromatophore flecks
    fl = nt.nodes.new("ShaderNodeTexVoronoi")
    fl.inputs["Scale"].default_value = pat.get("density", 7) * 1.6 / L
    nt.links.new(add.outputs[0], fl.inputs["Vector"])
    fr = nt.nodes.new("ShaderNodeMath")
    fr.operation = "LESS_THAN"
    fr.inputs[1].default_value = pat.get("flecks", 0.5) * 0.3
    nt.links.new(fl.outputs["Distance"], fr.inputs[0])
    mix2 = nt.nodes.new("ShaderNodeMix")
    mix2.data_type = "RGBA"
    nt.links.new(fr.outputs[0], mix2.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], mix2.inputs["A"])
    mix2.inputs["B"].default_value = acc
    nt.links.new(mix2.outputs["Result"], b.inputs["Base Color"])

    fin_col = lib.hex_rgba(pal["fins"]) if pal.get("fins") else main[0]
    fm, fnt, fb = lib.principled("fin", fin_col, 0.4, 0.2)
    ftc = fnt.nodes.new("ShaderNodeTexCoord")
    fv = fnt.nodes.new("ShaderNodeTexVoronoi")
    fv.inputs["Scale"].default_value = 38.0 / L * 0.5
    fnt.links.new(ftc.outputs["Object"], fv.inputs["Vector"])
    fmk = fnt.nodes.new("ShaderNodeMath")
    fmk.operation = "LESS_THAN"
    fmk.inputs[1].default_value = 0.1
    fnt.links.new(fv.outputs["Distance"], fmk.inputs[0])
    fmx = fnt.nodes.new("ShaderNodeMix")
    fmx.data_type = "RGBA"
    fnt.links.new(fmk.outputs[0], fmx.inputs["Factor"])
    fmx.inputs["A"].default_value = fin_col
    fmx.inputs["B"].default_value = acc
    fnt.links.new(fmx.outputs["Result"], fb.inputs["Base Color"])
    ring_m, _, _ = lib.principled(
        "eye_ring", tuple(c * 0.9 for c in acc[:3]) + (1,), 0.35, 0.3
    )
    for n, o in parts.items():
        if o.data.materials:
            continue  # eyes and mouth come with their own material
        if n.startswith("fin"):
            o.data.materials.append(fm)
        elif n.startswith("ring"):
            o.data.materials.append(ring_m)
        else:
            o.data.materials.append(m)


# ---------------------------------------------------------------- rig
def _fin_stations(spec):
    L, hh, hw = _dims(spec)
    u0, u1 = U_FIN
    out = []
    for i in range(NFIN):
        ua = u0 + (u1 - u0) * i / NFIN
        ub = u0 + (u1 - u0) * (i + 1) / NFIN
        uc = (ua + ub) / 2
        out.append((ua, ub, uc))
    return out


def _spine_parent(spec, u):
    return (
        "root"
        if u < 0.3
        else "spine1"
        if u < 0.52
        else "spine2"
        if u < 0.78
        else "spine3"
    )


def _bones(spec):
    L, hh, hw = _dims(spec)
    X_ = lambda u: _x(u) * L  # noqa: E731
    bones = [
        ("root", (X_(0.3), 0, 0), (X_(0.17), 0, 0), None),
        ("head", (X_(0.17), 0, 0), (_dome(spec), 0, 0), "root"),
        ("spine1", (X_(0.3), 0, 0), (X_(0.52), 0, 0), "root"),
        ("spine2", (X_(0.52), 0, 0), (X_(0.78), 0, 0), "spine1"),
        ("spine3", (X_(0.78), 0, 0), (BASE * L, 0, 0), "spine2"),
    ]
    for side, sgn in (("L", 1), ("R", -1)):
        for i, (ua, ub, uc) in enumerate(_fin_stations(spec)):
            y = sgn * hw * _r(spec, uc) * FIN_SINK
            bones.append(
                (
                    f"fin{side}{i}",
                    (X_(ua), y, 0),
                    (X_(ub), y, 0),
                    _spine_parent(spec, uc),
                )
            )
    for name, ph, base, d, ln, out in _arm_defs(spec):
        bones.append((name, tuple(base), tuple(base + d * ln * 0.5), "head"))
    for side in ("tentL", "tentR"):
        p = TENT_PATH[side]
        bones.append((side + "1", tuple(p[0]), tuple(p[3]), "head"))
        bones.append((side + "2", tuple(p[3]), tuple(p[-1]), side + "1"))
    bones.append(lib.jaw_bone("head"))
    bones += lib.mouth_corner_bones()
    return bones


def _along(path, co):
    """Arc-length fraction (0..1) of the point on `path` nearest to co."""
    best, bs = 1e9, 0.0
    seg = [(b - a).length for a, b in zip(path, path[1:])]
    tot = sum(seg)
    acc = 0.0
    c = Vector(co)
    for i, (a, b) in enumerate(zip(path, path[1:])):
        ab = b - a
        t = max(0.0, min(1.0, (c - a).dot(ab) / max(ab.length_squared, 1e-12)))
        dist = (c - (a + ab * t)).length
        if dist < best:
            best, bs = dist, (acc + seg[i] * t) / tot
        acc += seg[i]
    return bs


def rig(spec, mesh):
    L, hh, hw = _dims(spec)
    X_ = lambda u: _x(u) * L  # noqa: E731
    arm = lib.armature(spec["id"] + "_rig", _bones(spec))
    stations = [
        (X_(0.08), "head"),
        (X_(0.22), "root"),
        (X_(0.42), "spine1"),
        (X_(0.64), "spine2"),
        (X_(0.92), "spine3"),
    ]
    fin_x = [(X_(uc), i) for i, (ua, ub, uc) in enumerate(_fin_stations(spec))]

    def wf(co, parts):
        for p in parts:
            if p.startswith("arm"):
                return {p: 1.0}
            if p.startswith("tent"):
                s = _along(TENT_PATH[p], co)
                t = min(max((s - 0.28) / 0.4, 0.0), 1.0)
                t = t * t * (3 - 2 * t)
                return {p + "1": 1 - t, p + "2": t}
            if p.startswith("fin"):
                side = p[3]
                w = lib.lerp_weights(co.x, [(x, f"fin{side}{i}") for x, i in fin_x])
                return w
            if p.startswith("eye") or p.startswith("ring"):
                return {"head": 1.0}
            if p == "mouth":
                return lib.mouth_weights(co)
        return lib.lerp_weights(co.x, stations)

    lib.skin(mesh, arm, wf)
    mouth = lib.empty("mouth", lib.MOUTHS[-1]["tip"], "head", arm)
    return arm, mouth


# ---------------------------------------------------------------- animation
CHAIN = ["spine1", "spine2", "spine3"]


def _w(kk, f, N, ph=0.0):
    return math.sin(2 * math.pi * kk * f / N + ph)


def _arm_axes(ph):
    """(radial, tangential) rotation axes for a crown arm at angle ph: radial turns it outward (+) / inward (-)."""
    d = Vector((0, math.cos(math.radians(ph)), math.sin(math.radians(ph))))
    out = Vector((1, 0, 0)).cross(d)  # tip moves along +d
    return tuple(out), tuple(d)


def _idle_pose(spec, f):
    mi = spec["motion"]["idle"]
    N, k = mi["frames"], mi["cycles"]
    amp = math.radians(mi.get("amp_deg", 18))
    lag = mi.get("chain_lag_frames", 5)
    rots = {}
    for i, bn in enumerate(CHAIN):  # the mantle barely bends: a slow tired sway
        rots[bn] = [(Z, 0.12 * amp * _w(k, f - lag * i, N))]
    rots["head"] = [(Z, -0.1 * amp * _w(k, f, N))]
    rots["root"] = [
        (Y, math.radians(3.0) * _w(1, f, N)),
        (X, math.radians(2.0) * _w(k, f, N, 1.1)),
    ]
    for side, sgn in (
        ("L", 1),
        ("R", -1),
    ):  # fin ripple: a wave from the front fin to the rear one
        for i in range(NFIN):
            rots[f"fin{side}{i}"] = [
                (X, sgn * 1.25 * amp * _w(2 * k, f, N, -0.85 * i + 0.4))
            ]
    for name, ph, *_ in _arm_defs(spec):
        a, t = _arm_axes(ph)
        j = int(name[3:])
        rots[name] = [
            (a, 0.55 * amp * _w(k, f - lag * (1 + j % 4), N, 0.7 * j)),
            (t, 0.35 * amp * _w(k, f - lag * (1 + j % 4), N, 0.7 * j + 1.4)),
        ]
    for side, sgn in (("tentL", 1), ("tentR", -1)):
        rots[side + "1"] = [
            (Z, sgn * 0.3 * amp * _w(k, f - lag, N, 0.5)),
            (Y, 0.25 * amp * _w(k, f - lag, N, 1.9)),
        ]
        rots[side + "2"] = [
            (Z, sgn * 0.5 * amp * _w(k, f - 2 * lag, N, 0.5)),
            (Y, 0.4 * amp * _w(k, f - 2 * lag, N, 1.9)),
        ]
    return rots


def _idle_locs(spec, f):
    mi = spec["motion"]["idle"]
    N, k = mi["frames"], mi["cycles"]
    L = spec["size"]["length_m"]
    return {
        "root": Vector(
            (0, 0, L * (0.03 * _w(1, f, N) + 0.01 * _w(k, f, N)))
        )  # slow hover bob, zero at f=0
    }


def _ip(keys, t):
    """Eased interpolation through (t, value) keys."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (ta, va), (tb, vb) in zip(keys, keys[1:]):
        if ta <= t <= tb:
            s = (t - ta) / (tb - ta)
            return va + (vb - va) * s * s * (3 - 2 * s)
    return keys[-1][1]


def animate(spec, arm):
    L, hh, hw = _dims(spec)
    acts = []
    mi = spec["motion"]["idle"]
    N = mi["frames"]
    idle = lib.new_action(arm, "idle")
    for f in range(0, N + 1):
        lib.key_pose(arm, 1 + f, _idle_pose(spec, f), _idle_locs(spec, f))
    lib.ease_all(idle)
    acts.append(idle)
    acts.append(_feed(spec, arm))
    acts.append(_sulk(spec, arm))
    return acts


def _feed(spec, arm):
    """drift back and gather the arms, dart forward and shoot the tentacles, arms close, two chews, fins fluttering, settle.
    Every bone is keyed each frame as the idle frame-0 pose plus moves that are zero at t=0 and t=1."""
    L, hh, hw = _dims(spec)
    mi, mf = spec["motion"]["idle"], spec["motion"]["feed"]
    M = mf["frames"]
    reach = mf.get("reach_ratio", 0.2) * L
    amp = math.radians(mi.get("amp_deg", 18))
    base = _idle_pose(spec, 0)
    feed = lib.new_action(arm, "feed")
    back = [
        (0, 0),
        (0.18, -0.3),
        (0.22, -0.3),
        (0.34, 1.0),
        (0.5, 0.97),
        (0.62, 0.9),
        (0.8, 0.55),
        (1.0, 0),
    ]
    gather = [
        (0, 0),
        (0.2, 1.0),
        (0.3, 1.0),
        (0.4, 1.45),
        (0.62, 1.45),
        (0.8, 0.5),
        (1.0, 0),
    ]
    shoot = [
        (0, 0),
        (0.2, 0),
        (0.26, 0.15),
        (0.34, 1.0),
        (0.42, 0.9),
        (0.55, 0.3),
        (0.7, 0.15),
        (0.85, 0),
        (1.0, 0),
    ]
    pitch = [(0, 0), (0.18, -6), (0.3, 4), (0.5, 0), (1.0, 0)]
    for f in range(0, M + 1):
        t = f / M
        env = math.sin(math.pi * t) ** 2
        rots = {bn: list(v) for bn, v in base.items()}
        g = _ip(gather, t)
        for name, ph, *_ in _arm_defs(spec):
            a, tg = _arm_axes(ph)
            rots[name] = rots[name] + [(a, -math.radians(GATHER_DEG) * g)]
        sh = _ip(shoot, t)
        for side in ("tentL", "tentR"):
            rots[side + "1"] = rots[side + "1"] + [(Y, math.radians(-4) * sh)]
        rots["root"] = rots["root"] + [(Y, math.radians(_ip(pitch, t)))]
        for side, sgn in (("L", 1), ("R", -1)):  # fins flutter harder through the dart
            for i in range(NFIN):
                rots[f"fin{side}{i}"] = rots[f"fin{side}{i}"] + [
                    (
                        X,
                        sgn
                        * 0.5
                        * amp
                        * env
                        * math.sin(2 * math.pi * 5 * t - 0.85 * i),
                    )
                ]
        lib.key_pose(arm, 1 + f, rots, {"root": Vector((_ip(back, t) * reach, 0, 0))})
        for side in ("tentL", "tentR"):
            pb = arm.pose.bones[side + "1"]
            pb.scale = Vector((1, 1 + 0.6 * sh, 1))
            pb.keyframe_insert("scale", frame=1 + f)
            pb.scale = Vector((1, 1, 1))
    lib.key_mouth(
        arm,
        [
            (0.0, 0),
            (0.36, 0),
            (0.42, 1.0),
            (0.5, 0),
            (0.56, 0),
            (0.62, 0.8),
            (0.68, 0),
            (0.74, 0),
            (0.79, 0.4),
            (0.84, 0),
            (1.0, 0),
        ],
        frames=M,
    )
    lib.ease_all(feed)
    return feed


def _sulk(spec, arm):
    """A sagging hover: the whole squid tilts nose-down, the arm crown hangs limp, fins clamped to the flanks and barely
    rippling, sunk a little, mouth corners down. Whole cycles only."""
    L, hh, hw = _dims(spec)
    mi, ms = spec["motion"]["idle"], spec["motion"]["sulk"]
    N, k = ms["frames"], ms["cycles"]
    amp = math.radians(mi.get("amp_deg", 18)) * ms.get("energy", 0.3)
    droop = math.radians(max(ms.get("droop_deg", 30), 30))
    act = lib.new_action(arm, "sulk")
    for f in range(0, N + 1):
        rots = {
            bn: [(Z, 0.2 * amp * _w(k, f - 4 * i, N)), (Y, -droop * 0.06)]
            for i, bn in enumerate(CHAIN)
        }
        rots["root"] = [(Y, droop + math.radians(1.5) * _w(1, f, N))]
        rots["head"] = [(Y, droop * 0.3)]
        for side, sgn in (("L", 1), ("R", -1)):
            for i in range(NFIN):
                rots[f"fin{side}{i}"] = [
                    (X, sgn * (-math.radians(48) + 0.12 * amp * _w(k, f - 3 * i, N)))
                ]
        for name, ph, *_ in _arm_defs(spec):
            a, t = _arm_axes(ph)
            j = int(name[3:])
            rots[name] = [
                (Y, math.radians(24)),
                (a, -math.radians(6) + 0.2 * amp * _w(k, f - 3 * (j % 4), N, 0.7 * j)),
            ]
        for side in ("tentL", "tentR"):
            rots[side + "1"] = [(Y, math.radians(18) + 0.1 * amp * _w(k, f - 4, N))]
            rots[side + "2"] = [(Y, math.radians(14))]
        locs = {"root": Vector((0, 0, -L * (0.05 + 0.008 * _w(1, f, N))))}
        locs.update(lib.frown_locs(ms.get("frown", 1.0)))
        lib.key_pose(arm, 1 + f, rots, locs)
    lib.ease_all(act)
    return act
