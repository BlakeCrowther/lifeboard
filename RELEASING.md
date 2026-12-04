# Releasing

How the maintainer cuts a lifeboard release. Contributors and board copies never release; a copy only takes releases (`lifeboard-update`). Terms: [GLOSSARY.md](GLOSSARY.md).

A **release** is a version marked finished: a semantic version in `package.json`, notes in `docs/releases/<version>.md`, and a git tag `v<version>` on upstream `main`. Board copies update to the newest tag, never to upstream `main`, which can hold unfinished work. Design: [docs/design/plugin-and-git-tiers.md](docs/design/plugin-and-git-tiers.md), "Releases".

## When to cut one

- When `main` holds something a board copy should have, and it is finished: no half-built feature behind it, `pnpm verify` passes, and the maintainer's own board has run it for at least a day where it touches the game or the daily routine.
- A fix for something broken on boards: release it on its own, soon.
- Not after every PR. Group work that belongs together, so each copy's update is worth its merge.

## Picking the version

`MAJOR.MINOR.PATCH`, from the last tag:

| Bump | When the release has |
|---|---|
| **Major** | Anything that breaks a copy or needs a data migration: a db collection or field renamed or reshaped, a published path moved, a skill or command a copy's scheduled task calls removed |
| **Minor** | A new feature or a game-rule change (anything SPEC.md counts as a mechanic), with no migration |
| **Patch** | Fixes only: nothing new, no rule changed |

The biggest item decides. Before 1.0, the same rules apply.

## Writing the notes

`docs/releases/<version>.md`, in the format in [docs/releases/README.md](docs/releases/README.md): Summary (one line), Game-rule changes (each marked on by default or opt-in), Data migrations, Risky items, Upgrade notes (for the agent that merges the release into a copy, file by file). `pnpm verify` fails when `package.json`'s version has no notes, or the notes miss a section.

Write the upgrade notes for an agent resolving a conflict in a copy whose owner changed the same file: what upstream changed and why, what is generated (and the command that regenerates it), and which side wins.

## The `release` skill

Say *"run release"* in a clean checkout of upstream (`.agents/skills/release/SKILL.md`). It:

1. refuses in a board copy (an `upstream` remote, or `origin` not `github.com/BlakeCrowther/lifeboard`) and off a current, clean `main`;
2. lists the PRs merged since the last `v*` tag and proposes the version from them;
3. drafts `docs/releases/<version>.md` and bumps `package.json`, on a branch `chore/release-<version>`;
4. runs `pnpm verify`, opens the release PR and waits for the maintainer to merge it;
5. asks the maintainer, then tags the merged commit `v<version>` and pushes the tag. It never tags without the notes file in the tagged commit.

A tag is public the moment it is pushed and copies start updating to it. A bad release is fixed by a new patch release, never by moving or deleting a tag.
