# Scheduled task TEMPLATE: the improvement scout (weekly)

This file is a template. Nothing runs until someone registers it.

## Suggested schedule

- Cron: once a week, on a weekend morning in the owner's time zone, e.g. `CRON_TZ=America/Los_Angeles 17 10 * * 0` (Sunday 10:17). Weekly on purpose: the scout brings at most three ideas, and a slower beat keeps approved work from piling up faster than it lands.
- Which repos: the maintainer scouts the public repo and their own board copy; anyone else scouts their own board copy only (ideas for upstream go through `lifeboard-contribute` or an issue on the public repo).
- Where it runs: best as a scheduled task that resumes one chat or thread, so the review arrives where the owner can answer it and the answers come back to the same place. A fresh session each week works too; the review then goes to the idea log issue as a comment.
- Needs: `gh` with access to every target repo (issues and labels). No Blender, no board data.

## Prompt (paste as the task's prompt; list your own target repos)

```
Weekly improvement scout. Run the improvement-scout skill (.agents/skills/improvement-scout/SKILL.md) from a fresh clone of the first target repo's main.
Targets: <owner>/lifeboard (ideas for every board), <owner>/<board-copy> (ideas for this board only).
Do the Scout part: read the state, score, pick at most 3 with the filter and backlog brake, log them as proposed, then present the review here. If nothing clears the bar, log the run and say so in one line.
Do not file any issue until the owner answers; their answers run the File part.
```
