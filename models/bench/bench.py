"""Model-pipeline benchmark: collect a run's builds, make blind judge sheets, score the judges' replies (README.md).

Usage (from the repo root):
  python3 models/bench/bench.py runs <label>                  # the run id and dry-run paths each case uses
  python3 models/bench/bench.py finish <label> <id>           # a case's builder calls this when it is done: freezes its ledger numbers
  python3 models/bench/bench.py collect <label>               # copy each case's final build + qa + timing into out/bench/<label>/
  python3 models/bench/bench.py sheets <label> [--vs <base>]  # blind identity sheets, named trait sheets, pairwise sheets vs <base>
  python3 models/bench/bench.py score <label> [--vs <base>]   # judges' replies -> out/bench/<label>/scores.json + models/bench/results/<label>.json

Builds of a bench run live in models/out/dryrun/<id>/ (the creature-make dry-run layout), so nothing touches a board.
Judge replies go in out/bench/<label>/judges/<sheet>-<n>.json (sheet: identity, traits or pairwise; n: 1..judges)."""

import glob
import json
import os
import random
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.dirname(HERE)
OUT = os.path.join(MODELS, "out")
sys.path.insert(0, os.path.join(MODELS, "shared", "tools"))
import ledger  # noqa: E402
import timing  # noqa: E402

BENCH = json.load(open(os.path.join(HERE, "bench.json")))
CASES = BENCH["cases"]
BG = "#0b2230"


def run_id(label: str, cid: str) -> str:
    return f"bench-{label}-{cid}"


def build_dir(cid: str) -> str:
    return os.path.join(OUT, "dryrun", cid)


def bench_dir(label: str) -> str:
    return os.path.join(OUT, "bench", label)


def cmd_runs(label: str) -> None:
    for c in CASES:
        spec = os.path.join(HERE, c["spec"]) if c.get("spec") else "(brief: " + c["brief"] + ")"
        print(f"{c['id']:22s} {c['kind']:8s} run {run_id(label, c['id'])}  dir {build_dir(c['id'])}  spec {spec}")


def cmd_finish(label: str, cid: str) -> None:
    """Freeze the ledger's numbers when the builder is done (the ledger's minutes keep counting otherwise)."""
    st = ledger.load_run(run_id(label, cid))
    if not st:
        sys.exit(f"no ledger run {run_id(label, cid)}")
    st = ledger._summary(st)
    d = build_dir(cid)
    os.makedirs(d, exist_ok=True)
    json.dump(st, open(os.path.join(d, "bench_status.json"), "w"), indent=1)
    print(json.dumps(st))


def _gates(qa: str) -> dict:
    out = {}
    for name in ("spec-check", "shape-motion-check", "export-check", "page-test"):
        p = os.path.join(qa, name + ".json")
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
        row = {"id": cid, "kind": c["kind"], "built": os.path.exists(os.path.join(src, cid + ".glb"))}
        if row["built"]:
            shutil.rmtree(dst, ignore_errors=True)
            os.makedirs(dst)
            for f in (cid + ".glb", "spec.json", "timing.json", "build_meta.json", "report.json", "bench_status.json"):
                if os.path.exists(os.path.join(src, f)):
                    shutil.copy(os.path.join(src, f), dst)
            if os.path.isdir(os.path.join(src, "qa")):
                shutil.copytree(os.path.join(src, "qa"), os.path.join(dst, "qa"), ignore=shutil.ignore_patterns("*.glb"))
            row["gates"] = _gates(os.path.join(src, "qa"))
            row["timing"] = timing.load(src)
            try:
                row["ledger"] = json.load(open(os.path.join(src, "bench_status.json")))
            except OSError:
                row["ledger"] = None
            try:
                rep = json.load(open(os.path.join(src, "report.json")))
                row["panel"] = {k: rep.get(k) for k in ("verdict", "medians", "mean", "below_bar") if k in rep}
            except (OSError, ValueError):
                row["panel"] = None
        rows.append(row)
    os.makedirs(dst_root, exist_ok=True)
    json.dump({"label": label, "cases": rows}, open(os.path.join(dst_root, "collect.json"), "w"), indent=1)
    for r in rows:
        led = r.get("ledger") or {}
        print(f"{r['id']:22s} built={r['built']}  gates={r.get('gates')}  minutes={led.get('minutes_used')}  builds={led.get('builds_used')}")


def _magick(*args: str) -> None:
    subprocess.run(["magick", *args], check=True)


def _views(qa: str) -> list[str]:
    """Unlabelled views of a build: four turntable angles, plus the bloom stage for plants."""
    r = os.path.join(qa, "renders")
    views = [os.path.join(r, f"turn_{i}.png") for i in (0, 1, 2, 5)]
    views += sorted(glob.glob(os.path.join(r, "stage_4.png")))
    return [v for v in views if os.path.exists(v)]


def _row(qa: str, out_png: str) -> bool:
    v = _views(qa)
    if not v:
        return False
    _magick("montage", *v, "-tile", f"{len(v)}x1", "-geometry", "320x320+3+3", "-background", BG, out_png)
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
        if _row(qa, os.path.join(sd, f"identity_{code}.png")):  # blind: a code, no id, no labels
            key["identity"][str(code)] = c["id"]
            shutil.copy(os.path.join(sd, f"identity_{code}.png"), os.path.join(sd, f"traits_{c['id']}.png"))
        if base:
            bqa = os.path.join(bench_dir(base), c["id"], "qa")
            a, b = os.path.join(sd, "_a.png"), os.path.join(sd, "_b.png")
            if os.path.exists(os.path.join(qa, "renders")) and _row(qa, a) and _row(bqa, b):
                new_first = rng.random() < 0.5  # order alternated at random; the key says which is new
                top, bottom = (a, b) if new_first else (b, a)
                _magick(top, "-gravity", "northwest", "-background", BG, "-fill", "white", "-pointsize", "28",
                        "-splice", "0x36", "-annotate", "+8+4", "A", os.path.join(sd, "_top.png"))
                _magick(bottom, "-gravity", "northwest", "-background", BG, "-fill", "white", "-pointsize", "28",
                        "-splice", "0x36", "-annotate", "+8+4", "B", os.path.join(sd, "_bottom.png"))
                _magick(os.path.join(sd, "_top.png"), os.path.join(sd, "_bottom.png"), "-append",
                        os.path.join(sd, f"pairwise_{c['id']}.png"))
                key["pairwise"][c["id"]] = "A" if new_first else "B"
    for f in glob.glob(os.path.join(sd, "_*.png")):
        os.remove(f)
    json.dump(key, open(os.path.join(d, "sheets_key.json"), "w"), indent=1)  # never shown to a judge
    print(f"sheets in {sd}: {len(key['identity'])} identity, {len(key['pairwise'])} pairwise")
    print(prompts(label, base))


def prompts(label: str, base: str | None) -> str:
    """The three judge prompts (README.md "Judges"). Each judge is a fresh agent on bench.json's judge_model."""
    d = bench_dir(label)
    sd = os.path.join(d, "sheets")
    key = json.load(open(os.path.join(d, "sheets_key.json")))
    ident = sorted(key["identity"])
    p = ["== identity (blind; fresh judge each, x%d)" % BENCH["judges"],
         "Each image shows one stylized 3D model of a real organism or natural object, from four angles. "
         "Look at each image with the Read tool, then for each code list your top three guesses of what it is (common names, most specific you can). "
         f"Images: {', '.join(os.path.join(sd, f'identity_{c}.png') for c in ident)}. "
         'Reply with only JSON: {"<code>": ["guess 1", "guess 2", "guess 3"], ...}.',
         "== traits (named; fresh judge each, x%d)" % BENCH["judges"],
         "Each image shows a stylized 3D model (four angles) meant to be the named species. For each listed trait, say whether it is clearly visible "
         "(yes), partly or only up close (partly), or missing (no). Judge only what the images show. Cases: "
         + json.dumps({c["id"]: {"image": os.path.join(sd, f"traits_{c['id']}.png"), "traits": c["traits"]} for c in CASES if str(c["id"]) in key["identity"].values()})
         + ' Reply with only JSON: {"<id>": ["yes"|"partly"|"no", ...one per trait in order], ...}.']
    if base and key["pairwise"]:
        p += ["== pairwise (named; fresh judge each, x%d)" % BENCH["judges"],
              "Each image shows two stylized 3D models of the same species, A on top and B below, four angles each. For each, pick the one that "
              "looks more like the real species (shape, proportions, surface, signature features) while staying clean (no holes, floating parts or "
              "broken shading). Cases: " + json.dumps({c: {"species": next(x.get("brief") or x["id"] for x in CASES if x["id"] == c),
                                                            "image": os.path.join(sd, f"pairwise_{c}.png")} for c in key["pairwise"]})
              + ' Reply with only JSON: {"<id>": {"pick": "A"|"B"|"tie", "why": "<one line>"}, ...}.']
    return "\n".join(p)


def _replies(d: str, sheet: str) -> list[dict]:
    out = []
    for f in sorted(glob.glob(os.path.join(d, "judges", f"{sheet}-*.json"))):
        try:
            out.append(json.load(open(f)))
        except ValueError:
            print("unreadable judge reply:", f)
    return out


def cmd_score(label: str, base: str | None) -> None:
    d = bench_dir(label)
    key = json.load(open(os.path.join(d, "sheets_key.json")))
    col = {r["id"]: r for r in json.load(open(os.path.join(d, "collect.json")))["cases"]}
    need = BENCH["judges"] // 2 + 1  # majority
    ident, traits, pairs = _replies(d, "identity"), _replies(d, "traits"), _replies(d, "pairwise")
    code_of = {v: k for k, v in key["identity"].items()}
    rows = []
    for c in CASES:
        cid, r = c["id"], col.get(c["id"], {})
        row = {"id": cid, "group": c["group"], "built": r.get("built", False)}
        if cid in code_of:
            hits = sum(any(n in g.lower() for g in j.get(code_of[cid], [])[:3] for n in c["identify_as"]) for j in ident)
            row["identity"] = {"hits": hits, "judges": len(ident), "pass": hits >= need}
            seen = []
            for i in range(len(c["traits"])):
                votes = [(j.get(cid) or [None] * 99)[i] for j in traits]
                seen.append(sum(v == "yes" for v in votes) >= need)
            row["traits"] = {"seen": sum(seen), "of": len(seen), "missing": [t for t, s in zip(c["traits"], seen) if not s]}
        if cid in key["pairwise"]:
            new = key["pairwise"][cid]
            picks = [(j.get(cid) or {}).get("pick") for j in pairs]
            row["pairwise"] = {"new_votes": sum(p == new for p in picks), "base_votes": sum(p in ("A", "B") and p != new for p in picks),
                               "ties": sum(p == "tie" for p in picks)}
            row["pairwise"]["win"] = row["pairwise"]["new_votes"] >= need
        led = r.get("ledger") or {}
        tm = r.get("timing") or {}
        row["minutes"] = led.get("minutes_used")
        row["builds"] = led.get("builds_used")
        row["judge_rounds"] = led.get("rounds_used")
        row["gates_pass"] = bool(r.get("gates")) and all(r["gates"].values())
        row["stage_s"] = {f"{step}:{st}": v for step, sec in tm.items() for st, v in sec.items()}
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
        "pairwise_wins": sum(r.get("pairwise", {}).get("win", False) for r in rows) if base else None,
        "median_minutes": mins[len(mins) // 2] if mins else None,
        "total_builds": sum(r["builds"] or 0 for r in built),
        "cases": rows,
    }
    json.dump(summary, open(os.path.join(d, "scores.json"), "w"), indent=1)
    os.makedirs(os.path.join(HERE, "results"), exist_ok=True)
    json.dump(summary, open(os.path.join(HERE, "results", f"{label}.json"), "w"), indent=1)
    print(json.dumps({k: v for k, v in summary.items() if k != "cases"}, indent=1))
    for r in rows:
        print(f"{r['id']:22s} id={r.get('identity', {}).get('hits')}/{len(ident)} traits={r.get('traits', {}).get('seen')}/{r.get('traits', {}).get('of')} "
              f"pair={r.get('pairwise', {}).get('new_votes')} min={r['minutes']} builds={r['builds']} gates={r['gates_pass']}")


if __name__ == "__main__":
    a = sys.argv[1:]
    base = None
    if "--vs" in a:
        i = a.index("--vs")
        base = a[i + 1]
        del a[i : i + 2]
    cmds = {"runs": cmd_runs, "collect": cmd_collect}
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
