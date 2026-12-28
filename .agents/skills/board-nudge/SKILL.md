---
name: board-nudge
description: Decide whether the board has something worth a nudge right now, and write it: one specific, encouraging line about something the owner can still do today (tasks left, today's egg, hungry residents, a habit on its last chance), in the board's own words. Reads the nudge block the board keeps in checks/game_status and checks it is fresh first. Use when a Claude session off the board (a reminder, a message, a check-in) wants to nudge the owner about lifeboard.
---

# Board nudge

A **nudge** is one line, sent off the board, about something the owner can still do today that would make a difference they care about. It says what, how much, and what it saves, in the board's words. It is never a report, a summary or a scolding. This skill decides whether there is one and writes it; where it goes and when is the caller's business. The `check-in` skill uses it in its short version and its wrap-up.

## 1. Read the block

ArtifactData `get` `checks/game_status` on the board's lifeboard artifact; the block is `value.nudge` (SPEC.md "Nudges"):

- `day`: the board day the facts are for. `updated_at`: when the board wrote them (ms).
- `tasks`: `{committed, done, target, left}` for today's ring: `target` is what closes it (the day's pace, or committed when fewer), `left` what is still to finish to close it. Tasks past the target are bonus: never nudge about them.
- `egg`: today's egg `{rarity, outcome, atRisk}`; `atRisk` = still waiting on a full ring, lost if today ends as it stands. Null with none today or the Ecosystem off.
- `residents`: `{living, hunger, hungerTonight, toFeed, leavesTonight: {id, name, dies} | null, sulk}`; `toFeed` = tasks still to finish to feed them; `dies` = that resident dies rather than moves on (Hard mode); `sulk` = `starts` (they sulk tomorrow), `goesOn` (they keep sulking) or null. Null with the Ecosystem off.
- `dusk`: `{level, warnAt, lastChanceAt}` (the board's local hours the ring card turns amber and red).
- `habits`: `[{name, daily, need, last}]`, habits whose floor is still open in their warning window; `last` = this is the final chance.
- `nextStep`: `{title, of, minutes, due}`, the next open step of the oldest task broken into steps; null with none.
- `actionable`: something above can still be done today.

## 2. Check it is fresh

The board writes the block only while it is open, when something changed, so it can lag.

- `day` is not today in board time (the zone of the last `checks/profile.zones` entry, else `checks/profile.tz`) → stale: no nudge from it.
- Anything time-based is recomputed from the clock, not read: the dusk level from the board's local hour against `warnAt` and `lastChanceAt`; a daily habit's last chance from 18:00 board time.
- If the tasks may have changed since `updated_at` (you or another session added or finished one), read `tasks` and count today's ring yourself (SPEC.md "Ring %"), or don't nudge.

## 3. Is there a nudge?

Only when something is still actionable today **and** finishing it changes something: the egg hatches instead of being lost, a resident stays, the residents are fed, a habit's week or day is kept, the ring closes. `actionable` false, or nothing at stake → no nudge; say so and stop. Pick the one thing that matters most, in this order: someone moving on tonight, the egg at risk, residents about to sulk (or to stop sulking), hungry residents, a habit on its last chance, the ring itself. With the ring still open and a `nextStep` due today or earlier, name that step as the way to close it ("Your scrapbook's next step is 25 minutes: pull the photos into one album."). One nudge, one thing.

## 4. Write it

- **One line**, specific: the number and the thing ("2 tasks left and your rare egg hatches tonight."; "Finish 1 more task and Pip stays."; "Last chance this week for Read: one session keeps the streak.").
- **The board's words**: ring, egg, residents, hatch, moves on (dies, when `leavesTonight.dies`), sulk, floor; residents by the name the block gives (or "your newest resident" with none). Never a species, a look or anything the board hasn't shown (no spoilers).
- **Encouraging, not nagging**: what doing it gains, never guilt or what was missed. No "you haven't", no "don't forget", no exclamation pile-up, no emoji unless the caller's channel uses them.
- **True now**: only numbers the fresh block (or your own count) supports.

Return the line, or "no nudge" with the reason (stale, nothing actionable, nothing at stake).
