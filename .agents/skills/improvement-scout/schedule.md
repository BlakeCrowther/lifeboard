# Scheduled task TEMPLATE: the improvement scout (weekly)

This file is a template. Nothing runs until someone registers it.

## Suggested schedule

- Cron: once a week, on a weekend morning in the owner's time zone, e.g. `CRON_TZ=America/Los_Angeles 17 10 * * 0` (Sunday 10:17). Weekly on purpose: the scout brings at most three ideas, and a slower beat keeps approved work from piling up faster than it lands.
- Which repos and where the review goes: SKILL.md "Where things live".
- Where it runs: best as a scheduled task that resumes one chat or thread, so the review arrives where the owner can answer it and the answers come back to the same place. A fresh session each week works too; the review then goes to the idea log issue as a comment.
- Needs: `gh` with access to each GitHub target (issues and labels), or nothing extra in board mode. No Blender.

## Prompt (paste as the task's prompt; list your own target repos)

```
Weekly improvement scout. In this board's own copy (a cloud session: a shallow clone of it, --depth 1), run the Scout part of the improvement-scout skill (.agents/skills/improvement-scout/SKILL.md) and present the review here.
Targets: <owner>/<board-copy> (and, only for the public repo's maintainer, <owner>/lifeboard for ideas that help every board).
File nothing until the owner answers; their answers run the File part.
```
