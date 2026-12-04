#!/usr/bin/env python3
"""Validate models/biomes.json (all biomes, or one id). Exit 0 = PASS, 1 = FAIL. Warnings never fail.
Usage: python3 models/shared/tools/check_biome.py [biome_id]
Checks: ids 0..n-1 in order, required fields, medium, palette hex, scene is one the Ecosystem can build (LOOKS keys in src/packages/ecosystem/lib/frames.ts; optional
when `phases` or `scenery`, plus `frame`, are given). Scenery: `phases` (5 phases, each a growing `size`, at most one landmark, 1-4 entries with a
fill mode field|scatter|cluster|landmark and that mode's data; phase 0 needs a base layer that shows at its start (scatter, cluster, or a field starting at 1+); `space` 0-0.8; field counts up to FIELD_CAP in
src/packages/ecosystem/lib/phases.ts), or an older board's flat `scenery` list (valid spread/scale/phase, every phase 0..4 gets a piece), never both;
every scenery id is a roster model of kind scenery (or not built yet: warns). `frame` colours are hex,
`owns` motifs unique across biomes, unique names, `neglect` (required with scenery: blight prop, form, grows_on, murk); warns when the main hue sits too close to a neighbour's.
Archive (biomes.archive.json, past games): reusing an archived name fails; an archived owned motif warns (biome-brief's
archive review decides, and must say why in its report)."""

import colorsys
import json
import re
import sys
from pathlib import Path
from typing import Any, TypeGuard

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import model_files  # where the board's roster, biomes and specs live

BIOMES = model_files.resolve("biomes.json") or model_files.BOARD / "biomes.json"
ARCHIVE = (
    model_files.resolve("biomes.archive.json")
    or model_files.BOARD / "biomes.archive.json"
)
LOOKS_SRC = ROOT / "src" / "packages" / "ecosystem" / "lib" / "frames.ts"
PHASES_SRC = ROOT / "src" / "packages" / "ecosystem" / "lib" / "phases.ts"
ROSTER = model_files.resolve("roster.json") or model_files.BOARD / "roster.json"
SPREADS = {"cluster", "scatter", "edge", "back"}
MODES = {"field", "scatter", "cluster", "landmark"}
AREAS = {"floor", "edge", "back"}
PHASE_COUNT = 5
HEX = re.compile(r"#[0-9a-fA-F]{6}")
MEDIA = {"water", "land", "air"}
LOCO = {
    "swim",
    "drift",
    "crawl",
    "rooted",
    "walk",
    "fly",
    "climb",
    "burrow",
    "hop",
    "glide",
}
GROWS_ON = {"rocks", "ground"}
LOOK_KEYS = ["shape", "palette", "ground", "owns", "creatures", "plants", "motion"]


def scenes() -> set[str]:
    m = re.search(r"export const LOOKS\b[^=]*= \{(.*?)\};", LOOKS_SRC.read_text(), re.S)
    return set(re.findall(r"(\w+): \{", m.group(1))) if m else set()


def field_cap() -> int:
    m = (
        re.search(r"export const FIELD_CAP = (\d+);", PHASES_SRC.read_text())
        if PHASES_SRC.exists()
        else None
    )
    return int(m.group(1)) if m else 240


def is_range(v: object) -> TypeGuard[list[float]]:
    return (
        isinstance(v, list)
        and len(v) == 2
        and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in v)
    )


def check_piece_id(
    p: str, i: object, what: str, ros: dict[str, Any], err: list[str], warn: list[str]
) -> None:
    if not isinstance(i, str) or not i:
        err.append(f"{p}: {what} needs a scenery id")
    elif i not in ros:
        warn.append(
            f"{p}: {what} '{i}' not built yet; its slot stays empty until scenery-make ships it"
        )
    elif ros[i].get("kind") != "scenery":
        err.append(
            f"{p}: {what} '{i}' is a roster model of kind {ros[i].get('kind')!r}, not scenery"
        )


def check_phases(
    p: str, b: dict[str, Any], ros: dict[str, Any], err: list[str], warn: list[str]
) -> None:
    """The phases format: 5 phases of {size, landmark?, scenery: [{id, mode, mode data}]} plus the biome's `space`."""
    cap = field_cap()
    space = b.get("space")
    if space is not None and (
        not isinstance(space, (int, float))
        or isinstance(space, bool)
        or not 0 <= space <= 0.8
    ):
        err.append(f"{p}: space (share of the floor kept clear) must be a number 0-0.8")
    phases = b.get("phases")
    if not isinstance(phases, list) or len(phases) != PHASE_COUNT:
        err.append(
            f"{p}: phases must list exactly {PHASE_COUNT} phases (one per Ecosystem phase)"
        )
        return
    last = 0.0
    for n, ph in enumerate(phases):
        q = f"{p} phase {n}"
        if not isinstance(ph, dict):
            err.append(f"{q}: must be an object {{size, landmark?, scenery}}")
            continue
        size = ph.get("size")
        if (
            not isinstance(size, (int, float))
            or isinstance(size, bool)
            or not 0.5 <= size <= 2
        ):
            err.append(f"{q}: size (floor and camera scale) must be a number 0.5-2")
        elif size < last:
            err.append(
                f"{q}: size {size} is smaller than the phase before ({last}); the scene only steps out"
            )
        else:
            last = size
        landmarks = 0
        if "landmark" in ph:
            landmarks += 1
            check_piece_id(q, ph.get("landmark"), "landmark", ros, err, warn)
        sc = ph.get("scenery")
        if not isinstance(sc, list) or not 1 <= len(sc) <= 4:
            err.append(f"{q}: scenery must list 1-4 entries (2-3 kinds is the aim)")
            continue
        kinds = {
            it.get("id")
            for it in sc
            if isinstance(it, dict) and it.get("mode") != "landmark"
        }
        if len(kinds) < 2:
            warn.append(
                f"{q}: {len(kinds)} scenery kind(s) besides its landmark; 2-3 keep each phase's mix changing"
            )
        base = False
        for it in sc:
            if not isinstance(it, dict):
                err.append(f"{q}: each scenery entry must be an object")
                continue
            i, mode = it.get("id"), it.get("mode")
            check_piece_id(q, i, "scenery", ros, err, warn)
            if mode not in MODES:
                err.append(
                    f"{q}: scenery '{i}' mode {mode!r} must be one of {sorted(MODES)}"
                )
                continue
            sc_range = it.get("scale")
            if mode == "landmark":
                landmarks += 1
                if "count" in it and it.get("count") != 1:
                    err.append(f"{q}: landmark '{i}' is one piece (drop count)")
            if mode == "field":
                c = it.get("count")
                if is_range(c) and c[0] >= 1:
                    base = True
                if not is_range(c) or not 0 <= c[0] <= c[1] <= cap or c[1] < 1:
                    err.append(
                        f"{q}: field '{i}' count [start, end] with 0 <= start <= end <= {cap} and end >= 1"
                    )
                if not is_range(sc_range) or not 0 < sc_range[0] <= sc_range[1] <= 4:
                    err.append(
                        f"{q}: field '{i}' scale [start, end] with 0 < start <= end <= 4"
                    )
            elif mode in ("scatter", "cluster"):
                base = True
                c = it.get("count")
                if not isinstance(c, int) or isinstance(c, bool) or not 1 <= c <= 40:
                    err.append(f"{q}: {mode} '{i}' count 1-40")
                if not is_range(sc_range) or not 0 < sc_range[0] <= sc_range[1] <= 4:
                    err.append(
                        f"{q}: {mode} '{i}' scale [min,max] with 0 < min <= max <= 4"
                    )
            elif sc_range is not None and (
                not is_range(sc_range) or not 0 < sc_range[0] <= sc_range[1] <= 4
            ):
                err.append(
                    f"{q}: landmark '{i}' scale [min,max] with 0 < min <= max <= 4"
                )
            if "area" in it and (mode != "scatter" or it["area"] not in AREAS):
                err.append(
                    f"{q}: scenery '{i}' area must be one of {sorted(AREAS)}, on a scatter entry only"
                )
            if "pass_through" in it and not isinstance(it["pass_through"], bool):
                err.append(f"{q}: scenery '{i}' pass_through must be true or false")
        if landmarks > 1:
            err.append(
                f"{q}: {landmarks} landmarks; a phase has at most one (its `landmark` or one entry with mode landmark)"
            )
        if n == 0 and not base:
            err.append(
                f"{q}: phase 0 needs a scatter or cluster entry, or a field starting at count 1 or more (its base layer: never a bare floor)"
            )


def scenery_ids(b: dict[str, Any]) -> set[str]:
    ids = {it.get("id") for it in (b.get("scenery") or []) if isinstance(it, dict)}
    for ph in b.get("phases") or []:
        if isinstance(ph, dict):
            ids |= {
                it.get("id") for it in (ph.get("scenery") or []) if isinstance(it, dict)
            }
            if ph.get("landmark"):
                ids.add(ph["landmark"])
    return {i for i in ids if isinstance(i, str)}


def hue(hexc: str) -> float:
    r, g, b = (int(hexc[i : i + 2], 16) / 255 for i in (1, 3, 5))
    return colorsys.rgb_to_hls(r, g, b)[0] * 360


def main() -> int:
    only = int(sys.argv[1]) if len(sys.argv) > 1 else None
    data = json.loads(BIOMES.read_text())
    bs, err, warn, known = data.get("biomes", []), [], [], scenes()
    for i, b in enumerate(bs):
        if b.get("id") != i:
            err.append(
                f"biome #{i}: id must be {i} (ids run 0..n-1 in order), got {b.get('id')}"
            )
    arch = json.loads(ARCHIVE.read_text()).get("biomes", []) if ARCHIVE.exists() else []
    arch_names = {str(a.get("name", "")).lower() for a in arch}
    arch_owns = {
        m.strip().lower(): a.get("name")
        for a in arch
        for m in (a.get("look") or {}).get("owns", [])
    }
    owners, names = {}, {}
    for b in bs:
        for m in (b.get("look") or {}).get("owns", []):
            owners.setdefault(m.strip().lower(), []).append(b.get("id"))
        names.setdefault(str(b.get("name", "")).lower(), []).append(b.get("id"))
    for b in bs:
        bid = b.get("id")
        if only is not None and bid != only:
            continue
        p = f"biome {bid} ({b.get('name')})"
        sc = b.get("scenery")
        ph = b.get("phases")
        placed = sc is not None or ph is not None
        need = ["name", "medium", "light", "locomotion", "examples", "look"] + (
            [] if (sc or ph) and b.get("frame") else ["scene"]
        )
        for k in need:
            if not b.get(k):
                err.append(f"{p}: missing {k}")
        if b.get("medium") not in MEDIA:
            err.append(f"{p}: medium must be one of {sorted(MEDIA)}")
        bad = [x for x in b.get("locomotion", []) if x not in LOCO]
        if bad:
            err.append(f"{p}: unknown locomotion {bad} (known: {sorted(LOCO)})")
        if len(b.get("examples", [])) < 3:
            err.append(f"{p}: give at least 3 example species")
        if b.get("scene") and b["scene"] not in known:
            err.append(
                f"{p}: scene '{b['scene']}' has no builder in the Ecosystem's LOOKS (have: {sorted(known)})"
            )
        ros = (
            {m["id"]: m for m in json.loads(ROSTER.read_text()).get("models", [])}
            if ROSTER.exists()
            else {}
        )
        if sc is not None and ph is not None:
            err.append(f"{p}: give `phases` or the older flat `scenery`, not both")
        elif ph is not None:
            check_phases(p, b, ros, err, warn)
        if sc is not None and ph is None:
            phases = set()
            for it in sc:
                i = it.get("id")
                if i not in ros:
                    warn.append(
                        f"{p}: scenery '{i}' not built yet; set incomplete, the placer skips it (scenery-make retries)"
                    )
                elif ros[i].get("kind") != "scenery":
                    err.append(
                        f"{p}: scenery '{i}' is a roster model of kind {ros[i].get('kind')!r}, not scenery"
                    )
                if it.get("spread", "scatter") not in SPREADS:
                    err.append(
                        f"{p}: scenery '{i}' spread must be one of {sorted(SPREADS)}"
                    )
                lo, hi = it.get("scale", [1, 1])
                if not 0 < lo <= hi <= 4:
                    err.append(
                        f"{p}: scenery '{i}' scale [min,max] with 0 < min <= max <= 4"
                    )
                if not 1 <= it.get("count", 1) <= 40:
                    err.append(f"{p}: scenery '{i}' count 1-40")
                ph = it.get("phases") or [it.get("phase"), it.get("phase")]
                if ph[0] is None or not (0 <= ph[0] <= ph[1] <= 4):
                    err.append(
                        f"{p}: scenery '{i}' needs phase 0-4 or phases [first,last] (it grows by phase)"
                    )
                else:
                    phases |= set(
                        range(ph[0], min(ph[1], ph[0] + it.get("count", 1) - 1) + 1)
                    )
            miss = sorted(set(range(5)) - phases)
            if miss:
                err.append(
                    f"{p}: scenery leaves phase(s) {miss} empty; every phase must add something"
                )
        ng = b.get("neglect")
        if placed and not ng:
            err.append(
                f"{p}: missing neglect (how this biome shows neglected tasks: blight prop + murk)"
            )
        if ng:
            bl = ng.get("blight")
            for k in ("blight", "form", "grows_on", "murk", "murk_name"):
                if not ng.get(k):
                    err.append(f"{p}: neglect.{k} missing")
            if bl and bl in scenery_ids(b):
                err.append(
                    f"{p}: neglect.blight '{bl}' is one of the biome's scenery pieces; blight needs its own prop"
                )
            if bl and bl not in ros:
                warn.append(
                    f"{p}: neglect.blight '{bl}' not built yet; the Ecosystem falls back to generic tufts (scenery-make builds it)"
                )
            elif bl and ros[bl].get("kind") != "scenery":
                err.append(
                    f"{p}: neglect.blight '{bl}' is a roster model of kind {ros[bl].get('kind')!r}, not scenery"
                )
            if ng.get("grows_on") and ng["grows_on"] not in GROWS_ON:
                err.append(f"{p}: neglect.grows_on must be one of {sorted(GROWS_ON)}")
            if not 1 <= ng.get("count", 30) <= 60:
                err.append(f"{p}: neglect.count 1-60")
            lo, hi = ng.get("scale", [1, 1])
            if not 0 < lo <= hi <= 4:
                err.append(f"{p}: neglect.scale [min,max] with 0 < min <= max <= 4")
            if ng.get("murk") and not HEX.fullmatch(ng["murk"]):
                err.append(f"{p}: neglect.murk {ng['murk']} must be #rrggbb")
        fr = b.get("frame") or {}
        for c in [fr.get("ground")] + list(fr.get("water") or []):
            if c is not None and not HEX.fullmatch(c):
                err.append(f"{p}: frame colour {c} must be #rrggbb")
        look = b.get("look") or {}
        for k in LOOK_KEYS:
            if not look.get(k):
                err.append(f"{p}: look.{k} missing")
        pal = look.get("palette", [])
        if len(pal) != 4 or not all(
            re.fullmatch(r"#[0-9a-fA-F]{6}", c or "") for c in pal
        ):
            err.append(
                f"{p}: look.palette must be 4 hex colours [sky/water, depth/horizon, ground, accent]"
            )
        if len(look.get("owns", [])) < 3:
            err.append(f"{p}: look.owns needs at least 3 motifs")
        for m in look.get("owns", []):
            o = owners.get(m.strip().lower(), [])
            if len(o) > 1:
                err.append(
                    f"{p}: motif '{m}' is also owned by biome(s) {[x for x in o if x != bid]}"
                )
        if str(b.get("name", "")).lower() in arch_names:
            err.append(f"{p}: name was used by an archived biome; pick a new one")
        for m in look.get("owns", []):
            if m.strip().lower() in arch_owns:
                warn.append(
                    f"{p}: motif '{m}' was owned by archived biome '{arch_owns[m.strip().lower()]}' (keep only with a reason)"
                )
        if len(names.get(str(b.get("name", "")).lower(), [])) > 1:
            err.append(f"{p}: name already used")
        if len(pal) == 4 and all(
            re.fullmatch(r"#[0-9a-fA-F]{6}", c or "") for c in pal
        ):
            for n in (bid - 1, bid + 1):
                if 0 <= n < len(bs):
                    q = (bs[n].get("look") or {}).get("palette", [])
                    if q and re.fullmatch(r"#[0-9a-fA-F]{6}", q[0] or ""):
                        d = abs(hue(pal[0]) - hue(q[0])) % 360
                        if min(d, 360 - d) < 15:
                            warn.append(
                                f"{p}: main hue within 15° of neighbour biome {n}; consider a different hue family"
                            )
    for w in warn:
        print("WARN", w)
    for e in err:
        print("FAIL", e)
    print("PASS" if not err else f"FAIL ({len(err)})")
    sys.exit(1 if err else 0)


if __name__ == "__main__":
    main()
