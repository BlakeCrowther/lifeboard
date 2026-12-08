#!/usr/bin/env bash
# Creates the labels the improvement-scout skill files with, in one repo, leaving existing ones as they are.
# Usage: tools/scout-labels.sh <owner>/<repo>. Safe to re-run.
set -euo pipefail
repo=${1:?usage: tools/scout-labels.sh <owner>/<repo>}
labels=(
  "epic|5319E7|Top-level initiative"
  "feature|0E8A16|Sub-issue of an epic / feature-level work"
  "task|1d76db|Leaf work item under a feature"
  "ready-for-agent|F9D0C4|Fully specified, ready for an AFK agent"
  "needs-refinement|FBCA04|Open questions to settle before anyone starts"
  "P1|B60205|Do next"
  "P2|D93F0B|Do soon"
  "P3|FEF2C0|Worth doing when there is room"
  "scout|C5DEF5|Filed from an improvement-scout idea the owner approved"
  "idea-log|EDEDED|The improvement scout's log of ideas and answers"
)
have=$(gh api --paginate "repos/$repo/labels?per_page=100" --jq '.[].name')
for l in "${labels[@]}"; do
  IFS='|' read -r name color desc <<<"$l"
  if grep -qxF "$name" <<<"$have"; then echo "kept $name"; continue; fi
  gh api -X POST "repos/$repo/labels" -f name="$name" -f color="$color" -f description="$desc" >/dev/null
  echo "created $name"
done
