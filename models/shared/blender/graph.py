"""Skeleton-graph body builder (exploration prototype, Dec 2026).

An archetype describes a body as a few CHAINS (spine, legs, claws, arms, horns...), each a polyline of nodes with a
cross-section radius per node. This module turns them into one watertight body (a superellipse tube per chain, unioned
by a voxel remesh, junctions filleted), roughens the surface where asked (coarse geometric relief), rigs it (one bone
run per chain, weights from distance to each chain) and offers generic idle / feed / sulk motion per locomotion.

The archetype still places eyes (lib.eye), the mouth (lib.mouth) and thin fins (lib.flat_part); those are joined by
lib.finalize as before, so every gate reads the same build_meta.json.

Chain dict (all lengths x body length L, the +X head / +Z up axes of the creature contract):
  name      unique name (mirrored chains get L / R appended: "leg1" -> "leg1L", "leg1R")
  pts       [[x, y, z], ...] base -> tip (a mirrored chain: give the +Y side)
  r         per node: one radius, or [ry, rz] (half width, half height of the cross-section)
  e         superellipse exponent, one value or per node: 2 ellipse (default), ~1.3 keeled / diamond (angular),
            1 rhombus, 3-4 boxy
  up        world axis the section's "rz" points along (default +Z; legs and vertical chains: give one)
  parent    chain this one grows from (bones parent to its nearest bone); omit on the main body chain
  mirror    true: build the +Y chain and its -Y copy
  bones     bones along the chain (default min(len(pts) - 1, 4)); 0 = no bones of its own (rides its parent)
  relief    {"type": "granular"|"bumps"|"ridges", "amp": x L, "scale": features per L} surface roughness
  bone_names optional explicit names for the chain's bones, base -> tip (the head chain's first bone can be "head")
"""

import math
from collections.abc import Sequence

import bmesh
import bpy
import lib
from mathutils import Vector, noise

# ---------------- geometry ----------------


def _expand(chains: Sequence[dict]) -> list[dict]:
    """Mirror chains: +Y copy named <name>L, -Y copy <name>R (parents of mirrored children follow the side)."""
    mirrored = {c["name"] for c in chains if c.get("mirror")}
    out = []
    for c in chains:
        sides = [("L", 1), ("R", -1)] if c.get("mirror") else [("", 1)]
        for suf, s in sides:
            d = dict(c)
            d["name"] = c["name"] + suf
            d["side"] = s if suf else 0
            d["pts"] = [[p[0], p[1] * s, p[2]] for p in c["pts"]]
            if c.get("up"):
                d["up"] = [c["up"][0], c["up"][1] * s, c["up"][2]]
            p = c.get("parent")
            if p in mirrored:
                d["parent"] = p + (suf or "L")
            out.append(d)
    return out


def _per_node(v, n, default):
    if v is None:
        return [default] * n
    if isinstance(v, (int, float)):
        return [v] * n
    return list(v)


def _radii(c: dict) -> list[tuple[float, float]]:
    n = len(c["pts"])
    out = []
    for r in _per_node(c["r"], n, 0.05):
        out.append((r, r) if isinstance(r, (int, float)) else (r[0], r[1]))
    return out


def _catmull(pts, steps):
    """Smooth path through pts, `steps` samples per span; returns [(point, span_index, t)]."""
    P = [Vector(p) for p in pts]
    out = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(steps):
            t = k / steps
            t2, t3 = t * t, t * t * t
            q = 0.5 * (
                2 * p1
                + (-p0 + p2) * t
                + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
            )
            out.append((q, i, t))
    out.append((P[-1], len(P) - 2, 1.0))
    return out


def _smooth01(t):
    return t * t * (3 - 2 * t)


def section(ry: float, rz: float, e: float, segs: int) -> list[tuple[float, float]]:
    """Superellipse |y/ry|^e + |z/rz|^e = 1, `segs` points, starting at +rz (top) so a keel sits on a vertex."""
    pts = []
    for k in range(segs):
        a = 2 * math.pi * k / segs
        c, s = math.sin(a), math.cos(a)
        y = math.copysign(abs(c) ** (2 / e), c) * ry
        z = math.copysign(abs(s) ** (2 / e), s) * rz
        pts.append((y, z))
    return pts


def chain_tube(c: dict, L: float, segs: int = 16, steps: int = 6) -> bpy.types.Object:
    """One chain as a closed tube with superellipse sections, interpolated smoothly between nodes."""
    rad = _radii(c)
    ex = _per_node(c.get("e"), len(c["pts"]), 2.0)
    up0 = Vector(c.get("up", (0, 0, 1))).normalized()
    samples = _catmull([[v * L for v in p] for p in c["pts"]], steps)
    rings = []
    for j, (p, i, t) in enumerate(samples):
        q = samples[min(j + 1, len(samples) - 1)][0] - samples[max(j - 1, 0)][0]
        tan = q.normalized() if q.length > 1e-9 else Vector((1, 0, 0))
        up = up0 - tan * up0.dot(tan)
        if up.length < 1e-4:
            up = Vector((1, 0, 0)) - tan * tan.x
        up.normalize()
        side = tan.cross(up).normalized()
        s = _smooth01(t)
        ry = (rad[i][0] * (1 - s) + rad[i + 1][0] * s) * L
        rz = (rad[i][1] * (1 - s) + rad[i + 1][1] * s) * L
        e = ex[i] * (1 - s) + ex[i + 1] * s
        ry, rz = max(ry, 1e-4), max(rz, 1e-4)
        rings.append([tuple(p + side * y + up * z) for y, z in section(ry, rz, e, segs)])
    t0 = (samples[1][0] - samples[0][0]).normalized()
    t1 = (samples[-1][0] - samples[-2][0]).normalized()
    r0, r1 = min(rad[0]) * L, min(rad[-1]) * L
    return lib.loft(
        "chain_" + c["name"],
        rings,
        cap_front=tuple(samples[0][0] - t0 * r0 * 0.6),
        cap_back=tuple(samples[-1][0] + t1 * r1 * 0.6),
    )


def _relief_at(co: Vector, rel: dict, L: float) -> float:
    k = rel.get("scale", 40) / L
    q = co * k
    typ = rel.get("type", "granular")
    if typ == "bumps":  # rounded tubercles: cell-ish, positive bumps
        v = noise.noise(q, noise_basis="VORONOI_F1")
        h = max(0.0, 0.55 - v) / 0.55
    elif typ == "ridges":  # wrinkles / growth rings
        h = 1 - abs(noise.noise(q, noise_basis="PERLIN_ORIGINAL"))
        h = h * h - 0.5
    else:  # granular: fine sandpaper + a little low-frequency lumpiness
        h = 0.65 * noise.noise(q) + 0.35 * noise.noise(q * 0.31)
    return h * rel.get("amp", 0.004) * L


def body(spec: dict, chains: Sequence[dict], voxel: float = 1 / 120, fillet: int = 4) -> bpy.types.Object:
    """Union every chain into one body mesh (part "body"). voxel: remesh voxel size x L (smaller = finer, slower);
    fillet: smoothing passes that round the junctions (and soften keels: keep it low on angular bodies)."""
    L = spec["size"]["length_m"]
    cs = _expand(chains)
    tubes = [chain_tube(c, L) for c in cs]
    bpy.ops.object.select_all(action="DESELECT")
    for o in tubes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = tubes[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = o.data.name = "body"
    rm = o.modifiers.new("Remesh", "REMESH")
    rm.mode = "VOXEL"
    rm.voxel_size = voxel * L
    rm.adaptivity = 0.0
    bpy.ops.object.modifier_apply(modifier="Remesh")
    if fillet:
        sm = o.modifiers.new("Fillet", "SMOOTH")
        sm.factor = 0.5
        sm.iterations = fillet
        bpy.ops.object.modifier_apply(modifier="Fillet")
    # relief: displace along the normal, per vertex by its nearest chain's relief (smooth fade between chains)
    if any(c.get("relief") for c in cs):
        segs = _segments(cs, L)
        o.data.update()
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.normal_update()
        for v in bm.verts:
            ci, _ = _nearest_chain(v.co, segs)
            rel = cs[ci].get("relief")
            if rel:
                v.co += v.normal * _relief_at(v.co, rel, L)
        bm.to_mesh(o.data)
        bm.free()
    for p in o.data.polygons:
        p.use_smooth = True
    o["graph_chains"] = [c["name"] for c in cs]
    return o


# ---------------- distance to chains ----------------


def _segments(cs: Sequence[dict], L: float) -> list[list[tuple]]:
    """Per chain, its sampled segments [(a, b, ra, rb)] (world m) for distance queries."""
    out = []
    for c in cs:
        rad = _radii(c)
        smp = _catmull([[v * L for v in p] for p in c["pts"]], 3)
        segs = []
        for (a, i, t), (b, j, u) in zip(smp, smp[1:]):
            ra = (rad[i][0] + rad[i][1]) / 2 * L * (1 - t) + (rad[i + 1][0] + rad[i + 1][1]) / 2 * L * t
            rb = (rad[j][0] + rad[j][1]) / 2 * L * (1 - u) + (rad[j + 1][0] + rad[j + 1][1]) / 2 * L * u
            segs.append((a, b, max(ra, 1e-4), max(rb, 1e-4)))
        out.append(segs)
    return out


def _seg_dist(p, a, b):
    ab = b - a
    t = 0.0 if ab.length_squared < 1e-12 else max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length, t


def _nearest_chain(p, segs):
    """(chain index, normalised distance): distance to the chain axis over the local radius, smallest wins."""
    best, bi = 1e9, 0
    for ci, ss in enumerate(segs):
        for a, b, ra, rb in ss:
            d, t = _seg_dist(p, a, b)
            nd = d / (ra * (1 - t) + rb * t)
            if nd < best:
                best, bi = nd, ci
    return bi, best


# ---------------- rig ----------------


def _arc(pts):
    s = [0.0]
    for a, b in zip(pts, pts[1:]):
        s.append(s[-1] + (b - a).length)
    return s


def _point_at(pts, arc, d):
    for i in range(len(pts) - 1):
        if arc[i + 1] >= d:
            t = (d - arc[i]) / max(arc[i + 1] - arc[i], 1e-9)
            return pts[i].lerp(pts[i + 1], t)
    return pts[-1].copy()


def bone_runs(spec: dict, chains: Sequence[dict]) -> dict[str, list[tuple]]:
    """Per chain: [(bone_name, head, tail)] splitting the chain's smooth path into equal-length bones."""
    L = spec["size"]["length_m"]
    runs = {}
    for c in _expand(chains):
        n = c.get("bones", min(len(c["pts"]) - 1, 4))
        if n <= 0:
            runs[c["name"]] = []
            continue
        pts = [q for q, _, _ in _catmull([[v * L for v in p] for p in c["pts"]], 4)]
        arc = _arc(pts)
        names = c.get("bone_names")
        side = {1: "L", -1: "R"}.get(c.get("side", 0), "")
        base = c["name"][: -len(side)] if side else c["name"]
        bl = []
        for k in range(n):
            h = _point_at(pts, arc, arc[-1] * k / n)
            t = _point_at(pts, arc, arc[-1] * (k + 1) / n)
            nm = (names[k] + side) if names and k < len(names) else f"{base}{k + 1}{side}"
            bl.append((nm, h, t))
        runs[c["name"]] = bl
    return runs


def rig(
    spec: dict,
    mesh: bpy.types.Object,
    chains: Sequence[dict],
    root_at: Sequence[float] = (0, 0, 0),
    extra_bones: Sequence[tuple] = (),
    part_bones: dict | None = None,
    blend: float = 0.6,
):
    """Armature from the chains plus a `root` bone at root_at (x L), skin the joined mesh, add the `mouth` empty.
    extra_bones: lib BoneDefs (jaw, corners, fin pivots) added after the chain bones.
    part_bones: {part_name: {bone: w}} or {part_name: "mouth"} for non-body parts (eyes, fins, mouth).
    blend: how far (in local radii) a chain's weights fade into its neighbours at a junction."""
    L = spec["size"]["length_m"]
    cs = _expand(chains)
    runs = bone_runs(spec, chains)
    R = Vector(root_at) * L
    bones = [("root", tuple(R), tuple(R + Vector((-0.08 * L, 0, 0))), None)]
    last = {}  # chain -> bone list
    for c in cs:
        run = runs[c["name"]]
        if not run:
            continue
        if c.get("parent"):
            parent = "root"
            pr = runs.get(c["parent"]) or []
            if pr:
                p0 = run[0][1]
                parent = min(pr, key=lambda b: _seg_dist(p0, b[1], b[2])[0])[0]
            prev = parent
            for nm, h, t in run:
                bones.append((nm, tuple(h), tuple(t), prev))
                prev = nm
        else:
            # the main chain hangs from the root both ways: bones in front of it parent toward the root (so the head
            # turns without swinging the tail), bones behind it parent away from it (so a wave travels to the tail)
            ri = min(range(len(run)), key=lambda k: (run[k][1] - R).length)
            for k, (nm, h, t) in enumerate(run):
                par = "root" if k in (ri, ri - 1) else run[k + 1][0] if k < ri else run[k - 1][0]
                bones.append((nm, tuple(h), tuple(t), par))
        last[c["name"]] = run
    bones += list(extra_bones)
    done, ordered = set(), []
    while len(ordered) < len(bones):  # lib.armature needs each parent before its children
        before = len(ordered)
        for b in bones:
            if b[0] not in done and (b[3] is None or b[3] in done):
                ordered.append(b)
                done.add(b[0])
        if len(ordered) == before:
            raise ValueError("graph.rig: bone parents form a loop or name a missing bone")
    bones = ordered
    arm = lib.armature(spec["id"] + "_rig", bones)
    segs = _segments(cs, L)
    chain_of_bone = {nm: c["name"] for c in cs for nm, _, _ in runs[c["name"]]}
    parent_bone = {b[0]: b[3] for b in bones}
    part_bones = part_bones or {}

    def chain_weights(ci, p):
        run = runs[cs[ci]["name"]]
        if not run:  # rides the parent chain
            par = cs[ci].get("parent")
            j = next((k for k, c in enumerate(cs) if c["name"] == par), None)
            return chain_weights(j, p) if j is not None else {"root": 1.0}
        # project onto the run: blend neighbouring bones by where along the run the point sits
        best, bk, bt = 1e9, 0, 0
        for k, (nm, h, t) in enumerate(run):
            d, u = _seg_dist(p, h, t)
            if d < best:
                best, bk, bt = d, k, u
        w = {run[bk][0]: 1.0}
        if bt > 0.5 and bk + 1 < len(run):
            s = _smooth01((bt - 0.5)) * 0.5
            w = {run[bk][0]: 1 - s, run[bk + 1][0]: s}
        elif bt < 0.5 and bk > 0:
            s = _smooth01((0.5 - bt)) * 0.5
            w = {run[bk][0]: 1 - s, run[bk - 1][0]: s}
        return w

    def wf(co, parts):
        for pn in parts:
            if pn in part_bones:
                v = part_bones[pn]
                return lib.mouth_weights(co) if v == "mouth" else dict(v)
        if "mouth" in parts:
            return lib.mouth_weights(co)
        # nearest two chains by normalised distance, blended near junctions
        ds = []
        for ci, ss in enumerate(segs):
            m = min(_seg_dist(co, a, b)[0] / (ra * (1 - _seg_dist(co, a, b)[1]) + rb * _seg_dist(co, a, b)[1]) for a, b, ra, rb in ss)
            ds.append((m, ci))
        ds.sort()
        (d0, c0), (d1, c1) = ds[0], ds[1] if len(ds) > 1 else (1e9, 0)
        w0 = chain_weights(c0, co)
        gap = d1 - d0
        if gap >= blend:
            return w0
        s = 0.5 * (1 - gap / blend)
        w = {k: v * (1 - s) for k, v in w0.items()}
        for k, v in chain_weights(c1, co).items():
            w[k] = w.get(k, 0) + v * s
        return w

    lib.skin(mesh, arm, wf)
    head = "head" if "head" in arm.data.bones else bones[1][0]
    mouth = lib.empty("mouth", lib.MOUTHS[-1]["tip"], head, arm) if lib.MOUTHS else None
    arm["graph_runs"] = {k: [b[0] for b in v] for k, v in runs.items()}
    arm["graph_parent"] = {b[0]: b[3] or "" for b in bones}
    return arm, mouth


# ---------------- motion ----------------

Z, Y, X = (0, 0, 1), (0, 1, 0), (1, 0, 0)


def run_of(arm, chain: str) -> list[str]:
    return list(arm["graph_runs"].get(chain, []))


def wave(rots: dict, bones: Sequence[str], f: float, N: int, k: int, amp: float, axis=Z, lag: float = 3, grow: float = 1.3, phase: float = 0.0):
    """Travelling wave down a bone run (tail beat, tentacle curl): amplitude grows toward the tip, each bone lags."""
    n = len(bones)
    for i, bn in enumerate(bones):
        a = amp / (grow ** (n - 1 - i))
        rots.setdefault(bn, []).append((axis, a * math.sin(2 * math.pi * k * (f - lag * i) / N + phase)))


def gait(rots: dict, legs: Sequence[tuple[str, int, float]], f: float, N: int, k: int, swing: float, lift: float):
    """Legs walking in place. legs: [(first_bone, side +1/-1, phase 0..1)] (alternate phases for a tripod gait).
    Swing about the world Z axis (fore-aft), lift about the leg's outward axis."""
    for bn, side, ph in legs:
        a = 2 * math.pi * (k * f / N + ph)
        rots.setdefault(bn, []).append((Z, swing * math.sin(a)))
        rots[bn].append((X, -side * lift * max(0.0, math.cos(a))))


def flap(rots: dict, bones: Sequence[str], side: int, f: float, N: int, k: int, amp: float, lag: float = 3):
    """Wing / pectoral flap: rotate about the body's long axis (X), the tip lagging the root."""
    for i, bn in enumerate(bones):
        rots.setdefault(bn, []).append((X, side * amp * (0.6 + 0.4 * i) * math.sin(2 * math.pi * k * (f - lag * i) / N)))


def _bob(spec, f, N, amp=0.025):
    L = spec["size"]["length_m"]
    return Vector((0, 0, L * amp * math.sin(2 * math.pi * f / N)))


def animate(spec: dict, arm, idle_fn, plan: dict | None = None):
    """Generic actions: idle (idle_fn(f, N) -> rots, the archetype's own motion, plus a root bob), feed (pull back,
    lunge toward +X with the head dipping, bites keyed on the jaw), sulk (nose down, sunk, slow, frown).
    plan: {"bob": x L, "lunge": reach x L (default motion.feed.reach_ratio), "droop_deg": >= 30, "fold": {bone: deg}}"""
    plan = plan or {}
    L = spec["size"]["length_m"]
    mo = spec["motion"]
    mi, mf, ms = mo["idle"], mo["feed"], mo["sulk"]
    N = mi["frames"]
    bob = plan.get("bob", 0.025)
    acts = []
    idle = lib.new_action(arm, "idle")
    for f in range(N + 1):
        lib.key_pose(arm, 1 + f, idle_fn(f, N), {"root": _bob(spec, f, N, bob)})
    lib.ease_all(idle)
    acts.append(idle)

    M = mf["frames"]
    reach = plan.get("lunge", mf.get("reach_ratio", 0.2)) * L
    base = idle_fn(0, N)
    head = "head" if "head" in arm.pose.bones else None
    feed = lib.new_action(arm, "feed")
    #        t     dx      pitch (deg, + = nose down)
    beats = [(0.0, 0, 0), (0.15, -0.25, -6), (0.25, -0.3, -8), (0.38, 1.0, 10), (0.46, 1.0, 6), (0.56, 0.95, 12), (0.64, 0.92, 4), (0.74, 0.9, 10), (0.86, 0.4, 2), (1.0, 0, 0)]
    for t, dx, pitch in beats:
        rots = {b: list(v) for b, v in base.items()}
        rots.setdefault("root", []).append((Y, math.radians(pitch * 0.8)))
        if head:
            rots.setdefault(head, []).append((Y, math.radians(pitch * 1.2)))
        lib.key_pose(arm, 1 + round(t * M), rots, {"root": Vector((dx * reach, 0, 0))})
    if "jaw" in arm.pose.bones:
        lib.key_mouth(arm, [(0, 0), (0.28, 0), (0.34, 1), (0.46, 1), (0.52, 0), (0.56, 0), (0.6, 0.9), (0.66, 0), (0.7, 0), (0.75, 0.5), (0.8, 0), (1, 0)], frames=M)
    lib.ease_all(feed)
    acts.append(feed)

    S, ks = ms["frames"], ms.get("cycles", 1)
    droop = math.radians(max(plan.get("droop_deg", ms.get("droop_deg", 30)), 30))
    energy = ms.get("energy", 0.35)
    sulk = lib.new_action(arm, "sulk")
    fold = plan.get("fold", {})
    for f in range(S + 1):
        # slow, weak version of idle: sample idle at a whole number of idle cycles spread over the sulk loop
        g = (f * N * ks / S) % N
        rots = {b: [(ax, a * energy) for ax, a in v] for b, v in idle_fn(g, N).items()}
        rots.setdefault("root", []).append((Y, droop + math.radians(1.5) * math.sin(2 * math.pi * f / S)))
        if head:
            rots.setdefault(head, []).append((Y, droop * 0.3))
        for bn, deg in fold.items():
            if bn in arm.pose.bones:
                rots.setdefault(bn, []).append((X, math.radians(deg)))
        locs = {"root": Vector((0, 0, -L * (0.05 + 0.01 * math.sin(2 * math.pi * f / S))))}
        if lib.MOUTHS and "cornerL" in arm.pose.bones:
            locs.update(lib.frown_locs(ms.get("frown", 1.0)))
        lib.key_pose(arm, 1 + f, rots, locs)
    lib.ease_all(sulk)
    acts.append(sulk)
    return acts


# ---------------- material helper ----------------


def grain(nt, color_socket, L: float, scale: float = 120, strength: float = 0.35):
    """Multiply a fine dark speckle into a colour (sandpaper / granular skin read in the baked base colour).
    Returns the new colour socket."""
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale / L
    nz.inputs["Detail"].default_value = 2
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    r = nt.nodes.new("ShaderNodeValToRGB")
    r.color_ramp.elements[0].position = 0.35
    r.color_ramp.elements[0].color = (1 - strength, 1 - strength, 1 - strength, 1)
    r.color_ramp.elements[1].position = 0.65
    r.color_ramp.elements[1].color = (1, 1, 1, 1)
    nt.links.new(nz.outputs["Fac"], r.inputs[0])
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    mx.blend_type = "MULTIPLY"
    mx.inputs[0].default_value = 1.0
    nt.links.new(color_socket, mx.inputs[6])
    nt.links.new(r.outputs[0], mx.inputs[7])
    return mx.outputs[2]
