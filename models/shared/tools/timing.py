"""Per-stage wall-clock timing for one model's output dir: <dir>/timing.json, {"build": {stage: s}, "verify": {stage: s}}.
build.py records its stages (blockout, model, material, finalize, bake, rig, animate, export) and verify.sh its gates and
renders, so a slow stage shows up by name instead of being guessed from the run's total minutes. Each step rewrites only
its own section, so a rebuild without a re-verify keeps the old verify times beside the new build times.

Usage: python3 models/shared/tools/timing.py begin <dir> <step>        # clear <step>'s times and start its clock
       python3 models/shared/tools/timing.py lap <dir> <step> <stage>  # <stage> took the time since the last begin or lap
       python3 models/shared/tools/timing.py show <dir>                # stages, slowest first, with each step's total
In Python: t = timing.Stages(dir, "build"); with t("bake"): ...  (saved after every stage)."""

import json
import os
import sys
import time
from collections.abc import Iterator
from contextlib import contextmanager

MARKS = (
    "_marks"  # wall-clock start of each step's current lap, for the shell's begin/lap
)


def _path(d: str) -> str:
    return os.path.join(d, "timing.json")


def _raw(d: str) -> dict[str, dict[str, float]]:
    try:
        return json.load(open(_path(d)))
    except (OSError, ValueError):
        return {}


def load(d: str) -> dict[str, dict[str, float]]:
    """Each step's stage seconds, without the lap marks."""
    return {s: sec for s, sec in _raw(d).items() if s != MARKS}


MARKS = (
    "_marks"  # wall-clock start of each step's current lap, for the shell's begin/lap
)


def _save(d: str, data: dict[str, dict[str, float]]) -> None:
    os.makedirs(d, exist_ok=True)
    tmp = _path(d) + ".tmp"
    json.dump(data, open(tmp, "w"), indent=1)
    os.replace(tmp, _path(d))


def begin(d: str, step: str) -> None:
    data = _raw(d)
    data[step] = {}
    data.setdefault(MARKS, {})[step] = time.time()
    _save(d, data)


def add(d: str, step: str, stage: str, seconds: float) -> None:
    data = _raw(d)
    sec = data.setdefault(step, {})
    sec[stage] = round(sec.get(stage, 0.0) + seconds, 2)
    _save(d, data)


def lap(d: str, step: str, stage: str) -> None:
    data, now = _raw(d), time.time()
    marks = data.setdefault(MARKS, {})
    sec = data.setdefault(step, {})
    sec[stage] = round(sec.get(stage, 0.0) + now - marks.get(step, now), 2)
    marks[step] = now
    _save(d, data)


class Stages:
    """Times named stages of one step; starting a step clears that step's old times."""

    def __init__(self, d: str, step: str) -> None:
        self.d, self.step = d, step
        begin(d, step)

    @contextmanager
    def __call__(self, stage: str) -> Iterator[None]:
        t0 = time.perf_counter()
        try:
            yield
        finally:
            add(self.d, self.step, stage, time.perf_counter() - t0)


def show(d: str) -> str:
    data = load(d)
    rows = [(s, st, v) for s, sec in data.items() for st, v in sec.items()]
    out = [
        f"{s:7s} {st:22s} {v:8.1f} s" for s, st, v in sorted(rows, key=lambda r: -r[2])
    ]
    out += [
        f"{s:7s} {'TOTAL':22s} {sum(sec.values()):8.1f} s" for s, sec in data.items()
    ]
    return "\n".join(out)


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) == 3 and a[0] == "begin":
        begin(a[1], a[2])
    elif len(a) == 4 and a[0] == "lap":
        lap(a[1], a[2], a[3])
    elif len(a) == 2 and a[0] == "show":
        print(show(a[1]))
    else:
        sys.exit(__doc__)
