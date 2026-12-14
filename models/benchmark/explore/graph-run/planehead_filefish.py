"""Archetype: planehead_filefish: a deep, leaf-shaped, side-compressed reef fish with one tall raked dorsal spine above
the eye, soft dorsal/anal fins that ripple, a rounded tail with a warm wash and a small upturned mouth.
Built on the skeleton-graph builder (shared/blender/graph.py): the body and the dorsal spine are two chains unioned by
graph.body(); graph.rig() makes and skins the bones; graph.animate() adds feed around this file's own idle (sulk is
local: the spine folds about the Y axis, which graph's `fold` cannot do).
Spec fields used: size.{length_m,height_ratio,width_ratio}, shape.profile, parts.spine.height_ratio, palette, pattern,
motion.idle/sulk. Head +X, up +Z, lengths x body length L."""

import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "shared", "blender"))
import bpy  # noqa: E402
import graph  # noqa: E402
import lib  # noqa: E402
from mathutils import Vector  # noqa: E402

NOSE, BASE = 0.5, -0.3  # body spans x = +0.5L (nose) ... -0.3L (tail base); the tail fin reaches ~-0.52L
TAIL_X = BASE
DEFAULT_PROFILE = [[0, 0], [0.03, 0.3], [0.1, 0.62], [0.22, 0.86], [0.36, 1], [0.5, 0.96], [0.64, 0.8], [0.78, 0.55], [0.9, 0.36], [1, 0.3]]
SNOUT_Z = [0.045, 0.04, 0.025, 0.005]  # centre line lifts toward the nose: the snout points a little up


def _dims(spec):
    s = spec["size"]
    hh = s.get("height_ratio", 0.6) / 2  # half depth (x L)
    return hh, hh * s.get("width_ratio", 0.35)


def _prof(spec):
    return spec.get("shape", {}).get("profile", DEFAULT_PROFILE)


def _r(spec, x):
    """Body half-depth fraction (0..1 of max) at x (x L), same smoothstep blend the chain uses between nodes."""
    u = (NOSE - x) / (NOSE - BASE)
    p = _prof(spec)
    for (ua, ra), (ub, rb) in zip(p, p[1:]):
        if ua <= u <= ub:
            t = (u - ua) / (ub - ua or 1)
            return ra + (rb - ra) * t * t * (3 - 2 * t)
    return p[-1][1]


def chains(spec):
    hh, hw = _dims(spec)
    sp = spec["parts"]["spine"]["height_ratio"]
    prof = _prof(spec)
    pts, rr, ee = [], [], []
    for i, (u, r) in enumerate(prof):
        z = SNOUT_Z[i] if i < len(SNOUT_Z) else 0.0
        pts.append([NOSE + (BASE - NOSE) * u, 0, z])
        rr.append([max(hw * r, 0.012), max(hh * r, 0.012)])
        ee.append(2.0 if i in (0, len(prof) - 1) else 1.8)
    top = hh * _r(spec, 0.31)
    tip_z = top + sp
    return [
        {
            "name": "body",
            "pts": pts,
            "r": rr,
            "e": ee,
            "bones": 4,
            "bone_names": ["head", "spine1", "spine2", "spine3"],
        },
    ]


def model(spec):
    L = spec["size"]["length_m"]
    hh, hw = _dims(spec)
    parts = {"body": graph.body(spec, chains(spec), voxel=1 / 80, fillet=6)}
    th = 0.014 * L
    sp = spec["parts"]["spine"]["height_ratio"]
    z0 = hh * _r(spec, 0.31) - 0.045
    sx = [(0.34, z0), (0.275, z0), (0.235, z0 + 0.45 * sp), (0.14, z0 + 0.045 + sp), (0.215, z0 + 0.75 * sp), (0.27, z0 + 0.5 * sp), (0.315, z0 + 0.25 * sp)]
    parts["dspine"] = lib.flat_part("dspine", [(x * L, z * L) for x, z in sx], th * 1.5, root=1, edge=0.25, smooth=2)
    # soft dorsal / anal fins: root chain sunk into the body, a rounded free edge
    dx = [0.02, -0.07, -0.16, -0.26]
    droot = [(x * L, (hh * _r(spec, x) - 0.012) * L) for x in dx]
    dedge = [(-0.285 * L, 0.2 * L), (-0.22 * L, 0.262 * L), (-0.12 * L, 0.292 * L), (-0.02 * L, 0.3 * L), (0.05 * L, 0.27 * L)]
    parts["dorsal"] = lib.flat_part("dorsal", droot + dedge, th, root=3)
    ax = [0.04, -0.06, -0.16, -0.26]
    aroot = [(x * L, -(hh * _r(spec, x) - 0.012) * L) for x in ax]
    aedge = [(-0.285 * L, -0.19 * L), (-0.22 * L, -0.25 * L), (-0.12 * L, -0.28 * L), (-0.02 * L, -0.285 * L), (0.07 * L, -0.255 * L)]
    parts["anal"] = lib.flat_part("anal", aroot + aedge, th, root=3)
    tail = [(0.05, -0.075), (0.05, 0.075), (-0.05, 0.125), (-0.13, 0.14), (-0.2, 0.09), (-0.225, 0.0), (-0.2, -0.09), (-0.13, -0.14), (-0.05, -0.125)]
    parts["tail"] = lib.flat_part("tail", [(x * L, z * L) for x, z in tail], th * 1.1, at=(TAIL_X * L, 0, 0), root=1)
    for side, s in (("pecL", 1), ("pecR", -1)):
        sh = [(0, -0.03), (0, 0.03), (-0.05, 0.05), (-0.11, 0.025), (-0.105, -0.02), (-0.05, -0.045)]
        parts[side] = lib.flat_part(side, [(x * L, z * L) for x, z in sh], th * 0.8, at=(0.19 * L, s * 0.098 * L, -0.05 * L), rot=(s * 0.35, 0, 0), root=1)
    ez = 0.085
    for side, s in (("eyeL", 1), ("eyeR", -1)):
        ex = 0.345
        ry = hw * _r(spec, ex) * math.sqrt(max(1 - (ez / (hh * _r(spec, ex))) ** 2, 0.1))
        parts[side] = lib.eye(side, spec["size"]["height_ratio"] * L, (ex * L, s * ry * 0.93 * L, ez * L), spec.get("eye", {}).get("ratio", 0.1))
    parts["mouth"] = lib.mouth(spec, (0.497 * L, 0, 0.04 * L), (0.9, 0, 0.45), 0.2 * L, width=0.36, gape=0.11, protrude=0.15)
    return parts


def material(spec, parts):
    L = spec["size"]["length_m"]
    pal = spec["palette"]
    main = [lib.hex_rgba(c) for c in pal["main"]]
    acc = lib.hex_rgba(pal["accent"])
    m, nt, b = lib.principled("skin", main[0], 0.35, 0.35)
    # mottle: blotches of sand-tan and pale green on olive, from one noise (feature size from pattern.scale per L)
    sc = spec.get("pattern", {}).get("scale", 16)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = sc / L * 0.2
    nz.inputs["Detail"].default_value = 1
    nz.inputs["Distortion"].default_value = 0.2
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    stops = [(0, main[0]), (0.34, main[2]), (0.4, main[0]), (0.55, main[1]), (0.64, main[0])]
    blot = lib.constant_ramp(nt, nz.outputs["Fac"], stops)
    # paler belly
    z_out, _ = lib.coord_along(nt, 2, -1 / (0.16 * L), -0.55)
    bm = nt.nodes.new("ShaderNodeValToRGB")
    bm.color_ramp.elements[1].color = (0.65, 0.65, 0.65, 1)
    nt.links.new(z_out, bm.inputs[0])
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    mx.inputs[0].default_value = 0.0
    nt.links.new(bm.outputs[0], mx.inputs[0])
    nt.links.new(blot, mx.inputs[6])
    mx.inputs[7].default_value = main[1]
    nt.links.new(graph.grain(nt, mx.outputs[2], L, 110, 0.18), b.inputs["Base Color"])
    fin = lib.hex_rgba(pal.get("fins", pal["main"][0]))
    fm, fnt, fb = lib.principled("fin", fin, 0.4, 0.2)
    wv = fnt.nodes.new("ShaderNodeTexWave")
    wv.wave_type = "BANDS"
    wv.bands_direction = "X"
    wv.inputs["Scale"].default_value = 14 / L
    wv.inputs["Distortion"].default_value = 1.5
    ftc = fnt.nodes.new("ShaderNodeTexCoord")
    fnt.links.new(ftc.outputs["Object"], wv.inputs["Vector"])
    fr = fnt.nodes.new("ShaderNodeValToRGB")
    fr.color_ramp.elements[0].color = tuple(c * 0.6 for c in fin[:3]) + (1,)
    fr.color_ramp.elements[1].color = fin
    fr.color_ramp.elements[0].position = 0.35
    fr.color_ramp.elements[1].position = 0.6
    fnt.links.new(wv.outputs["Fac"], fr.inputs[0])
    fnt.links.new(fr.outputs[0], fb.inputs["Base Color"])
    # tail: fin colour washing into the accent orange toward its free edge
    tm, tnt, tb = lib.principled("tail", fin, 0.4, 0.2)
    u, _ = lib.coord_along(tnt, 0, -1 / (0.22 * L), -0.3 / 0.22)
    tr = tnt.nodes.new("ShaderNodeValToRGB")
    tr.color_ramp.elements[0].color = fin
    tr.color_ramp.elements[1].color = acc
    tnt.links.new(u, tr.inputs[0])
    tnt.links.new(tr.outputs[0], tb.inputs["Base Color"])
    for n, o in parts.items():
        if o.data.materials:
            continue
        o.data.materials.append(m if n == "body" else tm if n == "tail" else fm)


def _fins():
    """Soft-fin ripple bones along the dorsal and anal fin bases (x L, z L), roll about X."""
    return {
        "fd": [(0.0, 0.0), (-0.1, 0.0), (-0.21, 0.0)],
        "fa": [(0.0, 0.0), (-0.1, 0.0), (-0.21, 0.0)],
    }


def rig(spec, mesh):
    L = spec["size"]["length_m"]
    hh, hw = _dims(spec)
    bones = [lib.jaw_bone("head")] + lib.mouth_corner_bones()
    for side, s in (("pecL", 1), ("pecR", -1)):
        bones.append((side, (0.2 * L, s * 0.095 * L, -0.04 * L), (0.1 * L, s * 0.11 * L, -0.04 * L), "spine1"))
    z0 = hh * _r(spec, 0.31) - 0.045
    bones.append(("dspine", (0.31 * L, 0, z0 * L), (0.14 * L, 0, (z0 + 0.045 + spec["parts"]["spine"]["height_ratio"]) * L), "spine1"))
    bones.append(("tail", (TAIL_X * L, 0, 0), ((TAIL_X - 0.2) * L, 0, 0), "spine3"))
    fx = [0.0, -0.1, -0.21]
    for k, x in enumerate(fx):
        par = "spine2" if x > -0.1 else "spine3"
        zt = (hh * _r(spec, x) - 0.012) * L
        bones.append((f"fd{k + 1}", (x * L, 0, zt), ((x - 0.03) * L, 0, zt + 0.08 * L), par))
        bones.append((f"fa{k + 1}", (x * L, 0, -zt), ((x - 0.03) * L, 0, -zt - 0.08 * L), par))
    body_st = [(0.2 * L, "spine1"), (0.0, "spine2"), (-0.2 * L, "spine3")]

    def fin_w(co, kind):
        w = lib.lerp_weights(co.x, [(x * L, f"{kind}{k + 1}") for k, x in enumerate(fx)])
        base = (hh * _r(spec, co.x / L) - 0.012) * L * (1 if kind == "fd" else -1)
        h = min(max(abs(co.z - base) / (0.06 * L), 0.0), 1.0)
        h = h * h * (3 - 2 * h)
        out = {k: v * h for k, v in w.items()}
        for k, v in lib.lerp_weights(co.x, body_st).items():
            out[k] = out.get(k, 0) + v * (1 - h)
        return out

    def extra(wf):
        def wf2(co, parts):
            if "dorsal" in parts:
                return fin_w(co, "fd")
            if "anal" in parts:
                return fin_w(co, "fa")
            if "dspine" in parts:
                h = min(max((co.z / L - z0 - 0.03) / 0.08, 0.0), 1.0)
                return {"dspine": h, "spine1": 1 - h}
            if "tail" in parts:
                return lib.lerp_weights(co.x, [(TAIL_X * L, "spine3"), ((TAIL_X - 0.12) * L, "tail")])
            if parts & {"pecL", "pecR"}:
                p = "pecL" if "pecL" in parts else "pecR"
                return {p: 0.9, "spine1": 0.1}
            return wf(co, parts)

        return wf2

    orig = lib.skin
    lib.skin = lambda m, a, wf: orig(m, a, extra(wf))  # graph.rig has no per-vertex part weights: wrap them in
    try:
        return graph.rig(
            spec, mesh, chains(spec), root_at=(0.1, 0, 0), extra_bones=bones,
            part_bones={"eyeL": {"head": 1}, "eyeR": {"head": 1}, "mouth": "mouth"},
        )
    finally:
        lib.skin = orig


FINS_D, FINS_A = ["fd1", "fd2", "fd3"], ["fa1", "fa2", "fa3"]


def _idle(spec):
    mi = spec["motion"]["idle"]
    k, amp, lag = mi["cycles"], math.radians(mi.get("amp_deg", 8)), mi.get("chain_lag_frames", 3)

    def idle(f, N):
        rots = {}
        graph.wave(rots, ["spine2", "spine3", "tail"], f, N, k, 1.5 * amp, graph.Z, lag, 1.35)
        rots["head"] = [(graph.Z, -0.25 * amp * math.sin(2 * math.pi * k * f / N))]
        # drifting leaf: a slow nose-up pause (one cycle), a gentle roll rocking
        pause = 0.5 - 0.5 * math.cos(2 * math.pi * f / N)
        rots["root"] = [(graph.Y, -math.radians(13) * pause), (graph.X, math.radians(3) * math.sin(2 * math.pi * k * f / N + 0.8))]
        for fins in (FINS_D, FINS_A):  # soft fins ripple front to back
            graph.wave(rots, fins, f, N, 2 * k, math.radians(34), graph.X, lag * 1.3, 1.0)
        for side, s in (("pecL", 1), ("pecR", -1)):
            rots[side] = [(graph.Z, s * math.radians(17) * math.sin(2 * math.pi * 3 * k * f / N))]
        return rots

    return idle


def animate(spec, arm):
    idle = _idle(spec)
    acts = graph.animate(spec, arm, idle, plan={"bob": 0.02})
    bpy.data.actions.remove(acts.pop())  # graph's generic sulk: replaced below (spine fold needs the Y axis)
    acts.append(_sulk(spec, arm, idle))
    return acts


def _sulk(spec, arm, idle):
    """Limp leaf: nose sags, spine folds flat back along the body, pecs clamped, fins and tail barely stir, body sinks."""
    L = spec["size"]["length_m"]
    ms, mi = spec["motion"]["sulk"], spec["motion"]["idle"]
    S, ks, N = ms["frames"], ms.get("cycles", 1), mi["frames"]
    droop = math.radians(max(ms.get("droop_deg", 30), 30))
    energy = ms.get("energy", 0.3)
    act = lib.new_action(arm, "sulk")
    w = lambda f, ph=0: math.sin(2 * math.pi * f / S + ph)  # noqa: E731
    for f in range(S + 1):
        g = (f * N * ks / S) % N
        rots = {b: [(ax, a * energy) for ax, a in v] for b, v in idle(g, N).items()}
        rots["root"] = [(graph.Y, droop + math.radians(1.5) * w(f))]
        rots["head"] = [(graph.Y, droop * 0.3)]
        rots["dspine"] = [(graph.Y, -math.radians(62) + math.radians(2) * w(f, 1))]
        for bn in ("spine3", "tail"):
            rots[bn] = rots.get(bn, []) + [(graph.Y, -droop * 0.15)]
        for side, s in (("pecL", 1), ("pecR", -1)):
            rots[side] = [(graph.Z, s * math.radians(20) + s * math.radians(2) * w(f))]
        locs = {"root": Vector((0, 0, -L * (0.05 + 0.01 * w(f))))}
        locs.update(lib.frown_locs(ms.get("frown", 1.0)))
        lib.key_pose(arm, 1 + f, rots, locs)
    lib.ease_all(act)
    return act
