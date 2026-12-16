"""spec-check: validate a model spec (any kind; spec.kind default creature). Usage: python3 check_spec.py <kind>/specs/<id>.json  → JSON report on stdout, exit 1 on failure."""

import colorsys
import json
import os
import re
import sys
from typing import Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import model_files  # where the board's roster, biomes and specs live

RARITY = {
    "creature": {"common", "rare", "exotic"},
    "plant": {"common", "rare", "exotic"},
    "scenery": {"common"},
}
TRIS = {"common": 8000, "rare": 12000, "exotic": 20000}
MAX_LENGTH_M = 3  # props and plants
CREATURE_MAX_M = 0.3  # largest creature the Ecosystem's paths and spacing hold (creature CONTRACT.md "Space")


def hsv(hexc: str) -> tuple[float, float, float]:
    h = hexc.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))
    return colorsys.rgb_to_hsv(r, g, b)


def lightness(hexc: str) -> float:
    """CIE L* (0 black - 100 white) of an sRGB hex colour: how light it reads, whatever its hue."""
    h = hexc.lstrip("#")
    lin = [
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        for c in (int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))
    ]
    y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
    return 116 * y ** (1 / 3) - 16 if y > 0.008856 else 903.3 * y


def num(d: dict[str, Any], k: str, default: float, lo: float, hi: float) -> bool:
    """d[k] (or default) is a real number in [lo, hi]; a bool or a string is not."""
    v = d.get(k, default)
    return isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi


MAIN_CONTRAST_L = 15  # STYLE "Palette": the mains hold a light and a dark tone at least this far apart in L*
SHADE_GRADIENTS = (
    "countershade",
    "sunlit",
    "none",
)  # lib.GRADIENTS holds the ramps; "none" has none
SHADING_MAX = {
    "strength": 1,
    "ao": 1,
    "gradient_strength": 1,
    "tone_noise": 0.4,
    "hue_shift": 0.08,
}


def palette_fails(s: dict[str, Any]) -> list[str]:
    """STYLE "Palette": 2-4 mains in the house HSV range, with a light and a dark tone among them."""
    mains = s["palette"].get("main", [])
    # a palette that predates the light/dark rule (an asset already shipped) keeps its look with palette.why
    kept = len(str(s["palette"].get("why", "")).split()) >= 4
    if not (1 if kept else 2) <= len(mains) <= 4:
        return ["palette.main needs 2-4 colors (a light and a dark tone at least)"]
    fails = []
    for c in mains:
        _, S, V = hsv(c)
        if V < 0.35 or V > 0.98:
            fails.append(f"{c} value {V:.2f} outside 0.35-0.98")
        if S > 0.15 and not 0.45 <= S <= 0.95:
            fails.append(
                f"{c} saturation {S:.2f} outside 0.45-0.95 (neutrals <0.15 allowed)"
            )
    ls = [lightness(c) for c in mains]
    if max(ls) - min(ls) < MAIN_CONTRAST_L and not kept:
        fails.append(
            f"palette.main lightness spread {max(ls) - min(ls):.0f} L* under {MAIN_CONTRAST_L}: pick a light and a dark tone"
            " (olive #5f8a3c to sand #d9bd6a is 25); near-identical mains read as one flat colour at card size"
        )
    return fails


def shading_fails(s: dict[str, Any]) -> list[str]:
    """STYLE "Shading": the optional `shading` block tunes the house tone pass the build paints into the colour."""
    sh = s.get("shading")
    if sh is None:
        return []
    if not isinstance(sh, dict):
        return [
            f"shading must be an object {{{', '.join(SHADING_MAX)}, gradient, why}}"
        ]
    fails = [
        f"shading.{k} 0-{hi}"
        for k, hi in SHADING_MAX.items()
        if not num(sh, k, 0, 0, hi)
    ]
    if sh.get("gradient", "countershade") not in SHADE_GRADIENTS:
        fails.append(f"shading.gradient must be {'|'.join(SHADE_GRADIENTS)}")
    st = sh.get("strength", 1)
    weaker = (num(sh, "strength", 1, 0, 1) and st < 0.5) or sh.get("gradient") == "none"
    if weaker and len(str(sh.get("why", "")).split()) < 4:
        fails.append(
            "shading.why: why this model needs flatter colour than the house look (strength under 0.5 or gradient none)"
        )
    return fails


def main(path: str) -> dict[str, Any]:
    s = json.load(open(path))
    fails = []
    kind = s.get("kind", "creature")
    if kind not in RARITY:
        return {
            "gate": "spec-check",
            "pass": False,
            "fails": [f"kind {kind} must be creature|plant|scenery"],
        }
    need = (
        [
            "id",
            "name",
            "biome",
            "rarity",
            "archetype",
            "reference",
            "size",
            "palette",
            "budget",
        ]
        + (["motion"] if kind != "scenery" else [])
        + (["locomotion"] if kind == "creature" else [])
    )
    fails += [f"missing {k}" for k in need if k not in s]
    if fails:
        return {"gate": "spec-check", "pass": False, "fails": fails}
    fails += surface_fails(s) + shading_fails(s) + palette_fails(s)
    if not re.fullmatch(r"[a-z][a-z0-9_]{2,31}", s["id"]):
        fails.append("id must be snake_case 3-32 chars")
    fn = os.path.basename(path)
    parent = os.path.basename(os.path.dirname(os.path.abspath(path)))
    if fn != s["id"] + ".json" and not (
        fn == "spec.json" and parent == s["id"]
    ):  # specs/<id>.json or out/dryrun/<id>/spec.json
        fails.append("filename must be <id>.json (or <id>/spec.json)")
    if s["rarity"] not in RARITY[kind]:
        fails.append(f"rarity must be one of {sorted(RARITY[kind])} for kind {kind}")
    if kind == "creature" and s["locomotion"] not in {
        "swim",
        "walk",
        "fly",
        "drift",
        "rooted",
        "crawl",
    }:
        fails.append("locomotion")
    bpath = model_files.resolve("biomes.json")
    if bpath:
        bs = {b["id"]: b for b in json.load(open(bpath))["biomes"]}
        b = bs.get(s["biome"])
        if b is None:
            fails.append(f"biome {s['biome']} not in biomes.json")
        elif kind == "creature" and s["locomotion"] not in b["locomotion"]:
            fails.append(
                f"locomotion {s['locomotion']} not allowed in biome {b['name']} ({b['locomotion']})"
            )
    L = body_length(s)
    if not 0.03 <= L <= MAX_LENGTH_M:
        fails.append(f"length_m {L} outside 0.03-{MAX_LENGTH_M:g}")
    span = s["size"].get("span_m")
    if kind == "creature" and max(L, span or 0) > CREATURE_MAX_M:
        fails.append(
            f"length_m/span_m {max(L, span or 0)} over {CREATURE_MAX_M:g}: the Ecosystem's swim paths and spacing hold "
            "creatures up to that (bigger ones never finish entering); brief a bigger species at that size "
            "(creature CONTRACT.md 'Space')"
        )
    if span is not None and (
        kind != "creature"
        or s.get("symmetry", "bilateral") == "radial"
        or not L <= span <= 3 * L
    ):
        fails.append(
            "size.span_m: creatures with bilateral symmetry only, 1-3x length_m (a body wider than long)"
        )
    if kind == "plant":
        return _plant(s, fails)
    if kind == "scenery":
        return _scenery(s, fails)
    idle = s["motion"].get("idle", {})
    feed = s["motion"].get("feed", {})
    if not 48 <= idle.get("frames", 0) <= 144:
        fails.append("idle.frames 48-144")
    if not 36 <= feed.get("frames", 0) <= 96:
        fails.append("feed.frames 36-96")
    if idle.get("cycles", 0) < 1 or int(idle.get("cycles", 0)) != idle.get("cycles"):
        fails.append("idle.cycles whole number >=1")
    if not feed.get("technique"):
        fails.append("feed.technique must describe how this body plan eats")
    sulk = s["motion"].get("sulk", {})
    if not 48 <= sulk.get("frames", 0) <= 144:
        fails.append("sulk.frames 48-144")
    if sulk.get("cycles", 0) < 1 or int(sulk.get("cycles", 0)) != sulk.get("cycles"):
        fails.append("sulk.cycles whole number >=1")
    if not sulk.get("technique"):
        fails.append("sulk.technique must describe how this body plan mopes")
    if s.get("symmetry", "bilateral") not in {"bilateral", "radial"}:
        fails.append("symmetry must be bilateral|radial")
    if s.get("mouth", "front") not in {"front", "underside"}:
        fails.append("mouth must be front|underside")
    fails += eye_fails(s.get("eye") or {})
    mat = s.get("material", {})
    if not 0.25 <= mat.get("roughness", 0.35) <= 0.55:
        fails.append("material.roughness 0.25-0.55 (STYLE)")
    if not 0 <= mat.get("coat", 0.35) <= 0.6:
        fails.append("material.coat 0-0.6 (STYLE)")
    if s["budget"].get("tris", 1e9) > TRIS.get(s["rarity"], 0):
        fails.append("tris over rarity budget")
    fails += _rest(s)
    # uniqueness vs. roster: idle length/cycles combo should differ from shipped creatures
    roster = model_files.resolve("roster.json")
    if roster:
        for c in json.load(open(roster))["models"]:
            if c["id"] == s["id"] or c.get("kind", "creature") != "creature":
                continue
            p = model_files.resolve(c["spec"])
            if p:
                o = json.load(open(p))["motion"]["idle"]
                if (o.get("frames"), o.get("cycles")) == (
                    idle.get("frames"),
                    idle.get("cycles"),
                ):
                    fails.append(
                        f"idle loop identical to {c['id']}; vary frames or cycles"
                    )
    return {"gate": "spec-check", "pass": not fails, "fails": fails}


REST_ON = {
    "lie": {"sand"},
    "cling": {"rock", "branch", "prop"},
    "hang": {"branch", "prop"},
}


RELIEF_PATTERNS = (
    "rough",
    "granular",
    "scaled",
    "ridged",
)  # lib._relief_height draws these


def body_length(s: dict[str, Any]) -> float:
    """The spec's body length in metres: length (else height); scenery takes its footprint when wider (flat props)."""
    sz = s["size"]
    if s.get("kind") == "scenery":
        return max(sz.get("height_m", 0), sz.get("footprint_m", 0))
    return sz.get("length_m", sz.get("height_m", 0))


def scale_length(s: dict[str, Any]) -> float:
    """The size scale-relative things use (relief, motion, shape tolerances): the body length, or the span when a body
    is wider than long (a crab's span_m, creature CONTRACT.md "Body plans")."""
    return max(body_length(s), s["size"].get("span_m") or 0)


# STYLE "Eyes": an eye's diameter as a share of what it is sized against, per mount: (default, min, max, what). The
# build sizes eyes from it (lib.size_eyes) and spec-check bounds eye.size by it.
EYE_SIZE = {
    "head": (0.18, 0.10, 0.60, "head depth at the eye"),
    "stalk": (0.04, 0.02, 0.06, "body length"),
}


def eye_fails(eye: dict[str, Any]) -> list[str]:
    """STYLE "Eyes": eye.size is the diameter as a share of the head depth at the eye (mount "head", the default) or of
    body length (mount "stalk"); a size that isn't the default says why (the species' real eye, in a sentence)."""
    if not isinstance(eye, dict):
        return ["eye must be an object"]
    mount = eye.get("mount", "head")
    if not isinstance(mount, str) or mount not in EYE_SIZE:
        return ["eye.mount must be head|stalk"]
    out = []
    _, lo, hi, what = EYE_SIZE[mount]
    if "size" in eye:
        size = eye["size"]
        if (
            isinstance(size, bool)
            or not isinstance(size, (int, float))
            or not lo <= size <= hi
        ):
            out.append(f"eye.size {lo}-{hi} of {what} (STYLE)")
        if not eye.get("why"):
            out.append("eye.size needs eye.why: what the real species' eye is like")
    return out


def surface_fails(s: dict[str, Any]) -> list[str]:
    """STYLE.md Form: coarse relief (a baked normal map) and creases where the species has them; never micro-detail."""
    sf = s.get("surface")
    if sf is None:
        return []
    if not isinstance(sf, dict):
        return ["surface must be an object {relief, edges}"]
    fails = []
    r, e = sf.get("relief"), sf.get("edges")

    if r is not None and not isinstance(r, dict):
        fails.append(
            "surface.relief must be an object {pattern, size, strength, parts?}"
        )
    elif r is not None:
        if r.get("pattern") not in RELIEF_PATTERNS:
            fails.append(f"surface.relief.pattern must be {'|'.join(RELIEF_PATTERNS)}")
        if not num(r, "size", 0.03, 0.015, 0.25):
            fails.append(
                "surface.relief.size 0.015-0.25 of body length, or span when wider (coarse: no pores or micro-scales, STYLE)"
            )
        if not num(r, "strength", 0.5, 0.1, 1):
            fails.append("surface.relief.strength 0.1-1")
        if not isinstance(r.get("parts", []), list):
            fails.append("surface.relief.parts must be a list of part names")
    if e is not None and not isinstance(e, dict):
        fails.append("surface.edges must be an object {subdiv, crease_deg, sharp_deg}")
    elif e is not None:
        if e.get("subdiv", 1) not in (0, 1, 2) or isinstance(e.get("subdiv"), bool):
            fails.append("surface.edges.subdiv must be 0, 1 or 2")
        if not num(e, "crease_deg", 45, 15, 90):
            fails.append("surface.edges.crease_deg 15-90")
        if not num(e, "sharp_deg", 60, 45, 90):
            fails.append(
                "surface.edges.sharp_deg 45-90 (lower shades rounded parts as facets; 60+ is usual)"
            )
    if (r or e) and len(str(sf.get("why", "")).split()) < 4:
        fails.append(
            "surface.why: what the real species' skin or outline is like (relief and edges only where it has them)"
        )
    return fails


def _rest(s: dict[str, Any]) -> list[str]:
    """Optional creature `rest` (models/creature/CONTRACT.md "Resting"; docs/design/creature-rest.md)."""
    r = s.get("rest")
    if r is None:
        return []  # never rests; a rooted creature without rest stands on the sand
    f = []
    if not isinstance(r, dict):
        return ["rest must be an object {on, pose, why, share?, bout_s?}"]
    pose, on = r.get("pose"), r.get("on")
    if pose not in REST_ON:
        f.append("rest.pose must be cling|lie|hang")
    elif on not in REST_ON[pose]:
        f.append(
            f"rest.on {on} doesn't fit pose {pose} (allowed: {sorted(REST_ON[pose])})"
        )
    if not str(r.get("why", "")).strip():
        f.append("rest.why: one sentence on how the real animal rests")
    share = r.get("share", 0.35)
    if not isinstance(share, (int, float)) or not 0 < share <= 1:
        f.append("rest.share must be > 0 and <= 1")
    elif (share == 1) != (s["locomotion"] == "rooted"):
        f.append("rest.share 1 (sessile) and locomotion rooted go together")
    b = r.get("bout_s", [10, 25])
    if not (
        isinstance(b, list)
        and len(b) == 2
        and all(isinstance(x, (int, float)) for x in b)
        and 3 <= b[0] <= b[1] <= 300
    ):
        f.append("rest.bout_s must be [min, max] seconds, 3-300")
    if (pose == "hang" or s["locomotion"] == "fly") and not s["motion"].get("perch"):
        f.append(
            "motion.perch required (hanging or flying creatures can't rest on their idle)"
        )
    p = s["motion"].get("perch")
    if p:
        if not 48 <= p.get("frames", 0) <= 144:
            f.append("perch.frames 48-144")
        if p.get("cycles", 0) < 1 or int(p.get("cycles", 0)) != p.get("cycles"):
            f.append("perch.cycles whole number >=1")
        if not p.get("technique"):
            f.append(
                "perch.technique must describe the resting body (wings folded, tentacles fanned...)"
            )
    return f


LIBRARY_REASON_MIN = 20  # characters: a real sentence, not "ok"


def _plant(s: dict[str, Any], fails: list[str]) -> dict[str, Any]:
    """Plant contract (models/plant/CONTRACT.md): per-stage sway loops + a tend reaction, and the species' own
    generator (archetype == id, models/plant/archetypes/<id>.py, copied from a growth form named in `based_on`).
    Building straight on a library growth form needs notes.why_library_form: why that form, as is, is the species."""
    arch_dir = os.path.join(model_files.MODELS, "plant", "archetypes")
    if s["archetype"] == s["id"]:
        if not os.path.exists(os.path.join(arch_dir, s["id"] + ".py")):
            fails.append(
                f"archetype {s['id']}: write models/plant/archetypes/{s['id']}.py (the species' own generator)"
            )
        if not os.path.exists(
            os.path.join(arch_dir, str(s.get("based_on", "")) + ".py")
        ):
            fails.append(
                "based_on must name the growth form the generator was copied from (models/plant/archetypes/)"
            )
    else:
        why = str((s.get("notes") or {}).get("why_library_form", "")).strip()
        if len(why) < LIBRARY_REASON_MIN:
            fails.append(
                f"archetype {s['archetype']} is a shared growth form: give the species its own generator "
                f"(archetype = id, based_on = the form) or say in notes.why_library_form why the form as is is the species"
            )
    sw = s["motion"].get("sway", {})
    td = s["motion"].get("tend", {})
    if not 48 <= sw.get("frames", 0) <= 144:
        fails.append("motion.sway.frames 48-144")
    if sw.get("cycles", 0) < 1 or int(sw.get("cycles", 0)) != sw.get("cycles"):
        fails.append("motion.sway.cycles whole number >=1")
    if not 24 <= td.get("frames", 0) <= 72:
        fails.append("motion.tend.frames 24-72")
    if s["budget"].get("tris", 1e9) > TRIS.get(s["rarity"], 0):
        fails.append("tris over rarity budget")
    return {"gate": "spec-check", "pass": not fails, "fails": fails}


def _scenery(s: dict[str, Any], fails: list[str]) -> dict[str, Any]:
    """Scenery contract (models/scenery/CONTRACT.md): one prop, small budget, optional seamless sway."""
    if "height_m" not in s["size"]:
        fails.append("size.height_m required (ground to top)")
    if s["budget"].get("tris", 1e9) > 3000:
        fails.append("budget.tris <= 3000 (scenery)")
    if s["budget"].get("texture", 512) > 512:
        fails.append("budget.texture <= 512 (scenery)")
    sw = (s.get("motion") or {}).get("sway")
    if (
        sw and sw.get("mode") == "shader"
    ):  # Ecosystem vertex shader: amp is a fraction of the prop's size, period in seconds
        if not 0.01 <= sw.get("amp", 0) <= 0.15:
            fails.append("motion.sway.amp 0.01-0.15 (fraction of size)")
        if not 3 <= sw.get("period_s", 0) <= 12:
            fails.append("motion.sway.period_s 3-12")
        if not 0 <= sw.get("lift", 0) <= 1:
            fails.append("motion.sway.lift 0-1")
    elif sw:
        if not 48 <= sw.get("frames", 0) <= 144:
            fails.append("motion.sway.frames 48-144")
        if sw.get("cycles", 0) < 1 or int(sw.get("cycles", 0)) != sw.get("cycles"):
            fails.append("motion.sway.cycles whole number >=1")
    sit = s.get("sit") or {}
    if sit.get("mode") not in ("upright", "follow", "drape"):
        fails.append(
            "sit.mode upright|follow|drape (how it rests on the ground; see scenery/CONTRACT.md)"
        )
    if len(str(sit.get("why", "")).split()) < 6:
        fails.append(
            "sit.why: reason from the real thing (what holds it, is it rigid, does it hug bumps)"
        )
    if sw:
        if len(str(sw.get("personality", "")).split()) < 4:
            fails.append(
                "motion.sway.personality: a sentence on how it should move (the judges grade sway_readable against it)"
            )
    if not isinstance(s.get("pass_through", False), bool):
        fails.append("pass_through must be true|false")
    mat = s.get("material", {})
    if not 0.25 <= mat.get("roughness", 0.5) <= 0.55:
        fails.append("material.roughness 0.25-0.55 (STYLE)")
    return {"gate": "spec-check", "pass": not fails, "fails": fails}


if __name__ == "__main__":
    r = main(sys.argv[1])
    print(json.dumps(r, indent=1))
    sys.exit(0 if r["pass"] else 1)
