---
name: lifeboard-setup
description: Set up a new lifeboard board, or health-check an existing one. Starts by asking how much to decide (do it all with defaults, a few choices, or everything), then makes the board's own copy of the repo, asks only that level's questions (name, week start, commit lock, Ecosystem and Garden, tips, models, connections and the check-in), publishes the board as the user's own artifact, and optionally installs the 3D model toolchain (Blender, ImageMagick, Node) and the nightly daily routine. A re-run also finds a board still on the retired weekly run and moves it to the daily routine. Use when someone first opens this repo, says "set up lifeboard", moves to a new machine, or a model skill fails with a tooling error.
---

# Lifeboard setup (fresh clone)

## How much to decide (ask first, always)

One question, with AskUserQuestion when available:

- **Do it all (Recommended)**: sensible defaults, no more questions. Includes making your private copy, publishing your board and the nightly routine that makes its 3D models. Choosing it is the user's yes for registering the daily routine and for publishing without asking (both defaults are yes).
- **A few choices**: the handful that matter most (marked "few" below).
- **Let me choose everything**: every setting below.

Then follow the steps, asking only the questions the chosen level includes; every other setting takes its default without asking. "Do it all" never asks anything after this question and never needs the user to type in a terminal: Claude runs every command. Remember the level for this run only.

| Setting                            | Default                                                                                                          | Asked at                      | Saved in                                               | Step                         |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------ | ---------------------------- |
| Where your copy lives              | GitHub, private. Required in a cloud session; in a local session, this computer only when `gh auth status` fails | few, all (local session only) | the copy itself                                        | 0                            |
| Your first name                    | none (plain "Good morning.")                                                                                     | few, all                      | `checks/profile.name`, and the copy's name             | 0                            |
| Place for the conditions card      | none ("Local conditions")                                                                                        | all                           | `checks/profile.place`                                 | Your labels                  |
| Pets                               | none (pet filter hidden)                                                                                         | all                           | `checks/profile.pets`                                  | Your labels                  |
| Voice                              | the theme's                                                                                                      | few, all                      | `checks/profile.voice`                                 | Your labels                  |
| Voice on new tasks                 | on                                                                                                               | few, all                      | `checks/ui_prefs.taskVoice`                            | Your labels                  |
| Assistant speed (quick jobs, chat) | Quick, Standard                                                                                                  | never (the page's Settings)   | `checks/ui_prefs.assistantQuick`, `.assistantChat`     | (the page's Settings)        |
| Connections (mail, calendar, ...)  | none (the check-in reads only the board)                                                                         | few, all                      | `checks/connections`                                   | Check-in                     |
| Check-in                           | off                                                                                                              | few, all                      | a scheduled task (`check-in`)                          | Check-in                     |
| Weekly improvement ideas           | off                                                                                                              | few, all                      | a scheduled task (`improvement-scout`)                 | Scheduled task               |
| Week start                         | Monday                                                                                                           | few, all                      | `checks/week_start`                                    | Scheduled task               |
| Commit lock                        | right away (`0`)                                                                                                 | all                           | `checks/ui_prefs.commitLock`                           | Ecosystem and Garden toggles |
| Ecosystem and Garden               | both on                                                                                                          | all                           | `checks/ui_prefs.eco`, `.garden`                       | Ecosystem and Garden toggles |
| Theme                              | Ember                                                                                                            | few, all                      | `checks/ui_prefs.themeId`                              | Theme                        |
| Mode (light, dark, auto)           | auto                                                                                                             | all                           | `checks/ui_prefs.theme` (the field keeps its old name) | (the page's Settings)        |
| Density                            | roomy                                                                                                            | all                           | `checks/ui_prefs.density`                              | (the page's Settings)        |
| Sound                              | off                                                                                                              | all                           | `checks/ui_prefs.sound`                                | (the page's Settings)        |
| Tips                               | on                                                                                                               | all                           | `checks/ui_prefs.tips`                                 | (the page's Settings)        |
| Lessons a day                      | the defaults in `RULES.lessons`                                                                                  | all                           | `checks/lesson_rules`                                  | (lesson-make)                |
| 3D models (the daily routine)      | on: install the toolchain (`./setup.sh`) and register the daily routine                                          | few, all                      | the scheduled task                                     | 1, Scheduled task            |
| Publishing pre-approved            | yes: finished work and the daily routine publish without asking once checks pass and the live diff is clean      | few, all                      | this copy's `AGENTS.md` "This board's settings"        | This board's settings        |
| When the daily routine runs        | every night at midnight (00:00) board time (the week's arrival on the night before the week starts)              | all                           | the scheduled task                                     | Scheduled task               |
| Subagent model                     | Sonnet                                                                                                           | all                           | this copy's `AGENTS.md` "This board's settings"        | This board's settings        |
| Desktop app and its icon           | not installed; the final message says how                                                                        | few, all                      | the installed app (a Finder custom icon on a Mac)      | Desktop app                  |

Fixed, never asked: seasons, game rules and numbers (SPEC.md), what earns points, and the board's time zone: board time follows the device the board is opened on and records itself in `checks/profile.zones` (SPEC.md "Days and the board log"), so setup never writes `tz` or `zones`.

**Re-running setup** is safe and changes only what is missing or what the owner changes now:

- **Existing values are answers.** Before each step, read what the board and this copy already hold (`checks/profile`, `checks/ui_prefs`, `checks/week_start`, `checks/lesson_rules`, the "This board's settings" lines, the registered scheduled task). A setting that is already set keeps its value. A missing setting is filled with its default only when leaving it absent behaves differently from that default: an absent week start already means Monday, an absent commit lock means right away, absent tips mean on, an absent theme means auto and absent lesson rules mean the `RULES` defaults, so a re-run writes none of them. A missing `ui_prefs.eco` or `.garden` means each device keeps its own switch: never fill those on a re-run. "Do it all" on a re-run asks nothing and changes nothing already set. At "a few" or "everything", offer the current value as the first option ("Keep Sunday (current)").
- **Writes touch only the fields asked.** Use ArtifactData `update` with `if_version` from the read (never `set` on a settings document that exists), so other fields (for example `checks/profile.duet_trigger`, or ui_prefs keys this step doesn't own) stay as they are.
- **Never touched by setup:** tasks, habits, habit sessions, logs, lessons, goals, lists, `game_state` (the game start date and everything derived from it), residents met, and the board's models.
- **Publishing on a re-run:** when the board's artifact already exists, never do the first publish again. Run `pnpm board seed` (a no-op for a board with a roster), hydrate the board's models from the store first (daily-routine step 3), and publish page files only when the code changed. Model files are only ever published by model-ship.
- **The scheduled task:** update the existing one; never register a second.
- **Health check: the retired weekly run.** List the scheduled tasks (scheduled-tasks list; in a cloud session, ask the owner to check claude.ai's scheduled tasks). A task whose prompt names `weekly-visitor` (cron `43 22 * * <day>`, template `.claude/scheduled/weekly-visitor.md`) is the retired weekly run: it still works, once a week, through the retired skill, and its report asks to move. Tell the owner plainly: "Your board still runs the old weekly task. The daily routine replaces it: it runs every night, builds only what the board needs, and leaves riddles. I can register it and delete the old one." On their yes ("do it all" is one), register the daily routine (step "Scheduled task") and delete the old task in the same step; never leave both, never delete without the new one in place.

**Changing a setting later.** The owner can re-run setup (see above) or say "change <setting>" ("change my week start", "turn tips off", "run the routine at 23:30"): go straight to that row's step, ask just that question, write it where the table says, and stop.

Order: 0 your own copy → 1 toolchain (`./setup.sh`) → 2 local preview → 3 Ecosystem/Garden toggles + commit lock → 4 publishing → 5 runtime test hook → 6 this board's settings → 7 scheduled task (the daily routine) → 8 desktop app. Run `./setup.sh` first; it says exactly what is missing:

```bash
./setup.sh                             # install what's missing (macOS brew, Linux apt/dnf, Windows winget), then check
./setup.sh --check                     # checks only, installs nothing
```

## 0. Your own copy (first, once)

A board runs from its own copy of this repo, never from the public template (AGENTS.md "Which repo publishes which board"). If `git remote get-url origin` is `github.com/BlakeCrowther/lifeboard`, make the copy before anything else. Never clone inside a clone.

1. **Where it lives.** In a **cloud session**, GitHub is required: the container is thrown away after the session, so a copy kept only there would be lost. Say so, and don't offer "this computer only". In a **local session**, ask (one question): **GitHub, private (Recommended)**: works for cloud sessions and the nightly cloud routine; needs a GitHub account. **This computer only**: no GitHub; local runs only.
2. **Its name** (GitHub only; "this computer only" keeps its folder and skips this step). A GitHub copy is always named for its owner, `<name>s-lifeboard`, so it never reads like the template next to `lifeboard` in a session's repo list. At few and all, ask their first name here (it is the "Your first name" question; ask it once and save the same answer in "Your labels"). At "do it all", take the first word of their GitHub profile name (`gh api user --jq .name`) when it is a plain first name, otherwise their GitHub login; use it for the copy's name only, not the greeting. Lowercase it, turn anything but letters and digits into `-`, and add `s` unless it already ends in one: Blake gives `blakes-lifeboard`, James gives `james-lifeboard`, login `mchen42` gives `mchen42s-lifeboard`. If that repo already exists on their GitHub, ask for another name (at "do it all", add `-2`). Below, `<copy>` is that name.
3. **Local session: turn this clone into the copy**, in place:
   ```bash
   git fetch --tags origin main
   git switch main 2>/dev/null || git switch -c main origin/main    # or the newest v* tag: git switch -C main <tag>
   git remote rename origin upstream
   gh api user/repos -f name=<copy> -F private=true             # GitHub only
   git remote add origin https://github.com/<their login>/<copy> && git push -u origin main   # GitHub only
   ```
   This computer only: skip the two GitHub lines; the clone keeps `upstream` and has no `origin`. Tell the user plainly: "This folder is now your own copy of lifeboard."
4. **Cloud session: clone into a sibling folder** next to the session's checkout (never inside it), then make that the copy:
   ```bash
   cd .. && git clone --branch <newest v* tag, or main if none> https://github.com/BlakeCrowther/lifeboard <copy> && cd <copy>
   git switch -c main 2>/dev/null || git switch main
   git remote rename origin upstream
   gh api user/repos -f name=<copy> -F private=true
   git remote add origin https://github.com/<their login>/<copy> && git push -u origin main
   ```
   Attach the new repo with the session's repo tools before pushing. Tell the user plainly: "Your copy is the private repo <copy> on your GitHub; start future sessions on it, not on lifeboard."
5. From here on, work in the copy. Tell the user to start future sessions in it, and that `lifeboard-update` brings in upstream changes later.
6. Seed the board's models: `pnpm board seed` (copies the starter set into `models/board/`), commit it (`git add models/board && git commit -m "chore: seed this board's models"`).

The demo board (seed data, "Demo" badge) is the public repo's own; a copy doesn't need it.

## 1. Toolchain (model pipelines)

### Required

| Tool                                       | Why                                                                                                                                                               | Install                                                                                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blender ≥ 5.3                              | Headless modeling, rigging, animation, baking, QA renders, glTF export (`blender -b`)                                                                             | `./setup.sh` (free, GPL)                                                                                                                             |
| ImageMagick                                | Contact sheets for the visual judge                                                                                                                               | `./setup.sh`                                                                                                                                         |
| Node ≥ 22.18 + `npx @gltf-transform/cli@4` | Runs the repo's `.ts` tools directly; validates + optimizes `.glb`                                                                                                | `./setup.sh` (macOS brew, Windows winget, Linux the official Node 24 build from nodejs.org, any distro, x64 or arm64; gltf-transform fetched by npx) |
| Scheduled tasks (cloud or desktop app)     | Runs `daily-routine` nightly: cloud = a fresh session per run in the lifeboard environment (setup script runs `./setup.sh`); Mac = desktop app, Mac must be awake | `.agents/skills/daily-routine/schedule.md`                                                                                                           |

### Optional (interactive development only)

**Blender MCP** (official, Blender Lab) lets Claude drive a live Blender window. The daily routine does NOT use it.

1. Claude desktop → Extensions → install "Blender" (Blender Lab).
2. In Blender: Edit → Preferences → Get Extensions → add repository `https://lab.blender.org/` → install + enable "MCP". Its settings live under Preferences → Add-ons → MCP (no N-panel tab); "Auto Start" is on by default (port 9876).
3. Restart Claude (⌘Q). Test: ask Claude for the Blender scene summary.

## Known gotchas

- Node must be >= 22.18: the repo's tools run `.ts` files directly (type stripping is on by default from 22.18); on an old node (18) export-check also fails with `SyntaxError: Unexpected token 'with'`. Put a newer node first on PATH (nvm) before verify.sh; `./setup.sh --check` fails on an older node.
- **Blender MCP extension fails with `pydantic-core`/`rpds-py` build errors.** `uv` picked a too-new Python (3.15) with no wheels, then tried to compile with Rust. Fix: pin 3.12 in the extension folder (`./setup.sh --check` prints the exact command) and/or `uv python pin --global 3.12`. Reinstalling the extension wipes the folder pin.
- **Rust "can't find crate for core" on Apple Silicon.** rustup default toolchain is x86_64. `rustup default stable-aarch64-apple-darwin`.
- **Artifacts won't serve `.glb`.** Ship models as base64 JS (`assets/<id>-glb.js` in the board dir) and parse with `GLTFLoader.parseAsync`. `model-ship` does this.
- **Blender MCP vs. ahujasid `blender-mcp`.** Different projects. This repo assumes the official Blender Lab one (or none).
- **Third-party add-on safety.** Any Blender MCP runs arbitrary Python inside Blender; only keep it connected while using it.

## Local preview

- `.claude/launch.json` (in the repo) runs `pnpm dev` (config name `lifeboard`): it serves the **repo root** on 8765 and maps `/models/<path>` to `models/board/`, then `models/starter/`, then `models/` (so the preview shows the board's models, or the starter set on a fresh clone). In Claude: `preview_start` with name `lifeboard`, then open `http://127.0.0.1:8765/`. By hand: `pnpm dev` (`PORT` overrides the port).
- In a git worktree, `preview_start` `lifeboard` may serve the **main checkout**, not your worktree. Serve the worktree on another port (`PORT=8766 pnpm dev` in the worktree, then `preview_start` with that url) and confirm with `fetch('/dist/app.js')` (or the `dist/chunks/` file you changed) that the served bundle has your change before judging a screenshot.
- The real page talks to the artifact db through `window.claude.use('db')`, which only exists inside claude.ai. Locally, `dist/fake-db.js` (built by `pnpm build` from `src/fake-db-page.ts`) stands in with an in-memory db (`onSnapshot`, `doc().set/update/delete`) seeded from `window.MOCK`.
- Made-up data: `pnpm demo:mock` writes the demo seed (`demo/seed.json`, dated from today) to `mockdata.js` as `window.MOCK = { <collection>: { <docId>: {...doc} } }`. It is **gitignored**; edit it freely with the shapes in `src/packages/db/lib/schemas.ts`, or use `window.MOCK={}` for an empty board. Never put real data in a tracked file.
- Then `pnpm dev` and open `http://127.0.0.1:8765/test.html`: the dev server makes that page on each request from `index.html`, with `mockdata.js` and `dist/fake-db.js` loaded before `dist/app.js`. Nothing to copy by hand.
- `./setup.sh --check` checks that `.claude/launch.json` exists and reports `mockdata.js` as optional.

## Ecosystem and Garden toggles

The game (Ecosystem Growth, garden, residents) starts at 0 on the day the game is first turned on: that date is written once to db `game_state/game.started` and earlier history is ignored. The Ecosystem counts from that day and never resets weekly; the garden opens that day too, its first partial week scored like a new habit's, with weeks starting on `checks/week_start` (SPEC.md Core rules). To restart, use `game-reset`.
The page's **Settings** sheet (sliders icon; it holds every setting the page can change: display, game, assistant, your labels) has **Ecosystem** and **Garden** toggles (both on by default; they, the theme, mode, density, sound, tips, the commit lock, voice on new tasks and the assistant speeds are saved board-wide in db `checks/ui_prefs` as `{eco, garden, themeId, theme, density, sound, tips, commitLock, taskVoice, assistantQuick, assistantChat}` (`theme` holds the mode) so every device matches; each change rewrites only its own key on the value the db holds) that shows the experimental Ecosystem (creatures) and garden (plants) cards. Turn it on to see models in the page; the rest of lifeboard works without it. With either on, Grow gets a third view, **Collection**: one diorama per finished biome (plus the one growing now; tap to inspect dates, stats, signature and residents) and the pressed habit plants.

**Commit lock** (ask once, with AskUserQuestion when available; SPEC.md "Ring %"). A task is committed to a day when that day arrives with it due (or it's put on today); the lock is how long after that you can still move it off today without it counting as missed. Options: "Right away (Recommended)" = `0`, "5 minutes" = `5`, "3 hours" = `180` (a morning planning window), "End of day" = `"end"` (free re-planning, but a late-night move keeps the ring full); accept any other duration as minutes. Write it into the board prefs without dropping the other keys: `ArtifactData` update `checks/ui_prefs` → `value.commitLock` and `updated_at` = now (read the doc first; skip if it already holds that value). Default when unset: `0`.

**Biome identity.** `models/board/biomes.json` (the starter's until the board has its own) gives every biome a `look` (shape language, palette, owned motifs, creature/plant style, motion) under shared `identity_rules`. creature-brief and plant-brief design to it, the Ecosystem package (`src/packages/ecosystem`) builds its scene frame and pieces from the same identity, and the Collection diorama draws from its palette. A new biome needs a `look`, a `scene` builder (`tiers` in `src/packages/ecosystem/lib/world.ts`, plus `FRAMES` and `LOOKS` in `src/packages/ecosystem/lib/frames.ts`), and a diorama motif (`SCENE_MOTIFS` in `src/packages/garden/lib/diorama.ts`).

## Theme

A theme is the board's whole look: colors, fonts, shape, icon style, the progress mark that fills each day, the session marks on habit cards, wording and the ring-close celebration (`themes/README.md`). The installed ones are the folders in `themes/`. The Ecosystem and Garden scenes, the layout and the game rules are the same in every theme.

Ask at few and all; "do it all" takes Ember. Never pick for the user from their name or habits.

1. **Show the gallery.** `themes/gallery.html` is committed and always current (`pnpm themes` writes it; verify fails if stale): one small board per theme on made-up data, with its marks, labels and voice, and a Light / Dark / Device switch. Open it for the user: in the browser pane via the preview (`/themes/gallery.html`), else the file itself. No browser at all? Show the card images in `themes/previews/` (`<id>-light.jpg`, `<id>-dark.jpg`; or the table in `themes/README.md` on GitHub) and list each theme's `name`, `tag` and `vibe`. To see a theme on the full board, `pnpm test:themes` writes screenshots of every one to `.artifacts/theme-walk/index.html` (needs Playwright's Chromium).
2. **Ask which one** (AskUserQuestion when available: Ember first as "(Recommended, the default)", then up to three that fit what they said they like, and "Other" covers the rest by name). Offer one more choice: **describe your own**, which hands off to the `theme-make` skill and comes back with a new folder in `themes/`.
3. **Save it** as `themeId` in `checks/ui_prefs` (the theme's `id`), with the rest of the display settings. The page reads it on load; nothing is rebuilt. An id the page doesn't have falls back to Ember.

The user can change it any time in the page's Settings (sliders icon), under Display: Theme, Mode, Density, Sound.

## Publishing

- The page is one claude.ai Artifact with the `db` and `desktop` capabilities (`desktop` lets the board's desktop app show and steer Lifeboard Break; its permission list is the `claude-artifacts-manifest` tag in `index.html`), published with the Artifact tool to the **existing** lifeboard artifact URL (never a new URL; AGENTS.md). The page and the board's models publish separately and never overlap (the Artifact tool keeps files a publish leaves out). **First publish** (only when the board has no artifact yet): `pnpm build`, `pnpm board seed`, then `index.html` + `dist/app.js` + `dist/chunks/*.js` **plus** the files `pnpm -s board publish-set --all` maps (`models/roster.json`, `models/biomes.json`, every roster `js` asset and `spec` json; a spec gives locomotion/name, default swim). **A page publish** (a code change): `pnpm build`, then `index.html` and `dist/**` only, never model files. **A model publish** is model-ship's alone (`publish-set --ids`). three.js r170 loads from cdn.jsdelivr.net via the importmap in `index.html`, only when the Ecosystem is on. Optional db collection `visitors_met` is written only with the Ecosystem on. Models are files of the same artifact; there is no separate model artifact.
- Never publish `dist/fake-db.js`, `mockdata.js`, `test.html` or anything under `models/out/`.
- Someone cloning the repo publishes to an artifact of their own (first publish creates it; reuse that URL afterwards).

## Runtime test hook

The Ecosystem supports `?resident=<id>`, `#resident=<id>` and `#resident-<id>` (use the last one in the published artifact, which only passes plain `#name` hashes); any of them turns the Ecosystem on for that visit only. `#eco` turns it on without a resident. It it injects a candidate creature (from `window.LB_CREATURES[<id>]`, e.g. a wrapped `models/out/<id>/<id>-glb.js`) into the Ecosystem so page-test (model-verify) can check it in the real page before it ships.

## This board's settings (AGENTS.md)

Two lines in this copy's `AGENTS.md`, section "This board's settings" (upstream ships them unset or at their defaults; `lifeboard-update` always keeps this copy's values). Write both, then commit (`chore: record this board's settings`):

- `Publishing pre-approved: <yes|no>`. Yes means finished work and the daily routine publish without asking, once checks pass and the live diff is clean (AGENTS.md "Publish"). Ask at few/all (AskUserQuestion): "Yes (Recommended; the daily routine needs it to publish on its own)" or "No, ask me each time". Do it all: yes.
- `Subagent model: <model>`. Ask at all (AskUserQuestion): which model skill subagents default to. Options: "Sonnet (Recommended, cheaper)", "Same as session (judges too)", "Haiku (cheapest, weaker briefs)". Otherwise `sonnet`. judge-panel judges follow the same default; changing it means re-judging each golden (AGENTS.md "Subagent models").

## Your labels (checks/profile)

Owner-specific labels and ids live in the board, never the repo. Ask (all optional): their first name, unless step 0 already asked it (the Today greeting and prompts; without it the greeting is plain "Good morning."), the place name for the conditions card, pet names with kind (dog/cat), and the board's voice (GLOSSARY "Voice"): how Claude words what it writes for this board (Ask Claude, suggestion rewrites, Duet hand-offs, lessons, reports) and the board's own labels. Never ask for a time zone: the board records its own (`zones`, `tz`) the first time it's opened. Ask the voice after the theme: offer the theme's own voice first (quote its `voice.tone` and one label), then the presets in `VOICE_PRESETS` (`src/packages/themes/lib/voice.ts`: Plain, Deadpan, Warm, Blunt), or their own sentence (max 300 characters). For the theme's voice write no `voice` field; for a preset save its tone, not its name (`''` = plain); for their own sentence save it, and the page has Claude write the labels in it the first time it is set there (from setup, the labels stay the theme's until then). Then ask whether to reword new tasks in that voice (`checks/ui_prefs.taskVoice`, default on: a task saves with the typed words at once, then the title is reworded with Undo; Health and Money tasks keep the typed words); skip the question when the voice is plain. The owner can change both later in the page's Settings. Write `ArtifactData` update `checks/profile` = `{value: {name, place, pets: [{name, kind}], voice}, updated_at: <ms>}` (keep fields already there, e.g. `zones`, `tz`, `duet_trigger`, the owner's own scheduled agent's trigger id, which shows "Send to Duet" on tasks). Without a place the card says "Local conditions"; without pets the pet filter is hidden.

A brand-new board seeds a few starter tasks on first open that teach how points work (`seedStarterTasks` in `src/packages/ui/shared/commitments.ts`); nothing to do here.

## Scheduled task (the daily routine)

`.agents/skills/daily-routine/schedule.md` holds the prompt and the cron (`0 0 * * *`). The daily routine runs every night: it reads the board's queue and builds only what is queued (biomes, scenery, the species the pool needs, garden plants, riddles), and on the night before the week starts it also makes the week's arrival and writes the week's summary (SPEC.md "Daily routine"). Most nights the queue is empty and it stops after one read.

1. **Ask which day the week starts** (one question, with AskUserQuestion when available): the day habit streaks reset and garden plants grow; the week's arrival comes the night before it, so the closing week is nearly done and the new species is there when the week starts. Options: "Monday (Recommended)", "Today (<weekday>)", "Sunday", or another day. Write it to the board: `ArtifactData` set `checks/week_start` (update with `if_version` when it exists) = `{value: <0 Sun .. 6 Sat>, updated_at: <ms>}` on the lifeboard artifact (skip if it already holds that day). The routine reads it each night, so changing the week start later needs no change to the task. Ask the time only at "everything" (default 22:43).
2. Check what is registered (scheduled-tasks list; or ask). A daily-routine task already there: update it, don't add a second. An old weekly-run task (prompt names `weekly-visitor`): see "Health check" above. Then, on their yes ("do it all" already is one; at few/all the 3D models answer is), register it with the cron `0 0 * * *` in the owner's time zone (`CRON_TZ=<tz>`: the board's current zone, the last `checks/profile.zones` entry, else `checks/profile.tz`, else the zone this machine reports), the prompt from the template and working directory = this board's copy, never the public template (cloud: create the task in claude.ai with the copy's repo and the environment attached; Mac: desktop app → Scheduled). Never register without that yes.
3. On a Mac (desktop app), the Mac must be awake at run time every night (the template says how); a cloud run needs nothing awake. Changing the time later: re-run this step and update the existing task; don't add a second one.
4. **Weekly improvement ideas (optional; few, all).** Ask once: "Want Claude to suggest up to three improvements to your board each week, for you to say yes or no to?" Options: "Not now (Recommended)", "Yes". On a yes, register a second task from `.agents/skills/improvement-scout/schedule.md` (weekly; its own cron and prompt, the copy as the only target unless the owner maintains the public repo). It needs no GitHub (SKILL.md "Where things live"). "Do it all" skips this and leaves it off.

## Check-in

The `check-in` skill is an agent's regular pass over the board and the owner's **connections**: it suggests tasks from mail and calendar, carries out the owner's taps on suggestions, and ends with a nudge (GLOSSARY "Check-in", "Connection"). Skip this step at "do it all" (both stay off; the final message names the skill in one line).

1. **Connections (few, all).** Ask once (AskUserQuestion, multi-select): "Which of your services should Claude look at to suggest tasks for your board?" Options: "Mail", "Calendar", "Messages", "None for now". Offer only kinds this agent has a connector or tool for; for one it lacks, say which connector to add and record nothing for it. Ask a short label for each (default the provider's name, e.g. "Gmail"; never an address). Read `checks/connections` first and keep what's there: an existing entry keeps its status unless the owner changes it now. Write the list with `added_by: "setup"`, `status: "active"`, `added_at` now; check it with `validateCheckValue('connections', value)` from `src/packages/db/schema.ts` (`node -e`) before writing (`set`, with `if_version` when it exists). Later check-ins may propose more (`status: "proposed"`); the owner's yes makes them active.
2. **Where it runs (few, all).** Ask once, multi-select (AskUserQuestion with `multiSelect` when available): "Where should check-ins run? Pick any. They share the board, so running more than one doesn't make duplicates." Options: "A scheduled check-in, hourly during the day", "A scheduled check-in, a few times a day (Recommended)", "My own always-on agent too (e.g. Claude Duet)", "Not now". The two schedule options are one choice: if both are picked, use the hourly one. "Not now" alone turns it off.
   - **Scheduled:** register the task from `.agents/skills/check-in/schedule.md` (its cron in the owner's time zone, as for the daily routine; attach the connectors for each active connection). One check-in task only: if one exists (a prompt that names `check-in`, or the agent in `checks/profile.duet_trigger`), offer to point it at the skill instead of adding a second. Where scheduled tasks aren't available, leave the schedule options out.
   - **Always-on agent:** an assistant that already updates the owner (e.g. Claude Duet) runs a check-in whenever it does. Give them the "Other agents" line from that file to paste into the agent, and tell them the agent needs the same connectors. Register nothing for it.

## iPhone widgets (optional, last)

At few and all, after the check-in, ask once (AskUserQuestion when available): "Want your board on your iPhone's Home and Lock Screen? Two widgets, Today's tasks and this week's habits, in your theme." Options: "Not now (Recommended)", "Yes". On a yes, run the `widget-setup` skill. It needs an iPhone or iPad on iOS 26.4 or later with the newest Claude app. "Do it all" skips this and ends the final message with one line naming the skill.

How to install the board as its own app, and why it starts with claude.ai's generic icon: README "Install as a desktop app".

At few and all, after the first publish, ask once (AskUserQuestion when available): "Install it as a desktop app? (Recommended on a computer you use every day)" or "Not now". On a yes, give them the README's two ways to install and wait for them to say it's installed. Then run `pnpm app-icon --theme <checks/ui_prefs.themeId> --mode <dark when checks/ui_prefs.theme is dark, else light>`; outside a local session on a Mac add `--png-only` and tell them where the PNG is. Then, in a local session on a Mac, run `pnpm app-login` so the board opens at login and pass on what it prints; elsewhere, point to the README section. After a theme change, run `pnpm app-icon` again with the new theme. At "do it all", skip the question and end the final message with one line pointing to the README section.

## Repo hygiene

- A copy of the repo made before models moved to `models/board/` moves its models over with `lifeboard-update` (`tools/board-legacy.ts`, PR lifeboard#30); setup does not.
- `models/out/` (builds, QA renders, run ledgers, quarantine) is gitignored local work; `models/board/` (roster, assets, specs) is what ships and is untracked in the public template (a board's own copy commits it); `models/starter/` is the starter set seeded into it; `models/assets/` holds the golden assets.

## Sharing checklist

Someone cloning this repo needs: the tools above, `./setup.sh` passing, their own `mockdata.js` for local preview, a lifeboard artifact of their own (see AGENTS.md + Publishing), and (optionally) the daily routine registered.
