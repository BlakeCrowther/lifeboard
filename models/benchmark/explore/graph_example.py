"""Example skeleton-graph archetype (exploration prototype): a small banded reef fish, built from chains.

Copy it as models/creature/archetypes/<id>.py and change CHAINS, the fins, eyes, mouth, material and idle motion.
The body is not lofted by hand: graph.body() unions the chains, graph.rig() makes and skins the bones, graph.animate()
adds feed and sulk around the archetype's own idle. Lengths are x body length L; head at +X, up +Z."""

import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "shared", "blender"))
import graph  # noqa: E402
import lib  # noqa: E402

HAS_FINS = True

# one chain for the whole body, nose -> tail base. r = [half width, half height]; e < 2 makes the section keeled.
CHAINS = [
    {
        "name": "body",
        "pts": [[0.5, 0, -0.01], [0.42, 0, 0.0], [0.26, 0, 0.01], [0.05, 0, 0.01], [-0.15, 0, 0.0], [-0.3, 0, 0.0]],
        "r": [[0.02, 0.03], [0.09, 0.13], [0.13, 0.2], [0.13, 0.21], [0.09, 0.14], [0.035, 0.06]],
        "e": [2, 2, 1.8, 1.8, 1.8, 2],
        "bones": 4,
        "bone_names": ["head", "spine1", "spine2", "spine3"],
        "relief": {"type": "granular", "amp": 0.0015, "scale": 60},
    },
]
TAIL_X = -0.3  # where the tail fin joins (x L)
BODY_H = 0.42  # full body height (x L), the eye size reference


def model(spec):
    L = spec["size"]["length_m"]
    parts = {"body": graph.body(spec, CHAINS, voxel=1 / 110, fillet=3)}
    th = 0.012 * L
    tail = [(0.04, -0.05), (0.04, 0.05), (-0.08, 0.13), (-0.2, 0.11), (-0.17, 0.0), (-0.2, -0.11), (-0.08, -0.13)]
    parts["tail"] = lib.flat_part("tail", [(x * L, z * L) for x, z in tail], th, at=(TAIL_X * L, 0, 0), root=1)
    dorsal_base = [(0.2, 0.15), (-0.22, 0.1)]
    dorsal_edge = [(-0.26, 0.2), (-0.05, 0.27), (0.18, 0.23)]
    parts["dorsal"] = lib.flat_part("dorsal", [(x * L, z * L) for x, z in dorsal_base + dorsal_edge], th, root=1)
    for side, s in (("pecL", 1), ("pecR", -1)):
        shape = [(0, -0.02), (0, 0.02), (-0.06, 0.05), (-0.13, 0.03), (-0.12, -0.02)]
        parts[side] = lib.flat_part(
            side, [(x * L, z * L) for x, z in shape], th * 0.8, at=(0.2 * L, s * 0.12 * L, -0.04 * L), rot=(s * 0.5, 0, 0), root=1
        )
    for side, s in (("eyeL", 1), ("eyeR", -1)):
        parts[side] = lib.eye(side, BODY_H * L, (0.38 * L, s * 0.085 * L, 0.05 * L), spec.get("eye", {}).get("ratio", 0.1))
    parts["mouth"] = lib.mouth(spec, (0.5 * L, 0, -0.01 * L), (1, 0, 0.2), 0.12 * L, width=0.35, gape=0.12, protrude=0.1)
    return parts


def material(spec, parts):
    L = spec["size"]["length_m"]
    pal = spec["palette"]
    main = [lib.hex_rgba(c) for c in pal["main"]]
    m, nt, b = lib.principled("skin", main[0], 0.35, 0.35)
    # bands along the body from spec.pattern (u: 0 nose -> 1 tail base)
    u, tc = lib.coord_along(nt, 0, -1 / (0.8 * L), 0.5 / 0.8)
    stops = [(0, main[0])]
    for bd in spec.get("pattern", {}).get("bands", []):
        stops += [(bd["u"] - bd["w"] / 2, main[1] if len(main) > 1 else main[0]), (bd["u"] + bd["w"] / 2, main[0])]
    col = lib.constant_ramp(nt, u, stops)
    nt.links.new(graph.grain(nt, col, L, 90, 0.15), b.inputs["Base Color"])
    fm, _, _ = lib.principled("fin", lib.hex_rgba(pal.get("fins", pal["main"][0])), 0.4, 0.2)
    for n, o in parts.items():
        if not o.data.materials:
            o.data.materials.append(m if n == "body" else fm)


def rig(spec, mesh):
    bones = [lib.jaw_bone("head")] + lib.mouth_corner_bones()
    for side, s in (("pecL", 1), ("pecR", -1)):
        bones.append((side, (0.2 * spec["size"]["length_m"], s * 0.12 * spec["size"]["length_m"], -0.04 * spec["size"]["length_m"]),
                      (0.12 * spec["size"]["length_m"], s * 0.14 * spec["size"]["length_m"], -0.04 * spec["size"]["length_m"]), "spine1"))
    return graph.rig(
        spec,
        mesh,
        CHAINS,
        root_at=(0.1, 0, 0),
        extra_bones=bones,
        part_bones={
            "eyeL": {"head": 1}, "eyeR": {"head": 1}, "mouth": "mouth",
            "tail": {"spine3": 1}, "dorsal": {"spine1": 0.5, "spine2": 0.5}, "pecL": {"pecL": 1}, "pecR": {"pecR": 1},
        },
    )


def animate(spec, arm):
    mi = spec["motion"]["idle"]
    k, amp = mi["cycles"], math.radians(mi.get("amp_deg", 10))

    def idle(f, N):
        rots = {}
        graph.wave(rots, ["spine2", "spine3"], f, N, k, 1.6 * amp, graph.Z, mi.get("chain_lag_frames", 3))
        rots["head"] = [(graph.Z, -0.2 * amp * math.sin(2 * math.pi * k * f / N))]
        for side, s in (("pecL", 1), ("pecR", -1)):
            rots[side] = [(graph.X, s * math.radians(14) * math.sin(2 * math.pi * 2 * k * f / N))]
        return rots

    return graph.animate(spec, arm, idle)
