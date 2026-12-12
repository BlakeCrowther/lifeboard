# Scheduled task TEMPLATE: the daily routine (nightly; the week's arrival on the night before the week starts)

This file is a template. Nothing runs until someone registers it; `lifeboard-setup` registers it (see "Register" below).

## Suggested schedule

- Cron: `0 0 * * *` in the owner's time zone: midnight every night, e.g. `CRON_TZ=America/Los_Angeles 0 0 * * *`. Midnight leaves the whole night for builds, so a long run never reaches the owner's morning. A run that starts before 06:00 board time belongs to the night before (SKILL.md step 1), so a midnight run is still the board day that just ended. The routine works out itself whether tonight is the night before the board's week starts (`checks/week_start`) and does the week's work then.
- Which repo: the board's own copy (for the owner, the private copy), never the public lifeboard repo (AGENTS.md "Which repo publishes which board"). The run commits models and opens its PR there.
- Where it runs:
  - **Cloud (recommended)**: a scheduled task that starts a fresh cloud session in the lifeboard environment each time. The environment's setup script runs `./setup.sh` (Blender, its render libraries, ImageMagick, Node); its network must allow `download.blender.org`. Nothing has to be awake. Most nights the queue is empty and the run stops after one read.
  - **Mac**: the Claude desktop app → Scheduled, working directory = this repo. The Mac must be **awake** with the app running (System Settings → Battery/Energy → schedule wake, or `sudo pmset repeat wakeorpoweron MTWRFSU 23:55:00`).
- Replaces the weekly run (`.claude/scheduled/weekly-visitor.md`, cron `43 22 * * <day>`): a board that registered that one deletes it when registering this (lifeboard-setup does both).

## Prompt (paste as the task's prompt)

```
Run the daily-routine skill for lifeboard (repo root = working directory).
Unattended: do not ask questions; decide, log, report.
It reads checks/game_status first and stops right there when the board's queue is empty and tonight is not the night before the week starts.
Otherwise it builds only what is queued: biome (biome-brief), scenery (scenery-make), the species the pool needs (creature-make, one run ledger each: python3 models/shared/tools/ledger.py start <run_id> --rounds 4 --minutes 30; every build uses build.py --run <run_id>; every judge is recorded), garden plants (season-seeds) and the riddle (riddle-write). On the night before the week starts it also makes the week's arrival and writes the week's summary.
Ship on a full PASS; when a budget runs out without one, ship the best attempt below the bar (creature-make fallback 2).
Commit and publish per AGENTS.md (publish only when "This board's settings" pre-approve it; otherwise commit and say in the report that it waits for a publish) and the model-ship skill: one branch for the night, publish the model files only (model-ship step 5, never the page) to the existing lifeboard artifact URL.
Then open a PR to main, wait for its verify check, and squash-merge it when it passes (model-ship step 4), so main holds the board's models for tomorrow. Never merge a red check; fix the cause on the branch.
Progress: keep the session's task list current so the owner can follow along. One task per agent: one per new species ("New <rarity> species"), one per plot ("<plot> plant, gen <n>"), one per scenery piece ("Piece for phase <n>"), "Riddle", plus "Publish and merge". In each task's status say the stage (brief, build, grow/animate, verify, judges, ship), the ledger's rounds and minutes used, "queued for a build slot" while waiting, and what is left. Mark each completed with its outcome (passed, below bar, quarantined, skipped). Same no-spoiler rule: never a species, name or look.
End with the retro (AGENTS.md "Improve as you go"): fix what this run tripped on in the skill/gate that owns it, same commit.
Final message: the daily-routine report (nothing queued, or what was built per step, gates, ledger status, retro fixes, PR link). No spoilers: never name or describe a resident, plant or piece; the board reveals them.
```

## Register (later, by a human)

1. Run `./setup.sh` until it passes (see the lifeboard-setup skill).
2. Run `lifeboard-setup` (it asks where it runs), or create the scheduled task yourself with the cron and the prompt above (cloud: a fresh session per run in the lifeboard environment; Mac: desktop app → Scheduled, working directory = this repo). Delete an old weekly-run task (prompt names `weekly-visitor`) in the same step.
3. First time: trigger it once by hand, or dry-run one creature first (`creature-make --dry-run <event-json>`, see that skill).
4. To stop it: delete or pause the task in the Scheduled list.
