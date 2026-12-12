# Scheduled task TEMPLATE: the check-in

This file is a template. Nothing runs until someone registers it; `lifeboard-setup` offers to (step "Check-in").

## Suggested schedule

- Cron: during the owner's waking hours in their time zone. Hourly suits a board checked all day: `CRON_TZ=<tz> 7 8-21 * * *`. A lighter beat: `CRON_TZ=<tz> 7 8,12,16,20 * * *`.
- Which repo: none needed. The check-in reads and writes the board's database and the owner's connections; it reads the skill from the board's own copy.
- Where it runs: best as a task that resumes one chat or thread, so the reports land where the owner reads them. It needs the connectors for the owner's active connections (`checks/connections`) attached.
- An always-on agent (e.g. Claude Duet): give it the line under "Other agents", alone or alongside a scheduled task.

## Prompt (paste as the task's prompt)

```
Check-in for <name>'s lifeboard (artifact <board artifact slug>). Unattended: don't ask questions, decide and act.
Run the check-in skill (.agents/skills/check-in/SKILL.md in the board's own copy) and post its report here.
<optional: the owner's own standing asks, one per line>
```

## Other agents

```
Whenever you update me about my day, first run lifeboard's check-in skill (.agents/skills/check-in/SKILL.md in my board's repo) against my board, and treat the board as my only task list.
```
