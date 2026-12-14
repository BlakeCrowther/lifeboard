"""Per-stage wall-clock timing for one model's output dir: <dir>/timing.json, {"build": {stage: s}, "verify": {stage: s}}.
build.py records its stages (blockout, model, material, finalize, bake, rig, animate, export) and verify.sh its gates and
renders, so a slow stage shows up by name instead of being guessed from the run's total minutes. Each step rewrites only
its own section, so a rebuild without a re-verify keeps the old verify times beside the new build times.

Usage: python3 models/shared/tools/timing.py add <dir> <step> <stage> <seconds>
       python3 models/shared/tools/timing.py show <dir>          # stages, slowest first, with each step's total
In Python: t = timing.Stages(dir, "build"); with t("bake"): ...; t.save() (also saved after every stage)."""

import json
import os
import sys
import time
from contextlib import contextmanager


def _path(d: str) -> str:
    return os.path.join(d, "timing.json")


def load(d: str) -> dict:
    try:
        return json.load(open(_path(d)))
    except (OSError, ValueError):
        return {}


def add(d: str, step: str, stage: str, seconds: float) -> None:
    data = load(d)
    sec = data.setdefault(step, {})
    sec[stage] = round(sec.get(stage, 0.0) + seconds, 2)
    os.makedirs(d, exist_ok=True)
    tmp = _path(d) + ".tmp"
    json.dump(data, open(tmp, "w"), indent=1)
    os.replace(tmp, _path(d))


class Stages:
    """Times named stages of one step; starting a step clears that step's old times."""

    def __init__(self, d: str, step: str):
        self.d, self.step = d, step
        data = load(d)
        data[step] = {}
        os.makedirs(d, exist_ok=True)
        json.dump(data, open(_path(d), "w"), indent=1)

    @contextmanager
    def __call__(self, stage: str):
        t0 = time.perf_counter()
        try:
            yield
        finally:
            add(self.d, self.step, stage, time.perf_counter() - t0)


def show(d: str) -> str:
    data = load(d)
    rows = [(s, st, v) for s, sec in data.items() for st, v in sec.items()]
    out = [f"{s:7s} {st:22s} {v:8.1f} s" for s, st, v in sorted(rows, key=lambda r: -r[2])]
    out += [f"{s:7s} {'TOTAL':22s} {sum(sec.values()):8.1f} s" for s, sec in data.items()]
    return "\n".join(out)


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) == 5 and a[0] == "add":
        add(a[1], a[2], a[3], float(a[4]))
    elif len(a) == 2 and a[0] == "show":
        print(show(a[1]))
    else:
        sys.exit(__doc__)
