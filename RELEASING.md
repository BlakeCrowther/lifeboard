# Releasing

How the maintainer cuts a lifeboard release. Contributors and board copies never release; a copy only takes releases (`lifeboard-update`). Terms: [GLOSSARY.md](GLOSSARY.md).

A **release** is a version marked finished: a semantic version in `package.json`, notes in `docs/releases/<version>.md`, and a git tag `v<version>` on upstream `main`. Board copies update to the newest tag, never to upstream `main`, which can hold unfinished work. Design: [docs/design/plugin-and-git-tiers.md](docs/design/plugin-and-git-tiers.md), "Releases".

## When to cut one

- When `main` holds something a board copy should have, and it is finished: no half-built feature behind it, `pnpm verify` passes, and the maintainer's own board has run it for at least a day where it touches the game or the daily routine.
- A fix for something broken on boards: release it on its own, soon.
- Not after every PR. Group work that belongs together, so each copy's update is worth its merge.

## Picking the version

`MAJOR.MINOR.PATCH`, from the last tag:

| Bump      | When the release has                                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Major** | Anything that breaks a copy or needs a data migration: a db collection or field renamed or reshaped, a published path moved, a skill or command a copy's scheduled task calls removed |
| **Minor** | A new feature or a game-rule change (anything SPEC.md counts as a mechanic), with no migration                                                                                        |
| **Patch** | Fixes only: nothing new, no rule changed                                                                                                                                              |

The biggest item decides. Before 1.0, the same rules apply.

## Writing the notes

`docs/releases/<version>.md`, in the format in [docs/releases/README.md](docs/releases/README.md) (its sections, and what `pnpm verify` checks).

Write the upgrade notes for an agent resolving a conflict in a copy whose owner changed the same file: what upstream changed and why, what is generated (and the command that regenerates it), and which side wins.

## The `release` skill

Say _"run release"_ in a clean checkout of upstream. It lists the PRs since the last tag, proposes the version, drafts the notes, lands them through a PR, and tags `v<version>` only after you say yes. Steps: [.agents/skills/release/SKILL.md](.agents/skills/release/SKILL.md). It refuses in a board copy.

A tag is public the moment it is pushed and copies start updating to it. A bad release is fixed by a new patch release, never by moving or deleting a tag.
