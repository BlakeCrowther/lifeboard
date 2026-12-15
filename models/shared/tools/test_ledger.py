"""Self-check for the run ledger's build snapshots: every judged build is kept when the next build starts, and
`restore` puts an earlier one back in its build dir (glb, report, qa) and its spec back in the board's spec file,
without a rebuild. Also the climbing bonus: a run whose latest judged build beat every earlier one gets one more round.
Usage: python3 models/shared/tools/test_ledger.py   (exit 0 ok; touches only a temp dir)"""

import atexit
import json
import os
import shutil
import sys
import tempfile
from typing import Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import judge_verdict as jv
import ledger

tmp = tempfile.mkdtemp()
atexit.register(shutil.rmtree, tmp, True)
ledger.RUNS = os.path.join(tmp, "runs")
build_dir = os.path.join(tmp, "dryrun", "clownfish")
# the spec the agent edits between builds
board_spec = os.path.join(tmp, "board", "clownfish.json")
os.makedirs(os.path.dirname(board_spec))
rule = jv.load_rule("creature")
good, poor = {c: 4 for c in rule["criteria"]}, {c: 2 for c in rule["criteria"]}


def write_build(tag: str) -> None:
    """Stand-in for an agent's spec edit, build.py (which copies the spec beside the glb) and verify.sh: each file names
    the build."""
    os.makedirs(os.path.join(build_dir, "qa"), exist_ok=True)
    with open(board_spec, "w") as f:
        f.write(json.dumps({"build": tag}))
    shutil.copyfile(board_spec, os.path.join(build_dir, "spec.json"))
    for name, text in (
        ("clownfish.glb", tag),
        ("report.json", json.dumps({"build": tag})),
        ("qa/page-test.json", json.dumps({"pass": True, "build": tag})),
    ):
        with open(os.path.join(build_dir, name), "w") as f:
            f.write(text)


def judge(run: str, build: int, reply: dict[str, int]) -> None:
    for a in range(rule["judges"]):
        ok, msg = ledger.record_judge(run, "clownfish", f"b{build}j{a}", reply=reply)
        assert ok, msg


run = "selfcheck-snapshots"
ledger.start(run)
assert ledger.record_build(run, "clownfish", build_dir, board_spec)[0]
write_build("one")
judge(run, 1, good)
ok, msg = ledger.plan(run, "clownfish", [rule["criteria"][0]], {}, "polish")
assert ok, msg
assert ledger.record_build(run, "clownfish", build_dir, board_spec)[0]
snap = ledger.snapshot_dir(run, 1)
assert open(os.path.join(snap, "clownfish.glb")).read() == "one", (
    "build 1 not snapshotted"
)
assert os.path.exists(os.path.join(snap, "qa", "page-test.json")), "qa/ not snapshotted"
write_build("two")
judge(run, 2, poor)

best = json.loads(ledger.best(run, "clownfish")[1])
assert best["build"] == 1, best
ok, msg = ledger.restore(run, "clownfish")
assert ok, msg
assert open(os.path.join(build_dir, "clownfish.glb")).read() == "one"
assert json.load(open(os.path.join(build_dir, "report.json")))["build"] == "one"
assert json.load(open(board_spec))["build"] == "one", "board spec not restored"
assert (
    json.load(open(os.path.join(build_dir, "qa", "page-test.json")))["build"] == "one"
)
ok, msg = ledger.restore(
    run, "clownfish", 2
)  # and back: the latest build was kept before it was overwritten
assert ok, msg
assert open(os.path.join(build_dir, "clownfish.glb")).read() == "two"


def budget(run_id: str) -> dict[str, Any]:
    st = ledger.load_run(run_id)
    assert st, run_id
    return ledger.summary(st)


run = "selfcheck-bonus"
ledger.start(run, rounds=2, minutes=30)
assert ledger.record_build(run, "clownfish", build_dir, board_spec)[0]
judge(run, 1, poor)
assert ledger.plan(run, "clownfish", [rule["criteria"][0]], {}, "fix")[0]
assert ledger.record_build(run, "clownfish", build_dir, board_spec)[0]
judge(run, 2, good)
s = budget(run)
assert s["climbing_bonus"] and s["rounds_max"] == 3 and s["minutes_max"] == 40, s
assert not s["exhausted"], "a climbing run must get its bonus round"
assert ledger.plan(run, "clownfish", [rule["criteria"][0]], {}, "polish")[0]
assert ledger.record_build(run, "clownfish", build_dir, board_spec)[0]
# no better than build 2: no longer climbing, so the bonus is gone and the run is spent
judge(run, 3, good)
s = budget(run)
assert not s["climbing_bonus"] and s["exhausted"], s
print("ledger snapshot and climbing-bonus self-check ok")
