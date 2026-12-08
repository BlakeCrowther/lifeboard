---
name: weekly-visitor
description: Retired name. The weekly run is now the daily-routine (nightly) and the creature pipeline is creature-make. A scheduled task registered before the change still calls this name: run daily-routine as a week-start night, then tell the owner to re-register the task. Use only when a prompt names weekly-visitor.
---

# weekly-visitor (retired)

This skill's work moved:

- the nightly orchestration (game status, queue, biome, scenery, plants, riddle, the week-start night's arrival) → **daily-routine**;
- making one creature → **creature-make**.

A prompt that names weekly-visitor comes from a scheduled task registered before the change (template `.claude/scheduled/weekly-visitor.md`, cron `43 22 * * <day>`). When it fires:

1. Run **daily-routine** as a week-start night (its step 5 included), unattended, as that prompt asked.
2. Start the final report with: "This board's scheduled task still runs the retired weekly run, once a week. Re-register it from `.agents/skills/daily-routine/schedule.md` (nightly; `lifeboard-setup` does it: say 'run lifeboard-setup' and keep your settings), and delete the old task."

Never register or delete a scheduled task from here: that needs the owner's yes (lifeboard-setup).
