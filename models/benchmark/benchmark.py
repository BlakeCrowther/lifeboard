"""Model-pipeline benchmark: collect a run's builds, make blind judge sheets, score the judges' replies (README.md).

Usage (from the repo root):
  python3 models/benchmark/benchmark.py runs <label>                  # the run id and dry-run paths each case uses
  python3 models/benchmark/benchmark.py finish <label> <id>           # a case's builder calls this when it is done: freezes its ledger numbers
  python3 models/benchmark/benchmark.py collect <label>               # copy each case's final build + qa + timing into out/benchmark/<label>/
  python3 models/benchmark/benchmark.py sheets <label> [--vs <base>]  # blind identity sheets, named trait sheets, pairwise sheets vs <base>
  python3 models/benchmark/benchmark.py score <label> [--vs <base>]   # judges' replies -> out/benchmark/<label>/scores.json + models/benchmark/results/<label>.json

Builds of a benchmark run live in models/out/dryrun/<id>/ (the creature-make dry-run layout), so nothing touches a board.
Judge replies go in out/benchmark/<label>/judges/<sheet>-<n>.json (sheet: identity, traits or pairwise; n: 1..judges)."""

import glob
import json
import os
import random
import re
import shutil
import statistics
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.dirname(HERE)
OUT = os.path.join(MODELS, "out")
sys.path.insert(0, os.path.join(MODELS, "shared", "tools"))
import ledger  # noqa: E402
import timing  # noqa: E402

BENCH = json.load(open(os.path.join(HERE, "benchmark.json")))
CASES = BENCH["cases"]
BY_ID = {c["id"]: c for c in CASES}
BG = "#0b2230"


def run_id(label: str, cid: str) -> str:
    return f"bench-{label}-{cid}"


def build_dir(cid: str) -> str:
    return os.path.join(OUT, "dryrun", cid)


def bench_dir(label: str) -> str:
    return os.path.join(OUT, "benchmark", label)


def _tracked(path: str) -> bool:
    """True when git tracks the file: a board's own shipped generator, never the benchmark's to move."""
    r = subprocess.run(
        ["git", "ls-files", "--error-unmatch", path], cwd=MODELS, capture_output=True
    )
    return r.returncode == 0


def _gen(c: dict) -> str:
    return os.path.join(MODELS, c["kind"], "archetypes", c["id"] + ".py")


def cmd_runs(label: str) -> None:
    for c in CASES:
        print(
            f"{c['id']:22s} {c['kind']:8s} run {run_id(label, c['id'])}  dir {build_dir(c['id'])}"
        )


def cmd_prepare(label: str) -> None:
    """Set every case up for a run: its frozen spec in a fresh (emptied) build dir, and its frozen generator
    (archetypes/<id>.py) in the kind's archetype library, unless a generator of that name is already there."""
    for c in CASES:
        d = build_dir(c["id"])
        shutil.rmtree(d, ignore_errors=True)
        os.makedirs(d)
        shutil.copy(os.path.join(HERE, c["spec"]), os.path.join(d, "spec.json"))
        frozen, gen = os.path.join(HERE, "archetypes", c["id"] + ".py"), _gen(c)
        note = ""
        if os.path.exists(frozen):
            if os.path.exists(gen):
                note = "  (generator already in the library: left as it is)"
            else:
                shutil.copy(frozen, gen)
                note = f"  generator {gen}"
        print(
            f"{c['id']:22s} {c['kind']:8s} run {run_id(label, c['id'])}  dir {d}{note}"
        )


def cmd_finish(label: str, cid: str) -> None:
    """Freeze the ledger's numbers when the builder is done (the ledger's minutes keep counting otherwise)."""
    st = ledger.load_run(run_id(label, cid))
    if not st:
        sys.exit(f"no ledger run {run_id(label, cid)}")
    st = ledger.summary(st)
    d = build_dir(cid)
    os.makedirs(d, exist_ok=True)
    json.dump(st, open(os.path.join(d, "bench_status.json"), "w"), indent=1)
    print(json.dumps(st))


def _gates(qa: str, kind: str) -> dict:
    """Every gate the kind must pass; a missing result counts as a fail."""
    out = {}
    for name in ("spec-check", "shape-motion-check", "export-check") + (
        ("page-test",) if kind == "creature" else ()
    ):
        p = os.path.join(qa, name + ".json")
        out[name] = False
        if os.path.exists(p):
            try:
                out[name] = bool(json.load(open(p)).get("pass"))
            except ValueError:
                out[name] = False
    return out


def cmd_collect(label: str) -> None:
    dst_root = bench_dir(label)
    rows = []
    for c in CASES:
        cid, src = c["id"], build_dir(c["id"])
        dst = os.path.join(dst_root, cid)
        row = {
            "id": cid,
            "kind": c["kind"],
            "built": os.path.exists(os.path.join(src, cid + ".glb")),
        }
        shutil.rmtree(
            dst, ignore_errors=True
        )  # never judge a stale build from an earlier collect
        if row["built"]:
            os.makedirs(dst)
            for f in (
                cid + ".glb",
                "spec.json",
                "timing.json",
                "build_meta.json",
                "report.json",
                "bench_status.json",
            ):
                if os.path.exists(os.path.join(src, f)):
                    shutil.copy(os.path.join(src, f), dst)
            gen = _gen(c)
            if os.path.exists(gen):
                # the run's generator: moved out so it never lands in the archetype library; a tracked one is the board's
                (shutil.copy if _tracked(gen) else shutil.move)(
                    gen, os.path.join(dst, cid + ".py")
                )
            if os.path.isdir(os.path.join(src, "qa")):
                shutil.copytree(
                    os.path.join(src, "qa"),
                    os.path.join(dst, "qa"),
                    ignore=shutil.ignore_patterns("*.glb"),
                )
            row["gates"] = _gates(os.path.join(src, "qa"), c["kind"])
            row["timing"] = timing.load(src)
            try:
                row["ledger"] = json.load(open(os.path.join(src, "bench_status.json")))
            except OSError:
                row["ledger"] = None
            try:
                rep = json.load(open(os.path.join(src, "report.json")))
                row["panel"] = {
                    k: rep.get(k)
                    for k in ("verdict", "medians", "mean", "below_bar")
                    if k in rep
                }
            except (OSError, ValueError):
                row["panel"] = None
        rows.append(row)
    os.makedirs(dst_root, exist_ok=True)
    json.dump(
        {"label": label, "cases": rows},
        open(os.path.join(dst_root, "collect.json"), "w"),
        indent=1,
    )
    for r in rows:
        led = r.get("ledger") or {}
        print(
            f"{r['id']:22s} built={r['built']}  gates={r.get('gates')}  minutes={led.get('minutes_used')}  builds={led.get('builds_used')}"
        )


def _magick(*args: str) -> None:
    subprocess.run(["magick", *args], check=True)


def _views(qa: str) -> list[str]:
    """Unlabelled views of a build: four turntable angles, the bloom stage for plants, then the two 3x close-ups (head or
    top, and mid-body) that show surface the turntable averages away."""
    r = os.path.join(qa, "renders")
    views = [os.path.join(r, f"turn_{i}.png") for i in (0, 1, 2, 5)]
    views += [
        os.path.join(r, f) for f in ("stage_4.png", "close_head.png", "close_body.png")
    ]
    return [v for v in views if os.path.exists(v)]


def _row(qa: str, out_png: str, only: set[str] | None = None) -> bool:
    """One row of a build's views; with only, just the views whose file names are in it."""
    v = [p for p in _views(qa) if only is None or os.path.basename(p) in only]
    if not v:
        return False
    _magick(
        "montage",
        *v,
        "-tile",
        f"{len(v)}x1",
        "-geometry",
        "320x320+3+3",
        "-background",
        BG,
        out_png,
    )
    return True


def cmd_sheets(label: str, base: str | None) -> None:
    d = bench_dir(label)
    sd = os.path.join(d, "sheets")
    shutil.rmtree(sd, ignore_errors=True)
    os.makedirs(sd)
    rng = random.Random(label)
    codes = rng.sample(range(100, 1000), len(CASES))
    key = {"identity": {}, "pairwise": {}}
    for c, code in zip(CASES, codes):
        qa = os.path.join(d, c["id"], "qa")
        if _row(
            qa, os.path.join(sd, f"identity_{code}.png")
        ):  # blind: a code, no id, no labels
            key["identity"][str(code)] = c["id"]
            shutil.copy(
                os.path.join(sd, f"identity_{code}.png"),
                os.path.join(sd, f"traits_{c['id']}.png"),
            )
        if base:
            bqa = os.path.join(bench_dir(base), c["id"], "qa")
            # both rows show the same views, so a base rendered without close-ups can't tell the judge which is new
            both = {os.path.basename(p) for p in _views(qa)} & {
                os.path.basename(p) for p in _views(bqa)
            }
            ident, old = os.path.join(sd, "_new.png"), os.path.join(sd, "_old.png")
            if _row(qa, ident, both) and _row(bqa, old, both):
                new_first = (
                    rng.random() < 0.5
                )  # order at random; the key says which is new
                labelled = []
                for letter, img in zip(
                    "AB", (ident, old) if new_first else (old, ident)
                ):
                    out = os.path.join(sd, f"_{letter}.png")
                    _magick(
                        img,
                        "-gravity",
                        "northwest",
                        "-background",
                        BG,
                        "-fill",
                        "white",
                        "-pointsize",
                        "28",
                        "-splice",
                        "0x36",
                        "-annotate",
                        "+8+4",
                        letter,
                        out,
                    )
                    labelled.append(out)
                _magick(
                    *labelled, "-append", os.path.join(sd, f"pairwise_{c['id']}.png")
                )
                key["pairwise"][c["id"]] = "A" if new_first else "B"
    for f in glob.glob(os.path.join(sd, "_*.png")):
        os.remove(f)
    json.dump(
        key, open(os.path.join(d, "sheets_key.json"), "w"), indent=1
    )  # never shown to a judge
    print(
        f"sheets in {sd}: {len(key['identity'])} identity, {len(key['pairwise'])} pairwise"
    )
    print(prompts(label, base))


CLOSE_NOTE = "the last two tiles of a row, when present, are 3x close-ups of the head (a plant's or prop's top) and mid-body"


def prompts(label: str, base: str | None) -> str:
    """The three judge prompts (README.md "Judges"). Each judge is a fresh agent on benchmark.json's judge_model."""
    d = bench_dir(label)
    sd = os.path.join(d, "sheets")
    key = json.load(open(os.path.join(d, "sheets_key.json")))
    ident = sorted(key["identity"])
    p = [
        f"== identity (blind; fresh judge each, x{BENCH['judges']})",
        f"Each image shows one stylized 3D model of a real organism or natural object, from four angles; {CLOSE_NOTE}. "
        "Look at each image with the Read tool, then for each code list your top three guesses of what it is (common names, most specific you can). "
        f"Images: {', '.join(os.path.join(sd, f'identity_{c}.png') for c in ident)}. "
        'Reply with only JSON: {"<code>": ["guess 1", "guess 2", "guess 3"], ...}.',
        f"== traits (named; fresh judge each, x{BENCH['judges']})",
        f"Each image shows a stylized 3D model (four angles; {CLOSE_NOTE}) meant to be the named species. For each listed trait, say whether it is clearly visible "
        "(yes), partly or only up close (partly), or missing (no). Judge only what the images show. Cases: "
        + json.dumps(
            {
                c["id"]: {
                    "image": os.path.join(sd, f"traits_{c['id']}.png"),
                    "traits": c["traits"],
                }
                for c in CASES
                if c["id"] in key["identity"].values()
            }
        )
        + ' Reply with only JSON: {"<id>": ["yes"|"partly"|"no", ...one per trait in order], ...}.',
    ]
    if base and key["pairwise"]:
        p += [
            f"== pairwise (named; fresh judge each, x{BENCH['judges']})",
            f"Each image shows two stylized 3D models of the same species, A on top and B below, four angles each ({CLOSE_NOTE}). For each, pick the one that "
            "looks more like the real species (shape, proportions, surface, signature features) while staying clean (no holes, floating parts or "
            "broken shading). Cases: "
            + json.dumps(
                {
                    c: {
                        "species": BY_ID[c].get("brief") or c,
                        "image": os.path.join(sd, f"pairwise_{c}.png"),
                    }
                    for c in key["pairwise"]
                }
            )
            + ' Reply with only JSON: {"<id>": {"pick": "A"|"B"|"tie", "why": "<one line>"}, ...}.',
        ]
    return "\n".join(p)


def _replies(d: str, sheet: str) -> list[dict]:
    out = []
    for f in sorted(glob.glob(os.path.join(d, "judges", f"{sheet}-*.json"))):
        try:
            reply = json.load(open(f))
        except ValueError:
            reply = None
        if not isinstance(reply, dict):
            print("unreadable judge reply:", f)
            continue
        # judges sometimes echo the image name as the key ("identity_273", "pairwise_<id>"): keep the bare code
        out.append(
            {
                k.split("_", 1)[1] if k.startswith(sheet + "_") else k: v
                for k, v in reply.items()
            }
        )
    return out


def cmd_score(label: str, base: str | None) -> None:
    d = bench_dir(label)
    key = json.load(open(os.path.join(d, "sheets_key.json")))
    col = {
        r["id"]: r for r in json.load(open(os.path.join(d, "collect.json")))["cases"]
    }
    need = BENCH["judges"] // 2 + 1  # majority
    ident, traits, pairs = (
        _replies(d, "identity"),
        _replies(d, "traits"),
        _replies(d, "pairwise"),
    )
    code_of = {v: k for k, v in key["identity"].items()}
    rows = []
    for c in CASES:
        cid, r = c["id"], col.get(c["id"], {})
        row = {"id": cid, "group": c["group"], "built": r.get("built", False)}
        if cid in code_of:
            hits = sum(
                any(
                    re.search(
                        rf"\b{re.escape(n)}\b", str(g).lower()
                    )  # whole words: "ray" must not match "gray"
                    for g in (j.get(code_of[cid]) or [])[:3]
                    for n in c["identify_as"]
                )
                for j in ident
            )
            row["identity"] = {"hits": hits, "judges": len(ident), "pass": hits >= need}
            seen = []
            for i in range(len(c["traits"])):
                votes = [
                    v[i] if isinstance(v := j.get(cid), list) and i < len(v) else None
                    for j in traits
                ]
                seen.append(sum(v == "yes" for v in votes) >= need)
            row["traits"] = {
                "seen": sum(seen),
                "of": len(seen),
                "missing": [t for t, s in zip(c["traits"], seen) if not s],
            }
        if cid in key["pairwise"]:
            new = key["pairwise"][cid]
            picks = [(j.get(cid) or {}).get("pick") for j in pairs]
            row["pairwise"] = {
                "new_votes": sum(p == new for p in picks),
                "base_votes": sum(p in ("A", "B") and p != new for p in picks),
                "ties": sum(p == "tie" for p in picks),
            }
            row["pairwise"]["win"] = row["pairwise"]["new_votes"] >= need
        led = r.get("ledger") or {}
        tm = r.get("timing") or {}
        row["minutes"] = led.get("minutes_used")
        row["builds"] = led.get("builds_used")
        row["judge_rounds"] = led.get("rounds_used")
        row["gates_pass"] = bool(r.get("gates")) and all(r["gates"].values())
        row["stage_s"] = {
            f"{step}:{st}": v for step, sec in tm.items() for st, v in sec.items()
        }
        row["panel"] = r.get("panel")
        rows.append(row)
    built = [r for r in rows if r["built"]]
    t_seen = sum(r.get("traits", {}).get("seen", 0) for r in built)
    t_all = sum(r.get("traits", {}).get("of", 0) for r in built)
    mins = sorted(r["minutes"] for r in built if r["minutes"] is not None)
    summary = {
        "label": label,
        "vs": base,
        "builder_model": BENCH["builder_model"],
        "judge_model": BENCH["judge_model"],
        "built": f"{len(built)}/{len(rows)}",
        "gates_pass": sum(r["gates_pass"] for r in built),
        "identity_pass": sum(r.get("identity", {}).get("pass", False) for r in built),
        "trait_hit_rate": round(t_seen / t_all, 3) if t_all else None,
        "pairwise_wins": sum(r.get("pairwise", {}).get("win", False) for r in rows)
        if base
        else None,
        "median_minutes": statistics.median(mins) if mins else None,
        "total_builds": sum(r["builds"] or 0 for r in built),
        "cases": rows,
    }
    json.dump(summary, open(os.path.join(d, "scores.json"), "w"), indent=1)
    os.makedirs(os.path.join(HERE, "results"), exist_ok=True)
    json.dump(
        summary, open(os.path.join(HERE, "results", f"{label}.json"), "w"), indent=1
    )
    print(json.dumps({k: v for k, v in summary.items() if k != "cases"}, indent=1))
    for r in rows:
        print(
            f"{r['id']:22s} id={r.get('identity', {}).get('hits')}/{len(ident)} traits={r.get('traits', {}).get('seen')}/{r.get('traits', {}).get('of')} "
            f"pair={r.get('pairwise', {}).get('new_votes')} min={r['minutes']} builds={r['builds']} gates={r['gates_pass']}"
        )


if __name__ == "__main__":
    a = sys.argv[1:]
    base = None
    if "--vs" in a:
        i = a.index("--vs")
        base = a[i + 1]
        del a[i : i + 2]
    cmds = {"runs": cmd_runs, "prepare": cmd_prepare, "collect": cmd_collect}
    if len(a) == 2 and a[0] in cmds:
        cmds[a[0]](a[1])
    elif len(a) == 3 and a[0] == "finish":
        cmd_finish(a[1], a[2])
    elif len(a) == 2 and a[0] == "sheets":
        cmd_sheets(a[1], base)
    elif len(a) == 2 and a[0] == "score":
        cmd_score(a[1], base)
    else:
        sys.exit(__doc__)
