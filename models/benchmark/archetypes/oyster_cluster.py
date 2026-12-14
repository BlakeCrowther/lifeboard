"""Archetype: oyster_cluster: a fused clump of live oysters (Crassostrea virginica), static.
Based on: models/scenery/archetypes/solid.py (lofted bodies, ground-origin rule), with one flattened teardrop shell
loft per oyster fanned out of a crusty base lump.

Each shell is lofted along its long axis (hinge -> free end): a teardrop width profile, a thin flattened cross-section,
layered (shingled) growth lamellae along the length, frilly ruffled rims, and a per-vertex `band` attribute (0..1 along
the shell) that the material turns into darker growth bands. Shells stand mostly on edge (roll ~0), tilted up from the
base and fused into it and into each other. No rig, no animation (scenery CONTRACT: static props ship no actions).

Spec fields (all optional except size/palette):
  size.height_m, size.footprint_m          final height / widest extent (the model is scaled to the height)
  shape.shells {count 6, length_ratio .9, thick .3, tilt_min_deg 35, tilt_max_deg 80, frill .14, layers 6,
                layer_depth .07, vary .4, seed 11}   length_ratio: shell length / height_m
  shape.base {radius_ratio .32, height_ratio .2}     crusty base lump (radius = ratio x footprint)
  palette.main [shell, shade], palette.accent (growth bands / hinge), palette.base (base lump)
"""

import math
import os
import random
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(__file__), "..", "..", "shared", "blender")
)
import bmesh
import bpy
import lib
from mathutils import Vector

RINGS, SEGS = 14, 16


def _sh(spec, key, default):
    return (spec.get("shape", {}).get("shells") or {}).get(key, default)


def _bs(spec, key, default):
    return (spec.get("shape", {}).get("base") or {}).get(key, default)


def _noise(rng_terms, a, b):
    """Smooth pseudo-noise in -1..1 from a few random sines over (a, b)."""
    return sum(math.sin(fa * a + fb * b + ph) for fa, fb, ph in rng_terms) / len(
        rng_terms
    )


def _terms(rng, n, fa_max, fb_max):
    return [
        (rng.uniform(1, fa_max), rng.uniform(1, fb_max), rng.uniform(0, 6.28))
        for _ in range(n)
    ]


def _loft_attr(name, rings, bands, cap_front, cap_back):
    """Like lib.loft, plus a per-vertex float attribute `band`."""
    bm = bmesh.new()
    lay = bm.verts.layers.float.new("band")
    vr = []
    for r, bnd in zip(rings, bands):
        row = []
        for p in r:
            v = bm.verts.new(p)
            v[lay] = bnd
            row.append(v)
        vr.append(row)
    n = len(rings[0])
    for a, b in zip(vr, vr[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    c = bm.verts.new(cap_front)
    c[lay] = bands[0]
    for i in range(n):
        bm.faces.new((c, vr[0][(i + 1) % n], vr[0][i]))
    c = bm.verts.new(cap_back)
    c[lay] = bands[-1]
    for i in range(n):
        bm.faces.new((c, vr[-1][i], vr[-1][(i + 1) % n]))
    bm.normal_update()
    return lib.mesh_from_bmesh(name, bm)


def _shell(spec, k, rng, hinge, azim, tilt, roll, L):
    """One oyster: a flattened teardrop loft from `hinge`, long axis pointing (azim, tilt) from horizontal."""
    thick = _sh(spec, "thick", 0.3)
    frill = _sh(spec, "frill", 0.14)
    layers = _sh(spec, "layers", 6)
    ld = _sh(spec, "layer_depth", 0.07)
    vary = _sh(spec, "vary", 0.4)
    out = Vector((math.cos(azim), math.sin(azim), 0))
    ax = (out * math.cos(tilt) + Vector((0, 0, 1)) * math.sin(tilt)).normalized()
    side = Vector(
        (-math.sin(azim), math.cos(azim), 0)
    )  # horizontal, perpendicular: on edge the shell's normal
    nrm0 = side
    w0 = ax.cross(nrm0).normalized()  # width direction (on edge: mostly vertical)
    cr, sr = math.cos(roll), math.sin(roll)
    nrm = (nrm0 * cr + w0 * sr).normalized()
    wid = (w0 * cr - nrm0 * sr).normalized()
    bend = rng.uniform(-0.18, 0.18) * L  # irregular curve along the length
    bend_dir = nrm
    wmax = L * rng.uniform(0.26, 0.36)
    peak = rng.uniform(0.6, 0.78)
    nz1 = _terms(rng, 4, 9, 7)
    nz2 = _terms(rng, 4, 9, 7)
    jit = rng.uniform(0, 1)
    rings, bands = [], []
    for i in range(RINGS):
        t = i / (RINGS - 1)
        # teardrop width: narrow hinge, widest near `peak`, rounded free end
        if t < peak:
            prof = (math.sin(0.5 * math.pi * t / peak)) ** 0.8
        else:
            prof = math.cos(0.5 * math.pi * (t - peak) / (1 - peak) * 0.92) ** 0.6
        prof = max(prof, 0.06) * (1 + vary * 0.4 * math.sin(3.1 * t + k))
        # shingled lamellae: the radius creeps out then steps back at each growth line
        ph = (t * layers + jit) % 1.0
        step = 1 + ld * (ph - 0.5) * (0.4 + t)
        W = wmax * prof * step
        T = max(W * thick, L * 0.018) * (0.7 + 0.5 * t)
        c = hinge + ax * (t * L) + bend_dir * (bend * math.sin(math.pi * t) * 1.0)
        cup = 0.35 * W * t  # a little cupping toward the free end
        ring = []
        for j in range(SEGS):
            phi = 2 * math.pi * j / SEGS
            cw, sn = math.cos(phi), math.sin(phi)
            rim = cw * cw  # 1 at the two long edges
            rf = 1 + frill * rim * _noise(nz1, j * 2.3, t * 12) * (0.3 + t)
            dn = frill * W * 0.9 * rim * _noise(nz2, j * 1.9, t * 10) * t
            ring.append(
                tuple(
                    c
                    + wid * (cw * W * rf)
                    + nrm * (sn * T + dn + cup * (1 - cw * cw) * (1 if sn > 0 else 0.4))
                )
            )
        rings.append(ring)
        bands.append(t)
    h = Vector(hinge)
    cap_f = tuple(h - ax * (L * 0.02))
    cap_b = tuple(
        Vector(rings[-1][0]) * 0.5 + Vector(rings[-1][SEGS // 2]) * 0.5 + ax * L * 0.015
    )
    return _loft_attr(f"shell{k}", rings, bands, cap_f, cap_b)


def _base(spec, rng, R, Hb):
    nz = _terms(rng, 4, 6, 4)
    rings, bands = [], []
    n_r, n_s = 8, 10
    for i in range(n_r):
        t = i / (n_r - 1)
        z = Hb * (1 - t) * 0.0 + Hb * math.sin(0.5 * math.pi * (1 - t)) * 1.0 - Hb * 0.2
        rr = R * math.cos(0.5 * math.pi * (1 - t) * 0.9) ** 0.7
        ring = []
        for j in range(n_s):
            phi = 2 * math.pi * j / n_s
            r = rr * (1 + 0.28 * _noise(nz, phi * 1.0 + j, t * 5))
            ring.append((math.cos(phi) * r, math.sin(phi) * r * 0.9, z))
        rings.append(ring)
        bands.append(0.0)
    return _loft_attr("base", rings, bands, (0, 0, -Hb * 0.25), (0, 0, Hb * 0.85))


def model(spec):
    rng = random.Random(_sh(spec, "seed", 11))
    H = spec["size"]["height_m"]
    fp = spec["size"].get("footprint_m", H * 2)
    n = int(_sh(spec, "count", 6))
    L0 = _sh(spec, "length_ratio", 0.9) * H
    lo = math.radians(_sh(spec, "tilt_min_deg", 35))
    hi = math.radians(_sh(spec, "tilt_max_deg", 80))
    R = _bs(spec, "radius_ratio", 0.32) * fp
    Hb = _bs(spec, "height_ratio", 0.2) * H
    parts = {"base": _base(spec, rng, R, Hb)}
    az0 = rng.uniform(0, 6.28)
    for k in range(n):
        az = az0 + 2 * math.pi * k / n + rng.uniform(-0.35, 0.35)
        rad = R * rng.uniform(0.15, 0.6)
        hinge = Vector(
            (math.cos(az) * rad, math.sin(az) * rad, Hb * rng.uniform(-0.1, 0.35))
        )
        # the tallest shells stand steepest; the low ones lean out and fill the footprint
        tilt = lo + (hi - lo) * (rng.random() ** 0.8)
        roll = math.radians(rng.choice([0, 0, 8, 15, 30, 50]))
        L = L0 * rng.uniform(0.7, 1.15) * (1.0 if k else 1.1)
        parts[f"shell{k}"] = _shell(
            spec, k, rng, hinge, az + rng.uniform(-0.3, 0.3), tilt, roll, L
        )
    _fit(parts, H)
    return parts


def _fit(parts, H):
    """Uniformly scale to the spec height, then ground it (lowest vertex z = 0, centred over the origin)."""
    bpy.context.view_layer.update()
    pts = [v.co.copy() for o in parts.values() for v in o.data.vertices]
    z0 = min(p.z for p in pts)
    z1 = max(p.z for p in pts)
    s = H / max(z1 - z0, 1e-6)
    for o in parts.values():
        for v in o.data.vertices:
            v.co = v.co * s
    pts = [v.co for o in parts.values() for v in o.data.vertices]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    off = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    for o in parts.values():
        for v in o.data.vertices:
            v.co = v.co - off


def material(spec, parts):
    pal = spec["palette"]
    main = [lib.hex_rgba(c) for c in pal["main"]]
    acc = lib.hex_rgba(pal.get("accent", "#6e675a"))
    layers = _sh(spec, "layers", 6)
    m, nt, b = lib.principled("shell", main[0], 0.6, 0.0)
    at = nt.nodes.new("ShaderNodeAttribute")
    at.attribute_type = "GEOMETRY"
    at.attribute_name = "band"
    # growth bands: fract(t * layers) -> dark band at each lamella step, soft fade to the shell colour
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = layers
    nt.links.new(at.outputs["Fac"], mul.inputs[0])
    fr = nt.nodes.new("ShaderNodeMath")
    fr.operation = "FRACT"
    nt.links.new(mul.outputs[0], fr.inputs[0])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wob = lib.wobble(nt, fr.outputs[0], tc, 0.25, 9.0)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = main[0]
    cr.elements[1].position = 0.7
    cr.elements[1].color = acc
    e = cr.elements.new(0.95)
    e.color = main[-1]
    nt.links.new(wob, ramp.inputs[0])
    # grit: fine mottling between shell and shade colour
    gn = nt.nodes.new("ShaderNodeTexNoise")
    gn.inputs["Scale"].default_value = 55.0
    gn.inputs["Detail"].default_value = 8.0
    nt.links.new(tc.outputs["Object"], gn.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs[0].default_value = 0.5
    nt.links.new(gn.outputs[0], mix.inputs[0])
    nt.links.new(ramp.outputs[0], mix.inputs[6])
    mix.inputs[7].default_value = main[-1]
    # hinge end (band < ~.15) darker, like the old umbo
    hn = nt.nodes.new("ShaderNodeMapRange")
    hn.inputs[1].default_value = 0.0
    hn.inputs[2].default_value = 0.22
    hn.inputs[3].default_value = 0.0
    hn.inputs[4].default_value = 1.0
    nt.links.new(at.outputs["Fac"], hn.inputs[0])
    mix2 = nt.nodes.new("ShaderNodeMix")
    mix2.data_type = "RGBA"
    nt.links.new(hn.outputs[0], mix2.inputs[0])
    mix2.inputs[6].default_value = lib.hex_rgba(pal.get("base", "#8f897b"))
    nt.links.new(mix.outputs[2], mix2.inputs[7])
    nt.links.new(mix2.outputs[2], b.inputs["Base Color"])
    for n, o in parts.items():
        o.data.materials.append(m)


def rig(spec, mesh):
    return None, None


def animate(spec, arm):
    return []
