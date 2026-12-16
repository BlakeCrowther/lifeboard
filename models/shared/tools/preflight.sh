#!/usr/bin/env bash
# Uncounted trial build + the code gates (size, bones, height, motion; swaying scenery: sway measured in the Ecosystem capture), so a counted build is only spent on a candidate
# that already passes them, plus a look preview (4 quick turntable renders) so colours and outline can be checked without a full verify.
# Usage: models/shared/tools/preflight.sh <spec.json> [--run <run_id>] [--out <build dir>] [--no-look]
# Writes <build dir>/preview/ (QA in preview/qa; once the gates pass, the look preview preview/look.png). Build dir: --out, else the spec's own dir when the spec
# is a dry run's (out/dryrun/<id>/spec.json), else out/<id>/; so a dry run never writes outside out/dryrun/<id>/.
# Exit 0 when every automated gate passes, else 1 (3 = spec-check).
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd -P)"   # models/
[[ -f "${1:-}" ]] || { echo "PREFLIGHT FAIL: '${1:-}' is not a spec file (usage: preflight.sh <spec.json>, not an id)"; exit 2; }
SPEC=$(cd "$(dirname "$1")" && pwd -P)/$(basename "$1"); shift
ID=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['id'])" "$SPEC") || { echo "PREFLIGHT FAIL: no id in $SPEC"; exit 2; }
BD=; LOOK=1; PASS=()
while (( $# )); do case $1 in
  --out) BD=$2; shift 2;;
  --no-look) LOOK=; shift;;
  *) PASS+=("$1"); shift;;
esac; done
OUT=$(mkdir -p "$ROOT/out" && cd "$ROOT/out" && pwd -P)   # resolved, so a symlinked out/ still matches the spec's path
if [[ -z $BD ]]; then BD=$OUT/$ID; [[ $(dirname "$SPEC") == "$OUT/dryrun/$ID" ]] && BD=$OUT/dryrun/$ID; fi
mkdir -p "$BD"; BD=$(cd "$BD" && pwd -P); PV=$BD/preview
BLENDER=${BLENDER:-blender}
"$BLENDER" -b --factory-startup --python "$ROOT/shared/blender/build.py" -- "$SPEC" "$PV" --preview ${PASS[@]+"${PASS[@]}"} 2>&1 | grep -E "^(BUILD|LEDGER)" ; rc=${PIPESTATUS[0]}
[[ $rc -ne 0 ]] && { echo "PREFLIGHT build failed (exit $rc)"; exit $rc; }
VERIFY_CODE_ONLY=1 "$ROOT/shared/tools/verify.sh" "$ID" "$PV/$ID.glb" "$SPEC" | grep -E "FAIL|automated gates|refusing"; rc=${PIPESTATUS[0]}
[[ $rc -ne 0 ]] && { echo "PREFLIGHT FAIL: the code gates did not pass (verify.sh exit $rc)"; exit 1; }
# swaying scenery: the motion is measured in the real Ecosystem (shader sway can't be seen in Blender)
if python3 -c "import json,sys;d=json.load(open(sys.argv[1]));sys.exit(0 if d.get('kind')=='scenery' and (d.get('motion') or {}).get('sway') else 1)" "$SPEC"; then
  node "$ROOT/shared/tools/capture_ecosystem.ts" "$ID" --glb "$PV/$ID.glb" --spec "$SPEC" --sway-only | grep -E "sway-check|FAIL"
fi
rm -f "$PV"/look_*.png "$PV/look.png"   # never leave an earlier candidate's preview beside this one
ls "$PV/qa/"*.json >/dev/null 2>&1 || { echo "PREFLIGHT FAIL: no gate results in $PV/qa"; exit 1; }
grep -q '"pass": false' "$PV/qa/"*.json "$PV/qa/ecosystem/"*.json 2>/dev/null && { echo "PREFLIGHT FAIL: fix before a counted build"; exit 1; }
if [[ -n $LOOK ]]; then   # look preview, once the gates pass: the colours and outline a judge will see, seconds instead of a full verify
  PITCH=$(python3 -c "import json,sys;print(30 if json.load(open(sys.argv[1])).get('kind')=='scenery' else 8)" "$SPEC")
  python3 "$ROOT/shared/tools/timing.py" begin "$PV" preflight
  RUN=; for ((i=0; i<${#PASS[@]}; i++)); do [[ ${PASS[i]} == --run ]] && RUN=${PASS[i+1]:-}; done
  python3 "$ROOT/shared/tools/slots.py" ${RUN:+--run "$RUN"} -- "$BLENDER" -b --factory-startup --python "$ROOT/shared/blender/qa_render.py" -- "$PV/$ID.glb" "$PV" --pitch "$PITCH" --look 2>&1 | grep -E "Error|Traceback"
  shopt -s nullglob; looks=("$PV"/look_*.png)
  if (( ${#looks[@]} )) && magick montage "${looks[@]}" -tile "${#looks[@]}x1" -geometry 256x256+2+2 -background '#0b2230' "$PV/look.png"; then
    rm -f "${looks[@]}"; echo "PREFLIGHT look preview: $PV/look.png"
  else echo "PREFLIGHT look preview not rendered (the gates above still count)"; fi
  python3 "$ROOT/shared/tools/timing.py" lap "$PV" preflight look-preview
fi
echo "PREFLIGHT PASS: run the counted build (build.py --run)"; exit 0
