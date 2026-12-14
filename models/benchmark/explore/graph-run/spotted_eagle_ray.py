"""Based on: graph_example.py (skeleton-graph builder), spec spotted_eagle_ray.
Spotted eagle ray: flat diamond disc, pointed wings that flap in a rolling wave, head and duck-bill snout ahead of the
wings, white spots on a dark back, white belly, very long whip tail with a tiny dorsal at its base. Chains:
body (bill -> head -> disc -> tail root), wing (mirrored, 3 bones), tail (whip, 4 bones). Lengths are x L."""

import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "shared", "blender"))
import graph  # noqa: E402
import lib  # noqa: E402

HAS_FINS = True  # the tiny dorsal

CHAINS = [
    {  # bill tip -> head (raised) -> disc centre -> tail root
        "name": "body",
        "pts": [[0.5, 0, -0.008], [0.44, 0, -0.005], [0.36, 0, 0.02], [0.22, 0, 0.018], [0.04, 0, 0.012], [-0.12, 0, 0.0]],
        "r": [[0.045, 0.009], [0.064, 0.012], [0.075, 0.042], [0.09, 0.05], [0.085, 0.042], [0.03, 0.02]],
        "e": [2.6, 2.6, 2, 2, 2, 2],
        "bones": 3,
        "bone_names": ["head", "spine1", "spine2"],
    },
    {  # wing: root hides in the disc, tip is a point; ry = half chord, rz = half thickness
        "name": "wing",
        "mirror": True,
        "parent": "body",
        "pts": [[0.085, 0.03, 0.006], [0.0575, 0.12, 0.004], [0.025, 0.24, 0.0], [0.0075, 0.33, -0.004], [-0.004, 0.395, -0.008]],
        "r": [[0.2, 0.03], [0.162, 0.019], [0.1, 0.013], [0.043, 0.008], [0.008, 0.004]],
        "e": 2,
        "bones": 3,
    },
    {  # whip tail: long, thin, tapering
        "name": "tail",
        "parent": "body",
        "pts": [[-0.1, 0, 0.0], [-0.22, 0, -0.004], [-0.34, 0, -0.008], [-0.43, 0, -0.008], [-0.495, 0, -0.006]],
        "r": [0.016, 0.012, 0.009, 0.007, 0.005],
        "bones": 4,
    },
]
WING = ["wing1", "wing2", "wing3"]
TAIL = ["tail1", "tail2", "tail3", "tail4"]


def model(spec):
    L = spec["size"]["length_m"]
    parts = {"body": graph.body(spec, CHAINS, voxel=1 / 120, fillet=10)}
    th = 0.014 * L
    base = [(-0.1, 0.008), (-0.18, 0.008)]
    edge = [(-0.19, 0.02), (-0.165, 0.032), (-0.125, 0.02)]
    parts["dorsal"] = lib.flat_part("dorsal", [(x * L, z * L) for x, z in base + edge], th, root=1)
    for side, s in (("eyeL", 1), ("eyeR", -1)):
        parts[side] = lib.eye(side, 0.16 * L, (0.36 * L, s * 0.073 * L, 0.03 * L), spec.get("eye", {}).get("ratio", 0.1))
    parts["mouth"] = lib.mouth(spec, (0.497 * L, 0, -0.007 * L), (1, 0, 0), 0.16 * L, width=0.6, gape=0.12, protrude=0.45)
    return parts


def material(spec, parts):
    L = spec["size"]["length_m"]
    pal, pat = spec["palette"], spec.get("pattern", {})
    main = [lib.hex_rgba(c) for c in pal["main"]]
    rough, coat = lib.gloss_from_spec(spec)
    dark = (0.035, 0.12, 0.26, 1.0)  # deeper, more saturated navy than the palette swatch: the coat sheen washes it out
    m, nt, b = lib.principled("skin", dark, rough, coat)
    # white spots on the back: 2D voronoi on the top view (x, y), so they stay round discs on the flat disc
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(sep.outputs[0], comb.inputs[0])
    nt.links.new(sep.outputs[1], comb.inputs[1])
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "F1"
    vor.inputs["Scale"].default_value = 1.6 * pat.get("density", 13) / L
    vor.inputs["Randomness"].default_value = 1.0
    nt.links.new(comb.outputs[0], vor.inputs["Vector"])
    r = pat.get("spot_size", 0.23)
    ramp = nt.nodes.new("ShaderNodeMapRange")  # distance < r -> 1 (spot), soft 1px edge
    ramp.inputs["From Min"].default_value = r + 0.03
    ramp.inputs["From Max"].default_value = r - 0.02
    nt.links.new(vor.outputs["Distance"], ramp.inputs["Value"])
    # keep spots off the tail and the bill tip (u along the body)
    spot = lib.hex_rgba(pal["main"][2])
    belly = main[1]
    mix1 = nt.nodes.new("ShaderNodeMix")
    mix1.data_type = "RGBA"
    nt.links.new(ramp.outputs[0], mix1.inputs["Factor"])
    mix1.inputs["A"].default_value = dark
    mix1.inputs["B"].default_value = spot
    # belly: surface facing down (geometry normal z < 0) is white, with a wobbly edge along the disc rim
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    nsep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Normal"], nsep.inputs[0])
    bm = nt.nodes.new("ShaderNodeMapRange")
    bm.inputs["From Min"].default_value = 0.05
    bm.inputs["From Max"].default_value = -0.25
    nt.links.new(nsep.outputs[2], bm.inputs["Value"])
    mix2 = nt.nodes.new("ShaderNodeMix")
    mix2.data_type = "RGBA"
    nt.links.new(bm.outputs[0], mix2.inputs["Factor"])
    nt.links.new(mix1.outputs["Result"], mix2.inputs["A"])
    mix2.inputs["B"].default_value = belly
    # tail: dark grey-blue all round (x < -0.12 L): blend toward the main colour
    u, _ = lib.coord_along(nt, 0, -1 / (0.06 * L), -2.0)  # 0 at x=-0.12 L .. 1 at x=-0.18 L
    tm = nt.nodes.new("ShaderNodeMapRange")
    tm.inputs["From Min"].default_value = 0.0
    tm.inputs["From Max"].default_value = 1.0
    nt.links.new(u, tm.inputs["Value"])
    clampm = nt.nodes.new("ShaderNodeMix")
    clampm.data_type = "RGBA"
    nt.links.new(tm.outputs[0], clampm.inputs["Factor"])
    nt.links.new(mix2.outputs["Result"], clampm.inputs["A"])
    clampm.inputs["B"].default_value = dark
    nt.links.new(clampm.outputs["Result"], b.inputs["Base Color"])
    fm, _, _ = lib.principled("fin", dark, rough, 0.2)
    for n, o in parts.items():
        if not o.data.materials:
            o.data.materials.append(m if n == "body" else fm)


def rig(spec, mesh):
    jaw = [lib.jaw_bone("head")] + lib.mouth_corner_bones()
    return graph.rig(
        spec,
        mesh,
        CHAINS,
        root_at=(0.1, 0, 0),
        extra_bones=jaw,
        part_bones={"eyeL": {"head": 1}, "eyeR": {"head": 1}, "mouth": "mouth", "dorsal": {"tail1": 1}},
    )


def animate(spec, arm):
    mi = spec["motion"]["idle"]
    k, amp = mi["cycles"], math.radians(mi.get("amp_deg", 17))
    lag = mi.get("chain_lag_frames", 3)

    def idle(f, N):
        rots = {}
        for side, bones in ((1, [b + "L" for b in WING]), (-1, [b + "R" for b in WING])):
            graph.flap(rots, bones, side, f, N, k, 0.55 * amp, lag)
            for bn in bones:  # held slightly raised: the downstroke stays near the body line
                rots[bn].append((graph.X, side * math.radians(7)))
        graph.wave(rots, ["spine1", "spine2"], f, N, k, 0.25 * amp, graph.Y, lag, 1.2, math.pi)  # body rides the beat
        graph.wave(rots, TAIL, f, N, k, 0.55 * amp, graph.Z, lag + 2, 1.25)  # lazy S in the whip
        rots["head"] = [(graph.Y, -0.18 * amp * math.sin(2 * math.pi * k * f / N + 0.6))]
        return rots

    fold = {}
    for side, s in (("L", -1), ("R", 1)):  # wings droop like a closed cloak (rotation about X: +Y wing down = negative)
        for b, d in zip(WING, (22, 16, 12)):
            fold[b + side] = s * d
    acts = graph.animate(spec, arm, idle, {"droop_deg": 30, "fold": fold, "bob": 0.02})
    return [acts[0], _feed(spec, arm, idle), acts[2]]


def _feed(spec, arm, idle):
    """Replaces graph's generic feed: wings flare up, one hard downstroke drives the body forward and the nose down,
    two bites with the bill at the sand, wings settle."""
    import bpy
    from mathutils import Vector

    bpy.data.actions.remove(bpy.data.actions["feed"])
    L = spec["size"]["length_m"]
    mf = spec["motion"]["feed"]
    M = mf["frames"]
    reach = mf.get("reach_ratio", 0.12) * L
    N = spec["motion"]["idle"]["frames"]
    base = idle(0, N)
    act = lib.new_action(arm, "feed")
    share = (0.5, 0.3, 0.2)
    #    t     dx     pitch  wing (deg, + up)
    beats = [(0.0, 0, 0, 0), (0.14, -0.3, -5, 34), (0.24, -0.4, -8, 42), (0.36, 1.0, 14, -30), (0.44, 1.0, 16, -14),
             (0.52, 0.95, 8, 0), (0.6, 0.95, 16, -8), (0.68, 0.9, 7, 0), (0.82, 0.5, 3, 6), (1.0, 0, 0, 0)]
    for t, dx, pitch, wing in beats:
        rots = {b: list(v) for b, v in base.items()}
        rots["root"] = rots.get("root", []) + [(graph.Y, math.radians(pitch * 0.9))]
        rots["head"] = rots.get("head", []) + [(graph.Y, math.radians(pitch * 0.9))]
        for side, sg in (("L", 1), ("R", -1)):
            for b, sh in zip(WING, share):
                rots[b + side] = rots.get(b + side, []) + [(graph.X, sg * math.radians(wing * sh * 1.6))]
        for i, bn in enumerate(TAIL):
            rots[bn] = rots.get(bn, []) + [(graph.Z, math.radians(6 * (i + 1)) * (0 if t in (0.0, 1.0) else 1 if t < 0.3 else -1 if t < 0.6 else 0))]
        lib.key_pose(arm, 1 + round(t * M), rots, {"root": Vector((dx * reach, 0, 0))})
    lib.key_mouth(arm, [(0, 0), (0.28, 0), (0.36, 1), (0.46, 1), (0.52, 0), (0.56, 0), (0.62, 1), (0.7, 0), (1, 0)], frames=M)
    lib.ease_all(act)
    return act
