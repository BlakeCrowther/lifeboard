---
name: improvement-scout
description: Weekly self-improvement loop for lifeboard. Scouts the repo for improvement ideas (task prioritization, game mechanics, agent integration, any-provider support, upkeep), scores and filters them with rubric.md, drops duplicates of anything proposed, rejected or in flight, and brings at most three to the owner for yes, no or change. On a yes it files a GitHub issue sized task, feature or epic, labeled ready-for-agent or needs-refinement. Use when the weekly scheduled task fires, when the owner says "scout for improvements" or "what should lifeboard do next", or when the owner answers a scout review.
---

# Improvement scout

The board gets better a little at a time, and only with the owner's say. This skill finds a few strong ideas a week, never floods the owner, and remembers every answer so the same idea never comes back unasked.

Two parts: **scout** (the weekly run: find, score, present) and **file** (the owner answered: log it, open issues). Scoring, sizes, priority and readiness: [rubric.md](rubric.md).

## Where things live

Optional: a board runs it only when its owner asked for it (`lifeboard-setup` offers it; or register `schedule.md` by hand). It needs no GitHub: each target uses **issues** when it is a GitHub repo `gh` can reach, else **board** mode. Run it in a checkout of the board's own copy (its working directory; a cloud session's clone of it), which is where its `LESSONS.md` and routine notes live.

| What                 | Issues mode (a GitHub target)                                                                                                | Board mode (a copy on this computer only: no remote)                                                                                                                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Targets              | The repos named in the prompt; default: this repo's `origin`. Each idea names one target.                                    | This board's copy.                                                                                                                                                                                                                                                      |
| Idea log             | One open issue per target, labeled `idea-log`, titled "Improvement idea log". Body: the template at the end of this file.    | `ideas/log.md` in the copy, same template, committed on its local `main` (a copy with no remote has no PR flow).                                                                                                                                                        |
| An approved idea     | An issue labeled `scout` + size + readiness + priority (labels from `tools/scout-labels.sh <owner>/<repo>`, safe to re-run). | A `list_items` row on the board (`list_key: "lifeboard_ideas"`, so the Lists tab shows a "Lifeboard ideas" list): `title` the idea, `notes` the What / Done when / size / readiness / priority, `status: "want"`. The owner asks Claude to build one when they want it. |
| Backlog brake counts | Open `scout` issues.                                                                                                         | `lifeboard_ideas` items not `done`.                                                                                                                                                                                                                                     |

In issues mode the log lives in an issue, not a file, so a weekly run and a reply never need a PR. All GitHub calls go through `gh api` (REST), which works from any agent that has `gh`; a GitHub target where `gh` can't reach it stops the run with "sign in to gh", it never falls back to committing on `main`. Board mode writes the board with the artifact data tools (`ArtifactData` on the board's lifeboard artifact), never by editing the page.

**Public or private target.** The public template (upstream `BlakeCrowther/lifeboard` only; any repo that runs a board, a fork included, is that board's copy) gets only ideas that help every board. Ideas about one board (its models, its routine's results, its settings) go to that board's own private copy, and nothing about that board is written in the public repo's log or issues. When unsure, it goes to the private copy.

## Scout (weekly)

### 1. Read the state (per target)

- Issue commands follow `docs/agents/issue-tracker.md` (its fork guard included); this skill adds only its labels and the log. One open-items call per target gives the log, the backlog and the dedupe list: `gh api --paginate "repos/<t>/issues?state=open&per_page=100" --jq '.[] | {number, title, pr: has("pull_request"), labels: [.labels[].name]}'` (PRs included). The `idea-log` item is the log (read its body); none yet: run `tools/scout-labels.sh <t>`, then create it (title "Improvement idea log", label `idea-log`, body from the template at the end of this file). Open `scout` items are the backlog. Board mode: the log is `ideas/log.md` (create it from the template), the backlog is the `lifeboard_ideas` list items not `done`.
- PRs merged in the last 14 days: `gh api -X GET search/issues -f q="repo:<t> is:pr is:merged merged:>=<date>" --jq '.items[] | {number, title, body: (.body // "")[:300]}'`.
- In the checkout: `LESSONS.md` (last 30 lines) and the `SPEC.md` sections whose `**Status:**` line is not built (`grep -n '^\*\*Status:\*\*' SPEC.md`, then read only those). Open `GLOSSARY.md` or the README only to check a term or a promise an idea leans on.
- A board copy also: its last daily-routine notes (recent `routine/*` PRs), `LESSONS.md` lines from its own runs.

### 2. Generate and score

Think across every area in rubric.md "Where to look". Write down 8 to 12 raw ideas, each tied to evidence you just read (a lesson line, a PR, an issue, a SPEC status). Then for each:

1. Drop it if rubric.md "What never becomes an idea" applies. Compare outcomes, not words, against every open issue, open PR and log row.
2. Score it (rubric.md). Drop anything under 11.
3. Size, priority and readiness from the rubric, and a target repo.

### 3. Pick (the filter)

How many reach the owner this week:

- **The week's limit**: 3; 1 when 6 to 8 approved ideas are still open across targets; 0 when 9 or more are (the **brake**).
- Last review's ideas with no answer come back first and count toward the limit, but are shown even past it. An idea shown twice with no answer becomes **lapsed** in the log and is not shown again (it may return after 12 weeks like a "not now").
- Fill what is left of the limit with the highest new scores. Ties: the one with more evidence. At most two ideas from one area.

Nothing to show and the brake is off: no review; add one line to the log's **Runs** list ("<date>: nothing new, N approved ideas open") and stop. Brake on: the review is the carry-overs (if any) plus one line, "N approved ideas are still open, so no new ones this week", and the same **Runs** line.

### 4. Log, then present

Add each new idea as a row in its target's log (status `proposed`, this week's date) before presenting, so a run that dies after presenting still dedupes next week.

Present the review where the owner will read it: the chat or thread that ran you. With no chat (a plain scheduled session with nobody watching), post each idea as a comment on its own target's log issue, so an idea about a board never lands in the public repo (board mode: the session's final message is the review), and the owner answers there.

Review format, plain words, no jargon:

```
Three ideas this week. Reply with a number and yes, no (with why), or change.

1. <Title: plain prose naming the outcome>
   <target repo> · <size> · <P1|P2|P3> · <ready for an agent | needs refinement: what's open>
   Why now: <one line of evidence>
   What: <two or three lines>
   Done when: <one checkable line>

2. ...
```

For an epic, list its parts (each a feature or task, one line each) under **What**. End the review with the backlog line when the limit is below 3: "6 approved ideas are still open, so I'm keeping this week to one."

## File (the owner answered)

Answers arrive as words: "1 yes", "2 no, too much for now", "3 make it a task and skip the animation". Read each one; ask only if an answer can't be matched to an idea.

| Answer                            | Do                                                                                                                                                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **yes**                           | File it (below). Log row: `approved → <issue link>`.                                                                                                                                                                                                                                                         |
| **change: …**                     | Apply the change to the idea (size, scope, target, wording), re-check size and readiness, file it. Log: `changed → <link>: <the change, short>`. A change that is a question ("could it also…?") gets an answer first and waits.                                                                             |
| **no** (with or without a reason) | Log: `rejected: <reason in the owner's words, or "no reason">`. If the reason says something general about what the owner wants ("no new game currencies", "nothing that needs my phone"), add it as a line to **Taste**. "Not now" / "later": log `rejected: not now`, which lets it return after 12 weeks. |

Filing in board mode: add the list item (table above), log `approved → board list`, done. Filing in issues mode, in the idea's target repo:

1. Title: plain prose naming the outcome; never a type prefix.
2. Body: **Why** (the evidence line and the priority's why), **What**, **Done when**, **Where** (files, packages, skills), and for `needs-refinement` a **To settle** list. Last line: `From the improvement scout, <date>.`
3. Labels: `scout`, the size (`task`/`feature`/`epic`), the readiness (`ready-for-agent`/`needs-refinement`), the priority (`P1`/`P2`/`P3`).
4. Epic: create the epic, then one issue per part (its own size, readiness and priority; the same labels), each linked as a sub-issue (issue-tracker.md; the child's database id is the `.id` of its create response). The epic stays `needs-refinement`.
5. Dev Board: AGENTS.md "Git and PRs".

Reply with one line per idea: what happened and the issue link.

## Never

- More than 3 ideas in a week, or a review when nothing clears the bar.
- An issue the owner didn't say yes or change to.
- A game rule or number change marked `ready-for-agent`.
- A board's personal data in the public repo.
- Editing log rows other than the ones this run or this answer touches. Taste lines are only added from the owner's own reasons.

## Idea log template

```
Every improvement idea the scout has shown, and the owner's answer. The scout reads this before proposing, so nothing comes back twice. Edit freely: add taste lines, change a status.

## Taste
<!-- one line per general preference the owner has stated in a rejection -->

## Ideas
| Week | Title | Size | Priority | Score | Status |
| ---- | ----- | ---- | -------- | ----- | ------ |

## Runs
<!-- one line per run that proposed nothing -->
```
