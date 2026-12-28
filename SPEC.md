# Lifeboard Game Spec

The source of truth for lifeboard's game: habits grow a **garden**, the daily task ring grows the **ecosystem** (`src/packages/ecosystem`), and **lessons** bring both to life. Claude reads this before building any of it.

Moved here from the "Lifeboard Game Spec" doc on Nov 18, 2026; that doc is frozen and points here.

## How this spec stays true

- **Mechanics live in two places only: this file and the game package (`src/packages/game/`).** Every tunable number is in `RULES` in `src/packages/game/lib/rules.ts`. This file names each one in code formatting as the RULES path, an equals sign and the value (for example `garden.bloomWeeks = 1`), and `pnpm spec-check` fails if a number here differs from `RULES`, or if a `RULES` entry is never mentioned here.
- **Same change, same commit.** A change to how the game works (a rule, a reward, a number, a new mechanic) updates this file in the commit that changes the code. A mechanic that exists only in the UI, or only here without a **Status** saying it isn't built, is a bug.
- **UI is free to differ; mechanics are not.** Layout, colours, wording and animation can vary between copies of lifeboard. What earns what, and when, cannot.
- **Themes are UI.** A board's theme (`themes/<id>/theme.md`, picked in Settings) chooses how the ring, the habit marks and the ring-close celebration are drawn, their colours, and the board's labels and voice. It never changes what they measure. Names here (the ring, a habit's marks) name the mechanic, not a picture.
- Each section carries a **Status**: _Built_, _Partly built_ (what's missing is listed) or _Planned_.

## Core rules

**Status:** Built, except parts of lessons (see Lessons).

Each input drives exactly one thing, so no system can game another.

| Input                              | Drives                                                                                             | Never touches          |
| ---------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------- |
| Habit sessions vs floor and target | Garden: plant growth, health, seeds                                                                | Ecosystem, lessons     |
| Daily ring % (tasks)               | Ecosystem: growth, phases, biomes                                                                  | Garden, lessons        |
| Lessons answered                   | Life in the scenes: creatures feeding, pollinators, book species; a perfect lesson week's rare egg | Growth, health, ring % |

- **Week start.** Habit weeks (streaks, the garden, the habits card's "Last week" line) start on one board-wide day, `checks/week_start` (0 Sunday … 6 Saturday, default 1 Monday). `lifeboard-setup` asks for it; the daily routine makes the week's arrival the night before it. Every habit uses it, so nothing is asked per habit.
- **Game start.** The game starts at zero on the day the game is first turned on (`game_state/game.started`, written once and never overwritten; `game_state` is store-tracked so it is read only after the db fully loads). History before that is ignored; tasks already overdue then count as overdue from that day. The garden opens on the start day itself: its first, partial week is scored like a new habit's (full floor; a miss leaves the seed waiting; days before the start are never misses).
- **Derived, not stored.** All game state (plants, seeds, ecosystem phase, biomes, dioramas, arrivals due) is recomputed from db history on every load by `deriveGame` in `src/packages/game/lib/derive-game.ts`. Only things that can't be recomputed are stored: the start date, titles and notes you write (`keepsakes`), residents met (`visitors_met`), and each resident's record (`residents`: what it is, when it settled, its names, whether its leaving has been shown, and your note on its card), and the Hard mode switch's history (`checks/ui_prefs.hardMode`, so switching never changes the past). Whether a resident is hungry, has moved on or has died, its days with you and the times it sulked are derived. Task commitments are recorded as they happen (`tasks.committed_days`, see Ring %), so rescheduling never rewrites a past day's ring, and each closed day is frozen (`day_results`, see Days and the board log), so nothing done later re-scores it. _Planned:_ freezing closed weeks (`week_results`) so a changed floor or target never re-scores past weeks.
- **Surprises are decoration only.** They show up at reward moments and never change numbers.
- **Claude suggests, never changes.** The daily routine's suggestions need a tap to apply.
- **Display:** (Ecosystem and Garden each have an on/off toggle in Settings, both on by default, synced board-wide via `checks/ui_prefs`) Today's first column is the ring card, which holds the task lists (tap a day's ring for that day: today's lists, or a past day's Done and Missed); the second column has the Lessons card, the ecosystem scene right under it, then the habit plants. On phones the task lists start folded so the scene stays near the top. Grow → Collection holds dioramas and pressed plants (and, when built, finished lesson sources); a diorama, and the biome in progress, lists its residents and scenery (Dioramas below).

## Garden (habits)

**Status:** Built (per-plot plant lifecycle and calendar seasons, Nov 19; new habits planted the day they're created, Nov 21; garden opens on the game start day, Nov 22; 3D plants made per plant by the daily routine). Not built: rarity looks and accessories on 3D plants, herbarium titles and notes written by Claude (you can name and caption pressed plants yourself), grace token.

One plot per habit, one plant at a time. Each plant is its own species, made for that plot (below); until its model exists the plot shows an SVG species (`daisy`, `tulip`, `sunflower`, `mushroom`, `cactus`, `fern`, `bonsai`, `lavender`, no repeats until all are used). A plant grows one stage per week you hit the floor, and dies the first week you don't. Everything is per plot: a new habit gets a plot (and a seed) the day it's created, even mid-week. That first partial week is scored against the full floor (daily habits: only the days from creation on, each at the floor, total scored against that many days × floor / target): hit it and the seed sprouts; miss it and the seed just waits, as any unsprouted seed does. Nothing waits for other plots.

**Inputs** come from habit fields: `streak_floor_per_week` (floor), `target_per_week` (target) and `cadence` (`week`, default, or `day`).

| Week result  | Effect                                         | Points                     |
| ------------ | ---------------------------------------------- | -------------------------- |
| Below floor  | Dies (a seed that hasn't sprouted just waits). | –                          |
| Floor met    | Grows one stage                                | `garden.points.floor = 1`  |
| Target met   | Grows one stage                                | `garden.points.target = 2` |
| Above target | Grows one stage                                | `garden.points.above = 3`  |

**Daily habits** (`cadence: "day"`): floor and target are per day. A day below the floor kills the plant right away (it shows withered the rest of that week) and breaks that week's streak; the next seed, already sprouted, goes in at the next week start (no extra withered week). A week with every day at the floor is scored on its total against 7 × floor / target. The habit card shows one pip per day.

**Stages** `garden.stages = ["seed","sprout","leafy","bud","bloom"]`, one per floor week, so a seed blooms after 4 floor weeks. No wilt step: `garden.wilt = false` (a first miss kills).

**When a plant finishes** (blooms or dies):

1. It stays on show: a bloom for `garden.bloomWeeks = 1` week, a withered plant for `garden.restWeeks = 1` week. Sessions those weeks still count for streaks but not for the garden.
2. Then it is **pressed**: it joins Grow → Collection, where you can give it a title and note.
3. The next plant goes in the same plot. Its seed comes from the finished plant's score (the points of its growing weeks): a bloom earns rare at `garden.rarity.rare = 6`, exotic at `garden.rarity.exotic = 10`, otherwise common. Four floor weeks score 4 (common); two weeks at target or one above target make it rare; exotic needs most weeks above target. A dead plant earns a common seed and leaves compost: the next seed starts already sprouted.
4. Any seed has a `garden.mutation = 0.05` chance to mutate (odd colour, decoration only).

The random rolls are seeded from the habit key, so every reload agrees. There are no hybrids: plots finish at different times, so there's no pair to cross.

**Seasons** are the real calendar seasons, meteorological, for `garden.hemisphere = "north"` (Mar–May spring, Jun–Aug summer, Sep–Nov fall, Dec–Feb winter; flipped for "south"). They don't end plants. They name the time on the Habits card and pressed plants, and shape new plants: a species in its prime that season, a seasonal finish (frosted, russet), and a seasonal twist on a rare plant's accessory.

**3D plants, one per plant.** The daily routine (`season-seeds`) makes a model for each plant that needs one: `checks/game_status.garden.needs` lists the plant growing now in a plot that has no model (a new habit), plus the next plant for each plot showing a bloom or withered plant (it goes in Monday). Each lists the plot (habit key and name), its `gen` (0 for the plot's first plant), the seed's rarity, and the biome. A roster plant (`models/roster.json`, `kind: "plant"`) with `plot` = habit key and `gen` is that plant's species. Rare seeds (rare, exotic) get a creative plant: something playful tied to the habit, like a tiny hat, a running shoe leaf or a book-page petal. No stock is modelled ahead.

**3D plots.** A plot whose plant has a model shows it at the plot's stage (`stage_<n>`, `sway_<n>` idle, `tend` when a session is logged); thirsty and withered plots show the model at their last stage, dried and drooped. A plant with a model never shows an SVG shape; while the model loads the bed is empty. Pressed plants in the Collection use the model the same way. Rarity and mutation recolours show on the SVG shapes only.

**Not built:** rarity/mutation looks on 3D plants beyond what the model itself has, grace token (revisit after seeing how often weeks get missed), Claude-written titles and notes for pressed plants.

### Habit pips

Each habit tile shows its week at a glance (`habitPips` in `src/packages/ui/today/habit-cards.ts`). The theme picks the shapes (`slots.daily` and `slots.weekly`, drawn by `sessionMarkPath` in `src/packages/themes/`) and their colours; what they show is the same in every theme. Daily and weekly habits always use different shapes, so the two kinds read apart at a glance: a theme that sets them alike fails `pnpm themes`. In the garden, daily plots come first under a small Daily heading, then weekly plots under Weekly (headings only when both kinds exist).

**At risk** (`habitRisk` in `src/packages/ui/habit-risk.ts`): a tile whose floor is still open gets a warning ring and its status as a warning chip once it enters the warning window (weekly: needs N more with N+2 or fewer days left; daily: today's floor open). On the last chance (weekly: the week's last day; daily: from 6pm) the ring turns to the alarm colour, the tile gets a faint wash of it and a pulsing dot, and the chip says how many are left today. Plants on show (bloom, withered) and seeds waiting for the garden to open are never flagged.

- **Daily: one mark per day** of the week, day letters under them. A mark fills from the bottom: 0 to floor fills the bottom half, floor to target the top half (floor 1, target 3: 50%, 75%, 100%). A dotted line marks the floor (halfway) until the mark is full. Floor hit: a bolder outline. A past day under floor: an alarm-colour outline. Above target: a rainbow arc behind the mark. Today sits on a soft accent highlight. Future days are faint outlines. (Ember draws water drops.)
- **Weekly: one mark per session** up to the target. Filled marks are sessions done; floor slots keep a dashed outline (darker once filled), so a met floor stays visible. Each session over target adds a deeper mark with a bonus of its shape's own (`sessionMarkBonus`: a drip and a bee on a hexagon, a ladybug on a leaf, a snowcap on a peak). Marks sit in a staggered zigzag and shrink to fit the tile as the target grows. (Ember draws honeycomb cells.) Garden tiles are at least 140px wide so seven daily marks stay readable.

## Ecosystem (rings and tasks)

**Status:** Partly built. Built: Growth from the ring, the pace ring (ring = done ÷ the smaller of pace and committed, overflow, quick-win and per-parent caps) with recorded commitments (`tasks.committed_days`) and the commit lock, adaptive phases, 8 biomes, dioramas, the daily egg, residents and Hard mode, murk from overdue and pushed tasks, blight from task age (per-biome look via `neglect`), Growth loss, the pace floor, one phase a day, bleaching, phase scenery (fill modes, landmarks, the phase moment; see How a phase looks). Not built: Claude-written diorama titles. Claude-invented biomes: built as the `biome-brief` skill, run by the `daily-routine` when the board's queue asks for a biome.

Every day earns **Growth** from the day's ring %, and Growth moves the current biome through its phases. Biomes take as long as they take, independent of the garden calendar.

**Ring % = done ÷ the smaller of (pace, committed)** (built: `ringTally` / `ringPercent` in `src/packages/tasks/`, `pacedRings` in `src/packages/game/lib/pace.ts`, used by the rings, ring history and Growth). The ring measures what you finished against what you usually finish, not against how much you planned, so adding to today or the backlog never lowers it.

- **Pace** = the median number of tasks done on committed days over the last `ring.paceDays = 28` days, rounded and kept within `ring.paceMin = 3` and `ring.paceMax = 8`. Until `ring.paceMinDays = 7` committed days are known it is `ring.paceDefault = 4`. Each day's pace comes from the days before it, so it is fixed when the day starts: finishing more today raises later days' pace, never today's. A frozen day stores its pace (`day_results.pace`); a day frozen before paces has none and keeps its old ring (done ÷ committed).
- **Bonus.** Everything past the pace is bonus: today's extra tasks and the whole backlog. With 9 committed and a pace of 4, finishing any 4 closes the ring. The ring card's Today list shows every task on today in your order, with no mark where the pace ends; the ring line says how many bonus tasks are left. Any task's tray has **Today**, which puts it on today at the end of the list.
- **Overflow.** Each task finished past a full ring earns `ring.overflowPts = 2` Growth, up to `ring.overflowCap = 10` a day (Growth per day, below).
- **Quick wins.** A task created and finished the same day, never committed to an earlier day, is a quick win: a day counts at most `ring.quickWins = 1` of them. The rest count toward neither side of the ring, only as overflow once it is full. A task past either cap (this or steps of one parent) uses up neither cap's room.
- **Steps of one parent.** A day counts at most `ring.perParent = 2` finished tasks with the same parent (`tasks.parent_id`); the rest count as overflow only, the same way.

- **Commitment.** A task is committed to a day when that day arrives with the task due on it (its due date, or its deadline if that's earlier), or when it's put on today. The board records each such date in `tasks.committed_days`, so moving a task later never erases the day it was committed to. Putting a task on a day in the future commits nothing until that day comes (moving it from next month to next week changes nothing).
- **Suggestions.** A task Claude suggested counts toward no ring until you accept it (Keep). Marking a suggestion Done logs it but doesn't score it.
- **Commit lock** (`checks/ui_prefs.commitLock`, asked by `lifeboard-setup`, changeable in the page's Settings): how long after a task lands on today you can still move it off without it counting as missed: minutes (`0` = locked at once, the default; e.g. `5`, `180`), or `"end"` (never locks during the day). A task already due when the day begins lands at midnight; one put on today lands when you put it there. Today's tasks inside the window show "Locks in 2h 10m".
- Committed for a day = tasks committed to that day that weren't finished earlier + every task finished that day. Tasks with no recorded commitments (older ones) use their current date.
- Overdue tasks don't count against today. To commit one to today, reschedule it to today.
- **Day statuses** (shown per day in the ring card): **Done** (finished that day) and **Missed** (committed, not finished that day). A missed task is now one of: **Done late**, **Moved** (has a new date), **Slipped** (due date passed, deadline still ahead) or **Overdue** (deadline passed, or due date passed with no deadline).
- **Age** = days since a task was first committed (its earliest `committed_days`); pushing it to another day never resets it. A task is never committed to a day before it was created, so giving a new task a past date makes it overdue from its creation day, not older. Open tasks show it as "Missed Nd" (plus "pushed N×" when moved), whether they sat overdue or kept getting pushed. Only the days a task was committed to count against the ring: a task left overdue doesn't count against later days (murk and blight cover the backlog), so a long backlog can't sink every ring.
- Adding a task for today raises committed, which lowers today's % only while committed is under the pace. A counted task added and finished the same day adds 1 to both sides.
- A day with nothing due where you finish anything is a full ring.
- A day with nothing committed is neutral: no Growth, no penalty, ignored by bleaching.

**Growth per day:** ring % × `tide.perPct = 10`, plus `tide.fullBonus = 5` for a full ring, plus overflow (above).

**Phase pacing is adaptive.** Each biome has `tide.phases = 5` phases. Thresholds come from the Growth your committed days earned on average over the last `tide.trailingDays = 28` days (neutral days don't count, and Growth lost doesn't lower it), set so a biome takes `tide.targetWeeks = 4.5` weeks at your usual pace. Before there's history, the pace is `tide.defaultDaily = 9` Growth a day.

- **Pace floor.** A slack stretch never makes the next biome cheaper: the pace used is at least the lower of `tide.minDaily = 9` and `tide.minBestShare = 0.75` of your best trailing pace so far.
- **One phase a day.** A day reaches at most one phase; Growth past it carries, and the next phase lands the next day (a neutral day included).

**Growth loss.** A bad day takes Growth back when it closes (today never loses anything while it is still going, but it reaches a phase only on the Growth it would keep if it ended now, so a phase or biome shown today doesn't vanish overnight):

| Cause                                                                 | Loss                              |
| --------------------------------------------------------------------- | --------------------------------- |
| A committed day that ends with the ring under `tide.lossBelow = 0.25` | `tide.lossPts = 5`                |
| A day that ends with blight at or above `tide.blightDrainAt = 0.5`    | blight × `tide.blightDrain = 5`   |
| Both                                                                  | at most `tide.lossCap = 10` a day |

Growth never drops below the start of the current biome, and a finished diorama is never lost, but a phase can be: the scene steps back to the earlier phase (its newest pieces leave) and the logbook says so. A neutral day with light blight loses nothing. Skipped breaks stay separate (Lessons, scene effects).

**Biomes** (`models/biomes.json`, in order; after the last, they repeat):

| #   | Biome             | Medium |
| --- | ----------------- | ------ |
| 0   | Coral shallows    | water  |
| 1   | Kelp forest       | water  |
| 2   | Tide pools        | water  |
| 3   | Mangrove edge     | water  |
| 4   | Twilight deep     | water  |
| 5   | Wildflower meadow | land   |
| 6   | Cloud canopy      | air    |
| 7   | Jungle understory | land   |

Each biome owns its shapes, palette, creatures and plants (`look` in `biomes.json`; rules in `models/STYLE.md`), and each phase adds that biome's own things. When the list runs out, the daily routine invents the next biome (`biome-brief`, validated by `models/shared/tools/check_biome.py`): it runs when the ecosystem is on its final phase and the next biome has no entry, or the ecosystem is already in a biome with no entry. The board reports its biome and phase to `checks/game_status`, and names the biome it needs in its queue (Daily routine). Restarting with fresh biomes (`game-reset`) archives every biome and creature (`models/*.archive.json`) so every one is invented, biome 0 included; until then the ecosystem shows a plain "Uncharted" water scene. Biome design needs no Blender; creatures do.

**How a phase looks** (**Status:** Built: phase scenery with fill modes, landmarks, the phase moment, Growth loss running it backward, an older board's flat `scenery` list read through the same rules. Not built: landmark models of their own for the starter biome, which uses large eelgrass in that slot). This is look only: it changes nothing about what earns what. Each biome lists its scenery per phase (`biomes.json` `phases`; format in `models/biomes.json` `note`). A phase has a size, an optional **landmark** and two or three kinds of scenery, each filling its phase its own way:

| Fill mode | As Growth comes in toward the next phase                                                       |
| --------- | ---------------------------------------------------------------------------------------------- |
| Field     | A carpet of many small pieces that starts tiny and grows to full (and can thicken as it grows) |
| Scatter   | Pieces appear one at a time                                                                    |
| Cluster   | Pieces grow outward from one spot                                                              |
| Landmark  | One large piece, there from the moment the phase is reached                                    |

- Earlier phases stay full. Phase 0 is never bare: its first pieces and a carpet of tiny sprouts show from the start.
- **The phase moment.** Reaching a phase steps the floor and camera out to the phase's size, and its landmark rises out of the ground. It plays once, when the scene is on screen; opening the board later just shows where things stand. With reduced motion nothing animates.
- **Backward.** Growth loss runs it in reverse: pieces shrink away, and a lost phase's landmark sinks and the scene steps back in.
- The layout is seeded, so every load puts the same pieces in the same places and order. The nursery and the biome's open floor (`space`) stay clear.

Finishing the last phase saves the biome as a **diorama** (biome, days taken, full days, Growth earned) and starts the next. Dioramas show in Grow → Collection with a title and note you can edit. Opening one (or the biome in progress) lists what the biome held: its **residents** (each with its name, species, rarity, the day it arrived, days with you, and living, moved on or died with the day, or lived here; moved-on and dead ones greyed, a dead one with its memorial's icon; tap one for its card, see Residents), the **scenery** each phase added (from the biome's `biomes.json` entry; the biome in progress shows the phases reached so far), the **eggs lost** there and how many residents **died** there (the diorama draws their memorials too). _Planned:_ Claude names the run and sums it up.

**Daily egg** (**Status:** Built: the egg, its rarity, hatching, juveniles, trinkets, the weekly arrival, lost eggs counted on the diorama. Planned: an egg and nursery look per creature and biome, the perfect lesson week). Every day with something committed lays one egg in the scene, unless the day started bleached. Fill the ring and it hatches into a resident; end the day short and it is lost.

| The egg's day                                                                                                   | What happens                                                                                  |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Nothing committed, or the day started bleached                                                                  | No egg                                                                                        |
| Ring full                                                                                                       | It hatches the moment the ring fills: a **juvenile** resident of the biome the day started in |
| The day ends with the ring short (also after it hatched, if a task added or unticked left the ring short again) | The egg is lost, and its hatchling with it; its shell shows the next day                      |
| It hatches with `resident.cap` residents already living in that biome                                           | No resident: it leaves a **trinket** in the scene instead                                     |

An egg's rarity is fixed by the days before it, so you can see what today's ring is worth:

| Tier   | Chance                                                                                                                                                                                          | Status  |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Rare   | `egg.rareChance = 0.1`, plus `egg.streakBonus = 0.05` for each full ring in a row before it, up to `egg.rareMax = 0.3` (a short ring resets the streak; a day with nothing committed pauses it) | Built   |
| Rare   | Plus `egg.agedBonus = 0.1` the day after finishing a task `egg.agedRare = 7`+ days after it was first committed (age; pushes don't reset it)                                                    | Built   |
| Rare   | A perfect lesson week (see Lessons)                                                                                                                                                             | Planned |
| Exotic | The day after finishing a task `egg.agedExotic = 30`+ days old, until `egg.exoticPerBiome = 1` exotic has hatched in the biome                                                                  | Built   |
| Common | Otherwise                                                                                                                                                                                       | Built   |

- The draw is seeded by the game start day and the egg's day, so every load agrees.
- **Species.** A hatch takes a species of its rarity from the current biome's pool (`models/roster.json`) that no resident has been (living, moved on or dead, in any biome). It never repeats a species and never takes another rarity: with none left the hatch waits as "Settling in" (and counts as a resident) until the routine adds one of its rarity. The board stores the resident (`source`: `egg:<day>`) the next time it is open; until then the game counts the hatch as a resident from its day, so hunger and the cap come out the same either way.
- **Juvenile.** A hatched resident is small (`egg.juvenileScale = 0.5` of full size) until it has been fed on `egg.growDays = 7` days.
- **Arrival.** Once a week, on the night before the week starts, the daily routine adds one new species to the biome's pool: the week's **arrival**. It is as rare as the best egg hatched that week (none while the scene is bleached), and reaches the scene only by hatching from a later egg. Between arrivals the routine keeps the pool stocked so a hatch always finds a species no resident has yet (the board's queue, Daily routine).
- Eggs begin the day a board first loads with them (`game_state/eggs.started`); earlier days get none.

**Residents** (**Status:** Built, with the resident card, names, the Collection lists and Hard mode). A hatched egg becomes a **resident** of its biome: a stored record (`residents`) with its own id, its species, the day it hatched and how it came (`source`: `egg:<day>`, or `arrival:<week>` for one from before eggs; one resident per source: if two open pages both store a hatch, the record with the smaller id counts, keeping a name or note given to the other). Residents must be fed by your rings, or they leave.

| Day                                                                         | Effect on every resident living in the current biome                                                                                |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Ring at or over `resident.fedAt = 1` (a full ring)                          | Fed: hunger back to 0, as soon as the ring gets there                                                                               |
| A finished day with something committed and the ring under `resident.fedAt` | Hunger +1                                                                                                                           |
| Nothing committed                                                           | No change                                                                                                                           |
| Hunger at `resident.sulkAt = 2`                                             | They sulk and gather at the front of the scene                                                                                      |
| Hunger at `resident.leaveAt = 4`, and each hungry day after                 | The newest resident **moves on** (in Hard mode it **dies**; never on the day it arrived), so the ones with you longest stay longest |

- Hunger is one number shared by all residents, derived from the ring history; with no resident living in the current biome there is none, so one settling into a biome emptied by hunger starts at 0.
- **Moving on** is derived (the day comes from the ring history) and final: the resident never comes back. Its record is kept. The scene plays its leaving the next time the board is open, once (`residents.left_seen`).
- **Hard mode** (**Status:** Built). Off by default: a switch in Settings, shown while the Ecosystem is on. With it on, a resident that would move on **dies** instead, on the same day and in the same order (never on the day it arrived). It changes no numbers, only what a leaving is. Its record is kept, and it shows as died everywhere: its card, Grow → Collection (its memorial's icon, "Died <day>"), the board log (`residentDied`), the dusk warning ("dies tonight") and the biome's count of deaths.
  - **Memorial.** A death leaves a memorial in the scene for the rest of the biome, by the biome's medium: an empty shell under water, a fallen feather in the air, small bones on land. Each death has its own spot on the open ground at the front, clear of the nursery, its trinkets and the scenery; a later death never moves an earlier memorial. The scene draws the first 12 and a diorama the first 3; later deaths still count. The scene plays the death once, like a leaving (`residents.left_seen`): the creature stops, rolls over and sinks to its spot as it fades, and the memorial appears. With reduced motion only the memorial shows.
  - **Switching never changes the past.** The switch is kept as a history (`checks/ui_prefs.hardMode`, `[{ on, from }]`, oldest first): each entry decides the leavings at the close of its `from` day and after. A switch takes effect from the next board day, so tonight keeps the setting today started with (turning it on can't kill tonight's leaver, turning it off can't save it). Switching back the same day undoes the switch. A history that can't be read means off; two entries from the same day: the one stored last decides.
  - **Several devices.** Every change to a board pref in Settings (`checks/ui_prefs`: a switch, the theme, Hard mode) is written on top of the value the db holds, read just before the write, so a device showing an old copy (a copy saved on an earlier visit, or one that was offline or asleep) changes only its own setting and never drops what another device stored. A Hard mode switch only adds an entry from tomorrow, or removes one from tomorrow or later (switching back), so it never removes an entry that has already decided a day. When the db can't confirm that read (offline), nothing is written: Settings goes back to the saved setting and a toast says the change didn't save. Not guaranteed: the db has no transactions, so two devices changing board prefs within one round trip of each other both write and the later write stands; the earlier one's change is lost. The lost change is the switch someone just made, which shows reverting on its device; it can't rewrite a decided day unless that write is still in flight at midnight. The same read-then-write keeps a name given to a resident on another device (Names and notes).
- **Cap.** At most `resident.cap = 8` residents live in a biome. With no room, a hatch leaves a trinket instead (Daily egg).
- **Biome end.** Residents stay with the biome they settled in ("lived here"); the next biome starts with none, and hunger starts from 0.
- A board from before residents were stored gets the newest creatures its current biome met (`visitors_met`) as residents on the first load, settled that day, so earlier hungry days don't count against them.
- The scene shows the mood and its cause, apart from the other two: a skipped break (slower, no gathering) and no lesson answered (hiding by their shelter).
- **Resident card.** Tap a resident in the scene (or its name label; from the keyboard, Tab to the labels and move with the arrow keys), or its entry in Grow → Collection, to open its card: its name (with the one before it: "Steve (was Jeff)"), species, rarity, the day it arrived, **days with you**, whether it is living, moved on or died (and the day) or lived here, how many times it **sulked**, and while it lives, its mood and the cause (fed, hungry for N days, sulking; moving on, or dying, tonight; a juvenile's fed days left; a skipped break; no lesson). Days with you count the arrival day and the last day: today while it lives, the day it left, or the day its biome finished. Sulked counts each run of hungry days that reached the sulk mark while it lived in the scene, once per run.
- **Names and notes.** Naming it on its card appends the name, with the time, to `residents.names`; earlier names stay (the board log names a resident as it was called that day). An empty name keeps the current one. A name is appended to the record as the db holds it, read just before the write, so a name given on another device stays in the history (two devices naming within one round trip: the later write stands). Its **note** (`residents.note`) is yours: free text on its card that the game never reads.
- **Names in the scene.** A resident's name shows over it for a few seconds after you tap it or name it, and all the time with **Always show names** on (Settings, `checks/ui_prefs.names`, off by default). One without a name shows its species.

**Murk and blight** (both gradual, both reverse as you clear tasks):

- **Murk** = the open tasks you're behind on. Each fouls the water or air by a weight: 1 when overdue; `tide.murkPerPush = 0.34` for each time it was pushed when it isn't overdue, up to 1 (three pushes foul as much as an overdue task); 0 when it was never pushed. Fully murky when the weights add up to `tide.cloudyAt = 10` (1 overdue task 10%, 5 tasks 50%). A push is a day the task was committed to before the day it is due now, so moving an overdue task to tomorrow, or to next month, drops its weight to 0.34, not to 0. Finishing or deleting it clears its share.
- **Blight** = how long tasks have been neglected: open tasks first committed `tide.blightAfter = 4`+ days ago grow blight, whether they sit overdue or keep getting pushed (the task's "Missed Nd" chip turns red at that age); `tide.blightAt = 10` such tasks cover it.
- **Each biome shows them its own way** (`biomes.json` `neglect`): murk is the biome's own fouling (silt, dust haze, spore fog, tannin) in its own colour, and blight is a scenery prop made for that biome (hair algae on a reef, weeds in a meadow, mold in a cave, sand drifts in a desert, ash fall on a volcano). More copies appear and grow as blight rises; clearing old tasks makes them recede. Biomes without a `neglect` entry fall back to generic green tufts and a green tint.
- **Bleaching** (separate) = your rings, not your backlog. An average ring below `bleach.below = 0.25` over `bleach.days = 14` days bleaches the scene grey; it recovers when the average over `bleach.recoverDays = 7` days reaches `bleach.recoverAt = 0.5`. No arrivals while bleached. Bleaching only takes the colour: nothing dies of it.

## Task tree and Break into steps

**Status:** Built: the tree (`tasks.parent_id`, up to 3 levels), containers left out of the ring and the game, containers closing and reopening with their steps, steps keeping their parent's age, the trail and progress chips, the Split? chip, Break into steps on the board (Claude in the page, edit, adjust in a sentence, Not now), writing steps by hand, the nudge's next step, and Fill in on the new-task sheet. Not built: moving `tasks.project` labels to top-level projects.

**The tree.** Any task can sit under one parent (`tasks.parent_id`), at most 3 levels deep. The UI calls a top-level task with tasks under it a **project**, its children **tasks**, and the pieces a task is broken into **steps**. The data is one tree; "epic", "feature" and "subtask" stay out of the UI.

| Rule                   | What it means                                                                                                                                                                                                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Only leaves are doable | A task with tasks under it is a container: breaking a task down clears its do date, and the ring, murk, blight and age never read it. It closes when everything under it is done and reopens when one is unticked (or a delete leaves it all done). Today lists its steps, never the container. |
| Deadlines carry down   | A step gets its parent's deadline (unless it has passed), and its day can't be set past it.                                                                                                                                                                                                     |
| Age carries down       | A step made by Break into steps keeps its parent's first committed day (`tasks.age_from`), so blight, the Missed chip and the aged-task egg bonus see how long the work has really waited, and a step finished the day it was made is no quick win.                                             |
| What the ring counts   | Leaves only, at most `ring.perParent = 2` with the same parent a day (Ring %).                                                                                                                                                                                                                  |
| Deleting a container   | Its tasks move up to its own parent; nothing under it is deleted.                                                                                                                                                                                                                               |

**When the board offers a split.** A top-level task pushed `split.pushes = 3` or more times shows a **Split?** chip beside "pushed N×"; every open, one-off leaf above the last level has **Break into steps** in its tray. Not now hides the chip for `split.snoozeDays = 7` days (`tasks.split_snoozed`).

**Break into steps.** The board asks Claude in the page (as it adjusts suggestions) for 3 to 5 steps: each starts with a verb and ends in something you can see, the first is the smallest possible start (10 minutes or less), the last is the finish line. Each step has a title, a day and an optional time box (`tasks.time_box`, minutes), all editable; a sentence ("make it 3, finish by Friday") asks Claude to change them. Add makes each step a task under the original, which becomes a container. Steps can always be written or changed by hand; with no Claude in the page the sheet starts with three empty steps on the days below. Spacing (`spaceSteps` in `src/packages/tasks/lib/tree.ts`), unless the owner or Claude names days:

| Situation                              | Spacing                                                                |
| -------------------------------------- | ---------------------------------------------------------------------- |
| Deadline far enough for one step a day | First today, last the day before the deadline, the rest evenly between |
| Deadline today or tomorrow             | Stacked today, the last on the deadline                                |
| No deadline                            | First today, then one every 2 days                                     |
| A day already holding your pace        | That step moves to the next day under it (never past the deadline)     |

**Fill in.** The new-task sheet has one input. Dates, times and repeats are read as you type and shown as chips; a chip's × gives its words back to the title ("Friday drinks" stays a title). Fill in asks Claude in the page to fill the title, group, do date, deadline and notes from the line, plus 3 to 5 steps when it is more than one sitting of work. The fields and steps show for review and edit; nothing is added until Add, which makes a task with steps a container from the start (no do date of its own, steps spaced as above). With no Claude in the page, Fill in shows the typed line's own reading to edit.

## Lessons

**Status:** Partly built. Built: formats, ladder, daily deck, spaced repetition (per-source intervals), card actions, the Lessons card above the ecosystem (the deck is answered inside it, so the scene stays in view), feeding/hiding, the lesson-making skill (`.agents/skills/lesson-make`). Planned: perfect lesson week, finish rewards, Collection trophy, book species, weekly rewrite of flagged lessons, pollinators.

Short daily lessons from books, videos, posts, courses and notes, resurfacing on a spaced schedule; doing them brings the scenes to life.

**Formats (start with three):**

| Format | What you do                                         | Effort |
| ------ | --------------------------------------------------- | ------ |
| Tap    | Read a quote or idea, tap "got it"                  | ~5 s   |
| Recall | Fill a blank, or pick from 3 choices                | ~10 s  |
| Apply  | Free-form one line: where could you use this today? | ~30 s  |

Later candidate: **Scenario** (a short situation; pick which idea applies). Dropped: Connect, merged into Apply.

**Ladder per source:** each source picks which formats its lessons climb through, in order, and a lesson's format follows its level instead of staying fixed. A book might go Tap → Recall → Apply; Spanish skips Tap and goes Recall → Apply. A new lesson starts on the first rung; advancing moves it up a rung and lengthens the interval; a miss drops it a rung and brings it back sooner. The lesson-making skill sets the ladder and writes a prompt for every rung of every lesson.

**Feedings:** `lessons.feedings = 2` decks a day of `lessons.perFeeding = 5` lessons each, shuffled. The waking day `lessons.dayStart = 6` to `lessons.dayEnd = 22` (hours, board timezone) splits evenly between feedings (default: before 2 pm, after 2 pm); before the start counts as the first, after the end as the last. Reviews that are due come first, then new lessons. Never more than `perFeeding` per feeding: cards answered earlier in the same feeding count toward it, and a missed feeding doesn't carry over. Per-board override: `checks/lesson_rules` `{ value: { feedings, perFeeding, dayStart, dayEnd } }` (an old `{ deck }` sets `perFeeding`).

**Spaced repetition:** each lesson tracks its level. Advancing brings it back after `lessons.intervals = [3,7,21]` days for levels 1, 2 and 3; advancing past the last level **graduates** it. A source can set its own `intervals` (any length, e.g. quotes `[7,30,90]`, a language `[1,3,7,14]`); the lesson-make skill picks them by type. A missed Recall (a wrong pick from choices) drops a level (never below the first rung) and comes back after that level's interval, or tomorrow on the first rung.

**Pool:** spaced repetition thins a deck by design, so a board with no new lessons slowly goes quiet. `poolStats` (game package) plays every feeding forward, passing every card, and reports new, learning, graduated and dropped lessons, the reviews left, the day of the last review (when lessons run dry), cards per day for the next 14 days against the room (`feedings × perFeeding`), and the same per source. The pool is **low** when the next 7 days fill less than `lessons.lowFill = 0.25` of that room, or nothing is active: time to add a source with the lesson-make skill. Grow › Lessons (with the Ecosystem on) shows it: the pool's health and a 14-day chart against the room.

**Lesson bank:** under the pool, Grow › Lessons lists every lesson (its own chunk, loaded when the view opens). A shelf of sources runs across the top, each with how long it lasts (_Runs dry_ within two weeks, _Until_ later, _Finished_, _Paused_, _Removed_). With _All sources_ picked the list peeks at each source's next two cards, sorted by runs out first, most lessons or A–Z; picking a source lists its cards by `chapter` (an optional field lesson-make writes; called Episode for podcasts, videos and talks, Module for courses), with _Remove chapter_ and _Remove book_. Search covers every prompt, answer and note, and lists matching cards tagged with their source. Filters: All (not removed), New, Learning, Graduated, Removed. A card opens to edit each rung's prompt (and answer), move it to another source or chapter, and remove or restore it. Removing sets `state: "dropped"`, so the lesson's answers stay and a toast offers Undo; a graduated lesson also gets `dropped_from: "graduated"`, so Restore puts it back graduated instead of into the deck. A source whose every lesson is removed shows _Removed_. A card with an answer (a word and its meaning, say) shows the two side by side, with the first rung's note (the line it came from) under the meaning.

**Where it shows:** a "N lessons ▾" chip on the ecosystem while any are due. Tapping it drops the deck over the water, one card at a time, about 2 minutes for 5 cards (a full-screen modal on phones). Each answered card feeds the scene. Nothing due: a quiet Lessons row instead, saying when the next card comes and tagged _Running low_ when the pool is low (Pool, below); tapping it opens the pool summary, which links to Grow › Lessons.

**Perfect lesson week:** finishing the deck every day Monday to Sunday guarantees a rare egg the next week. _Planned._

**Card actions** (no need to message Claude):

| Action        | Shown on            | Effect                                                                                         |
| ------------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| Got it / Save | Tap, Apply          | Advance one level                                                                              |
| Answer        | Recall              | Choices: auto-graded, wrong drops a level. Typed: you judge (below)                            |
| Again         | All                 | Keep the same level, comes back on the same interval                                           |
| Drop          | All (overflow menu) | Remove from the pool; counts as resolved for finishing the source                              |
| Skip today    | All (overflow menu) | Back tomorrow, no level change                                                                 |
| Flag          | All (overflow menu) | Marks it unclear; the daily routine rewrites it (planned, on the night before the week starts) |

**Typed recall answers are reviewed, not graded.** Matching a typed answer to the stored one (case, accents and punctuation ignored) misses correct answers worded another way and passes some wrong ones, so the page doesn't decide. After you submit, the card shows what you wrote beside the stored answer, says whether they match as a hint, and waits. **Got it** advances the lesson a level; **Again** keeps its level and brings it back on the same interval. The button the hint points to is highlighted, nothing more. The typed text is stored with your choice (`lesson_answers.text`), and nothing is saved until you choose. Where the page has Claude, **Ask Claude** (the board's quick speed) explains in a few sentences what is right and what to fix, and moves the highlight to its suggestion; you still choose, so a typo or a 90% answer can graduate. A typed answer never drops a level: a miss is your call to repeat (Again). _Built._

**Lessons per source** = size × salience. Claude rates both when making lessons.

| Source type                 | Lessons | Finish reward            |
| --------------------------- | ------- | ------------------------ |
| Blog post, short video      | 3–5     | Small: a shell or flower |
| Long article, talk, podcast | 4–8     | Small                    |
| Book                        | 10–25   | Big: a named species     |

**Finished** = every lesson from the source has graduated or been dropped.

**Collection trophy:** a finished source joins Grow → Collection as a tile beside dioramas and pressed plants: title, type, dates started and finished, lessons graduated, and its finish reward. Tapping it opens the same closer-look modal, with a title and note you can edit.

**Book species:** a finished book hatches a ecosystem creature named after it (e.g. _Somatic Seahorse_) and a matching plant in Collection with a distinct foil skin and its best quote. Books only.

**Scene effects (decoration only):**

- Water biomes: lesson = fish food. Fish swim over, eat, glow and school. No lessons for `lessons.hideAfter = 3` days: creatures play their `sulk` loop and tuck in behind their shelter (`spec.ecosystem.shelter`, else `anchor`, else the nearest rock); hiding harms nothing, and food (a lesson) brings them out. `LBGame.lessonDone` logs `logs` kind `lesson` and drops food; hiding stays off until the first lesson is logged.
- Skipped breaks (break overlay, `break/`): each skip costs `breaks.skipCost = 5` growth (never below the current phase; per-board override in `checks/break_rules`), and creatures play their `sulk` loop for the rest of that day.
- Garden and land biomes: lesson = pollinators. Bees, butterflies, a hummingbird; flowers sway.
- Variety: a pool of ~8 animations per scene, picked at random, plus biome- and season-specific ones. Repeats are fine.

**Making lessons:** a lesson-making skill in this repo. You hand it a book, link, transcript, quote, course or note; it interviews you about what mattered and what you want to be able to do, or with "do it for me" works from the source alone. It rates size and salience, picks the source's ladder, writes the summary and lessons with a prompt per rung, and adds rows to `sources` and `lessons`. It shows the queue length first, since 2+ books a month backs up the deck.

## Surprises

**Status:** Partly built. Built: mutations. Planned: everything else.

Random, decorative, and never change numbers. Eggs and their rarity are earned, so they're not in this list; lesson animations (Lessons) cover everyday critters like bees and hummingbirds.

| Surprise                 | What it is                                                                                                                                                                                       | Status                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Mutations                | ~5% of seeds sprout an odd colour or pattern (`garden.mutation`)                                                                                                                                 | Built                                                                                           |
| Notes from Claude        | 1–2 lines a week from the daily routine on the night before the week starts, tied to what happened ("a crab moved into the shell you found Tuesday"), kept in `checks/routine.week`              | Partly built: the routine writes them (not yet run end to end); the board doesn't show them yet |
| Real-world scene changes | The scene mirrors real conditions from lifeboard's snapshots: rain when it rains, a glowing night on an actual full moon, a big swell on a big surf day                                          | Planned                                                                                         |
| Weekly event             | The daily routine picks, on the night before the week starts, one event for one named day next week, e.g. "Thursday: coral spawning night" or "Saturday: monarch migration". Shown only that day | Planned                                                                                         |

**Milestones (permanent unlocks, Planned):**

| Milestone                          | Unlock                                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| 10 straight floor weeks on a habit | A new plot shape for that habit's plant                                                 |
| 3 dioramas                         | You choose the next biome (or ask Claude to invent one) instead of the next in the list |

## Daily routine

**Status:** Partly built. Built: the `daily-routine` skill and its nightly scheduled-task template (`.agents/skills/daily-routine/schedule.md`; `lifeboard-setup` registers it and moves a board off the retired weekly run), the board's queue and the nudge block in `checks/game_status`, riddles (the `riddle-write` skill, `checks/riddles`, the marker in the scene and the board log line), `creature-make`, `season-seeds` and the `board-nudge` skill. Not yet run end to end: the routine itself (it needs Blender and a live board) and the week's summary in `checks/routine`. Planned: the board showing `checks/routine`, and the weekly items marked below.

One Claude routine runs every night at midnight (00:00) board time, so a long build never runs out of night; a run that starts before 06:00 counts as the board day that just ended. It reads `checks/game_status` and stops right there when the board's queue is empty and tomorrow is not the week's first day (`checks/week_start`), so most nights cost one read. Otherwise it builds only what is queued and leaves a short note in `checks/routine` (what it made, or why it made less).

**Any night, when queued:**

1. Designs the biome the Ecosystem needs (`biome-brief`).
2. Builds the scenery the current and next phase list (`scenery-make`).
3. Stocks the current biome's pool with the species it needs (`creature-make`).
4. Makes 3D plants for the plots that need one (`season-seeds`, from `checks/game_status.garden.needs`); plants still growing are left alone.
5. Writes the riddle for what comes next (`riddle-write`).

**On the night before the week starts, it also:**

1. Makes the week's arrival (Daily egg); when the pool needs a species of that rarity, that one is the arrival. A board not opened that week (`checks/game_status.arrivalWeek` is an older week) gets a common arrival, since its eggs are unknown. A second run that night makes none (`checks/routine.week.from` is already the new week).
2. Writes the week's summary and 1–2 notes from Claude (Surprises) into `checks/routine.week`.
3. _Planned:_ suggests habit tweaks only after 4+ weeks of a pattern: above target → raise floor or target; floor barely met → lower it. It weighs how hard the habit is to scale (drumming yes, long runs maybe not). Tap to apply. (The Grow → Habits page already shows a raise/lower verdict per habit from the same pattern.)
4. _Planned:_ rewrites Recall lessons missed twice, and any flagged lesson, into a new format. Tap lessons are left alone.
5. _Planned:_ picks next week's event and its day (see Surprises).
6. _Planned:_ in the first week of a calendar season, writes a season review of the last one: per-habit weeks met, blooms, deaths, seeds earned, pressed plants, ecosystem phases reached, lessons graduated.

**The board's queue.** The board works out what the routine has to build on every load (`boardQueue`, `src/packages/game/lib/queue.ts`) and writes it to `checks/game_status.queue`:

| Field     | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pool`    | `{biome, fresh, need, species}`; `fresh` and `need` per rarity, `species` the pool ids it counted (a roster creature of the biome not among them shipped after the queue was written, and the routine takes it off `need`). `fresh`: species of the current biome's pool (its own roster creatures) that no resident has (of any biome), less hatches still waiting for a species (each takes one of its rarity). `need`: what the pool keeps less `fresh`, plus one for each waiting hatch with none of its rarity left. It keeps `pool.common = 2` common and `pool.rare = 1` rare, plus one exotic while the biome is owed one: an exotic egg was laid there, or a task `egg.agedExotic`+ days old was finished today, and fewer than `egg.exoticPerBiome` exotics have hatched there |
| `biome`   | A biome `biomes.json` lacks that the Ecosystem needs: the current one, or the next one on the final phase                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `scenery` | Pieces and landmarks the current and next phase list (on the final phase, the next biome's first), and the biome's blight prop, that the roster has no model for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `riddle`  | The riddle the board wants, `{biome, phase}`, or null once one is stored                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `empty`   | Nothing above is wanted and `garden.needs` is empty                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

With the Ecosystem off the board knows nothing of models: `pool`, `biome`, `scenery` and `riddle` are null and only garden plants can queue. With it on, the board writes the status only once the models have loaded, so an empty queue is never a guess. It writes the status only from data the db confirmed, never from a saved copy shown on opening (that could ask again for a riddle already written). The board owns the whole doc; the routine only reads it. The queue is as of the board's last load, so the routine takes off what it shipped since (by roster, `biomes.json` and `checks/riddles`) before building.

**Riddles.** The routine writes one riddle for the phase after the current one, or on the final phase for the next biome (`riddle-write`). It hints and never names: a small mystery to look forward to, never a creature. Riddles live in `checks/riddles` (`[{biome, phase, text, written_at}]`, phase 0-based, phase 0 = a biome's first; text at most `RIDDLE_MAX_CHARS` characters; zod schema `CHECK_VALUE_SCHEMAS.riddles` in `src/packages/db`). The board shows the newest riddle for what comes next behind a small glinting bottle in a corner of the scene: hover, focus or tap opens it, a tap on it never opens full screen, and with none stored there is no bottle. Each riddle is also a `hint` line in the board log on the day it was written. Riddles change no numbers.

**Nudges.** `checks/game_status.nudge` holds what can still be done today, for a Claude session that nudges the owner off the board (`board-nudge`; `boardNudge` in `src/packages/game/lib/nudge.ts`): the board `day`; today's ring (`tasks`: committed, done, target = what closes it, left to close it); today's egg (rarity, outcome, at risk = still waiting); the residents (living, hunger, the hunger tonight leaves, tasks still to feed them, who leaves tonight and whether it dies, in Hard mode, and whether they sulk tomorrow: start or go on sulking, as the Dusk warning says); the dusk level with `tide.warnAt` and `tide.lastChanceAt`; `nextStep`, the next open step of the oldest task broken into steps (title, the task it belongs to, its time box and day); the habits whose floor is still open in their warning window, and whether it is their last chance; `actionable`; and `updated_at`. The board writes it only while open, when it changes, so a reader checks `day` and `updated_at` and recomputes anything time-based. A nudge is one specific, encouraging line about something still actionable; it changes no numbers and never spoils a model.

**The retired weekly run.** The weekly run (`weekly-visitor`, `.claude/scheduled/weekly-visitor.md`, once a week) is replaced by this routine. A task registered before keeps working once a week through a retired `weekly-visitor` skill, which runs the routine as a week-start night and asks the owner to re-register; `lifeboard-setup` (its health check) and `lifeboard-update` say how.

## Days and the board log

**Status:** Built: frozen days, board time, the board log (`checks/game_status.log` and the feed under the Ecosystem, riddle lines included), the dusk warning on the ring card. Planned: the scene at dusk (below).

**Frozen days.** Every day before today is frozen, with no grace. Once the db has loaded, the board writes `day_results/<day>` for each day from the game start on (at most 365 days back) that has none: its ring as it stood then (`committed`, `done`, its `pace` and `extra`: tasks past a cap), the blight it ended with and the age of the oldest task finished on it. It freezes only from data the db confirmed after the last day it freezes ended: a saved copy shown on opening, or a page that slept through midnight with its listeners quiet, re-reads every collection from the db first. Right before writing a day it reads that day's doc from the db and writes only if no device froze it yet, so a frozen day is never overwritten by a device that hadn't seen it. Not guaranteed: a change made on a device that was offline reaches the day only if it syncs before any device freezes that day (no grace); two devices freezing the same day within one round trip of each other both write, from data read after the day ended, and the later write stands; and the day ends by each device's own clock (the db offers no server time), so a device whose clock runs ahead freezes a day early by that much. From then on the game and the ring card score that day from it alone, so editing, deleting, re-dating or late-ticking a task can't change a past day: a task ticked the morning after counts as missed yesterday and done late today. Today is never frozen. A day the board wasn't opened on is frozen the next time it is, as its tasks stand then. Freezing needs a game start; without one every day is derived. Days before the game start don't count, so `game-reset` leaves `day_results` as they are.

**Board time.** The board day follows the time zone of the device it's opened on, kept as a history in `checks/profile.zones` (`[{ tz, from }]`, `from` in epoch ms, oldest first). A device in a zone the board isn't on switches the board to it from that moment and says "Board time is now <City>. Switch back?", unless it was already in that zone the last time it opened the board (remembered on the device, not in the db). Switching back removes that entry. So a device moves the board once per change of its own zone: after switching back, or after another device moved the board, it leaves the board's zone alone until its own zone changes again, and two devices in different zones don't move it back and forth. Each instant is read in the zone the board was in at that instant, so past days keep the zone they were lived in. An older board's `checks/profile.tz` is its starting zone; the board keeps `tz` set to the current zone for readers that know only one. Travel days can be short or long (flying east loses hours); the ring scores the board day as it falls. The board switches zone before it freezes, a device that just switched it freezes nothing until "Switch back?" is answered or closed, and for a day after a switch no device freezes a day that is still today in the zone before it, so switching back within that day never finds a day frozen early. Flying west can still bring back a day it froze before the flight: that day's frozen result stands. A demo board stays on its seed's zone.

**Dusk warning.** From `tide.warnAt = 18` (the board's local hour), a day with tasks committed and its ring not full shows an amber chip on the ring card, "N left today", and what ending the day as it stands would do: who moves on tonight (dies, in Hard mode), that they sulk tomorrow (or keep sulking, when they already are), or that they go hungry, each with how many more tasks feed the residents (a ring at `resident.fedAt`), else that today's egg needs a full ring. From `tide.lastChanceAt = 21` it turns red with a pulsing dot. It changes no numbers. With the Ecosystem off the chip still shows, without the residents. The Break overlay shows the board page, so the chip shows there too. _Planned:_ the scene's light goes to dusk at amber and residents gather at the front looking hungry, then sulk at red.

**Board log.** `deriveGame` derives a log of the whole history; it is never stored as its own collection and never committed. Each line has a day, a kind, a stable code (`what`), a short sentence, and for a line about a resident its id and its name as of that day (`residents.names`).

| Kind    | Codes                                                                                                                                                                                                             |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| good    | `fullRing`, `eggHatched`, `phaseGained`, `biomeFinished`                                                                                                                                                          |
| warning | `hungry`, `sulking` (a day that ended with hunger rising; today while they are still hungry, naming who moves on or dies tonight), `eggAtRisk` (today's egg waiting), `blightRising` (a day whose blight went up) |
| loss    | `eggLost`, `residentMovedOn`, `residentDied` (Hard mode), `phaseLost`, `growthLost` (one line for a day's low-ring, blight and skipped-break losses)                                                              |
| hint    | `riddle` (a riddle the daily routine wrote, on the day it was written; see Daily routine)                                                                                                                         |

The board writes the last 14 days to `checks/game_status.log` (only when it changes) for any Claude session that reads the board, and shows the newest lines under the Ecosystem with the full history a tap away. Not in the log: bleaching, habits and the garden (Grow's logbook has those).

## Where it lives

Everything sits in the lifeboard artifact db; no hippocampus dependency. Claude can query it with `ArtifactData`.

**Built collections** (game-only ones are optional: the db store never listens to them):

| Collection             | Holds                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `habits`               | Floor, target, `hidden` (hidden habits leave the board and garden; history kept)                                                                                                                                                                                                                                                                                            |
| `habit_sessions`       | Sessions by date (existing)                                                                                                                                                                                                                                                                                                                                                 |
| `tasks`                | Due, deadline, status, completed_at (existing)                                                                                                                                                                                                                                                                                                                              |
| `game_state`           | `game.started`: the day the game began. `eggs.started`: the first day with a daily egg                                                                                                                                                                                                                                                                                      |
| `tasks.committed_days` | Dates each task was committed to (Ring %); its first date is the task's age start                                                                                                                                                                                                                                                                                           |
| `keepsakes`            | Your title and note per diorama or pressed plant                                                                                                                                                                                                                                                                                                                            |
| `visitors_met`         | From before residents were stored: one doc per creature per week. Read once to make a board's first residents; no longer written                                                                                                                                                                                                                                            |
| `residents`            | One doc per resident (id is a ULID): species, biome, arrived, source, rarity, names, left_seen, note (yours, from its card). Store-tracked: the game derives hunger and leavings from it                                                                                                                                                                                    |
| `day_results`          | One doc per closed day (id = the board day): committed, done, pace, extra, blight, finished_age (Frozen days). Store-tracked                                                                                                                                                                                                                                                |
| `checks/ui_prefs`      | Board prefs from Settings: `themeId`, `theme` (the mode), `density`, `sound`, `eco`, `garden`, `tips`, `names` (Always show names), `commitLock`, `taskVoice`, `assistantQuick`, `assistantChat`, `hardMode` (Hard mode's history, `[{ on, from }]`). Each change rewrites the value read from the db just before, changing only its own key (Hard mode, "Several devices") |
| `checks/profile`       | The owner's labels, and board time: `zones` (`[{ tz, from }]`) and `tz` (the current zone)                                                                                                                                                                                                                                                                                  |
| `checks/game_status`   | Written by the board for Claude: biome and phase, the week's arrival, the garden's needs, `log` (the board log's last 14 days), `queue` (what the daily routine has to build) and `nudge` (what can still be done today)                                                                                                                                                    |
| `checks/riddles`       | The daily routine's riddles, oldest first: `[{biome, phase, text, written_at}]`                                                                                                                                                                                                                                                                                             |
| `checks/routine`       | The daily routine's last note: `{date, note, made, week}`; `week` = the summary and notes of the week-start night. The board doesn't show it yet                                                                                                                                                                                                                            |
| `sources`              | Book, video, post, course or note: title, type, size, salience, ladder, summary, status (active / paused / finished)                                                                                                                                                                                                                                                        |
| `lessons`              | Source id, level, a prompt and answer per rung, next due, state (active / graduated / dropped), flagged                                                                                                                                                                                                                                                                     |
| `lesson_answers`       | Each answer and action, incl. Apply and typed Recall text                                                                                                                                                                                                                                                                                                                   |
| `fun_facts`            | One doc per morning-briefing episode: day, category, fact, one_liner. Written by the morning-briefing skill so its "Learn something new" part never repeats; no screen reads it yet (optional, not store-tracked)                                                                                                                                                           |
| `debug_log`            | One doc per problem the page hit (uncaught errors and its own `[area]` warnings): at, session, area, message, code, stack, actions (names only), view; the owner's words scrubbed out. For Claude debugging a live board; no screen reads it (optional, not store-tracked)                                                                                                  |

**Planned collections:**

| Collection     | Holds                                                                                   |
| -------------- | --------------------------------------------------------------------------------------- |
| `week_results` | Frozen per habit per week: count, floor, target, result (died / floor / target / above) |
| `reports`      | Weekly and season reports, notes, events                                                |

Seeds, plantings, the herbarium, the ecosystem and dioramas were planned as stored collections; they're derived from history instead (see Core rules) and only need storing if derivation stops being enough.

**Code:** this repo. Rules and derivation: `src/packages/game/`. Garden card and Collection UI: `src/packages/garden/`. Scene: `src/packages/ecosystem/`. Balance simulation: `tools/sim.ts` (`pnpm sim`).

## Simulation

Before building UI, the rules became one pure module (now the game package, no DOM) and the balance sim (`pnpm sim`) runs it against made-up people for 26+ weeks to find gaps and tune numbers.

**Personas (seeded random, so runs repeat):**

| Persona           | Habits                                | Tasks                             |
| ----------------- | ------------------------------------- | --------------------------------- |
| Steady            | Hits floor ~90% of weeks, target ~50% | Ring 70–100% most days            |
| Bursty (ADHD)     | Great weeks then 1–2 week gaps        | Some 100% days, some 0%           |
| Slump and recover | Normal, 3-week slump in month 3       | Same pattern                      |
| Overachiever      | Above target most weeks               | Ring ~100%, few tasks a day       |
| Light user        | 2 habits, low floors                  | 1–2 tasks a day, big overdue pile |
| Over-committer    | Steady                                | ~9 committed, ~4 done a day       |

**What each run reports:**

- Garden: deaths and blooms per plot per month, new plants a week (the daily routine's build load), seed rarity mix, dead plot-weeks.
- Ecosystem: weeks per biome (target 3–6), Growth lost a week and phases lost, eggs hatched and lost, trinkets, residents that moved on (with Hard mode on, the same ones die: it changes what a leaving is, not when), days of cloudy water, bleaching events.
- Lessons: deck backlog over time at 1, 2 and 4 books a month; days to finish a book; graduation rate.
- Exploits: e.g. does adding and finishing tiny tasks inflate rings? Does a low floor make death impossible?

**Pass criteria:** every persona sees at least one bloom a month across its plots and one rare hatch per month; bursty and slump personas can die but bloom again within two months; no persona maxes everything without effort; the lesson backlog stays flat at the expected ingest rate.

**Two passes:**

1. **Numbers (no Claude):** pure seeded statistics, so every run is repeatable and comparable after a tweak. Claude's jobs are stubbed with plain rules, which is safe because Claude never changes numbers.
2. **Playtest (Claude in the loop):** feed a few simulated weeks to the real weekly-run prompt and read what it writes. Judges tone and variety, not balance. _Not run yet._

**Run 1 results** (200 seeds × 28 weeks; real habit data from the snapshot used as a cross-check):

| Finding                                                                          | Numbers                                                                                | Proposed fix                                                                                    |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A 4-week season leaves zero slack: one missed floor week anywhere means no bloom | Steady persona blooms 1.7 of 4 plants a season                                         | Add a wilt step and 5-week seasons → 3.0 of 4                                                   |
| A plot sits dead for the rest of the season after a death                        | 30% of plot-weeks dead (steady)                                                        | Replant a common seed the next week → 12% (2% with wilt)                                        |
| Clearing very old tasks farms arrivals                                           | Steady: 4.3 rare + 2.9 exotic a month from overdue clears; perfect weeks give only 0.7 | Cap overdue drops at 1 a week, exotic at 1 per biome                                            |
| Lesson deck can't keep up                                                        | 3 a day + 1 book a month: backlog grows to ~90; a book takes ~106 days                 | Deck of 5 and intervals 3-7-21 → backlog ~8, a book in ~80 days. 2 books a month still backs up |
| First biome is too fast                                                          | Default pace 6 pts/day; real pace ~11 → first biome 2.6 weeks                          | Default 9 pts/day; later biomes already land at 4.6 weeks                                       |
| Tiny same-day tasks                                                              | No real gain: adaptive pacing absorbs it                                               | None needed                                                                                     |
| Cloudy water almost always on                                                    | Cloudy 76% of days at a 10-task threshold                                              | Raise to 20 or scale to the person's usual pile                                                 |

**Update (Nov 18, feedings):** two feedings of 5 a day → at 1 book a month the backlog stays ~0 and a book takes ~71 days (was ~14 and ~82 with one deck); 2 books a month backlog ~6.

**Decision (Nov 18):** strict death kept, 4-week seasons kept, no wilt. Everything else adopted as defaults in `RULES`: dead plots stay dead until next season, overdue rewards capped at 1 a week and exotic at 1 per biome, deck of 5 on a 3-7-21 schedule, starting pace 9 a day, water murk and blight scaled gradually. Re-run: steady still blooms 1.7 of 4 (by design), dead plot-weeks ~30%, about 3 rare and 0.5 exotic arrivals a month, first biome 3.9 weeks, lesson backlog flat at 1 book a month.

**Run 2 (task cleanup added):** personas now reschedule or delete overdue tasks at their own rate. Murk = 1 task 10%, 5 tasks 50%.

| Persona      | Avg overdue pile | Days 50%+ murky | Days 50%+ blight | Exotic/mo |
| ------------ | ---------------- | --------------- | ---------------- | --------- |
| Steady       | 2.8              | 22%             | 5%               | 0.02      |
| Slump        | 5.9              | 40%             | 19%              | 0.11      |
| Bursty       | 18               | 81%             | 66%              | 0.36      |
| Light        | 20               | 94%             | 88%              | 0.39      |
| Overachiever | 0                | 0%              | 0%               | 0         |

A typical board (a few tasks overdue, none 7+ days old) sits around 40% murk with no blight. Steady pace matches; murk reads clearly as "a few things slipping" without being constant.

**Hard habits:** habits done less than weekly (e.g. a 3-of-7-weeks pace) would die nearly every season even at a floor of 1. They need a biweekly cadence option, since the floor can't go lower. A habit that beats its target most weeks (4–6 vs 3) earns exotic seeds every season; the tweak suggestion should raise its target.

**Run 3 (Nov 19, per-plot plants, 200 seeds × 28 weeks):** no seasons ending plants; each plot finishes on its own and is replanted after a week on show. Dead plot-weeks fall from ~30% to 12% (steady), 16% bursty, 20% light. Blooms per plot a month: steady 0.46, overachiever 0.70, light 0.29. Seed mix after the points change (Nov 19; common/rare/exotic % of blooms): steady 30/67/3, bursty 24/68/8, overachiever 2/53/45, light 36/63/0. Rare at 7 instead would give steady 54/43/3. A composted plant (3 growing weeks, max 9) can't earn exotic. The routine makes ~0.9 new plants a week for 4 habits (0.5 for the light user), so one or two builds a week.

**Run 4 (Dec 1, Growth loss, pushes in murk, pace floor; 200 seeds × 28 weeks):** rescheduled tasks stay open with their age and push count, so they keep fouling the water and growing blight.

| Persona                              | Growth lost a week | Phases lost | First biome (weeks) | Later biomes (weeks) | Before (later biomes) |
| ------------------------------------ | ------------------ | ----------- | ------------------- | -------------------- | --------------------- |
| Steady                               | 4.6                | 0.5         | 3.9                 | 5.1                  | 4.8                   |
| Slump                                | 11.6               | 1.1         | 4.0                 | 6.5                  | 5.0                   |
| Bursty                               | 28                 | 3.2         | 8.0                 | 8.4                  | 4.8                   |
| Light (pile of ~20)                  | 36                 | 6.3         | 9.7                 | none finished        | 5.8                   |
| Overachiever                         | 0                  | 0           | 3.0                 | 5.0                  | 5.0                   |
| Gamer (few commitments, pile of ~19) | 32                 | 0           | 6.1                 | 9.5                  | 4.6                   |

Someone who keeps up loses almost nothing. A pile of 20 old tasks is at full blight nearly every day, so it drains about as much as a half-full ring earns and the biome stalls until the pile is cleared (finished or deleted). That is the intended stake, and it is harsh: bursty and light now sit outside the 3–6 week target. The numbers are the owner's (accepted Dec 1); first to tune if it stalls real boards: `tide.blightDrain`, then `tide.blightDrainAt`.

**Run 5 (Dec 1, residents and hunger; 200 seeds × 28 weeks, one arrival a week):**

| Persona                 | Residents that moved on | Living at the end | Days sulking |
| ----------------------- | ----------------------- | ----------------- | ------------ |
| Steady                  | 0.4                     | 2.4               | 2%           |
| Slump                   | 2.5                     | 2.1               | 4%           |
| Bursty                  | 9.0                     | 2.8               | 11%          |
| Light                   | 6.0                     | 7.4               | 17%          |
| Overachiever            | 0                       | 1.8               | 0%           |
| Gamer (few commitments) | 0                       | 3.0               | 0%           |

Someone who keeps up almost never loses a resident; a bursty board loses about one in three arrivals. The gamer loses none: committing little and finishing it keeps the ring over half, the same gap as the ring itself (the murk and blight from the pile are what catch that). Light keeps the most residents because its biome never ends, so they pile up toward the cap.

**Run 6 (Dec 1, the daily egg; 200 seeds × 28 weeks):**

| Persona                 | Eggs a week | Lost a week | Hatched a month (common / rare / exotic) | Trinkets (28 weeks) | Moved on | Living at the end |
| ----------------------- | ----------- | ----------- | ---------------------------------------- | ------------------- | -------- | ----------------- |
| Steady                  | 6.8         | 2.8         | 13.0 / 2.8 / 0.0                         | 63                  | 0.4      | 6.5               |
| Slump                   | 6.7         | 3.2         | 11.6 / 2.5 / 0.1                         | 57                  | 2.7      | 5.8               |
| Bursty                  | 6.5         | 3.6         | 9.3 / 2.0 / 0.3                          | 46                  | 10.2     | 5.8               |
| Light                   | 5.3         | 3.5         | 6.3 / 0.9 / 0.1                          | 37                  | 6.0      | 7.6               |
| Overachiever            | 6.4         | 0.3         | 17.9 / 6.8 / 0.0                         | 123                 | 0        | 4.9               |
| Gamer (few commitments) | 7.0         | 4.9         | 7.1 / 1.0 / 0.2                          | 30                  | 0        | 5.2               |

Every persona hatches a rare about monthly or better. A biome fills in about two weeks of full rings, so more than half of all hatches become trinkets: a full ring late in a biome earns a trinket, not a creature. The gamer's eggs are mostly lost, because its few commitments are finished only some days. The sim has no finished-old-task exotic for the overachiever (no pile).

**Run 7 (Dec 10, the pace ring; 200 seeds × 28 weeks):** ring = done ÷ min(pace, committed), overflow Growth, one quick win a day, residents fed at a full ring. Before → after:

| Persona        | Ring %  | Weeks per biome | Eggs lost a week | Hatched a month (c / r / e) | Moved on   |
| -------------- | ------- | --------------- | ---------------- | --------------------------- | ---------- |
| Steady         | 83 → 89 | 5.1 → 5.0       | 2.8 → 1.5        | 13.1 / 2.8 → 16.5 / 4.8     | 0.3 → 1.5  |
| Bursty         | 69 → 75 | 8.5 → 7.7       | 3.6 → 2.5        | 9.4 / 2.0 → 12.7 / 3.8      | 8.9 → 16.7 |
| Over-committer | 48 → 82 | none → 7.6      | 6.9 → 3.0        | 0.1 / 0 → 13.1 / 2.8        | 0.9 → 10.5 |
| Gamer          | 82 → 88 | 9.5 → 6.4       | 4.9 → 2.1        | 7.1 / 1.0 → 15.3 / 4.0      | 0 → 2.4    |

The over-committer was the board this was built for: before, it lost almost every egg and never finished a biome; now it hatches 4 eggs in 7. Its biome still runs long because its pile drains Growth (blight), which is the intended stake. Feeding at a full ring makes hunger real again: bursty and over-committed boards now lose about one resident in three, as bursty did before. Tiny same-day tasks no longer pad the gamer's ring past one a day; its gain is the pace itself.

## Open questions

- [ ] Grace token: decide after a few months of real data.
- [ ] Growth loss: do `tide.blightDrain = 5` and `tide.lossPts = 5` stall a real board with a long backlog (Simulation, Run 4)? Check after 4 weeks.
- [ ] Hunger: is `resident.leaveAt = 4` too fast or too slow on a real board (Simulation, Run 5)? With residents fed only at a full ring (Run 7) recheck after 4 weeks.
- [ ] Pace ring: is an adjustable daily target worth adding once there are 2 to 4 weeks of real paced rings? Is `ring.quickWins = 1` right, or 0?
- [ ] Daily egg: with `resident.cap = 8` most hatches late in a biome are trinkets (Simulation, Run 6). Raise the cap, or make trinkets worth more? Check after 4 weeks.
- [ ] Seed placement: random now; add a pick menu later?
- [ ] Biweekly cadence for hard habits (ones done less than weekly fail even a floor of 1).
- [ ] Freeze closed weeks (`week_results`) before anyone edits a floor or target, or accept that edits re-score the past.
- [x] Where lesson-making lives: a skill in this repo (decided Nov 18).
- [x] Visual direction for garden and ecosystem: 3D ecosystem scene with 8 biomes and SVG plants (built Nov 18).
