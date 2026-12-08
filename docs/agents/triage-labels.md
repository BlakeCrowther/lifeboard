# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.

## Planning and scout labels

Not triage roles; the improvement-scout skill files with these (`tools/scout-labels.sh <owner>/<repo>` creates them):

| Label                       | Meaning                                                 |
| --------------------------- | ------------------------------------------------------- |
| `epic` / `feature` / `task` | Size and hierarchy (see `issue-tracker.md`)             |
| `needs-refinement`          | Open questions to settle before anyone starts           |
| `P1` / `P2` / `P3`          | Priority: do next / do soon / when there is room        |
| `scout`                     | Filed from an improvement-scout idea the owner approved |
| `idea-log`                  | The scout's log issue: every idea shown and its answer  |
