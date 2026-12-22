---
name: daily-routine
description: The board's nightly routine (orchestrator), run by the scheduled task. Reads checks/game_status and stops early when the board's queue is empty; otherwise builds only what is queued (a biome with biome-brief, scenery with scenery-make, the species the pool needs with creature-make, garden plants with season-seeds, the riddle with riddle-write) and writes a short note. On the night before the board's week starts it also makes the week's arrival and writes the week's summary. Never asks; never ships an unverified model. Use when the scheduled task fires, or when asked to run tonight's routine by hand.
---

# Daily routine

Runs unattended every night at midnight (00:00) board time (template `.agents/skills/daily-routine/schedule.md`). Do not ask the user anything; decide, log, and report. Read `LESSONS.md` first. Rules: SPEC.md "Daily routine".

**No spoilers** (creature-make "No spoilers"): in every message the owner can read (progress, the note, the report), a new species is "a new <rarity> species" or "this week's arrival", a plant is its plot and gen, a scenery piece is "a piece for phase N". Never a species, name or look. A riddle is the one hint allowed, and riddle-write keeps it to a hint.

## 0. Preflight

`./setup.sh --check`. A required tool failing means no models tonight (biome-brief, scenery, creatures, plants); riddle-write and the note still run. Report the failing line and point to the lifeboard-setup skill.

Then, when the board copy's settings say pull requests are not required, `git push --dry-run origin HEAD:main`. If it is refused (a permission block, not a non-fast-forward), say so at the top of the report and push the night's branch instead; the owner approves `main` or adds the allow rule written by lifeboard-setup. Never find this out after the models are built.

## 1. Read the board

ArtifactData `get` on the board's lifeboard artifact: `checks/game_status`, `checks/week_start` (0 Sunday … 6 Saturday; missing = 1 Monday) and `checks/profile`.

- **Board time**: the zone of the last `checks/profile.zones` entry, else `checks/profile.tz`, else this machine's. Tonight is the board day in that zone. A run that starts before 06:00 board time belongs to the night before (a scheduled run that fired late or ran past midnight): tonight is yesterday's board day, so the week-start test, run ids and `week.from` stay those of the night it was meant for.
- **Week-start night**: tomorrow, in board time, is the weekday `checks/week_start` names.
- **Freshness**: the board writes `game_status` only while it is open, when something changed; its `updated_at` (ms) says when. Older than 7 days: say so in the note and the report (the board hasn't been opened; the queue may be behind) and still act on it. Missing (never opened, or just reset by game-reset): the queue is unknown; build only what the files show is missing for the status's `value.biome` (0 with no status) (no `biomes.json` entry for it → biome-brief; its scenery the roster lacks → scenery-make; fewer than `pool.common` and `pool.rare` (SPEC.md) creatures of the biome's own in the roster → creature-make), and no riddle.
- **The week's arrival** is `value.arrival` (`common`, `rare`, `exotic`; null when bleached) for `value.arrivalWeek`. A page published before the arrival rename wrote `visitor` and `visitorWeek` instead: read those when the new keys are absent (the board rewrites the doc on its next load).
- The **queue** is `value.queue` (SPEC.md "The board's queue"): `pool` (`{biome, fresh, need, species}`: `fresh` and `need` per rarity, `species` the pool ids the board counted), `biome` (an id biomes.json lacks), `scenery` (`[{id, biome, phase}]`, phase null = the blight prop), `riddle` (`{biome, phase}`), `empty`. Plants are `value.garden.needs`. A status with no `queue` (written by a page from before the queue) counts as missing, above.
- **The queue is as of `updated_at`.** The board only writes it while open, so after a night that built something and before the owner opens the board again, it still asks for that work. Step 3 takes off what is done.

## 2. Anything to do?

`queue.empty` and not the week-start night → stop here: no hydrate, no build, no note, no PR, no publish. The report says "nothing queued" and the status's age.

## 3. Live drift check and hydrate (only when there is work)

- **Live drift (page files only).** `pnpm build`, then pull the files `pnpm live-diff --list` names (`index.html`, `dist/app.js`, `dist/chunks/*`) from the live artifact (Artifact `read` with `paths`, `out_dir` under the scratchpad) and run `pnpm live-diff <dir>`. Cheaper when the files are large (the page set is ~700 KB): `Artifact list_files` gives each live file's sha256; compare it to `sha256sum dist/app.js dist/chunks/*.js` (the JS must match exactly) and `index.html` by size (live is the repo's plus the service's ~550-byte wrapper, see live-diff's `unwrap`). Any other difference: pull the file and run `pnpm live-diff`. Exit 0: live matches `main`. Exit 1 on a clean `main` checkout: live is stale (a merge never got published); publish the page files (AGENTS.md "Publish"; only when this board's settings pre-approve publishing, otherwise leave it for the owner) and say so in the report. If a differing file is one `main` never had (a live-only edit), port it first or stop and report; never overwrite it.
- **Hydrate.** The board's models live in its store and in `models/board/`; a fresh checkout or a cloud session has only the starter set, so the briefs, the duplicate checks and "what exists" would be wrong without this. Run `pnpm board seed` (a no-op when the board already has a roster). Then `Artifact read` the live `models/roster.json` and `models/biomes.json` into a scratch dir (`out_dir`), then the paths `pnpm -s board files --roster <dir>/models/roster.json` lists into the same dir, then `pnpm board hydrate <dir>`. It copies what the store has into `models/board/`, prints what was added or changed, and never deletes: board files the store lacks are reported (a model not yet published; model-ship publishes it). Every skill below runs after this step, or does it itself when run alone.
- **Take off what is done** (an earlier night, or an earlier run tonight, may have shipped it since the board wrote the queue):
  - pool: each roster creature of `queue.pool.biome` whose id is not in `queue.pool.species` shipped after the queue was written; take one off `need` of its rarity (never below 0);
  - biome: skip it when `models/board/biomes.json` has that id; scenery: skip each id the roster has;
  - riddle: skip it when `checks/riddles` (ArtifactData `get`) holds an entry for that `{biome, phase}`;
  - plants: season-seeds skips a plot + gen the roster has.
    Nothing left and not the week-start night → stop as in step 2 (the report says what was already done).

## 4. Build what is queued

One branch for the night (`routine/<board day>`). An earlier run tonight may have left that branch or a run ledger (`ledger.py start` refuses an existing run_id: a run's budget is never reset): then branch from `main` as `routine/<board day>-<n>` and give each creature-make the next free run_id suffix `-<n>`. In this order:

1. **Biome**: `queue.biome` → **biome-brief** for that id (no build budget). If it fails twice, report it and go on.
2. **Scenery**: `queue.scenery`, plus anything biome-brief just listed → **scenery-make** for those ids (its own ledger per piece).
3. **Plants**: `garden.needs` non-empty → **season-seeds**. Spawn its plant subagents now (they run in the background, one ledger each) and do its step 3b when they return; they share the machine's build slots (`shared/tools/slots.py`) with the creatures below instead of waiting for them.
4. **Creatures**: `queue.pool.need` → **creature-make** once per species, rarest first (exotic, rare, common), for `queue.pool.biome`, one after another, run_id `<board day>-<rarity>[-<n>]`. On the week-start night the week's **arrival** (`value.arrival`; null when bleached: none) is one of them: if the need already holds a species of that rarity, that one is the arrival; else run one more creature-make of that rarity.
5. **Riddle**: `queue.riddle` → **riddle-write** for that target, after the biome step so a riddle for the next biome can hint at the one just designed.

Nothing queued for a step → skip it. A step that fails is reported and the rest still run; the queue asks again tomorrow night.

## 5. Week-start night only

Done already when `checks/routine.week.from` is the new week's first day (an earlier run tonight): skip the arrival and the summary.

- The arrival (step 4.4). Its rarity is `value.arrival` when `value.arrivalWeek` is the closing week's first day. An older `arrivalWeek` means the board wasn't opened this week, so its eggs are unknown: make a common arrival and say so in the report.
- **The week's summary**: from `value.log` (the board log's last 14 days) and the plants pressed (`garden.pressed`), 2–4 plain lines on the week that is closing (full rings, eggs hatched or lost, who moved on, phases gained or lost), and 1–2 notes tied to something that happened ("the egg you saved on Thursday hatched"). No spoilers. They go in the note (step 7) as `week`.
- SPEC.md "Daily routine" lists the weekly work still planned (habit-tweak suggestions, lesson rewrites, the weekly event, the season review); do it only once SPEC marks it built.

## 6. Ship, verify and merge

- Everything made tonight ships through **model-ship** steps 4–5 once: one commit on the night's branch, one model-only publish with every id (only when this board's settings pre-approve publishing; otherwise commit and say in the report that it waits for a publish).
- **Write the note (step 7) now**, before the PR: on the week-start night its `week.from` is what tells a later run tonight the arrival is made (step 5), so a run that dies while waiting for the PR's check never makes a second arrival.
- Open a PR to `main`, wait for its verify check, and squash-merge it when it passes, so `main` holds the board's models for tomorrow. Never merge a red check; fix the cause on the branch.
- Riddles and the note are db writes, not files: they need no PR.

## 7. The note

Written in step 6 right after the ship (on a night that ships nothing, here). ArtifactData `get` `checks/routine`, then `update` it pinned with that `if_version` (`set` without one when missing) = `{value: {date: <board day>, note, made: {biome, scenery, species, plants, riddle}, week}, updated_at: <ms>}`:

- `note`: one or two plain lines on what tonight did ("Two new species for the pool and a riddle for phase 3."), or why it did less (Blender missing, a gate failed). No spoilers.
- `made`: counts (`biome` and `riddle` true or false).
- `week`: on the week-start night `{from: <the new week's first day>, summary, notes}` (step 5); otherwise keep the stored one.
  The board doesn't show `checks/routine` yet (SPEC.md "Daily routine"); any Claude session can read it.

## 8. Retro and report

- Retro (AGENTS.md "Improve as you go"): fix what tonight tripped on in the skill, gate or tool that owns it, in the same commit, and log it in `LESSONS.md`.
- Final message: week-start night or not; the status's age; per step what was built (counts and rarities, plants by plot and gen, scenery by phase, biome designed, riddle written), each creature-make and season-seeds report (gates, ledger status), what failed and stays queued, retro fixes, the PR link, published or waiting. No spoilers. Word it in the board's voice (GLOSSARY "Voice": `checks/profile.voice`, else the theme's `voice.tone`; empty is plain); numbers, gate names and paths stay exact.
