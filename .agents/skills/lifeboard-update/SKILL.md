---
name: lifeboard-update
description: Take changes from the public lifeboard repo (upstream) into a board's own copy, keeping the board's models and the owner's changes. Fetches upstream, merges (the newest release tag, or upstream main for the maintainer's copy), keeps models/board as the copy's own, moves a copy made before the board store into models/board, runs pnpm verify, shows what changed, and lands it as a merge commit, then publishes the page. Use when a run reports "lifeboard update available", or the owner says "update lifeboard" or "pull upstream".
---

# Update a board's copy from upstream

A board's own copy (a git-tier repo: the owner's private copy, or a cloner's) takes upstream changes here. The public template repo never runs this. Terms: **upstream** = `github.com/BlakeCrowther/lifeboard`; **the copy** = this checkout; **board files** = `models/board/` (this board's models, mirror of what its artifact publishes under `models/`).

## 0. Preconditions

- This checkout is a board's copy: `git remote get-url origin` is not the public template. If it is the template, stop: upstream does not update from itself.
- Clean working tree (`git status --porcelain` empty). Otherwise stop and report.
- An `upstream` remote: add it when missing: `git remote add upstream https://github.com/BlakeCrowther/lifeboard`.

## 1. Target

- Default: the newest release tag (`git tag --list 'v*' --sort=-v:refname | head -1` after the fetch); its version is the tag without the `v`. If upstream has no release tags yet, `upstream/main`.
- `--main` (the maintainer's copy follows upstream `main`; the owner may also ask for it): `upstream/main`.
- Fetch with enough history to find the merge base: `git fetch --tags upstream main` (in a shallow clone, `git fetch --deepen=200 origin main` first).
- Nothing new (`git rev-list --count HEAD..<target>` is 0): report "up to date" and stop.

## 2. What's coming

`git log --oneline --no-merges HEAD..<target>`, plus the release notes from the target tag: `git show <target>:docs/releases/<version>.md` (format: `docs/releases/README.md`). The copy may skip releases, so read every notes file it lacks, oldest first: `git diff --name-only --diff-filter=A HEAD <target> -- 'docs/releases/[0-9]*.md' | sort -V`. Use them:

- **Summary**: the report's headline.
- **Game-rule changes**: list each in the report with on by default or opt-in, so the owner knows what changes on their board.
- **Data migrations**: a section whose first line is exactly `None.` has nothing to run. Anything else is a migration: a stop for an unattended run (step 6), and the report says who runs it.
- **Risky items**: carried into the report.
- **Upgrade notes**: the file-by-file guide for resolving conflicts in step 4.

With `--main` or no tag there are no notes for the commits past the last tag: rely on the commit messages. Also flag for the report anything risky in the incoming diff, whether or not the notes list it: new network hosts, new scripts or hooks, dependency changes in `package.json` / `pnpm-lock.yaml`, changes to `setup.sh`. Note any scheduled-task template the target removes, renames or changes (`git diff --name-status HEAD <target> -- .claude/scheduled/ '.agents/skills/*/schedule.md'`; templates lived in `.claude/scheduled/` before they moved next to their skills): step 8b.

## 3. Branch

`git switch -c update/<target short name>` from the copy's `main`.

## 4. Merge

`git merge --no-ff --no-edit <target>`. Then:

- **Board files are the copy's own, always.** Upstream never tracks `models/board/`. If a conflict or change shows under it anyway, take ours: `git checkout --ours -- models/board`.
- **A copy made before the board store** (its pre-merge tree has `models/roster.json` but no `models/board/roster.json`): run `node tools/board-legacy.ts --from ORIG_HEAD --upstream <target>`. It writes this board's models from the pre-merge tree into `models/board/`, puts `models/starter/` back to upstream's, and removes the board's leftovers at the old paths (files upstream does not track). Then `git add -A models` and continue.
- **This board's settings are the copy's own, always.** In `AGENTS.md`, every line of the "This board's settings" section keeps the copy's value (take ours for that section, upstream's for the rest of the file). A copy that has no such section yet gets upstream's, then its old values carried over: `Publishing pre-approved: yes` when the copy's old Publish text said publishing is pre-approved, and its old subagent model. Say so in the report.
- **Other conflicts:** resolve by intent, following the release's upgrade notes for that file (which side wins, which files are generated and the command that regenerates them), then the commit messages. The owner's change stays; upstream's change is applied on top of it. Never drop a feature the owner added. If a conflict can't be resolved with confidence, `git merge --abort`, delete the branch and report the files.
- Finish the merge commit (`git commit --no-edit` if the merge stopped).
- **The board's own code files meet upstream's new format gates.** Upstream may add or tighten a formatter (prettier, `ruff format`); files only this copy has (its archetypes under `models/<kind>/archetypes/`) were never formatted by it. Run `pnpm format`, and commit any change it makes on the branch as `style: format board files for upstream's formatters`.

## 5. Check

- `pnpm install --frozen-lockfile` when `pnpm-lock.yaml` changed.
- `pnpm verify`. A failure caused by the merge: fix it on the branch and re-run (at most three rounds). Otherwise stop and report. One exception: if the only failure is the demo-decision test (`tools/demo-seed.test.ts`: a copy's own collection or `checks` doc with no demo data and no reason to skip it, as `pnpm -s demo:seed --gaps` lists), never invent the answer. Attended, run `demo-board` step 1's decisions with the owner and commit `demo/seed.local.json` on the branch; unattended, stop and report the list.
- Board model count is unchanged: entries in `models/board/roster.json` after the merge equal the entries the copy had before (pre-merge `models/board/roster.json`, or for a legacy copy `ORIG_HEAD:models/roster.json`). A drop is a failure: stop and report.

## 6. Preview and approval

Show: the target, the upstream commits taken (step 2), conflicts and how each was resolved, the risky items flagged, the model count before and after, and `pnpm verify`'s result.

- Interactive: ask the owner to approve.
- Unattended (a scheduled run, or the owner said to go ahead without asking): proceed only when `pnpm verify` passed, the model count is unchanged, nothing risky was flagged and every notes file's Data migrations section starts with the line `None.`; otherwise stop and report.

## 7. Land

Push the branch to the copy's `origin`, open a PR to `main` there, wait for its `verify` check, and merge it with a **merge commit** (`gh api -X PUT repos/<owner>/<repo>/pulls/<n>/merge -f merge_method=merge`). Never squash: a squash drops upstream's history, and the next update would replay everything, deleting upstream's moved files again.

## 8. Publish the page

On the copy's `main`: `pnpm build`, then the live drift check (`pnpm live-diff --list`, read those files from the board's artifact, `pnpm live-diff <dir>`; it compares page files only). If live has page changes the copy lacks, stop and report. Before publishing, compare the board artifact's declared capabilities (read_declaration) with lifeboard-setup's publishing line and declare any it lacks first (a page gaining a capability is declared, then published), such as `desktop` for Settings → Break. Then publish the page files only (`index.html`, every file in `dist/`, including `dist/chunks/`) to the board's existing artifact URL. Never send model files here; models ship only through model-ship.

## 8b. Scheduled task

A registered scheduled task keeps the prompt and cron it was registered with; merging never changes it. Never register a new task or delete one here (lifeboard-setup does that, with its questions).

- **`weekly-visitor.md` removed** (the weekly run became the nightly daily routine): the board's task still calls the old skill name, and the retired `weekly-visitor` skill keeps it working once a week and asks to move. Say it in the report, plainly: "Your scheduled task still runs the old weekly run. Re-register it from `.agents/skills/daily-routine/schedule.md`: say 'run lifeboard-setup' (it keeps your settings, registers the daily routine and deletes the old task)."
- **A template's prompt or cron changed** (compare the fenced prompt block and the cron line of the old and new file, whether or not it also moved), for a task this copy registered (the daily routine always; others only if the owner opted in): find the task (scheduled-tasks list; in a cloud session, the session's scheduled-task tools). Show what changed in one or two plain lines and ask: "Update your <skill> task now?" On a yes, update that task in place with the new prompt; take a new cron only for the schedule's shape (e.g. weekly to nightly) and keep the owner's own time and time zone. Can't reach the task, or an unattended run: no change; the report says "The <skill> task's instructions changed in this update; say 'update my <skill> task' to apply them."
- **A template only moved** (`.claude/scheduled/<name>.md` to `.agents/skills/<name>/schedule.md` with the same prompt and cron): registered prompts name skills, not template paths, so nothing needs re-registering. No report line.

## 9. Report

One short message: updated from `<old>` to `<target>`, the summary line, the game-rule changes (each on by default or opt-in), what was merged or resolved, risky items, model count, verify result, PR link, published or not, and the scheduled-task note (8b) when there is one.
