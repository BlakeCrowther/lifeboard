---
type: Design Doc
title: Ecosystem stakes
description: Give the Ecosystem something to lose and something to look forward to each day, so open tasks pull you back instead of piling up.
status: draft
design_status: proposed
tags: [Ecosystem, game, tasks]
---

# Ecosystem stakes

**Goal:** the Ecosystem should make you want to clear tasks today, not "tomorrow". Today nothing in it can be lost, the visible rewards are days away, and pushing a task forward clears the murk for free.

**Where this stands:** planning. Nothing here is built or in `SPEC.md` yet. Decisions so far are in [Decisions](#decisions); open ones in [Open questions](#open-questions). Read on branch `claude/ecosystem-incentives-engagement-b8a4f5` (same game code as `main` at `aec832b`).

Terms (new ones go in `GLOSSARY.md` when built):

- **Resident**: a creature living in the Ecosystem. Today's "visitor" becomes one when it arrives (see [Rename](#rename-visitor-to-resident)).
- **Hunger**: how long a resident has gone without being fed by your rings.
- **Moved on**: a resident that left because it went hungry too long. Kept in the Collection, never deleted.
- **Growth loss**: Growth (life points) taken back by a bad day, which can move the Ecosystem back a phase.
- **Hard mode**: opt-in setting where a starving resident dies instead of moving on.
- **Dusk warning**: the end-of-day signal that today's ring isn't full yet.

## Gaps

All confirmed as real by the owner after a month of use.

| Gap                              | What happens today                                                                                                                                                    | Source                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Pushing clears murk              | Murk counts only overdue tasks. Moving one to tomorrow takes it out of the count, so the clouding lifts without doing anything.                                       | `cloudiness` in `src/packages/game/lib/reef.ts`; SPEC.md "Murk and blight" |
| Blight is slow and soft          | Blight does follow a task through pushes, but starts at 4 days old (`tide.blightAfter`) and needs 10 such tasks (`tide.blightAt`) to cover the scene. Easy to ignore. | SPEC.md "Murk and blight"                                                  |
| Nothing can be lost              | Growth only goes up. Bleaching just stops visitors and "never dies". No creature, phase or prop is ever at risk.                                                      | `reefDay` in `reef.ts`                                                     |
| Slacking makes it easier         | Phase thresholds come from your last 28 days' average. A slack month makes the next biome cheaper, so the game quietly forgives it.                                   | `phaseThresholds` in `reef.ts`                                             |
| Rewards are far off and abstract | A phase takes about 6 days at your pace; life points are a number. A full ring today changes nothing you can see today.                                               | SPEC.md "Phase pacing"                                                     |
| No end-of-day pressure           | Habits get amber and red at-risk rings; tasks get nothing at 9pm.                                                                                                     | `habitRisk` in `src/packages/ui/habit-risk.ts`                             |

## Decisions

| Idea (chat label)                              | Decision                                                            | Section                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------- |
| Pushed tasks count toward murk (N1)            | Accepted, as a gradient per push                                    | [Pushed tasks foul the water](#pushed-tasks-foul-the-water) |
| Residents with a hunger meter (N2)             | Accepted, with the visitor → resident rename in scope               | [Residents and hunger](#residents-and-hunger)               |
| Growth goes backward (N3)                      | Accepted, numbers as proposed                                       | [Growth loss](#growth-loss)                                 |
| Death (N4)                                     | Accepted as opt-in only                                             | [Hard mode](#hard-mode)                                     |
| Daily egg (N5)                                 | Accepted as the daily full-ring reward, merged with the random drop | [Daily egg](#daily-egg)                                     |
| Change on every finished task (P1)             | Accepted                                                            | [Every finished task shows](#every-finished-task-shows)     |
| Next-phase preview (P2)                        | Considering                                                         | [Considering](#considering)                                 |
| Rare-visitor pips (P3)                         | Accepted as week ring pips; full ring stays the bar for now         | [Week ring pips](#week-ring-pips)                           |
| Random drop on a full ring (P4)                | Merged into the daily egg                                           | [Daily egg](#daily-egg)                                     |
| Residents remember you (P5)                    | Liked; naming and resident cards accepted                           | [Resident card and names](#resident-card-and-names)         |
| End-of-day pressure                            | Accepted                                                            | [Dusk warning](#dusk-warning)                               |
| Notable changes Claude can read and talk about | Accepted idea; shape to decide                                      | [Board log](#board-log)                                     |

## Pushed tasks foul the water

**Decided: a gradient.** Each open task fouls the water by a weight between 0 and 1, and murk = the sum of weights ÷ `tide.cloudyAt`.

| Task                        | Weight                                                                                               |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| Overdue                     | 1                                                                                                    |
| Not overdue, pushed k times | min(1, k × `tide.murkPerPush`) (proposed 0.34: one push ≈ a third, three pushes = as bad as overdue) |
| Never pushed, not overdue   | 0                                                                                                    |

Pushing an overdue task to tomorrow drops its weight from 1 to 0.34, not to 0: one push is forgiven a little, a habit of pushing is not. Finishing or deleting the task clears its share.

- "Pushed" = a past day the task was committed to and not finished: `t.days.length - 1` in `src/packages/ui/shared/task-row.ts` (the "pushed N×" chip), from `tasks.committed_days`. Moving a task between two future days isn't a push (it commits nothing).
- Pure change to `cloudiness`'s input; no new data.
- Does not touch the ring, so "each input drives exactly one thing" holds.

## Residents and hunger

### What changes

Today a visitor arrives each week and roams the scene. With this change it becomes a **resident** that must be fed by your rings, or it leaves.

**Proposed rule (recommended):** hunger runs on the daily ring, shared by all residents.

| Day                                            | Effect on residents                                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Ring ≥ `resident.fedAt` (proposed 50%)         | Everyone is fed; hunger resets to 0                                                                                             |
| Committed day under `resident.fedAt`           | Everyone's hunger +1                                                                                                            |
| Nothing committed (neutral day)                | No change                                                                                                                       |
| Hunger reaches `resident.sulkAt` (proposed 2)  | Residents sulk (existing `sulk` clip, slower, hide in scenery)                                                                  |
| Hunger reaches `resident.leaveAt` (proposed 4) | One resident moves on per hungry day after that, newest arrival first, so the ones that have been with you longest stay longest |

Why shared, not one meal per resident per task: with eight residents, per-resident feeding would demand eight tasks a day and punish a big Ecosystem. A shared rule is derived from ring history alone, so `deriveGame` can recompute it on every load like everything else. The per-task feeling comes from [Every finished task shows](#every-finished-task-shows), which drops food each time.

### Moving on

- **Animation:** the resident swims, walks or flies off-screen, then a small "moved on" card. It replays every time you open the board **until the next weekly run**, so a departure you weren't there for isn't missed. Seen-state is per board (stored, like `visitors_met`).
- **Record:** the departure is derived (day and reason come from ring history). Nothing is deleted; the resident stays in the Collection marked "moved on" with the day it left.
- **When a biome ends**, current residents stay with that biome's diorama as "lived here", and the new biome starts with new arrivals.
- **No coming back** (decided for now): a resident that moved on is gone for good. Revisit later.

### Resident cap

Decided: a cap per biome, `resident.cap` (proposed 8, counting juveniles). With the daily egg up to 7 hatches a week plus the weekly arrival, the scene would otherwise fill in two weeks. When the scene is full:

- the weekly arrival still comes but only stays if someone moved on (otherwise it shows a "passing through" swim and is logged as met, like today's visitors);
- a full ring's egg still hatches, but into a **trinket** (a shell, a pearl, a flower; per biome) that decorates the scene instead of a new resident.

The cap also makes each resident matter more, which makes losing one sting.

### Collection shows who lived there

Each diorama (and the live biome) gets a list of what it held:

| Section   | Shows                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------ |
| Residents | Each creature's card: name, species, rarity, arrived, days with you, status (living / moved on / died) |
| Scenery   | The props and plants each phase added (grass, coral, rocks)                                            |
| Neglect   | How much murk and blight it went through (optional)                                                    |

Moved-on residents show greyed with "moved on Nov 28". Dead ones (hard mode) show the memorial icon.

## Resident card and names

- **Tap a resident** in the scene → card with name (editable), species, rarity, arrived, days with you, times it sulked, a note you can write.
- **Names:** proposed shown on tap, plus a small label while hovering or for a few seconds after you name it. An "always show names" toggle in the display menu is cheap if wanted (see [Open questions](#open-questions)).
- Names and notes are written by you, so they're stored (like `keepsakes`); everything else on the card is derived.
- Stats per resident can feed later ideas: a resident with you 30+ days grows larger, gets a title, shows up in Claude's weekly notes.

**Weekly notes** = the planned "Notes from Claude" in SPEC.md Surprises: the weekly run writes 1–2 lines tied to what happened ("Pip moved into the shell you found Tuesday"). Not built yet. Named residents give those notes something to talk about.

## Growth loss

Growth can be taken back, so a bad stretch costs you progress you can see.

**Rule (numbers accepted 2026-12-01):**

| Cause                                                           | Loss                                                                          |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| A committed day with ring under `tide.lossBelow` (proposed 25%) | `tide.lossPts` (proposed 5, about half a normal day at the default pace of 9) |
| Each day blight is at or above 50%                              | blight × `tide.blightDrain` (proposed 5)                                      |
| Cap                                                             | at most `tide.lossCap` (proposed 10) a day                                    |

Limits so it hurts but never wipes you out:

- Growth never drops below the start of the current biome (phase 0 at 0 points). A finished diorama is never lost.
- The phase can drop back. That phase's props shrink and fade out (the reverse of their grow-in), with a "phase lost" card.
- Neutral days lose nothing.
- **Fix the "slacking makes it easier" gap at the same time:** the trailing pace used for thresholds gets a floor (`tide.minDaily`, proposed the default 9, or your best 28-day average × 0.75, whichever is lower), so losses and slack don't make the next biome cheaper.

## Hard mode

Opt-in only (`checks/ui_prefs.hardMode`, off by default, in the display menu).

- With hard mode on, a resident that reaches `resident.leaveAt` **dies** instead of moving on. One per day, newest first, same as moving on.
- It leaves a memorial prop in the scene (bones, an empty shell, a fallen feather, per biome) that stays for the rest of the biome and goes into the diorama.
- Turning hard mode on or off never changes the past: only departures after the switch are deaths.

## Every finished task shows

Each finished task changes the scene right away:

1. **Food drops** into the scene and residents swim to eat it (the existing food-steering in `src/packages/ecosystem/lib/creatures.ts`).
2. **One piece grows in**: the next phase's props appear one by one as Growth fills the phase, instead of all at once when the phase ticks over. Progress inside a phase becomes visible.

Decoration only: no numbers change beyond what the ring already earns.

## Dusk warning

Reuses the habit at-risk pattern for today's ring.

| Time (local)                              | If today has committed tasks and the ring isn't full                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| From `tide.warnAt` (proposed 18:00)       | Amber: the scene's light goes to dusk; residents gather at the front, looking hungry; ring card chip "3 left today" |
| From `tide.lastChanceAt` (proposed 21:00) | Red: residents sulk; pulsing dot on the ring card; Break overlay shows the same scene and count                     |

Tied to hunger: the warning shows tomorrow's hunger if today ends as it stands ("finish 1 more to feed them").

## Daily egg

The daily reason to fill the ring.

- **Each morning** with tasks committed, an egg sits in the scene.
- **Full ring by end of day:** it hatches into a common juvenile of a species from the current biome's pool. Sometimes (`egg.rareChance`, proposed 0.1) a rare one. With the scene at the [cap](#resident-cap), it hatches a trinket instead.
- **Day ends without a full ring:** the egg is lost (eaten, washed away, blown off). A short animation, replayed until the next morning.
- **Streak:** each consecutive full-ring day raises the rare chance a little (`egg.streakBonus`, proposed +0.05 a day, up to 0.3). A reason to keep a run going, not just hit one day.
- **Juveniles** are the adult model scaled down (`egg.juvenileScale`, proposed 0.5). They grow to full size after `egg.growDays` (proposed 7) fed days. No new model work.
- Derived from ring history and a seed per day, so every reload agrees. The hatch is earned, not a Surprise, so "Surprises are decoration only" still holds.

**Look per biome**, one mechanic. Same rule everywhere; each biome's `biomes.json` gets a `nursery` entry (like `neglect`) for what the "egg" looks like there:

| Biome kind              | Egg looks like                       | Lost by              |
| ----------------------- | ------------------------------------ | -------------------- |
| Reef, kelp, tide pools  | a cluster of roe on a rock           | a fish nibbles it    |
| Mangrove, twilight deep | a mermaid's purse, a glowing egg sac | drifts into the dark |
| Meadow, jungle          | a chrysalis on a stem                | a bird takes it      |
| Cloud canopy            | a nest with one speckled egg         | the wind tips it out |

Other daily rewards considered, if the egg ever isn't enough: a **feeding frenzy** (a full ring makes every resident come to the front and feed at once, a short celebration), or a **tide line** (each full ring leaves one shell on the sand, so a week reads as a row of shells). Both are decoration on top of the egg, not instead of it.

## Week ring pips

Today a rare visitor comes for `visitor.fullDaysForRare` (6) full rings in a Mon–Sun week, but nothing shows the count. Add one pip per day of the week on the ring card, drawn like the habit water drops: fill = that day's ring %, full ring = solid with a glint, the 6th-full-ring mark shows the rare reward. Neutral days are dashed. Keep "full ring" as the bar for now; check after 4 weeks whether full rings are too hard (SPEC.md open question already tracks the 6-ring threshold).

## Board log

**Idea:** the board keeps a short log of notable changes as they happen, every day, not only in the weekly run. The board shows them, and any Claude session can read them, so Claude can encourage you or warn you in conversation ("Pip has gone 2 days hungry; one more full ring and the egg streak hits 5").

What goes in (each a short line with a day and a kind):

| Kind    | Examples                                                                              |
| ------- | ------------------------------------------------------------------------------------- |
| good    | full ring, egg hatched, phase gained, rare arrival, habit floor met, streak record    |
| warning | residents hungry or sulking, egg at risk tonight, blight rising, habit at last chance |
| loss    | egg lost, resident moved on, phase lost, plant died                                   |

How it could work:

1. **Derived, not stored:** `deriveGame` already produces events (`ReefEvent` in `reef.ts`). Extend it to list the notable ones for the last 14 days.
2. **Written for Claude:** the board already writes `checks/game_status` for the weekly run; add a `log` field with the recent lines. Any Claude session with the board's artifact can read it (ArtifactData), and the weekly run reads it for its notes.
3. **Shown on the board:** a small feed under the scene, and the dusk warning uses the same lines.
4. **Claude-written lines (later):** an artifact can ask Claude a question of its own, so the board could ask for one line of encouragement each morning from the log. Rule-based lines first; Claude's voice later.

### Full history vs recent window (proposed)

The full history already exists: the board's db keeps every task with its finish time and `committed_days`, every habit session, and `visitors_met`, and `deriveGame` rebuilds the game from it. So a complete log can be **derived for any range on demand** instead of stored.

| Layer                        | What                                                                                        | Where                                                                                                   | Kept                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Recent                       | last 14 days of log lines, in game words ("finished 4 tasks, fed 5 residents, egg hatched") | `checks/game_status.log`, rewritten by the board                                                        | rolling                                   |
| Full                         | every log line since game start                                                             | derived from the db on demand (a `pnpm board log --since` command, and a History view)                  | forever, never deleted, because the db is |
| Memory                       | one short summary per week (what happened, what Claude said)                                | db collection written by the weekly run (SPEC.md already plans "writes this week's report into the db") | forever                                   |
| Things that can't be derived | names, notes, seen-states                                                                   | db (`keepsakes`-like)                                                                                   | forever                                   |

**Resident identity:**

- Each resident gets a **ULID** when it first arrives, stored in a `residents` record with its species, how it came (`source`) and when.
- `source` is a key unique by construction: `egg:<day>` (one egg a day), `arrival:<week>` (one a week), `drop:<task id>`. The derived game matches its hatches and arrivals to stored records by `source`, so the ULID stays put across reloads and rule changes. Species + day alone isn't enough: an egg and the weekly arrival can be the same species on the same day.
- The ULID is the identity. Names aren't unique (two Jeffs are fine).

**Names in the log:** every line carries the resident's ULID and its name **as of that line's day**. Names are stored as a history (`names: [{name, at}]`), so renaming Jeff to Steve doesn't rewrite "Fed Jeff" from last week; the resident card shows "Steve (was Jeff)".

**Time and time zones:** each log line stores the instant (epoch ms, UTC) and the board day it counted for (`YYYY-MM-DD`). The board day comes from `checks/profile.tz` if set, else the browser's zone (`src/packages/dates/lib/board-clock.ts`). Risk: without `profile.tz`, travelling re-buckets past instants into different days (a task finished 11pm in LA lands on the next day in New York) and the derived rings and hunger shift. Proposed: setup stops asking; the board follows the device's zone and records it automatically as a zone history (`[{tz, from}]` in `checks/profile`). A new zone applies from that day on (decided: it switches automatically and shows "Board time is now New York. Switch back?", so one tap undoes a stale laptop zone), and past days keep the zone they were lived in. Travel days can be short or long (flying east loses hours, crossing the date line skips or repeats a date); the ring just scores the board day as it falls.

**Not committed anywhere:** no log layer goes in git, public repo or board copy. The db is the only store.

**Freshness:** `checks/game_status` is written by the page only while the board is open, and only when it changes. If the board isn't opened, it goes stale; anything reading it should check `updated_at`.

Agent rule: mention what matters, favour the last few days, open the weekly summaries or derive the full log when a question reaches further back.

**Why not commit the log to the board's private repo:** the data lives in the artifact db, not git. A committed copy is stale between weekly runs, adds personal data to git history for good, and becomes a second source of truth. The one real advantage of storing is a frozen record: if a rule changes, derived history re-scores and a stored line wouldn't. The weekly summaries give that frozen record without the duplication.

To confirm: Muse and "Claude Duet" are tools I don't know the details of. If you mean an always-on companion that pings you, the board can't push to a phone by itself; the Break overlay, a scheduled Claude task, or a notification from a Claude app could. That's a separate decision (see [Open questions](#open-questions)).

## Nudges off the board (decided)

The board talks to you when it's closed, through whatever agent you run, not a channel the board owns.

- **Board side:** `checks/game_status` carries a `nudge` block, rewritten as things change: tasks left today, egg rarity and whether it's at risk, residents' hunger, habits at last chance, plus the recent log.
- **Skill (`board-nudge`):** defines what a nudge is, nothing about schedule or counts. A nudge is about something you can still act on (dusk warning, last chance, a resident about to leave, a gold egg at risk), is one specific line in the board's words ("2 tasks left, your gold egg is at risk"), encourages rather than nags, and reads the `nudge` block for facts. An always-on agent (Claude Duet, Muse or similar) uses it alongside your other connectors.
- **How often and when** belongs to whatever runs it: the always-on agent's own judgment, or a scheduled routine's settings.
- The board itself can't send anything; it only says what's worth saying.

## Moods: why creatures mope (existing and new)

Creatures already mope, but not from the backlog:

| Cause                               | Today | Look                                                                       | Driven by     |
| ----------------------------------- | ----- | -------------------------------------------------------------------------- | ------------- |
| Skipped a break today               | built | slower, `sulk` clip (`breaks.sad`, `src/packages/ecosystem/lib/engine.ts`) | Break overlay |
| No lesson answered today            | built | hide by their shelter (`lessons.hide`, `creatures.ts`)                     | lessons       |
| Hungry (ring under 50% for 2+ days) | new   | `sulk` clip, gather at the front                                           | ring          |
| Heavy murk or blight                | new   | dull colour, near the floor; murk hides the back of the scene              | backlog       |

The new ones must read differently from the existing two, or you can't tell why your fish are sad. Proposed: the resident card names the current mood and its cause ("hungry: 2 days without a fed ring"), and the board log says it too. Decoration on existing numbers; no new rule for the backlog look.

## Considering

| Idea                   | What it is                                                           | Discussion                                                                                     |
| ---------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Next-phase preview** | Progress bar and silhouette: "Phase 3: turtles arrive, 14 pts left". | Overlaps "one piece grows in", which already shows progress. The preview adds _what's coming_. |

## Life points and phases: review

The model (ring % → life points → adaptive phases → biomes) holds up. Things that don't:

| Finding                                                                                     | Why it matters                                                                                                                         | Proposal                                                                                                                           |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Two names, one thing.** SPEC.md says "Growth", the UI and `GLOSSARY.md` say "life points" | Breaks one-name-per-concept; confusing once Growth loss exists                                                                         | Pick one everywhere (proposed **Growth**: "lose Growth" reads better than "lose life points")                                      |
| **Slack makes phases cheaper**                                                              | Already in [Gaps](#gaps)                                                                                                               | Minimum pace, in [Growth loss](#growth-loss)                                                                                       |
| **Neutral days count as 0 in the pace**                                                     | The trailing average in `reefDay` divides by all 28 days, nulls included, so weekends with nothing due make the next biome cheaper too | Average over committed days only                                                                                                   |
| **The ring rewards the ratio, not the amount**                                              | Committing one easy task and finishing it earns the same full ring as ten. With an egg on full rings, the easy move is to commit less  | Watch it first: murk and blight still catch the tasks you avoid dating. If it shows up, a small bonus for committed count (capped) |
| **Points are invisible**                                                                    | "Not enough to want the next phase"                                                                                                    | "Every finished task shows" and the week pips make progress visible without exposing numbers                                       |

## Rename: visitor to resident

In scope with [Residents and hunger](#residents-and-hunger), because "visitor" says it leaves and "resident" says it stays and can be lost.

| Where                                         | Change                                                                                                                                                                                                                                 |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI text, `GLOSSARY.md`, `SPEC.md`, code names | visitor → resident; the weekly event becomes an **arrival**                                                                                                                                                                            |
| Persisted data                                | `visitors_met` stays as-is (renames stop at persisted data unless the same change ships a migration)                                                                                                                                   |
| Skills                                        | Done: `weekly-visitor` split into `daily-routine` (the nightly orchestrator) and `creature-make` (one species); `weekly-visitor` stays as a retired stub so old scheduled tasks keep working until `lifeboard-setup` re-registers them |
| RULES                                         | `visitor.*` → `arrival.*` (they govern the weekly event); `resident.*` is reserved for the new resident rules (hunger). spec-check follows                                                                                             |

## SPEC.md conflicts to resolve

- Bleaching: "It never dies" → reword for hard mode.
- Core rules: "Surprises are decoration only" → a random hatch from the egg must be an earned reward, not a Surprise.
- Derived, not stored: names, notes, departure seen-state and hard-mode setting are stored; hunger, departures and Growth loss stay derived.
- Visitors table: becomes Arrivals; residents section added.

## Answered (2026-12-01)

- Hunger: shared by ring % (as proposed).
- Names: shown on tap, plus an "always show names" toggle in the display menu.
- Rename: full rename: UI, docs, code names, RULES keys, and the `weekly-visitor` skill (`visitors_met` stays unless a migration ships).
- Growth loss: both low-ring days and blight drain, with the proposed numbers.
- Murk: a gradient per push, up to the weight of an overdue task.
- Moved-on residents don't come back (for now).
- Residents are capped per biome.
- The daily egg is the full-ring reward; the random drop merges into it. One mechanic, its look differs per biome.
- Week ring pips: yes; full ring stays the bar for now.
- Board log: wanted, so Claude can encourage and warn day to day, not only weekly.
- Residents get a ULID; log lines carry ULID + name as of that day; renames don't rewrite history.
- No log layer is committed to git (public repo or board copy).
- Time zone: setup stops asking; the board follows the device zone, switches automatically with a "Switch back?" prompt, and keeps a zone history.
- Days freeze with **no grace**: every day before today is frozen (`day_results`) on page load. A task ticked the morning after counts as missed yesterday and done late today, so a perfect streak can't be patched afterwards.
- One daily routine replaces the weekly run.
- One name for the Ecosystem's points: **Growth** (UI "life points" renamed).
- Egg odds as proposed (10% rare, +5% per full-ring day in a row, up to 30%).
- Lands as an epic with ordered PRs.

## Eggs as the only source of residents (decided)

The owner proposes dropping the weekly arrival and aged-task drops: the daily egg becomes the one way residents arrive.

- **Rare odds:** 10% base, +5% for each full-ring day in a row, up to 30%. The streak resets on a day that isn't a full ring (not weekly). Neutral days pause it.
- **Old tasks still pay:** finishing a task first committed 7+ days ago adds to the next day's egg odds (rare +10%); 30+ days makes the next day's egg exotic (once per biome). Keeps the reason to clear the backlog without separate drops.
- **Models:** rarity changes generation: rare and exotic get a new archetype, a bigger triangle budget and a more dramatic design (`creature-brief`). Eggs hatch species already built, so the daily routine keeps each biome's **pool** stocked ahead: at least 2 common species and 1 rare species not yet hatched, plus the biome's exotic once one is earned. A hatch with an empty pool picks an existing species (a second of its kind).
- Cost: SPEC "Visitors" table and `visitor.*` rules are replaced by `egg.*`; `weekly-visitor` becomes the pool-stocking step of the daily routine.

### Egg lifecycle (decided)

| When                       | What happens                                                                                                                                                                                                                                             |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Close of day D−1           | Day D's egg rarity is set: 10% rare base, +5% per full-ring day in a row (up to 30%), +10% rare if a task 7+ days old was finished on D−1, exotic if one 30+ days old was (once per biome). Queued in `checks/game_status.needs` with `source: egg:<D>`. |
| Overnight                  | The daily routine builds the creature for that egg and writes its species into the resident record.                                                                                                                                                      |
| Morning of D               | The egg appears and **shows its rarity** (plain, speckled, glowing gold for exotic). The species stays hidden.                                                                                                                                           |
| Ring fills on D            | It hatches right away; the resident swims out.                                                                                                                                                                                                           |
| D ends without a full ring | The egg is lost, whatever its rarity. No extra day.                                                                                                                                                                                                      |
| Morning of D+1             | An empty shell shows where it hatched (or nothing, if lost); a new egg appears.                                                                                                                                                                          |

- Fallback: if the routine hasn't built the creature by the time the ring fills, the egg hatches a species already in the biome with that rarity, or the egg wobbles "hatching…" until the build lands (decide at build time).
- Slow weeks: no full ring, no new residents. Accepted as the incentive.

**Egg look:** every egg is themed to the creature inside, then finished by rarity. The routine already knows the creature the night before, so the spec gets an `egg` entry: a form that hints at the animal (a shark's spiral mermaid's purse, a turtle's leathery ball, an octopus's egg string, a butterfly's chrysalis, a bird's speckled shell) tinted from the creature's palette. Rarity is a finish on top: plain (matte), speckled (pattern + sheen), gold (glow, shimmer particles). A hint, never a spoiler.

**Lost egg:** it stays one day knocked over and cracked, dull, with the biome's loss cue (nibbled, drifting, tipped from the nest), then clears. The diorama counts eggs lost.

### What common, rare and exotic mean

|           | Common                                                                   | Rare                                                                                                                 | Exotic                                                                    |
| --------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Species   | Real; the biome's everyday animals                                       | Real but striking or odd (leafy sea dragon, mantis shrimp), or real with one heightened trait (glow, oversized fins) | May be non-realistic: the biome's legend (a lantern whale, a crystal ray) |
| Look      | Pushed past realistic: bold pattern, strong silhouette, saturated colour | Distinct body plan (new archetype), one signature feature                                                            | Most dramatic: size, glow, particles                                      |
| Motion    | Own idle with personality                                                | A trick (a flip, a colour flash)                                                                                     | An entrance and a showpiece idle                                          |
| Accessory | Sometimes, for a board event                                             | Always one, tied to what's going on                                                                                  | Always, themed to the biome's legend                                      |

Accessories are tied to the board, like rare garden seeds: the season, a holiday, a habit, something in the board log (a tiny graduation cap the week a course finished). `creature-brief` takes these as rules; the judge panel checks the tier reads at a glance.

## Phases expand the Ecosystem (decided)

Phases today add one or two scenery types each (Seagrass lagoon: sand dollars, then turtle grass, then eelgrass). Proposal:

- **On reaching a phase:** a moment. The scene grows (wider floor, the camera pulls back) and a **landmark** arrives with an animation (a coral arch rises, a sunken boat settles, a waterfall starts).
- **During the phase:** 2–3 scenery types trickle in, one piece per finished task, so the mix changes each phase rather than repeating one prop.
- Biome data: each phase gets `{landmark, size, scenery: [2-3 types]}` in `biomes.json`; `biome-brief` writes it, `scenery-make` builds it. About 5 landmarks + 10–15 prop types per biome instead of ~4: more model work, made ahead by the daily routine.

### How scenery fills a phase

Growth inside a phase (0 at its start, 1 at the next) drives how the scene looks; a finished task shows as a visible growth pulse, but the amount follows Growth, so there's a natural ceiling.

Each scenery entry in a phase picks a **fill mode**:

| Mode       | Use                          | How it grows over the phase                                                                                                               |
| ---------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `field`    | meadow grass, seagrass, moss | Instanced carpet. Starts dense but tiny (a field of seedlings), grows in height and density: `count: [start, end]`, `scale: [start, end]` |
| `scatter`  | rocks, shells, coral heads   | Discrete pieces appear one by one, respecting `space`                                                                                     |
| `cluster`  | a coral head, a flower patch | Grows outward from a centre                                                                                                               |
| `landmark` | arch, wreck, waterfall       | One piece, arrives with the phase's trigger moment                                                                                        |

Edge cases:

- **Open space:** each biome sets `space` (fraction of the floor kept clear). Reefs keep swimming room; a meadow can fill.
- **Phase 0 must look alive:** it starts from a base layer, never an empty floor.
- **Big days:** at most one phase reached per day so a landmark moment is never skipped; extra Growth carries over.
- **Growth loss:** runs in reverse: fields shrink, scattered pieces fade, a lost landmark sinks or crumbles.
- **Prop not built yet:** the slot stays empty until `scenery-make` ships it; nothing generic stands in.
- **Performance:** fields are instanced and capped per biome.
- **Size:** the floor and camera step out on each phase; dioramas show the final size.

## Riddles

No exact previews. The daily routine writes a riddle for the next phase, and at the final phase one for the next biome. Shown on hover or tap of a small marker in the scene (a bottle, a glint), and in the board log. Foreshadowing in the scene can come later.

## Jobs: what runs where (proposed)

The page runs in a browser: it can derive, freeze and write requests to the db, but it can't run Blender or a Claude session. So the page **asks** (`checks/game_status.needs`) and a scheduled routine **does**.

| Approach               | Good                                                                        | Bad                                                                                    |
| ---------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| On page load           | free, always current, one writer                                            | can't build models; only runs when you open the board                                  |
| Weekly routine (today) | one heavy run, cheap                                                        | a need waits up to 7 days; can't nudge daily                                           |
| Daily routine          | needs met within a day; daily notes and nudges; previews can be built ahead | a run a day (cheap when it exits early on an empty queue); machine or cloud must be up |

Decided: freezing and the log stay on page load. **One daily routine** replaces the weekly one: every night it reads `game_status`, writes a short note, and builds only what's queued; on the night before the week starts it also does the weekly work (arrival, plants, summary, biome). Teased previews ("next phase: turtles arrive") come from the queue: the page lists what's coming one phase ahead in `needs`, and the routine builds it before it's due.

## Open questions

1. Commit-less gaming: watching (decided: no fix until it shows up).
