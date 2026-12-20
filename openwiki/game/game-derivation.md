---
type: Architecture
title: Game derivation and rules
description: How game state is derived from db history on every load, where the tunable RULES live, how spec-check ties them to SPEC.md, and how the balance sim runs the same package.
tags: [game, derivation, rules, spec-check, simulation]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-20T17:06:25.583Z
sources:
  - id: openwiki-source-cf775ba1ea4f36bad51d3653
    resource: repo://src/packages/game/derive.ts
  - id: openwiki-source-426d399603a7e1e82c633e50
    resource: repo://src/packages/game/lib/day-history.ts
  - id: openwiki-source-f8a393a4f569cbfcdfc03d28
    resource: repo://src/packages/game/lib/derive-game.ts
  - id: openwiki-source-ff7a1e630c6e046b66be34e1
    resource: repo://src/packages/game/lib/reef.ts
  - id: openwiki-source-b2e26382d5158fef0dbab8cc
    resource: repo://src/packages/game/lib/rules.ts
  - id: openwiki-source-5b11211374c104d4cada8ada
    resource: repo://tools/sim.ts
  - id: openwiki-source-7fd1f9390baadbd987c79277
    resource: repo://tools/spec-check.ts
generated: { by: "claude-code", at: "2026-12-13T21:23:12.556Z" }
---

# Game derivation and rules

The game (garden, Ecosystem, residents, lessons) stores little state of its own. `src/packages/game` is a pure, DOM-free package that **derives** the game from db history (tasks, habits, habit sessions, frozen days, break skips, lesson dates, the plant pool) each time the board loads. The mechanics themselves (numbers, rewards, status of each section) are written in [SPEC.md](../../SPEC.md), the source of truth; this page covers how code and spec are tied together. Terms are in [GLOSSARY.md](../../GLOSSARY.md).

## Entry points

| Entry | Exports |
|---|---|
| `index.ts` | `RULES`, plot rules (`newPlot`, `plotWeek`, `weekResult`, `rarityOf`, …), Ecosystem rules (`dayTide`, `reefDay`, `blight`, `cloudiness`, …), eggs and residents, lesson rules, the board log, pace (`pacedRings`, `paceOf`), dusk warning, nudge and queue |
| `derive.ts` | `deriveGame`, `calendarSeason`, `PLANT_SPECIES`, the input and state types, and the closed days to freeze |

The package imports `dates`, `recurrence`, `tasks` and `habits` only ([Package layering and boundaries](../architecture/package-boundaries.md)); `tasks/ringTally` supplies each day's counts, which `lib/pace.ts` turns into paced rings ([Domain logic](../architecture/domain-logic.md)).

## Derivation

`deriveGame(input)` returns the whole state: garden plots and plants, the Ecosystem with its phase, biome and dioramas, eggs and residents, the board log and lesson hiding. History before the game start day (`game_state/game`) is ignored. The choices the rules left open are documented at the top of `lib/derive-game.ts`:

- **Tide.** A day's tide is the Today ring, from the paced ring, or from the day's frozen result for a past day. A day with nothing committed is neutral (`null`). Tasks finished past a full ring add overflow Growth.
- **Frozen days.** Every day before today is scored from its `day_results` record once one exists, so editing, deleting or late-ticking tasks cannot change a past day. Today is never frozen (`lib/day-history.ts`; rules in SPEC.md's "Days and the board log").
- **Murk and blight.** Open tasks add murk by being overdue or pushed; blight counts tasks by age since first commitment. Rescheduling never resets age. Growth is lost only when a day closes.
- **Arrivals.** The week's new species is as rare as the week's best egg, else common, and none while bleached.
- **Garden.** Weeks run from the garden start. Each habit's plot runs `plotWeek` on finished weeks only. Random rolls are seeded from the habit key, so every reload and device agrees.
- **Plant pool.** Which species a plot gets comes from the pool of roster plants ([Ecosystem and Garden rendering](./ecosystem-and-garden.md)); `PlantPool` is passed in, so derivation stays pure.

Days are frozen but closed weeks are not, so a changed habit floor or target still re-scores past weeks (SPEC.md lists freezing weeks as planned). The board caches the derived state by model revision and plant-pool version ([Board UI](../architecture/board-ui.md)).

## Signals for the rest of the day

`lib/dusk.ts` computes the late-day warning (today's ring not yet full) and `lib/nudge.ts` the nudge block, which the board writes to `checks/game_status.nudge` for the `board-nudge` skill to read ([Publishing and the daily routine](../operations/publish-and-weekly-run.md)).

## RULES and the spec

Every tunable number lives in one object, `RULES`, in `lib/rules.ts` (garden, the daily ring, Break into steps, tide, residents, bleach, lessons, breaks and more). `RULES` is deliberately mutable so the balance sim can override entries.

`tools/spec-check.ts` (`pnpm spec-check`, part of `pnpm verify`; see [Verification and CI](../operations/verification-and-ci.md)) enforces the pairing in both directions. It flattens `RULES` into `section.key` leaves and scans SPEC.md for backticked `` `section.key = value` `` statements. It fails when:

- a spec value differs from `RULES`,
- the spec names a key `RULES` does not have, or
- a `RULES` leaf is never mentioned in the spec.

So no number can exist only in code or only in the spec. The repo rule is that any mechanic change updates SPEC.md (rule text and the section's **Status**: Built, Partly built or Planned) in the same commit. UI look and wording may differ from the spec; mechanics may not.

## Balance simulation

`pnpm sim` runs `tools/sim.ts`: the game package against seeded made-up personas (steady, bursty, slump-and-recover, overachiever, light user) for 28 weeks over 200 seeds by default, with no Claude in the loop, so runs repeat and compare after a tweak. Arguments are `[seeds] [weeks]`, overrides such as `garden.bloomWeeks=1` or `lessons.intervals=[3,7,21]` (applied directly to `RULES`), and `--arrivals[=persona[:seed]]` to print one run's week-by-week arrivals (the `creature-make` skill's dry run picks from this list; see [3D model pipeline](../models/model-pipeline.md)). Findings and the decisions taken from them are recorded in SPEC.md's Simulation section. `pnpm verify` runs the sim as a smoke check; it never changes game numbers, and neither do unattended routine runs.

## Testing

`src/packages/game/tests/` (`game.test.ts`, `routine.test.ts`) exercises the package through its entry points. When changing a rule: edit `RULES`, update SPEC.md, run `pnpm spec-check` and `pnpm sim`, then `pnpm verify`.
