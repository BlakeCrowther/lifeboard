---
name: release
description: Cut a lifeboard release in the public upstream repo, for the maintainer only. Picks the next semantic version from the PRs merged since the last v* tag, drafts docs/releases/<version>.md (summary, game-rule changes marked opt-in or on by default, data migrations, risky items, upgrade notes for board copies), bumps package.json, runs pnpm verify, lands it through a PR, then, once the maintainer says yes, tags v<version> and pushes the tag. Refuses in a board copy. Use when the maintainer says "cut a release", "release lifeboard" or "tag a version".
---

# Cut a release

Upstream only; board copies take releases with `lifeboard-update`. When to release and the version rules: `RELEASING.md`. Notes sections and what each holds: `docs/releases/README.md`.

## 0. Preconditions (stop on any)

- **Upstream, not a copy**: `pnpm -s check:public-board` prints `public template`, and `git remote get-url upstream` fails (no `upstream` remote). Otherwise stop: "release runs only in the public lifeboard repo; a board copy updates with lifeboard-update."
- Clean tree, on `main`, current: `git fetch --tags origin main`, then `git status --porcelain` is empty and `HEAD` equals `origin/main`.
- `gh auth status` works.

## 1. What's new

- Last tag: `git tag --list 'v*' --sort=-v:refname | head -1` (none: the first release; everything counts).
- PRs since it: `gh pr list --state merged --base main --limit 200 --search "merged:>$(git log -1 --format=%cI <tag>)" --json number,title,body,mergedAt` (first release: no `--search`). Leave out the previous release's own `chore(release):` PR, which can land in the window. Nothing left: stop, "nothing to release".
- Read each PR's title and body, and `git diff --stat <tag>..origin/main`. Look for: SPEC.md or `src/packages/game/lib/rules.ts` (game rules; read SPEC.md for each rule's default, never guess), `src/packages/db/` (schema), `package.json` / `pnpm-lock.yaml`, `setup.sh`, `tools/hooks/`, `.agents/skills/*/schedule.md` (scheduled-task templates), and new hosts: `git diff -U0 -G'https?://' <tag>..origin/main -- src index.html tools`.

## 2. Version

Pick it by the table in `RELEASING.md` (from `0.0.0` before the first release) and say which PR decided it. It must be higher than the last tag's.

## 3. Notes and bump

- Branch `chore/release-<version>` from `origin/main`.
- Write `docs/releases/<version>.md` from the template in `docs/releases/README.md`, every section filled as that file says. Link PRs as `[PR lifeboard#N: title](url)`.
- Set `version` in `package.json`.
- Iterate with `pnpm -s check:release-notes`. Show the maintainer the version, why, and the notes; change them as asked.
- `pnpm verify` once, then commit `chore(release): <version>` (body: the summary line), push, and open the PR as AGENTS.md "Git and PRs" says. The maintainer merges it (squash); never merge it yourself.

## 4. Tag (ask first)

After the release PR is merged:

- `git fetch --tags origin main`, then `node tools/check-release-notes.ts --ref origin/main` must pass and print `<version>`: the commit to tag holds the version and complete notes. Otherwise stop; never tag.
- `v<version>` must not exist (`git rev-parse -q --verify refs/tags/v<version>` fails); if it does, stop.
- **Ask the maintainer**: "Tag origin/main (<short sha>) as v<version> and push it? Board copies will start updating to it." Wait for a yes in chat. An unattended run never tags: it stops here and reports.
- `git tag -a v<version> origin/main -m "lifeboard <version>: <summary line>"`, then `git push origin refs/tags/v<version>`.
- Optional, on the maintainer's word: `gh release create v<version> --notes-file docs/releases/<version>.md --title "lifeboard <version>"`.

Never move, delete or re-push a tag. A bad release gets a new patch release.

## 5. Report

The version and why, the release PR link, the tag (or "not tagged: waiting for the maintainer"), and the summary line.
