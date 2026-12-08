# Improvement scout rubric

How the scout scores, sizes and triages an idea. The skill (`SKILL.md`) says when each part runs.

## Score (four scales, 1 to 5)

| Scale          | 1                                    | 3                                                      | 5                                                                        |
| -------------- | ------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| **Impact**     | A nicety few would notice            | Makes a weekly thing clearly better                    | Changes whether the owner keeps using the board, or removes a daily pain |
| **Effort**     | An hour of agent work, one file      | A few PRs, one package                                 | Weeks; new data, new game rules, or a new pipeline                       |
| **Confidence** | A hunch                              | Backed by one source (a lesson, a PR thread, an issue) | Backed by repeated evidence (the same failure or ask more than once)     |
| **Alignment**  | Off to the side of what lifeboard is | Fits a theme the repo already has                      | Moves an open epic or a stated goal forward                              |

**Score = 2 × Impact + Confidence + Alignment − Effort** (range −1 to 19).

- Below **11**: drop it. It never reaches the owner.
- **11 or more**: a candidate. The top three candidates reach the review (fewer when the backlog is full, see `SKILL.md` step 3).

## Priority

| Priority | Score    | Meaning                                    |
| -------- | -------- | ------------------------------------------ |
| `P1`     | 16 to 19 | Do next; worth interrupting other work for |
| `P2`     | 13 to 15 | Do soon; queue it behind what is open      |
| `P3`     | 11 to 12 | Worth doing when there is room             |

Each idea also carries a one-line why for its priority, in plain words ("the daily routine failed on this three times last week").

## Size

| Label     | When                                                                                  | What filing makes                                                                              |
| --------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `task`    | One PR. A clear change in one or two places.                                          | One issue.                                                                                     |
| `feature` | Two to five PRs, or a change with a design step. Still one outcome.                   | One issue with a task checklist; child issues only if the idea lists them.                     |
| `epic`    | Several outcomes, or needs a plan before anyone can start. Usually touches `SPEC.md`. | One epic issue plus a child issue (`feature` or `task`) per listed part, linked as sub-issues. |

When in doubt between two sizes, pick the larger: a smaller start is easy to carve out of a feature, but a task that turns out to be a feature stalls an agent.

## Readiness

`ready-for-agent` only when every line holds:

- The outcome and a **done when** line are concrete enough that someone can check it without asking.
- It names where the change lives (files, packages, skills).
- No open design question is left. If the idea has an "or", it is not ready.
- It changes no game number or rule (anything in `SPEC.md` or `src/packages/game/lib/rules.ts`). Game changes are the owner's call, so they are always `needs-refinement`.
- It needs nothing from the owner's machine, accounts or live board data.

Otherwise `needs-refinement`, with a line saying what has to be settled first. For an epic, readiness applies to each child; the epic itself is `needs-refinement` until its children are all filed.

## Where to look for ideas

Each run covers these areas, then picks the best across all of them, not one per area:

- **Task prioritization**: how the board orders, surfaces and nudges tasks (`src/packages/tasks`, `ui/today`, the day's ring).
- **Game mechanics**: Garden, Ecosystem, lessons, stakes and balance (`SPEC.md` sections whose **Status** is not built, `pnpm sim` output, open game issues).
- **Agent integration**: skills, the daily routine, nudges, setup (`.agents/skills/`, `LESSONS.md` failures that repeat).
- **Any agent, any provider**: what ties lifeboard to one agent or one model, and what would make it run on others (open issues on agent-agnostic lifeboard).
- **Reliability and upkeep**: gates that keep failing, slow checks, flaky tests, docs that drift.

## What never becomes an idea

- A duplicate of an open issue, an open PR, or a row already in the idea log (proposed, approved, rejected or lapsed). Same outcome counts as a duplicate even with different words.
- A rejected idea, unless its rejection said "not now" and 12 weeks have passed; it then comes back with a "why now" line.
- Something the owner's taste notes (the log's **Taste** section) rule out.
- Anything that would put a board's personal data (habit names, tasks, models) in the public repo.
