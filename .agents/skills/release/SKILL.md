---
name: release
description: Cut a lifeboard release in the public upstream repo, for the maintainer only. Picks the next semantic version from the PRs merged since the last v* tag, drafts docs/releases/<version>.md (summary, game-rule changes marked opt-in or on by default, data migrations, risky items, upgrade notes for board copies), bumps package.json, runs pnpm verify, lands it through a PR, then, once the maintainer says yes, tags v<version> and pushes the tag. Refuses in a board copy. Use when the maintainer says "cut a release", "release lifeboard" or "tag a version".
---

# Cut a release

Upstream only. Board copies take releases with `lifeboard-update`; they never cut one. Process and version rules: `RELEASING.md`. Notes format: `docs/releases/README.md`.

## 0. Preconditions (stop on any)
- **Upstream, not a copy.** `git remote get-url origin` is `github.com/BlakeCrowther/lifeboard` (https or ssh, with or without `.git`), and `git remote get-url upstream` fails (no `upstream` remote). Otherwise stop: "release runs only in the public lifeboard repo; a board copy updates with lifeboard-update."
- Clean tree (`git status --porcelain` empty), on `main`, current: `git fetch --tags origin main` then `git rev-parse HEAD` equals `git rev-parse origin/main`.
- `gh auth status` works.

## 1. What's new
- Last tag: `git tag --list 'v*' --sort=-v:refname | head -1` (none: this is the first release; everything counts).
- PRs since it: the tag's commit date `git log -1 --format=%cI <tag>`, then `gh pr list --state merged --base main --limit 200 --search "merged:><date>" --json number,title,body,labels,mergedAt`. First release: drop the `--search`. Leave out the previous release's own `chore(release):` PR, which can land in the window.
- Nothing merged since the tag: stop, "nothing to release".
- For each PR, read its title and body, and `git diff --stat <tag>..origin/main` for the whole range. Note: SPEC.md or `src/packages/game/lib/rules.ts` changes (game rules), db schema changes (`src/packages/db/`), `package.json` / `pnpm-lock.yaml`, `setup.sh`, `tools/hooks/`, `.claude/scheduled/`, new URLs in `src/`, `index.html` or `tools/` (`git diff <tag>..origin/main -- src index.html tools | grep -oE '^\+.*https?://[a-zA-Z0-9.-]+'`).

## 2. Version
From the last tag's version (`0.0.0` before the first), by the table in `RELEASING.md`: any break or data migration → major; any feature or game-rule change → minor; fixes only → patch. Say which PR decided it. The version in `package.json` must be higher than the last tag's.

## 3. Notes and bump
- Branch `chore/release-<version>` from `origin/main`.
- Write `docs/releases/<version>.md` from the template in `docs/releases/README.md`. Every section filled (`None.` when empty):
  - **Summary**: one line, plain words, the release's headline.
  - **Game-rule changes**: each rule change, by its SPEC.md name, and **on by default** or **opt-in** (the switch and where it is). Read SPEC.md for the default; never guess.
  - **Data migrations**: start with `None` when nothing has to run (`lifeboard-update` reads that as no migration; context may follow). Otherwise what a board's db or files need, who does it, whether it can be undone; any forces a major version.
  - **Risky items**: new network hosts, new or changed scripts and hooks, dependency changes, `setup.sh` changes, scheduled-task templates added, renamed or removed.
  - **Upgrade notes**: file by file, for the agent merging this into a copy where the owner may have changed the same file: what changed and why, which side wins, which files are generated and the command that regenerates them. Link PRs as `[PR lifeboard#N: title](url)`.
- Set `version` in `package.json`.
- `pnpm verify` (its `check:release-notes` row checks the notes file). Fix and re-run until it passes.
- Show the maintainer the version, why, and the notes. Change them as asked.
- Commit `chore(release): <version>` (body: the summary line), push the branch, open the PR (title the same; body Why/What/Testing/Evidence/Notes), add it to the Dev Board. The maintainer merges it (squash). Never merge it yourself.

## 4. Tag (ask first)
After the release PR is merged:
- `git fetch --tags origin main`; the merge commit is `origin/main`. Check it holds the notes: `git show origin/main:docs/releases/<version>.md` succeeds and `git show origin/main:package.json` has `"version": "<version>"`. Either missing: stop, never tag.
- `v<version>` must not exist yet (`git rev-parse -q --verify refs/tags/v<version>` fails); if it does, stop.
- **Ask the maintainer**: "Tag origin/main (<short sha>) as v<version> and push it? Board copies will start updating to it." Wait for a yes in chat. An unattended run never tags: it stops here and reports.
- `git tag -a v<version> origin/main -m "lifeboard <version>: <summary line>"`, then `git push origin refs/tags/v<version>`.
- Optional, on the maintainer's word: `gh release create v<version> --notes-file docs/releases/<version>.md --title "lifeboard <version>"`.

Never move, delete or re-push a tag. A bad release gets a new patch release.

## 5. Report
The version and why, the release PR link, the tag (or "not tagged: waiting for the maintainer"), and the summary line.
