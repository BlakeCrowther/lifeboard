# Release notes

One file per release, `docs/releases/<version>.md`, matching `version` in `package.json`. A board copy's `lifeboard-update` reads the notes from the release tag it merges (`git show v<version>:docs/releases/<version>.md`): the summary goes in its report, and the upgrade notes guide how it resolves conflicts. How to cut a release: [RELEASING.md](../../RELEASING.md).

`pnpm verify` fails when `package.json`'s version has no notes file, the file lacks one of the five sections below or leaves it empty, the summary runs over one line, or a game-rule bullet says neither on by default nor opt-in (`tools/check-release-notes.ts`). Write `None.` in a section with nothing to say.

| Section               | For                                       | Holds                                                                                                                                                                                                                                                                                                                   |
| --------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Summary**           | Run reports ("0.2.0 is out: …")           | One line, plain words, what the release brings                                                                                                                                                                                                                                                                          |
| **Game-rule changes** | The owner deciding whether to update      | One bullet per change to what earns or loses what (SPEC.md), each saying **on by default** or **opt-in** (a switch, and where it is); the check fails a bullet that says neither                                                                                                                                        |
| **Data migrations**   | `lifeboard-update` and the owner          | First line exactly `None.` when nothing has to run (context may follow); an unattended update stops on anything else. Otherwise anything a board's db or files need changed to keep working, who does it (the page on load, a command) and whether it can be undone (a migration makes the release major: RELEASING.md) |
| **Risky items**       | `lifeboard-update`'s approval step        | New network hosts the page or tools reach, new or changed scripts and git hooks, dependency changes (`package.json`, `pnpm-lock.yaml`), `setup.sh` changes, scheduled-task templates added, renamed or removed                                                                                                          |
| **Upgrade notes**     | The agent merging the release into a copy | File by file (or folder by folder): what changed and why, and how to merge it with an owner's own edits to that file. Generated files say which command regenerates them                                                                                                                                                |

## Template

```markdown
# lifeboard <version>

## Summary

<One line: what this release brings.>

## Game-rule changes

- <Rule, as SPEC.md names it>: <what changed>. <On by default | Opt-in: the switch and where it is>.

## Data migrations

<None. | What changes, who runs it, whether it can be undone.>

## Risky items

- <Network hosts, scripts or hooks, dependencies, setup.sh, scheduled-task templates. None.>

## Upgrade notes

- `<path>`: <what changed and why>. <How to merge it with an owner's edits.>
```
