"""Based on: graph_example (skeleton-graph builder), spec ragged_sea_hare
Species generator: blue_crab (Callinectes sapidus). A wide flat carapace with a long lateral spine each side, two claws
held forward (arm, palm, fixed finger, moving finger), three bent-kneed walking legs and a flat paddle leg per side,
eyes on short stalks. Everything is chains for graph.body(); eyes and the mouth are separate parts.
Spec fields used: size.length_m, palette (main: carapace, claw blue, leg olive, belly; accent: finger tips),
parts.carapace.granule, parts.spines.length_ratio, parts.paddles.length_ratio, eye.ratio, motion.*.
Axes: head/front +X, up +Z, the carapace spans Y. Lengths are x body length L (the max horizontal extent)."""

import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "shared", "blender"))
import bpy  # noqa: E402
import graph  # noqa: E402
import lib  # noqa: E402
from mathutils import Vector  # noqa: E402

HAS_FINS = False  # the paddles are graph chains, not lib.flat_part fins

CX = -0.05  # carapace centre x
HALF_W = 0.29  # carapace half width (without spines)


def chains(spec):
    P = spec.get("parts", {})
    gran = P.get("carapace", {}).get("granule", 0.02)
    sp = P.get("spines", {}).get("length_ratio", 0.26)
    pad = P.get("paddles", {}).get("length_ratio", 0.3)
    n_leg = P.get("walking_legs", {}).get("per_side", 3)
    out = [
        # carapace: a tube across the body (along Y); ry is fore-aft half length, rz half thickness
        {
            "name": "shell",
            "pts": [[CX, -HALF_W, 0.03], [CX, 0, 0.045], [CX, HALF_W, 0.03]],
            "r": [[0.12, 0.035], [0.19, 0.055], [0.12, 0.035]],
            "e": [2.6, 2.6, 2.6],
            "bones": 1,
            "bone_names": ["head"],
            "relief": {"type": "bumps", "amp": gran * 0.14, "scale": 26},
        },
        # lateral spine on each shoulder
        {
            "name": "spine",
            "mirror": True,
            "parent": "shell",
            "bones": 0,
            "pts": [[CX - 0.01, HALF_W - 0.09, 0.07], [CX - 0.02, HALF_W, 0.085], [CX - 0.02, HALF_W + sp * 0.5, 0.1], [CX - 0.01, HALF_W + sp, 0.115]],
            "r": [[0.04, 0.034], [0.03, 0.026], [0.016, 0.014], [0.002, 0.002]],
            "e": [1.8, 1.5, 1.4, 1.4],
        },
        # eye stalks
        {
            "name": "stalk",
            "mirror": True,
            "parent": "shell",
            "bones": 1,
            "bone_names": ["stalk"],
            "pts": [[CX + 0.2, 0.06, 0.07], [CX + 0.235, 0.1, 0.16]],
            "r": [0.014, 0.011],
        },
    ]
    # claws: arm out and up, wrist forward, big palm; fixed finger below, moving finger above
    out += [
        {
            "name": "claw",
            "mirror": True,
            "parent": "shell",
            "bones": 2,
            "bone_names": ["arm", "palm"],
            "pts": [[0.07, 0.15, 0.02], [0.12, 0.3, 0.07], [0.21, 0.34, 0.1], [0.29, 0.28, 0.098]],
            "r": [[0.032, 0.028], [0.028, 0.026], [0.04, 0.042], [0.05, 0.054]],
            "e": [2, 2, 2, 2.4],
        },
        {
            "name": "fixed",
            "mirror": True,
            "parent": "claw",
            "bones": 0,
            "pts": [[0.27, 0.28, 0.065], [0.37, 0.22, 0.06], [0.46, 0.14, 0.085]],
            "r": [[0.026, 0.03], [0.02, 0.022], [0.004, 0.005]],
            "e": [1.6, 1.5, 1.5],
        },
        {
            "name": "dactyl",
            "mirror": True,
            "parent": "claw",
            "bones": 1,
            "bone_names": ["dactyl"],
            "pts": [[0.27, 0.275, 0.13], [0.37, 0.215, 0.15], [0.45, 0.15, 0.115]],
            "r": [[0.024, 0.028], [0.018, 0.02], [0.004, 0.004]],
            "e": [1.6, 1.5, 1.5],
        },
    ]
    # walking legs: out and up to a high knee, then down to the foot
    legs = [(0.07, 0.05), (-0.04, -0.03), (-0.14, -0.13)][:n_leg]
    for i, (x0, fx) in enumerate(legs):
        out.append(
            {
                "name": f"leg{i + 1}",
                "mirror": True,
                "parent": "shell",
                "bones": 2,
                "bone_names": [f"leg{i + 1}a", f"leg{i + 1}b"],
                "pts": [[x0 - 0.02, 0.14, -0.02], [x0 - 0.01 + fx * 0.3, 0.3, 0.1], [fx + 0.02, 0.4, 0.06], [fx + 0.04, 0.46, -0.1]],
                "r": [[0.042, 0.036], [0.05, 0.044], [0.026, 0.024], [0.014, 0.014]],
                "e": [2, 2, 2, 2],
            }
        )
    # paddle (rearmost) leg: a flat blade that sweeps back
    out.append(
        {
            "name": "paddle",
            "mirror": True,
            "parent": "shell",
            "bones": 2,
            "bone_names": ["paddlea", "paddleb"],
            "pts": [[-0.19, 0.14, -0.02], [-0.25, 0.27, 0.0], [-0.3, 0.33, -0.03], [-0.3 - pad * 0.45, 0.32, -0.05]],
            "r": [[0.03, 0.026], [0.03, 0.016], [0.075, 0.014], [0.05, 0.01]],
            "e": [2, 2, 2, 2],
        }
    )
    return out


def model(spec):
    L = spec["size"]["length_m"]
    cs = chains(spec)
    parts = {"body": graph.body(spec, cs, voxel=1 / 150, fillet=2)}
    bh = 0.36 * L
    for side, s in (("eyeL", 1), ("eyeR", -1)):
        parts[side] = lib.eye(side, bh, ((CX + 0.238) * L, s * 0.1 * L, 0.168 * L), spec.get("eye", {}).get("ratio", 0.12))
    parts["mouth"] = lib.mouth(spec, ((CX + 0.205) * L, 0, 0.02 * L), (1, 0, -0.2), 0.16 * L, width=0.55, gape=0.1, protrude=0.55)
    return parts


def material(spec, parts):
    L = spec["size"]["length_m"]
    pal = spec["palette"]
    main = [lib.hex_rgba(c) for c in pal["main"]]
    acc = lib.hex_rgba(pal.get("accent", "#ff9f43"))
    pat = spec.get("pattern", {})
    m, nt, b = lib.principled("skin", main[0], 0.45, 0.3)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])

    def op(kind, a, bb=0.0):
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
        for k, v in (("A", a), ("B", bb)):
            if isinstance(v, tuple):
                n.inputs[k].default_value = v
            else:
                nt.links.new(v, n.inputs[k])
        return n.outputs["Result"]

    def noise(scale, detail=2.0):
        nz = nt.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = scale / L
        nz.inputs["Detail"].default_value = detail
        nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
        return nz.outputs["Fac"]

    X, Y, Z = (sep.outputs[i] for i in range(3))
    ay = op("ABSOLUTE", Y)
    # carapace: green with olive mottle; legs olive; blue claws from the wrist forward; orange finger tips; pale belly
    mott = op("SMOOTH_MIN" if False else "GREATER_THAN", noise(14, 3), 0.5 - 0.5 * pat.get("mottle", 0.5) * 0.4)
    col = mix(mott, main[0], main[2])
    legs = op("MULTIPLY", op("GREATER_THAN", ay, 0.2 * L), op("LESS_THAN", Z, 0.066 * L))
    col = mix(legs, col, main[2])
    claws = op("MULTIPLY", op("SUBTRACT", X, 0.1 * L), 1 / (0.1 * L)); nt.nodes[-1].use_clamp = True
    col = mix(claws, col, main[1])
    tips = op("GREATER_THAN", X, 0.41 * L)
    col = mix(tips, col, acc)
    belly = op("MULTIPLY", op("LESS_THAN", Z, -0.01 * L), op("LESS_THAN", ay, 0.2 * L))
    belly = op("MULTIPLY", belly, op("LESS_THAN", X, 0.2 * L))
    col = mix(belly, col, main[3])
    # granular speckle: fine dark and pale grains
    sp = pat.get("speckle", 0.5)
    col = graph.grain(nt, col, L, 150, 0.45 * sp + 0.1)
    nt.links.new(col, b.inputs["Base Color"])
    for n, o in parts.items():
        if not o.data.materials:
            o.data.materials.append(m)


def rig(spec, mesh):
    L = spec["size"]["length_m"]
    bones = [lib.jaw_bone("head")] + lib.mouth_corner_bones()
    pb = {"eyeL": {"stalkL": 1}, "eyeR": {"stalkR": 1}, "mouth": "mouth"}
    return graph.rig(spec, mesh, chains(spec), root_at=(CX, 0, 0.03), extra_bones=bones, part_bones=pb)


def animate(spec, arm):
    mi = spec["motion"]["idle"]
    k, amp = mi["cycles"], math.radians(mi.get("amp_deg", 11))
    lag = mi.get("chain_lag_frames", 4)
    n_leg = spec.get("parts", {}).get("walking_legs", {}).get("per_side", 3)
    TAU = 2 * math.pi
    SIDES = (("L", 1), ("R", -1))

    def idle(f, N):
        rots = {}
        ph = TAU * k * f / N
        for side, s in SIDES:
            # claws held up, slowly flexing at the arm; the fingers open and close
            rots[f"arm{side}"] = [(graph.Z, s * 0.9 * amp * math.sin(ph)), (graph.Y, -0.5 * amp * math.sin(ph + 1.0))]
            rots[f"palm{side}"] = [(graph.Z, s * 0.7 * amp * math.sin(ph - TAU * lag / N * k)), (graph.Y, 0.4 * amp * math.sin(ph - 0.6))]
            rots[f"dactyl{side}"] = [(graph.Y, -1.5 * amp * max(0.0, math.sin(2 * ph + (0.5 if s > 0 else 2.3))))]
            # eyestalks swivel
            rots[f"stalk{side}"] = [(graph.Z, s * 1.6 * amp * math.sin(ph + 2.0 + (0 if s > 0 else 1.1))), (graph.Y, 0.5 * amp * math.sin(ph + 0.4))]
            # paddles fan
            graph.wave(rots, [f"paddlea{side}", f"paddleb{side}"], f, N, 2 * k, 1.3 * amp, graph.X, lag, 1.5, phase=0.0 if s > 0 else 1.7)
        # walking legs shuffle in place: alternating tripod phases
        legs = []
        for i in range(n_leg):
            for side, s in SIDES:
                legs.append((f"leg{i + 1}a{side}", -s, ((i + (0 if s > 0 else 1)) % 2) * 0.5))
        graph.gait(rots, legs, f, N, 2 * k, 1.1 * amp, 1.4 * amp)
        for i in range(n_leg):
            for side, s in SIDES:
                rots.setdefault(f"leg{i + 1}b{side}", []).append((graph.X, -s * 0.5 * amp * math.sin(TAU * 2 * k * f / N + (i % 2) * math.pi + (0 if s > 0 else math.pi) + 0.8)))
        rots["head"] = [(graph.Y, 0.15 * amp * math.sin(ph + 0.3))]  # the carapace breathes
        return rots

    acts = graph.animate(spec, arm, idle, {"bob": 0.012})
    keep = [a for a in acts if a.name == "idle"]
    for a in acts:
        if a.name != "idle":
            bpy.data.actions.remove(a)
    keep.append(_feed(spec, arm, idle))
    keep.append(_sulk(spec, arm, idle))
    return keep


def _feed(spec, arm, idle):
    """Crouch, lunge with both claws open, the right claw pinches the food and carries it to the mouth, two chews."""
    L = spec["size"]["length_m"]
    mf = spec["motion"]["feed"]
    N = spec["motion"]["idle"]["frames"]
    M = mf["frames"]
    reach = mf.get("reach_ratio", 0.2) * L
    base = idle(0, N)
    D = math.radians
    #  t     dx    pitch  open  carry
    beats = [(0.0, 0, 0, 0, 0), (0.15, -0.6, -10, 0.9, 0), (0.28, 1.2, 10, 1.0, 0), (0.4, 1.2, 10, 0.0, 0),
             (0.52, 0.55, 2, 0.0, 1.0), (0.6, 0.5, 5, 0.0, 1.0), (0.68, 0.5, 2, 0.0, 1.0), (0.78, 0.45, 4, 0.0, 1.0),
             (0.9, 0.15, 0, 0.0, 0.3), (1.0, 0, 0, 0, 0)]
    act = lib.new_action(arm, "feed")
    for t, dx, pitch, opn, carry in beats:
        rots = {b: list(v) for b, v in base.items()}
        rots.setdefault("root", []).append((graph.Y, D(pitch * 0.8)))
        rots.setdefault("head", []).append((graph.Y, D(pitch * 1.2)))
        for side, s in (("L", 1), ("R", -1)):
            c = carry if s < 0 else 0.0  # the right claw carries the food
            rots.setdefault(f"dactyl{side}", []).append((graph.Y, -D(40) * opn))
            rots.setdefault(f"arm{side}", []).append((graph.Z, -s * D(34) * c))
            rots[f"arm{side}"].append((graph.Y, D(-6) * opn + D(16) * c))
            rots.setdefault(f"palm{side}", []).append((graph.Z, -s * D(18) * c))
            rots.setdefault(f"stalk{side}", []).append((graph.Y, D(14) * carry))
        lib.key_pose(arm, 1 + round(t * M), rots, {"root": Vector((dx * reach, 0, -L * 0.14 * max(0.0, -dx) - L * 0.02 * carry))})
    lib.key_mouth(arm, [(0, 0), (0.5, 0), (0.56, 1.6), (0.62, 0), (0.68, 1.5), (0.74, 0), (0.82, 1.0), (0.88, 0), (1, 0)], frames=M)
    lib.ease_all(act)
    return act


def _sulk(spec, arm, idle):
    """Sinks onto bent legs, both claws tucked in under the front, eyestalks lowered, mouth down."""
    L = spec["size"]["length_m"]
    ms = spec["motion"]["sulk"]
    N = spec["motion"]["idle"]["frames"]
    S, ks = ms["frames"], ms.get("cycles", 1)
    D = math.radians
    droop = D(ms.get("droop_deg", 20))
    n_leg = spec.get("parts", {}).get("walking_legs", {}).get("per_side", 3)
    act = lib.new_action(arm, "sulk")
    for f in range(S + 1):
        g = (f * N * ks / S) % N
        rots = {b: [(ax, a * ms.get("energy", 0.3)) for ax, a in v] for b, v in idle(g, N).items()}
        br = math.sin(TAU_ * f / S)
        rots.setdefault("root", []).append((graph.Y, droop + D(1.5) * br))
        rots.setdefault("head", []).append((graph.Y, droop * 0.3))
        for side, s in (("L", 1), ("R", -1)):
            rots.setdefault(f"arm{side}", []).append((graph.Z, -s * D(38)))
            rots[f"arm{side}"].append((graph.Y, D(28)))
            rots.setdefault(f"palm{side}", []).append((graph.Z, -s * D(30)))
            rots.setdefault(f"dactyl{side}", []).append((graph.Y, D(6)))
            rots.setdefault(f"stalk{side}", []).append((graph.Y, D(40)))
            for i in range(n_leg):
                rots.setdefault(f"leg{i + 1}a{side}", []).append((graph.X, s * D(20)))
                rots.setdefault(f"leg{i + 1}b{side}", []).append((graph.X, -s * D(22)))
        locs = {"root": Vector((0, 0, -L * (0.06 + 0.008 * br)))}
        locs.update(lib.frown_locs(ms.get("frown", 1.0)))
        lib.key_pose(arm, 1 + f, rots, locs)
    lib.ease_all(act)
    return act


TAU_ = 2 * math.pi
