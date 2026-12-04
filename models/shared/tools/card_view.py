#!/usr/bin/env python3
"""The contact sheet's card-size view inputs for a spec (verify.sh): prints "<px per metre> <extra display scale> <note>",
or nothing for a plant (no Ecosystem-card size). Scenery is drawn at its biomes.json placement scale on top of px_per_m, so
it gets the smallest placement in its biome (the worst case), read from `phases` or an older board's flat `scenery`. A
field counts at its grown scale: it starts as sprouts meant to be tiny. A phase's `landmark` stands at its true size (1).
Usage: python3 models/shared/tools/card_view.py <models dir> <spec.json>"""

import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import model_files  # where the board's biomes live


def placement_scales(biome: dict[str, Any], piece: str) -> list[float]:
    """Every scale `piece` is placed at in `biome` (entries without a scale use the Ecosystem's defaults and are skipped)."""
    entries = [e for e in biome.get("scenery") or [] if isinstance(e, dict)]
    scales: list[float] = []
    for phase in biome.get("phases") or []:
        if not isinstance(phase, dict):
            continue
        if phase.get("landmark") == piece:
            scales.append(1.0)
        entries += [e for e in phase.get("scenery") or [] if isinstance(e, dict)]
    for e in entries:
        scale = e.get("scale")
        if e.get("id") == piece and isinstance(scale, list) and len(scale) == 2:
            scales.append(scale[1] if e.get("mode") == "field" else scale[0])
    return scales


def main() -> None:
    root, spec_path = sys.argv[1:3]
    spec = json.loads(Path(spec_path).read_text())
    kind = spec.get("kind", "creature")
    if kind == "plant":
        return
    ppm, scale, note = (
        json.loads((Path(root) / "shared" / "card_view.json").read_text())["px_per_m"],
        1.0,
        "",
    )
    if kind == "scenery":
        note = "not placed in biomes.json: scale 1"
        path = model_files.resolve("biomes.json")
        for b in json.loads(path.read_text()).get("biomes", []) if path else []:
            mine = (
                placement_scales(b, spec["id"])
                if b.get("id") == spec.get("biome")
                else []
            )
            if mine:
                scale, note = (
                    min(mine),
                    f"smallest biome placement, scale {min(mine):g}",
                )
    print(ppm, scale, note)


if __name__ == "__main__":
    main()
