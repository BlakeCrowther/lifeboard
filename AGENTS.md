# lifeboard

Personal life dashboard, published as a claude.ai Artifact with the `db` capability. Strict TypeScript in `src/` is bundled by esbuild to `dist/` (gitignored): `dist/app.js` (ES module) plus `dist/chunks/` (the garden and ecosystem packages, loaded on demand) and `dist/capture.js` (`capture.html`). Newcomer overview: `README.md`; terms: `GLOSSARY.md`; sending changes upstream: `CONTRIBUTING.md`.

- `src/`: TypeScript. `src/main.ts` is the bundle entry; `src/packages/<name>/` are deep modules, see [src/packages/README.md](./src/packages/README.md) before adding or importing one. Unit tests (Vitest) sit in each package's `tests/`; e2e in `tests/e2e/`. `.dependency-cruiser.cjs` enforces boundaries (`pnpm lint:boundaries`).
- Commands: `pnpm bootstrap`, `dev` (serve + watch build; `PORT` env, default 8765), `build`, `typecheck`, `lint`, `test`, `verify`, `test:ui`, `themes` (validate and install theme files), `test:themes` (walk every theme on the board, contact sheet in `.artifacts/theme-walk/`), `themes:previews` (capture the README's theme card images into `themes/previews/`), `board` (a board's model files: seed, files, hydrate, merge-roster, publish-set), `app-icon`, `app-login` (README "Install as a desktop app").
- `index.html`: page + styles. Loads `dist/app.js` as a module (built from `src/main.ts` by `pnpm build`); the `garden` and `ecosystem` chunks load on demand when the game is on. `capture.html`: the Ecosystem alone for the model pipeline's headless capture (`dist/capture.js`, `window.Ecosystem`).
- `src/packages/`: strict TypeScript packages; domain ones are pure, no DOM: `dates` (day boundary in board time: the zone history in `checks/profile.zones`, else `tz`, else the browser's zone), `recurrence`, `tasks`, `habits`, `game`; `ecosystem` (the three.js scene) and `garden` (Garden card, Collection), which render game state; plus `debug-log` (builds and scrubs `debug_log` entries; `ui/shared/debug-log.ts` feeds it the page's problems) and `db` (zod schemas for every collection, `validate`, the store with live listeners, optimistic writes and undo, and an in-memory fake). Map: `src/packages/README.md`.
- Code names data after its db collection (`buyListItems` for `buy_list_items`, `habitSessions` for `habit_sessions`); UI labels may differ (GLOSSARY.md).
- `themes/<id>/theme.md`: one theme each (YAML front matter: palette for both modes, fonts, shape, icon style, slots, voice, sound). `pnpm themes` (run by `pnpm build`) validates them and writes the generated blocks in `index.html` (between the `themes:*` markers), `src/packages/themes/lib/installed.ts` and the gallery (`themes/gallery.html`, and the card-image tables in `README.md` and `themes/README.md`; the images themselves come from `pnpm themes:previews`, needs Chromium); never edit those by hand. `src/packages/themes/` holds the schema, the CSS generator and the slot renderers (pure, no DOM); `src/packages/ui/shared/theme.ts` applies a theme to the page. Page styles take every color from a theme token (`pnpm check:theme-colors`). Start at `themes/README.md`; new themes come from the `theme-make` skill.
- `widgets/<name>/`: the iPhone widgets (Today, Habits): `widget.js` is plain JS for the widget runtime, with a `theme:` block that `pnpm widgets <theme>` fills from a theme (`--check` in `pnpm verify` builds every theme); `demo.json` is made-up data. The `widget-setup` skill publishes them and registers their refresh task.
- `src/packages/ui/`: the board's views and actions (DOM). Root entry points: `boot.ts` (`bootBoard`, called by `src/main.ts`) and the pure `board-model.ts`, `quick-add.ts`, `repeat-presets.ts`, `list-kinds.ts`. One folder per tab (`today/`, `plan/`, `lists/`, `life/`, `grow/`) plus `sheet/` (add/edit sheet, chat), `actions/`, `app/` (render loop, events, navigation, drag), `game/` (game hooks, lessons) and `shared/`. ui may import any package; only `src/main.ts` imports ui.
- `package.json`: pnpm only (never npm/yarn). `pnpm verify` runs `tools/verify.sh`.
- Every new code file is TypeScript (`.ts`; Node 22.18+ runs tools directly: `node tools/x.ts`). `pnpm verify` and the repo pre-commit hook (`tools/hooks/pre-commit`, installed by `./setup.sh`) fail on any `.js/.mjs/.cjs` outside `tools/check-no-js.ts`'s allowlist (generated `*-glb.js` model assets in `models/assets/`, `models/starter/assets/` and `models/board/assets/`, the eslint and dependency-cruiser configs). Python stays for Blender and the model gates (`pnpm lint:py`).
- `site/`: the board as a ChatGPT Site ([site/README.md](./site/README.md)): the same page with `src/packages/db/http.ts` as its db (`src/site-db-page.ts` → `dist/site-db.js`, loaded first, stands in for `window.claude` like `dist/fake-db.js`; never published to the artifact), over the site server in `src/packages/db/server.ts` (docs in SQL, the db API and ChatGPT's tools over MCP); `pnpm site build|serve`, checked by `tests/e2e/site-smoke.ts`.
- `dist/fake-db.js` (from `src/fake-db-page.ts`) + `mockdata.js`: local `window.claude.use('db')` stand-in for preview and UI smoke, seeded from `window.MOCK`. `mockdata.js` is your own made-up data (`pnpm demo:mock` writes the demo seed into it; `pnpm dev` serves `/test.html` with both loaded); it is gitignored, and an owner's real snapshot never goes in git. Never publish either.

Game spec: `SPEC.md` is the source of truth for game mechanics (garden, Ecosystem, lessons, rewards). Read it before touching `src/packages/game/` (rules in `lib/rules.ts`, `deriveGame` in `lib/derive-game.ts`), rewards or anything that changes what earns what. Any mechanic change updates `SPEC.md` (rule text and the section's **Status**) in the same commit, and `pnpm spec-check` (`tools/spec-check.ts`) must pass (it checks every `RULES` number in `src/packages/game/lib/rules.ts` against the spec, both ways). No mechanic may exist only in the UI or only in the spec unmarked; UI look and wording are free to differ. The old "Lifeboard Game Spec" doc is frozen; don't edit it.

Game layer derives state from db history on load (habit_sessions, checks).

Models: `models/` holds the 3D pipelines (Blender headless → glTF) for two kinds: creatures (Ecosystem residents) and plants (one species per garden plant, made just in time for plots that need one; `stem_bloom` archetype; the garden package (`src/packages/garden`) matches them to plots by `plot` + `gen`). Start at `models/README.md`. Shared: `models/STYLE.md`, `models/shared/{blender,tools}/` (build, QA gates, verify, ledger). Layout: published paths never change (`models/roster.json`, `models/assets/x-glb.js`), but on disk a board's own models (roster, biomes, assets, specs) live in `models/board/`, which the public repo never commits (a board's own copy of the repo does, as that board's model history); the starter set is committed in `models/starter/` (`pnpm board seed` copies it into `models/board/`); `models/assets/` holds only the golden assets; pipeline files (archetypes, calibration, `specs/examples/`, `specs/quarantined/`) stay under `models/<kind>/`. The model dir in use is `models/board/` once it has a roster.json, else `models/starter/` (helpers `models/shared/tools/model-files.ts` and `model_files.py`; `pnpm board` has the commands, `models/README.md` "Layout"). Models publish separately from the page, only through `model-ship`. Per kind: `models/<kind>/{CONTRACT.md,archetypes/,specs/,qa.py}`. Skills in `.agents/skills/`: shared `lifeboard-setup`, `model-build`, `model-verify`, `model-ship`; nightly `daily-routine` (orchestrator: reads the board's queue in `checks/game_status`, runs the steps below only for what is queued, plus `riddle-write`); creature `creature-make` → `creature-brief` → model-build → `creature-animate` → model-verify → model-ship; plant `season-seeds` → `plant-brief` → model-build → `plant-grow` → model-verify → model-ship; off-board `check-in` (an agent's regular pass over the board and the owner's connections in `checks/connections`: suggested tasks keyed by `tasks.origin_key`, the board as the only task list; then a short version (summary and `board-nudge`, one line from `checks/game_status.nudge`) or a full one (task by task)); optional `memory-sync` (copies Claude's memory into `memory_notes` for Grow › Memory and applies the owner's edit requests and kept cleanup ideas from `memory_suggestions`; text only for folders opted in via `checks/memory_sync`); optional weekly `improvement-scout` (owner-approved improvement ideas, filed as issues or board list items); upstream only: `release` (maintainer; `RELEASING.md`). `weekly-visitor` is a retired name kept for old scheduled tasks. A scheduled-task template lives beside its skill as `schedule.md`; `.claude/` holds only what Claude Code reads there (`skills`, a link to `.agents/skills`, and `launch.json`). Setup for a fresh clone: `lifeboard-setup` (`./setup.sh --check`, `.claude/launch.json` preview on 8765, scheduled-task template `.agents/skills/daily-routine/schedule.md`; it runs every night, and the week's arrival on the night before the board's week starts). Scenery (biome backdrop props, `models/scenery/`, `window.LB_SCENERY`): `scenery-make` builds the props a biome lists in biomes.json `scenery`; the Ecosystem package (src/packages/ecosystem) places them by phase. `models/out/` is a local work dir (gitignored).

Python lint/types: `pyproject.toml` (ruff + pyright; `fake-bpy-module` stubs for bpy) and `tools/lint-python.sh` over `models/**/*.py`; needs `uv`. Run it after changing any model-pipeline Python.

Pipeline map: `models/pipeline.html` is the living, visual map of the model pipeline (stages, gates, judge criteria and pass rules, loops, open weak spots). Any change to the pipeline (a stage, gate, check, judge rule, budget, or the skills that run them) updates the page's diagram and callouts in the same commit, then `python3 models/shared/tools/render_pipeline_map.py` regenerates its data block. `pnpm verify` fails if the data block is stale or pipeline files changed without the page.

Break overlay: Lifeboard Break covers every screen with the board during timed breaks. App: `break/desktop/` (Electron, TypeScript; Linux X11/XWayland, Windows, macOS; timer rules in `src/timer.ts`, unit-tested by `pnpm test`; `pnpm break [--now]` runs it, `pnpm break:install [--uninstall]` starts it at login per platform; settings in `settings.json` in the app's data folder; `pnpm test:break` drives the real app in Xvfb + openbox + xdotool, a `pnpm verify` row on Linux). `break/placeholder.html` is the page shown with no url set. On macOS, `break:install` replaces the retired Swift app (same LaunchAgent label `com.lifeboard.break`) and imports its `defaults` once. Skill: `break-setup`. Settings: `url` (the page shown) and `types`, a list of break types, each with its own countdown (id, name, workMinutes, breakMinutes, postponeMinutes, maxPostpones, skip: seconds or "never", url); a file of the older flat keys reads as one type, and no file is one 5-minute break every 50 minutes. When two types come due together the longer wins and resets the shorter. Page bridge: `window.lifeboardBreak.{skip,postpone,done}()`, `lifeboardbreaktick`, `lifeboardbreaktype` (just before the end) and `lifeboardbreakend` events. Escape: ⌃⌥⌘B (macOS), Ctrl+Alt+Shift+B (Linux, Windows).

## Which repo publishes which board

The public repo (`origin` is `github.com/BlakeCrowther/lifeboard`) is the template: it holds code, skills and the starter models, and **never publishes anyone's live board**. The only board it publishes is the demo board ([feature lifeboard#11](https://github.com/BlakeCrowther/lifeboard/issues/11)): synthetic data from `demo/seed.json`, shown with a Demo badge when `checks/profile` has `demo: true`, published with the `demo-board` skill. **Every feature gets a demo decision:** a new collection or `checks` doc gets made-up rows in the same PR, or a written reason to keep it off the demo; `tools/demo-seed.test.ts` (in `pnpm verify`) fails otherwise. In the template the rows go in `demo/seed.json` and the rare reason in `DEMO_SKIPS` (`tools/demo-seed.ts`), so the demo board stays a full check of the template; a board copy records its own decisions in `demo/seed.local.json` (`demo-board` asks and writes them), so its private features can stay off its demo. A new field on an existing collection isn't checked: give it demo rows by hand. A board's own copy may publish a demo board too (same skill, its own "Lifeboard Demo (my board)" artifact beside the real board, starter models only), so an owner can show lifeboard to friends on made-up data. Every real board, the maintainer's included, runs from its own copy of this repo (a board copy: a private repo with an `upstream` remote pointing here) and publishes only from there. A copy takes upstream changes with the `lifeboard-update` skill (merge commit, never squash; the board's models stay its own) and sends a fix back with `lifeboard-contribute` (a clean branch from upstream, scanned for personal data). Daily routine runs and their models live in that copy, so no one's models or habit names reach the public repo. In the public repo, never publish to a live board and never commit a board's models: `pnpm verify` fails if git tracks anything under `models/board/` in a checkout of the public repo (`tools/check-public-board.ts`).

**Maintainer only: the demo publishes on merge.** When a session merges a pull request into `main` of the public repo itself (`BlakeCrowther/lifeboard`, not a fork or a board copy), or learns that its own pull request there was merged, it checks the template's "Lifeboard Demo" against the merged `main`: `pnpm build`, then `demo-board`'s live diff (step 4: pull the demo's page files, `pnpm live-diff <dir> --title "Lifeboard Demo"`). If a page file differs, or the merge changed the seed or the starter models (`git diff --name-only <merge>^1 <merge> -- demo tools/demo-seed.ts models/starter` lists a file), it runs `demo-board` on the merged `main` in the same turn, without asking, once the merge's checks pass (its CI run, or `pnpm verify`). The demo is never edited live, so a difference there is a stale page, not live-only work. This pre-approves the template's "Lifeboard Demo" only; everywhere else (real boards, a copy's demo, a clone) "Publishing pre-approved" decides. If the session can't publish (no artifact tools, checks fail), it says so in its report and the next merge or a by-hand run catches up.

## Board workflow (a board's own copy)

**Done means published:** once checks pass and the live diff (below) is clean, publish the page. Merging or pushing alone never updates the live board.

Cloners: your board is yours; publish it to your own artifact URL (setup does the first publish) and change it however you like.

Live vs repo: a board's published lifeboard artifact is the live copy; its own repo copy is what publishes its page. They drift when the live artifact is edited directly. Rule: before changing either, `read` the live artifact's page files and diff them against `main` (`pnpm build`, `pnpm live-diff --list` names the page files (`index.html`, `dist/app.js`, `dist/chunks/*`) to pull with `read` + `paths` into a dir, then `pnpm live-diff <dir>`; exit 1 = a page file differs: stale live or live-only edits; the exit code reflects page files only, and `--models` lists model files, informational: the store holding models the repo lacks is expected); port any live-only changes into the repo first (they win unless a game change replaces them), then make the change here, run `pnpm verify`, and publish from the repo. Never edit the live artifact without landing the same change in the repo. Each board's copy keeps itself and its artifact in sync.

Debugging a live board: read its `debug_log` collection first (the artifact's db, newest `at` first). The page writes one doc per problem it hits: uncaught errors (area `page`) and every tagged `console.warn`/`console.error` (`"[area] …"`, the board's convention for its own warnings; untagged library warnings stay out), with the error's code, its top stack frames, the names of the owner's last few actions (`data-act`, `form:<data-form>`) and the tab on screen. Entries from one page load share a `session`. Every text the board holds (its store collections, read once loaded, and the ones only some views load), every string inside a logged object, quoted runs, links, emails and long numbers are scrubbed out before a line is stored (`src/packages/debug-log`), so a log line never carries the owner's words; still treat it as the owner's data and keep it out of the repo, issues and PRs unless they say otherwise. The page stores each problem once a load, caps what one load writes and keeps only the newest (`PER_LOAD`, `KEEP` in `src/packages/debug-log`); delete the docs to clear it.

Publish: a page publish (a code change) runs `pnpm build` first (dist/ is gitignored and must be fresh), then the Artifact tool with `index.html` and every file in `dist/` (including `dist/chunks/`) as `files`, to the existing lifeboard artifact URL, and sends page files only, never model files (the Artifact tool keeps files a publish leaves out, so the board's models survive it). Model files (`models/roster.json`, `models/biomes.json`, assets, specs) go only through `model-ship`, with the map from `pnpm -s board publish-set`, and never page files. The first publish (setup) sends both. Data lives in the artifact db, not this repo. **Pre-approval** is per board, in "This board's settings" below: with `Publishing pre-approved: yes`, finished work and the daily routine publish without asking, once checks pass and the live diff (above) shows no live-only changes; otherwise ask before publishing, and an unattended run commits, skips the publish and says so in its report. If live has changes the repo lacks, port them first; if they conflict, stop and report instead of overwriting. Strip the artifact service's wrapper lines from any page pulled from live.

## Subagent models

Every subagent a skill spawns uses the subagent model in "This board's settings" below, judge-panel judges included (where a skill writes `model: "sonnet"`, use that setting). The goldens are judged on sonnet (each kind's `qa_calibration.json` `judge_model`), so switching the judge model means re-judging each golden median-of-3 and rewriting its bar. Exception: novel-archetype generator writing may use the session model after an attempt on the subagent model fails shape-check/judge-panel. The daily routine follows this unattended.

## This board's settings

`lifeboard-setup` writes these lines in a board's own copy, and `lifeboard-update` always keeps the copy's values. Upstream ships the defaults:

- Publishing pre-approved: not set (lifeboard-setup asks)
- Subagent model: sonnet

## UI changes: prototype first

Before you build a new card, sheet, flow or control on the board, show the owner options and let them pick one. Skip this for bug fixes, copy changes, small tweaks that keep the current look, and unattended runs (the daily routine never asks). The `suggest` skill runs the same pick-one flow for a plain-language wish; this adds the pictures.

1. Draw 2 or 3 options on one Design canvas where your artifact tools offer the Design type; otherwise a plain HTML page, or a few lines each.
2. Draw every option at phone (400×844, the theme walk's width) and desktop (1280×800), the desktop frame under its phone frame. Owners tend to check only the size they use, and the other size is where layouts break.
3. Make an option with states (open, edit, accept, dismiss) clickable. When motion is the point (a celebration, a ring filling) and your tools offer an animation type, add a short animation and link it from the canvas.
4. Take colors and fonts from the board's theme, as the page does. A canvas is private to the owner, so it may show their own tasks; anything for the public repo uses made-up data.
5. Ask which option to build, then build only that one.

## Improve as you go (verify → fix the cause → log)

Every task and every skill run in this repo ends with this loop. It's how the prompts, skills and gates get better instead of the same mistake repeating.

1. **Verify before saying done**: `pnpm verify` runs the checks below (no stray JS, no board models tracked in the public repo, release notes for `package.json`'s version (`docs/releases/`), themes valid and installed, no color outside a theme, spec-check, sim, typecheck, lint, build, vitest, eval self-test, biomes, pipeline map, UI smoke via headless Chromium: `tests/e2e/ui-smoke.ts`, synthetic `tests/e2e/fixture.ts`, the theme walk `tests/e2e/theme-walk.ts`, doc frontmatter, python lint) and fails if any fail. Run single ones when iterating: `pnpm test` (vitest, package tests in `src/packages/*/tests/`), `pnpm spec-check` (game rules), `pnpm sim` (balance, `tools/sim.ts`), `pnpm typecheck`, `pnpm lint:py` (ruff + pyright on models/**/*.py), `pnpm eval --self-test`, `tools/check-doc-frontmatter` (ADRs and design docs; needs `uv`), `pnpm test:ui` + the preview (UI), `verify.sh` + judges (models). Not in `verify`: visual review in the preview, model gates (`verify.sh` + judges). Say what you couldn't check.
2. **Retro**: list each thing that went wrong or wasted time (a failed gate, a wrong assumption, a retry, a user correction).
3. **Fix the cause where it lives**, in the same commit: the skill step, prompt wording, gate threshold or tool that let it happen, not just this instance. Prefer a check that fails loudly (a gate, an assert, spec-check) over a sentence of advice.
4. **Log it**: one line in `LESSONS.md` (date, what happened, what changed). Read `LESSONS.md` before starting a skill run or a big change.
5. **Re-verify** the fix on the thing that failed (re-run the gate, the sim, the skill step). If it still fails, go round again; after three rounds, stop and report.
   Unattended runs (the daily routine) do steps 1–5 themselves and list the fixes in their report; they never change game numbers; they publish only when this board's settings pre-approve it (see Publish).

Sending a change to the public repo? Follow [CONTRIBUTING.md](./CONTRIBUTING.md).

The block below is the maintainer's cross-repo standards, synced from another repo. In a board's own copy, ignore its maintainer-only lines (the Dev Board, dev-home scripts, personal plugin packs) and follow CONTRIBUTING.md when sending changes upstream.

<!-- dev-home:standards:start -->
<!-- Managed by dev-home sync-standards.sh. Edit repo-rules.md in dev-home, not here. -->

## Standards

Shared across Blake's repos. Repo-specific sections of this file override these rules.

### Commands

Exact commands are listed elsewhere in this file. Every repo has `bootstrap`, `dev`, `lint`, `format`, `typecheck`, `test`, `verify`; `services` if it has backing services.

- Fresh worktree or sandbox: run `bootstrap` first. It never starts services. Never run `pnpm setup` (pnpm builtin; edits shell config).
- Start services only when the task needs them (`services`, or `dev`).
- Never hardcode ports. HTTP via portless (`PORT`); databases via `*_URL` vars in `.env`.
- Agents and sandboxes run `dev` with `PORTLESS_HTTPS=0` (no local CA or sudo) or `PORTLESS=0` (no proxy).
- Run `format` before committing; `lint` fails on unformatted files. Never hand-format or argue style: the formatter's defaults win.
- Run `verify` before claiming done.
- Package managers: pnpm for JS (`packageManager` field, `pnpm-lock.yaml`; never npm or yarn), uv for Python. Commands run as `pnpm <script>`.

### Testing

- Add a test only when it catches a failure nothing else catches. Extend an existing test before adding one.
- No tautological tests: no asserting mocks, restating the implementation, or testing the framework or type checker.
- Test behavior through public interfaces. A bug fix comes with a test that fails without it.
- Prove a new check bites: make it fail once on a planted violation before trusting it. A check that warns and exits 0 checks nothing.
- Every check runs in `verify` (or CI). A check script nothing runs rots; wire it in or delete it.

### Git and PRs

- Conventional Commits: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`, `revert`.
- Never push, force-push, or commit directly to the default branch. Every change lands through a PR, squash-merged. Applies even where GitHub doesn't enforce it.
- Branch `<type>/<slug>`. Rename agent-prefixed branches (`claude/`, `cursor/`, `codex/`) before the first push.
- Commit subject `<type>(<scope>): <summary>`, imperative, lowercase, no period. Body says why.
- Issue titles are plain prose naming the outcome. Never a type prefix (`feat:`, `docs:`, `epic:`): the `epic`/`feature`/`task` label and sub-issue links carry type and hierarchy. The prefix belongs to commits, branches and PR titles only.
- Before opening a PR, run `/code-review` then `/simplify` on the diff and apply what they find. If the change touches auth, secrets, permissions or CI, also run `/security-review`. Re-run `verify` afterward. Say in the PR body (Testing) which ran. Skip only for a docs-only or typo change, and say so.
- Review rounds: at most 3 rounds of review fixes per PR. After the third, stop patching and reconsider the approach with Blake.
- Repeated findings: when a review flags the same thing twice, move it into `REVIEW.md`, these rules, or a lint rule, so it stops coming back.
- `REVIEW.md` tells reviewers what matters in the repo. Its managed block is synced from dev-home `review-rules.md`; repo-specific lines go below the block.
- Open PRs ready for review, not as drafts, even if the agent's default says otherwise.
- Merge mode: every task is "merge when checks pass" (the default) or "ask me first". Blake sets it in words, at the start or any time before the merge; the latest word wins. In "ask me first", add the `ask-first` label to the PR (create it if missing) and wait for Blake's yes. The label records the mode; only Blake's own words approve a merge or lift "ask me first".
- Always ask first, unless Blake said to merge that specific change: a merge that deploys or publishes; deleting, migrating or reformatting stored data; auth, secrets or permissions; new costs; CI workflows or branch rules; shared agent rules (not their synced copies); a repo with no checks; a change that outgrew the request, or that you are unsure about.
- Otherwise squash-merge your own PR without asking, once `verify` (or the repo's own checks, where it has no `verify`) passes on its latest commit, in CI or in the session with the output in the PR, with no conflicts or unanswered review comments. Pin the merge to the commit you checked (`gh pr merge --squash --match-head-commit <sha>`, or `sha` in the API). Never merge with a failing, missing or pending check, even where admin rights allow it. The one exception: a job GitHub never started because Actions minutes or billing ran out counts as not run, not failed, so run the same check in the session and say so in the PR. Then tell Blake what merged, with a link.
- PR title uses the commit subject format. PR body follows `.github/pull_request_template.md`: Why, What, Testing, Risk, How to revert, Evidence, Notes.
- New issues and PRs reach the Dev Board project through `.github/workflows/dev-board.yml`. If it didn't run (no secret yet), add the item: `gh project item-add 1 --owner BlakeCrowther --url <url>` (skip if `gh` lacks the `project` scope).
- Evidence: screenshots and a short recording for UI changes; command and output for API/CLI/data changes. Media goes on the PR, never in git (`.artifacts/` is gitignored).

### Code comments

Comments are for humans. Default: none.

- Why, not what. Rename before commenting.
- No stale facts: counts, versions, dates, line numbers, caller names, "currently". Point at the source of truth.
- No history ("new", "fixed", "now"); that goes in commits.
- Contract at the boundary: inputs, outputs, invariants, errors, units.
- Tag debt: `TODO(issue):`, `FIXME:`, `HACK:` (why + exit condition), `NOTE:`.
- No dead or commented-out code. Update comments with the code.

### Naming and explaining

Written for a reader who switches in cold: the name or the first line should be enough.

- Names say what a thing is or does, in plain words. No bare codes or numbers as identity (`G5`, `g23`, `tmp2`); a number may count things, never name them.
- One name per concept everywhere (code, files, docs, UI), and one concept per name. Never reuse a name for a second thing. Rename when the meaning drifts, and update every reader in the same change.
- Renames stop at persisted data (db collections and fields, storage keys, published paths) unless the same change ships a migration.
- Refer to a GitHub item as a link with kind, repo, number and title: `[PR lifeboard#34: add pnpm verify](url)`, `[epic lifeboard#20: lifeboard for anyone](url)`. Kind is `PR`, or the issue's `epic`/`feature`/`task` label (`issue` if none). Never a bare `#N`. Shorten long titles; keep the number.
- Files and tools are named for their job (`render_contact_sheet`, not `qa_render`). Siblings follow one verb pattern.
- Define each project term once in the repo's glossary. Gloss it at first use in any doc or plan.
- Any pipeline or system of three or more stages gets a map (diagram plus table) in the repo, kept in step with renames.
- Plans, reports and status: first line is the goal or result in plain words. Say what changed, what is verified, what is not. Restate where things stand; assume the reader forgot. Use a table or diagram over a paragraph for stages and comparisons.

### Public-safe repos

Every repo may go public, and history is public with it.

- No absolute or home paths in tracked files (`/Users/...`). Use repo-relative paths; `~` or `$HOME` only in docs and setup scripts.
- The repo ships code and synthetic data, never the owner's real data. Defaults, seeds, fixtures and mocks are made up. Real snapshots and backups stay gitignored or outside the repo.
- Owner-specific labels (places, pet or people names shown in the UI) come from the app's own data or untracked config, not hardcoded. Names in docs, copy and examples are fine.
- Never commit secrets, tokens, account or artifact IDs. Use placeholders (`<id>`) and env vars.
- Verify with synthetic data. If a real-data check is needed, run it locally and commit only the result, not the data.
- Every clone runs the check on each commit: `dev-home/install-hooks.sh` installs a pre-commit hook that blocks staged lines with home paths, personal emails, artifact IDs, keys or private words (`--no-verify` only when it is meant to be public).
- Before a repo goes public: `dev-home/public-check.sh <repo> --history` must be clean. If history has hits, publish a fresh repo from a squashed commit (or rewrite history) before flipping visibility.
- Private words to scan for (names, places) go in `~/.config/dev-home/private-words`, never in a repo.

### Docs

- Decision records (`docs/adr/`) and design docs (`docs/design/`) use OKF frontmatter with a `type`; `GLOSSARY.md` stays plain. Format and status mapping: dev-home `STANDARDS.md`, "Docs convention".

### Plugins and sessions

- Personal plugin packs (pstack, Pocock, EGM, model-selector) are enabled in user settings (`~/.claude/settings.json`), so they load in every repo. Never add them to a repo's `.claude/settings.json`; declare a plugin there only if the repo can't be worked on without it.
- Start a session in the repo you're changing, so its skills, `.claude/launch.json` and `AGENTS.md` load. Start from dev-home only for work that spans repos.

<!-- dev-home:standards:end -->

## Pull request evidence and previews

- Evidence: screenshots and a short recording for UI changes; command and output for API/CLI/data changes. Media goes on the PR, never in git (`.artifacts/` is gitignored). Attach it with `gh pr create/edit --attach` (gh 2.99+) where you can. Where you can't, host it outside git (for example a private Claude artifact page with an anchor per shot) and link each image or video directly, one bullet per file saying what it shows and what to look for. A link to a chat thread alone is not evidence. In this public repo, media shows demo data only.
- Preview: a PR that changes how the board looks or works links a preview board (GLOSSARY) so the owner can click through it before approving. `demo-board` "Preview a pull request" publishes it, keeps it current and deletes it after the merge.

<!-- OPENWIKI:START -->

## OpenWiki

This repository has a generated `openwiki/` evidence index. It is optional just-in-time context, not required startup reading.

- Do not enumerate, preload, or search wikis at task start. Use retrieval when the user asks for it, when unfamiliar architecture or dependency behavior materially affects the task, or when source inspection leaves an important uncertainty. Stop once the question is grounded.
- When those conditions apply and OpenWiki retrieval tools are available, use `openwiki_search` for just-in-time context and `openwiki_read` for the relevant complete sections. If search returns `workspace_required`, ask which listed workspace to use and retry with its ID.
- Use `openwiki_list_workspaces` or `openwiki_list_wikis` when workspace membership itself needs to be discovered.
- If the retrieval tools are unavailable, read `openwiki/quickstart.md` and follow its links to the relevant pages.
- Treat source code and tests as authoritative. A brief's unknowns and review items are verification gaps, not automatic requirements.
- Prefer the narrowest quiet validation that proves the changed behavior. Preserve complete failure output.

Use the repository's documented maintenance process to refresh generated pages after source changes. Check its configuration and completed runs before relying on automatic updates. Do not hand-edit generated OpenWiki pages unless explicitly asked; prefer updating source code/docs and letting OpenWiki regenerate.

<!-- OPENWIKI:END -->
