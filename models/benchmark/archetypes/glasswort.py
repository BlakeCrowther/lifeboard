"""Based on: spray (models/plant/archetypes/spray.py: stalk + branches carried on shared head bones), rebuilt for a
leafless jointed succulent.
Archetype: glasswort (Salicornia, pickleweed): no leaves at all; the plant is a candelabra of fleshy, bead-like
segments (jointed stems with a pinch at every node), upright branches in opposite pairs that curve up from the trunk,
green below and reddening toward the tips. Stages: seed, sprout (a short beaded shoot with two club cotyledons),
leafy (a taller trunk with one pair of arms), bud (two pairs, tips going orange), bloom (three pairs, red tips).
Built on models/plant/plant_kit.py (stages, rig, sway and tend by bone role). Arms are `s<n>_head<i>` bones, the trunk
a 2-bone `s<n>_stem` chain, the cotyledons `s1_leaf<i>`.

Spec fields:
  size.height_m                       bloom height, soil to the top of the highest tip
  shape.stage_heights [5 floats]      stage height / bloom height
  shape.joint {aspect .5, pinch .45, taper .8}
        bead radius / bead length; radius at a joint / radius at the bead's belly; trunk radius at the top / base
  shape.candelabra {angle_deg 38, curl_deg 50, arm_taper .85}
        arms leave the trunk angle_deg above horizontal and curl up by curl_deg over their length
  shape.seed_ratio .035
  palette.main [trunk, arms], palette.accent (red tips), palette.disc (orange band / bud tips), palette.seed
  motion.sway {frames, cycles, amp_deg, lag_frames}, motion.tend {frames, lift_deg, stretch, open}
Contract: origin at the soil point, +Z up, +X is the best side, meters."""

import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import lib
import plant_kit as kit
from mathutils import Vector

_PATHS = {}
_STEM_K = 2
_HEAD_BONES = 6
_SEGS = 7
_RINGS = (0.0, 0.25, 0.5, 0.75)  # rings per bead: the first is the pinch at its joint
# per stage: trunk beads, then the arms as (joint the pair sits on, beads per arm, yaw of the pair in degrees)
_PLAN = {
    1: (3, []),
    2: (5, [(2, 2, 90)]),
    3: (7, [(2, 4, 90), (4, 3, 20)]),
    4: (8, [(2, 5, 90), (4, 3, 20), (6, 2, 125)]),
}


def _j(spec, key, default):
    return kit.g(spec, "joint", key, default)


def _c(spec, key, default):
    return kit.g(spec, "candelabra", key, default)


def _trunk_pos(spec, n):
    lean = 0.25

    def pos(u):
        M = _PLAN[n][0]
        return Vector((lean * (u / M) ** 2, 0, u))

    return pos


def _trunk_rad(spec, n):
    M = _PLAN[n][0]
    R, taper = _j(spec, "aspect", 0.5), _j(spec, "taper", 0.8)
    return lambda u: R * (1 - (1 - taper) * u / M)


def _arm(spec, n, joint, beads, yaw_deg):
    """(pos(u), radius(u)) of one arm in raw units (bead length 1)."""
    tp, tr = _trunk_pos(spec, n), _trunk_rad(spec, n)
    base = tp(joint)
    yaw = math.radians(yaw_deg)
    pitch0 = _c(spec, "angle_deg", 38) + (
        14 if n == 3 else 0
    )  # bud arms stand more upright
    curl = _c(spec, "curl_deg", 50)
    L = float(beads)
    step = 0.05
    pts = [base]
    d = Vector((math.cos(yaw), math.sin(yaw), 0))
    for k in range(int(L / step) + 1):
        pitch = math.radians(pitch0 + curl * (k * step / L))
        pts.append(
            pts[-1] + (d * math.cos(pitch) + Vector((0, 0, 1)) * math.sin(pitch)) * step
        )

    def pos(u):
        i = min(max(u, 0) / step, len(pts) - 1.001)
        a = int(i)
        return pts[a].lerp(pts[a + 1], i - a)

    r0 = tr(joint) * _c(spec, "arm_taper", 0.85)
    return pos, (lambda u: r0 * (1 - 0.25 * u / L))


def _limbs(spec, n):
    """[(name, pos, rad, beads, trunk_joint or None)] for stage n, in raw units."""
    M = _PLAN[n][0]
    out = [(f"s{n}_stem", _trunk_pos(spec, n), _trunk_rad(spec, n), M, None)]
    i = 0
    for joint, beads, yaw in _PLAN[n][1]:
        for side in (0, 180):
            pos, rad = _arm(spec, n, joint, beads, yaw + side)
            out.append((f"s{n}_head{i}", pos, rad, beads, joint))
            i += 1
    return out


def _raw_top(spec, n):
    top = 0.0
    for name, pos, rad, beads, _ in _limbs(spec, n):
        top = max(top, pos(beads).z + rad(beads) * 0.8)
    if n == 1:
        top = max(top, _PLAN[1][0] + 1.0)  # cotyledons
    return top


def _scale(spec, n):
    return kit.heights(spec)[n] / _raw_top(spec, n)


def _splits(beads):
    """Bead ranges of a limb: body, mid band, tip (tip = last two beads)."""
    tip = min(2, beads - 1) if beads > 1 else 1
    mid = 1 if beads - tip >= 2 else 0
    body = beads - tip - mid
    return [("", 0, body), ("_mid", body, body + mid), ("_tip", body + mid, beads)]


def _tube(spec, name, pos, rad, a, b, s, tip):
    pinch = _j(spec, "pinch", 0.45)
    path, radii = [], []
    for j in range(a, b):
        for f in _RINGS:
            u = j + f
            path.append(pos(u) * s)
            radii.append(
                rad(u) * s * (pinch + (1 - pinch) * math.sin(math.pi * f) ** 0.7)
            )
    path.append(pos(b) * s)
    radii.append(rad(b) * s * (0.62 if tip else pinch))
    return lib.tube(name, path, radii, segs=_SEGS)


def model(spec):
    H = kit.height(spec)
    parts = {}
    _PATHS.clear()
    kit.seed(spec, parts)
    for n in range(1, kit.STAGES):
        s = _scale(spec, n)
        for name, pos, rad, beads, joint in _limbs(spec, n):
            for suffix, a, b in _splits(beads):
                if b > a:
                    parts[name + suffix] = _tube(
                        spec, name + suffix, pos, rad, a, b, s, suffix == "_tip"
                    )
            if joint is None:
                _PATHS[name] = [pos(k / 4) * s for k in range(beads * 4 + 1)]
            else:
                _PATHS[name] = [pos(0) * s, pos(beads) * s]
        if n == 1:  # two club-shaped cotyledons on top of the shoot
            top = _trunk_pos(spec, n)(_PLAN[1][0]) * s
            for i in range(2):
                yaw = math.pi / 2 + math.pi * i
                d = Vector(
                    (math.cos(yaw) * 0.5, math.sin(yaw) * 0.5, 0.87)
                ).normalized()
                ln = 1.0 * s
                c = top + d * ln * 0.5
                o = lib.sphere(f"s1_leaf{i}", 0.5 * ln, tuple(c), 8)
                o.scale = (0.34, 0.34, 1.0)
                _orient(o, d)
                parts[f"s1_leaf{i}"] = o
                _PATHS[f"s1_leaf{i}"] = [top, top + d * ln]
    return parts


def _orient(o, d):
    """Turn a Z-long object so its Z axis points along d."""
    q = Vector((0, 0, 1)).rotation_difference(d)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = q


def material(spec, parts):
    def role(name):
        n = int(name[1])
        if "_leaf" in name:
            return "leaf"
        if name.endswith("_tip"):
            return "head" if n == 4 else "disc" if n == 3 else "leaf"
        if name.endswith("_mid"):
            return "disc" if n == 4 else "leaf"
        return "stem" if "_stem" in name else "leaf"

    kit.materials(spec, parts, role)


def _bones(spec):
    bones = [kit.seed_bone(spec)]
    for n in range(1, kit.STAGES):
        bones += kit.chain_bones(f"s{n}_stem", _PATHS[f"s{n}_stem"], _STEM_K)
        top = _PATHS[f"s{n}_stem"][-1].z
        if n == 1:
            for i in range(2):
                p = _PATHS[f"s1_leaf{i}"]
                bones.append(
                    (f"s1_leaf{i}", tuple(p[0]), tuple(p[1]), f"s1_stem{_STEM_K - 1}")
                )
        for name, pos, rad, beads, joint in _limbs(spec, n):
            if joint is None:
                continue
            p = _PATHS[name]
            t = min(int(p[0].z / top * _STEM_K), _STEM_K - 1)
            bones.append((_bone(name), tuple(p[0]), tuple(p[1]), f"s{n}_stem{t}"))
    return bones


def _bone(part):
    """Arm part (body, mid or tip) -> its bone."""
    n, kind = part[1], part.split("_")[1]
    return f"s{n}_head{kit.group(int(kind[4:]), _HEAD_BONES)}"


def rig(spec, mesh):
    def wf(co, p):
        n = int(p[1])
        kind = p.split("_", 1)[1]
        if kind.startswith("leaf"):
            return {p.split("_")[0] + "_" + kind: 1.0}
        if kind.startswith("head"):
            return {_bone(p): 1.0}
        return kit.chain_weights(co, _PATHS[f"s{n}_stem"], f"s{n}_stem", _STEM_K)

    return kit.rig(spec, mesh, _bones(spec), wf)


def animate(spec, arm):
    return kit.animate(spec, arm)
