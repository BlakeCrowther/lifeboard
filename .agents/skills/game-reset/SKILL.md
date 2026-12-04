---
name: game-reset
description: Restart the game (garden, ecosystem, residents) from zero on the user's live lifeboard, after a backup. Optionally archives every designed biome and creature so Claude designs each new one (biome-brief) as the Ecosystem reaches it. Never touches tasks, habits, sessions, lessons or other board data. Use when the user wants to restart, reset or start the game over.
---

# Game reset

Destructive and can't be undone except from the backup. **Confirm with the user before step 3**, showing exactly what will be cleared.

The game is derived from history counted from `game_state/game.started` (see `SPEC.md` Core rules and `deriveGame` in `src/packages/game/`): growth, phases, biomes, plants, seasons and dioramas all restart when that date moves to today. Tasks, habits and sessions are kept; days before the new start simply don't count.

## 1. Find the board

The user's live lifeboard artifact (never a mock/test build; see break-setup for how to pick it). Never hardcode its URL in the repo.

## 2. Ask (one message)

- **Residents:** clear `residents` and the older `visitors_met` (default yes; the shelf starts empty).
- **Shelf notes:** clear `keepsakes` titles/notes (default yes: they name dioramas and plants that no longer exist).
- **Biomes:** keep the shipped list and its creatures and plants (default; no Blender needed), or **fresh**: archive every biome and every roster model (creatures and plants: plants belong to a biome by index, so they go with it), so the fill pass (step 4b) designs biome 0 (`biome-brief`) and builds the species its pool keeps, then the nightly routine designs each biome as the Ecosystem reaches it. Fresh needs Blender: without it the new biomes get no residents. Until that run the Ecosystem shows a plain "Uncharted" water scene. Plots show the 2D SVG species until `season-seeds` makes each plot's plant (the daily routine runs it for `garden.needs`).
- **Break skips / lesson days** in `logs`: keep (default). Skips before the new start don't cost growth anyway; lesson days keep hiding accurate.

## 3. Back up

ArtifactData `list` (page through with `cursor`) with `out_dir` = `~/lifeboard-backups/<YYYY-MM-DD>/` for: `game_state`, `residents`, `visitors_met`, `keepsakes`, and `checks` docs `game_status`, `riddles` and `routine` (`get`). Outside the repo: it's personal data. Copy `models/board/biomes.json` there too. Report the folder.

## 4. Reset

- `game_state/game`: `update` `{ "started": "<today in board time (the last checks/profile.zones entry, else checks/profile.tz, else the owner's local zone), YYYY-MM-DD>", "created_at": <ms> }` pinned with `if_version`.
- `day_results` (frozen days): leave them. Days before the new start don't count, and the board freezes days from the new start on.
- `game_state/eggs`: `delete` (the board writes it again on next load, so eggs start with the new game).
- `checks/game_status`: `delete` (the board rewrites it on next load).
- `checks/riddles` and `checks/routine`: `delete` (the riddles hint at the old game's phases; the routine writes new ones).
- If chosen: `delete` every doc in `residents`, `visitors_met` and `keepsakes` with `batch` (≤ 50 writes per batch, each pinned with its `if_version`).
- Fresh biomes: move every entry of `models/board/biomes.json` `biomes` into `models/board/biomes.archive.json` and every `models/board/roster.json` `models` entry (creatures and `kind: "plant"` alike) into `models/board/roster.archive.json` (append under the same key with an `archived: "<date>"` field; keep `note`/`identity_rules`/`version` in the live files, leaving `"biomes": []` and `"models": []`; the board's `assets/` files stay, and so do `*/qa_calibration.json` goldens: judge-panel still compares new creatures and plants against them). Run `python3 models/shared/tools/check_biome.py`, commit `models/board/`, push, and publish the model files only: `models/roster.json` and `models/biomes.json` from `pnpm -s board publish-set --biomes` (lifeboard-setup "Publishing"; model-ship's merge-roster step does not apply: the live roster is being replaced on purpose).

## 4b. Fill the new game

End the reset by running **daily-routine** now (creature run_ids `reset-<YYYY-MM-DD>-<rarity>`), not at the next scheduled run. It is the check-and-fill pass: with `checks/game_status` gone after the reset it builds what the files show is missing (daily-routine step 1): any biome that has no entry (biome-brief, which reviews the archive and avoids replaying it), that biome's scenery and the species its pool keeps, and plants for any garden plot in `garden.needs` once the board has written it (season-seeds). The riddle waits until the board's next load says which one it wants. If `./setup.sh --check` fails (no Blender), skip this step and say the board stays "Uncharted" until a run with Blender. The nightly scheduled run is the same pass, so a fresh board and an ongoing one go through one path.

## 5. After

Tell the user to reload the board (open devices too). Each viewer's browser remembers "new today" progress (`lb-hab-*` local storage); it settles after a day and needs no action. Report: backup folder, what was cleared, the new start date, and the fill pass's report (biome designed, species made or why none, plants made).

## Restore

Put the backed-up docs back with ArtifactData `set` (same ids), and `models/board/biomes.json` / `models/board/roster.json` from the archive files, the backup or git history.
