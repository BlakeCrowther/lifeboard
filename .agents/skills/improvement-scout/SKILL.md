---
name: improvement-scout
description: Weekly self-improvement loop for lifeboard. Scouts the repo for improvement ideas (task prioritization, game mechanics, agent integration, any-provider support, upkeep), scores and filters them with rubric.md, drops duplicates of anything proposed, rejected or in flight, and brings at most three to the owner for yes, no or change. On a yes it files a GitHub issue sized task, feature or epic, labeled ready-for-agent or needs-refinement. Use when the weekly scheduled task fires, when the owner says "scout for improvements" or "what should lifeboard do next", or when the owner answers a scout review.
---

# Improvement scout

The board gets better a little at a time, and only with the owner's say. This skill finds a few strong ideas a week, never floods the owner, and remembers every answer so the same idea never comes back unasked.

Two parts: **scout** (the weekly run: find, score, present) and **file** (the owner answered: log it, open issues). Scoring, sizes, priority and readiness: [rubric.md](rubric.md).

## Where things live

Optional: a board runs it only when its owner asked for it (`lifeboard-setup` offers it; or register `schedule.md` by hand). It needs no GitHub: each target uses **issues** when it is a GitHub repo `gh` can reach, else **board** mode.

| What                 | Issues mode (a GitHub target)                                                                                                | Board mode (a copy on this computer only, or no `gh`)                                                                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Targets              | The repos named in the prompt; default: this repo's `origin`. Each idea names one target.                                    | This board's copy.                                                                                                                                                                                                                                                      |
| Idea log             | One open issue per target, labeled `idea-log`, titled "Improvement idea log". Body: the template at the end of this file.    | `ideas/log.md` in the copy, same template, committed on `main` by the run (a local-only copy has no PR flow).                                                                                                                                                           |
| An approved idea     | An issue labeled `scout` + size + readiness + priority (labels from `tools/scout-labels.sh <owner>/<repo>`, safe to re-run). | A `list_items` row on the board (`list_key: "lifeboard_ideas"`, so the Lists tab shows a "Lifeboard ideas" list): `title` the idea, `notes` the What / Done when / size / readiness / priority, `status: "want"`. The owner asks Claude to build one when they want it. |
| Backlog brake counts | Open `scout` issues.                                                                                                         | `lifeboard_ideas` items not `done`.                                                                                                                                                                                                                                     |
| Schedule             | [schedule.md](schedule.md) (weekly).                                                                                         | same                                                                                                                                                                                                                                                                    |

In issues mode the log lives in an issue, not a file, so a weekly run and a reply never need a PR. All GitHub calls go through `gh api` (REST), which works from any agent that has `gh`. Board mode writes the board with the artifact data tools (`ArtifactData` on the board's lifeboard artifact), never by editing the page.

**Public or private target.** The public template (`BlakeCrowther/lifeboard` and its forks) gets only ideas that help every board. Ideas about one board (its models, its routine's results, its settings) go to that board's own private copy, and nothing about that board is written in the public repo's log or issues. When unsure, it goes to the private copy.

## Scout (weekly)

### 1. Read the state (per target)

- The idea log (board mode: `ideas/log.md`; none yet: create it from the template). Issues mode: `gh api "repos/<t>/issues?labels=idea-log&state=open"`. None yet: run `tools/scout-labels.sh <t>`, then create it (title "Improvement idea log", label `idea-log`, body from the template at the end of this file).
- Open issues and PRs, titles and labels: `gh api "repos/<t>/issues?state=open&per_page=100"` (this lists PRs too).
- PRs merged in the last 14 days, title and body: `gh api "repos/<t>/pulls?state=closed&sort=updated&direction=desc&per_page=50"`, keep the ones with `merged_at` in the window.
- The backlog: open `scout` issues (`gh api "repos/<t>/issues?labels=scout&state=open&per_page=100"`), or in board mode the `lifeboard_ideas` list items not `done`. Count them.
- In the checkout: `LESSONS.md` (last 30 lines), `SPEC.md` sections whose **Status** is not built, `GLOSSARY.md` for the words, and the README's promises. Skim; don't recite.
- A board copy also: its last daily-routine notes (recent `routine/*` PRs), `LESSONS.md` lines from its own runs.

### 2. Generate and score

Think across every area in rubric.md "Where to look". Write down 8 to 12 raw ideas, each tied to evidence you just read (a lesson line, a PR, an issue, a SPEC status). Then for each:

1. Drop it if rubric.md "What never becomes an idea" applies. Compare outcomes, not words, against every open issue, open PR and log row.
2. Score it (rubric.md). Drop anything under 11.
3. Size, priority and readiness from the rubric, and a target repo.

### 3. Pick (the filter)

How many reach the owner this week:

- Start from **3**.
- Last review's ideas with no answer yet come first and use up slots. An idea shown twice with no answer becomes **lapsed** in the log and is not shown again (it may return after 12 weeks like a "not now").
- Backlog brake: with 6 or more approved ideas still open across targets, at most **1** new idea; with 9 or more, **none**, and the review says how many approved ideas are still open.
- Fill the remaining slots with the highest scores. Ties: the one with more evidence. At most two ideas from one area.

Nothing left (no carry-over, nothing scoring 11+, or the brake is on): write no review. Record the run as one line in the log's **Runs** list ("<date>: nothing new, N scout issues open") and stop.

### 4. Log, then present

Add each new idea as a row in its target's log (status `proposed`, this week's date) before presenting, so a run that dies after presenting still dedupes next week.

Present the review where the owner will read it: the chat or thread that ran you. With no chat (a plain scheduled session with nobody watching), post it as a comment on the log issue of the first target (board mode: the session's final message is the review), and the owner answers there.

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

For an epic, list its parts (each a feature or task, one line each) under **What**. End the review with the backlog line when it applies: "6 approved ideas are still open, so I'm keeping this week to one."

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
4. Epic: create the epic, then one issue per part (its own size, readiness and priority; the same labels), each linked as a sub-issue: `gh api -X POST repos/<t>/issues/<epic>/sub_issues -F sub_issue_id=<child database id>` (`gh api repos/<t>/issues/<n> --jq .id`). The epic stays `needs-refinement`.
5. Add each new issue to the Dev Board if the repo's workflow didn't (AGENTS.md "Git and PRs"); skip quietly when the token lacks the project scope.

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
