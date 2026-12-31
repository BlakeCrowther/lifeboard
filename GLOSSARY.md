# Glossary

One meaning per term, used the same way in code, docs and UI. Code names data after its db collection (`buyListItems` for `buy_list_items`); where the UI label differs, the term below names the collection. Shapes: `src/packages/db/lib/schemas.ts`. Game rules and numbers live in [SPEC.md](SPEC.md); more model-pipeline terms (kind, archetype, gate, roster) in [models/README.md](models/README.md#terms).

## The board and its repos

- **Artifact**: a page published on claude.ai. Lifeboard's page runs as one, with its own database (the `db` capability).
- **Board**: one person's lifeboard: its published artifact plus that artifact's database. Each person publishes their own.
- **Owner**: the person a board belongs to. Owner-specific settings live in their board's profile, never in code.
- **Live board**: a board's published artifact, as opposed to the repo files that publish it. The two drift when the artifact is edited directly; AGENTS.md "Board workflow" says how to keep them in step.
- **Upstream**: the public lifeboard repo (`github.com/BlakeCrowther/lifeboard`), the template every board copy comes from. It holds code, skills and the starter set, and publishes only the demo board, never a real one. **Maintainer**: the person who owns upstream.
- **Board copy**: one board's own git repo, made from upstream by `lifeboard-setup` (README calls it "your own copy"), with an `upstream` remote. It holds that board's models and publishes that board. `lifeboard-update` brings upstream changes in; `lifeboard-contribute` sends a fix back.
- **Release**: a finished version of upstream: a semantic `version` in `package.json`, notes in `docs/releases/<version>.md` (a one-line summary, game-rule changes, data migrations, risky items and upgrade notes for the agent merging it) and a git tag `v<version>`. Board copies update to the newest release, not to upstream `main`. Cut by the maintainer with the `release` skill ([RELEASING.md](RELEASING.md)).
- **Demo board**: a board titled "Lifeboard Demo" ("Lifeboard Demo (my board)" from a board copy), on synthetic seed data (`demo/seed.json`, plus a copy's own `demo/seed.local.json`) and the starter models. Its profile has `demo: true`, which shows a Demo badge. Upstream publishes one; a board copy may publish its own, separate from its real board, to show friends. Made and refreshed with the `demo-board` skill.
- **Preview board**: a pull request's own copy of the demo board ("Lifeboard Preview: #<PR number>"), built from the PR's branch on the same synthetic data, linked from the PR so the owner can click through the change before approving. Made, refreshed and deleted with `demo-board`'s preview mode.
- **Starter set**: the models a fresh board shows before it has its own, committed in `models/starter/` (roster, biomes, assets, specs). `pnpm board seed` copies it into the board dir.
- **Board dir** (`models/board/`): one board's own models (roster, biomes, assets, specs), laid out as published. A board copy commits it as the board's model history; upstream never does (`pnpm verify` fails if it tracks any). Layout: [models/README.md](models/README.md), "Layout".
- **Profile**: `checks/profile` in the board's database (collection `checks`, doc `profile`): the owner's name, board time (`zones`, `tz`), conditions place, pets, `demo` flag, Voice and optional Duet trigger.
- **Voice**: how the board words things: one tone sentence for what Claude writes (Ask Claude, suggestion rewrites, Duet hand-offs, lessons, reports, task rewrites) plus the board's fixed labels in that tone (empty list, ring line, add button, stamp). Every theme ships one (`voice` in its `theme.md`). The owner may follow it, pick a preset (Plain, Deadpan, Warm, Blunt, each with its own labels; `VOICE_PRESETS` in `src/packages/themes/lib/voice.ts`) or write their own sentence, which has Claude write the labels in it (`checks/profile.voice_strings`). Stored in `checks/profile.voice`: unset or null follows the theme, `''` is plain. Wording only: facts, dates and amounts stay exact, and serious topics stay plain. The page resolves it with `resolveVoice`; a skill reading it does the same: `checks/profile.voice` when it is a string, else the `voice.tone` of the theme in `checks/ui_prefs.themeId` (Ember when unset).
- **Voice on new tasks** (`checks/ui_prefs.taskVoice`, on unless false): a new task saves with the words typed, then the assistant rewords its title in the Voice (`actions/task-voice.ts`), keeping names, numbers and key words; Undo restores the typed words, kept on the task as `typed_title`. Health and Money tasks, a plain voice, or no assistant in the view leave the words as typed.
- **Assistant speed** (`checks/ui_prefs.assistantQuick`, `.assistantChat`): Quick, Standard or Deep, the page's model tiers (`quick`, `default`, `complex`) named so they fit any assistant. Quick jobs (rewording tasks and suggestions) default to Quick; chat defaults to Standard.
- **Settings**: the sheet behind the sliders icon with every setting the page can change (display, game, assistant, your labels); `sheet/settings.ts`. Setup-only settings (week start, pets, lessons a day, the nightly routine, publishing) are named there, not editable.
- **Mode**: light, dark or auto (follow the device), set in Settings. Stored under its old name `theme` (`checks/ui_prefs.theme`, localStorage `lb-theme`, the `data-theme` attribute).
- **Theme**: one complete look for the board (palette, fonts, shape, icon style, marks, wording, celebration, sound), a folder under `themes/` picked in Settings (`checks/ui_prefs.themeId`; Ember is the default). Never means light or dark; that is the mode. How they work: [themes/README.md](themes/README.md).
- **Slot**: a part of the board a theme fills by picking from a fixed list of renderers in the `themes` package (progress mark, daily and weekly session marks, section headers, flourish, celebration).
- **Progress mark**: the shape that fills as a day's tasks get done, one per day in the week card (a ring in Ember, a moon in Observatory, a row of hearts in Cartridge).
- **Session mark**: the small shape on a habit card for one logged session; a theme picks one for daily habits and a different one for weekly habits.
- **Density**: roomy or compact spacing, a Settings choice separate from the theme (`checks/ui_prefs.density`).
- **Do on / Due by**: the two dates on a task in the UI. Do on (`due_date`) is the day you plan to work on it; Due by (`deadline_date`) is when it has to be done.
- **Tips**: short "how does this work" notes behind an info button, shown only while the board's Tips setting (`checks/ui_prefs.tips`, in Settings next to Mode, on by default) is on. Numbers in them come from `RULES`.
- **Starter tasks**: the few tasks a brand-new, empty board gets once, explaining how lifeboard scores things.

## Board data

- **Countdown** (`countdowns`): a dated event to count down to. In code, `countdownsByKind.big` and `.glance`.
- **Big days**: UI label for countdowns of any kind but `glance` (weddings, trips, birthdays), on Life → Home & Pets and in the Today header. **Glance**: countdowns with kind `glance`, the small ones shown only in the header.
- **Buy list** (`buy_list_items`, code `buyListItems`): things to buy, each with a wait tag (need, love, like, one day) that sets how long it waits before it's ready.
- **Gift ideas** (`gift_ideas`, code `giftIdeas`): ideas per person, marked given.
- **Shop links** (`links` on `buy_list_items` and `gift_ideas`, code `ShopLink`): links research found (url, label, price, image, and an optional short `note` saying why the card is there: Top pick, Budget, Splurge, Used, Review), shown as cards with a picture, up to 8 per item. `image` must be a small `data:` image or an artifact `/_blob/` asset: the published page's content security policy blocks remote images, so a remote URL shows the site's initial instead.
- **Lists** (`list_items`, code `listItemsByKey`): books, films and other lists, grouped by `list_key`.
- **Pantry** (`list_items` with `list_key: "pantry"`, code `PANTRY_KEY`): special ingredients on hand to use up soon, with notes on where they are. Open items are suggestions for recipe planning, never a limit: a recipe shows which it uses, and adding its ingredients to Groceries skips them. Ticking one marks it used. Agents planning meals off the board read the same rows.
- **Groceries** (`groceries`), **Recipes** (`recipes`), **Goals** (`goals`), **Logs** (`logs`): same name in code and UI.
- **Debug log** (`debug_log`): problems the page hit (uncaught errors and its own `[area]` warnings), one doc each, with the names of the owner's last actions and every text the board holds scrubbed out, so a Claude session can debug a live board from its db. No screen shows it. AGENTS.md "Debugging a live board".
- **Snapshot** (`snapshots`): fetched outside data (calendar, conditions) the page shows.
- **Conditions card**: the weather and surf for the profile's place, from `snapshots/conditions`, on Today under "At a glance"; titled with the place, or "Local conditions" without one.
- **Duet**: an owner's own scheduled Claude agent. Tasks show "Send to Duet" only when the profile has a `duet_trigger`. Usually the agent that runs the check-in.

## Tasks and the ring

- **Task** (`tasks`).
- **Committed**: a task counts toward a day once that day arrives with the task due (or it's put on today). Recorded in `tasks.committed_days`; never before the task was created.
- **Ring**: a day's done ÷ the smaller of its pace and committed. Drawn as a ring per day on Today.
- **Pace**: the median tasks you finished on committed days over the last 28 days (3 to 8; 4 for a new board). Fixed for each day when it starts; the ring closes at it.
- **Bonus**: tasks on today past what is left of the pace, and the backlog. They never count against the ring.
- **Overflow**: tasks finished past a full ring. Each adds a little Growth, drawn as a second arc on the ring.
- **Commit lock** (`checks/ui_prefs.commitLock`): how long after a task lands on today you can still move it off without it counting as missed.
- **Age**: days since a task was first committed. Pushing it later never resets it.
- **Overdue / Slipped / Moved / Done late**: what a missed task became (SPEC.md, Ring %).
- **Frozen day** (`day_results`, code `dayResults`): a day before today as it closed: its ring, blight and the age of the oldest task finished on it, written once by the board. The game and the ring card score a frozen day from it, never from the tasks (SPEC.md, Days and the board log).
- **Board time**: the time zone the board's days follow, kept as a history in `checks/profile.zones` (`[{ tz, from }]`). It follows the device's zone; past instants keep the zone they were lived in.
- **Dusk warning**: from `tide.warnAt` (evening, board time), a ring that isn't full yet shows "N left today" and what ending the day as it stands would cost; red from `tide.lastChanceAt`.

## Ecosystem

- **Ecosystem**: the 3D scene the ring grows (`src/packages/ecosystem`). One name in code, files, docs and UI.
- **Habitat**: not a lifeboard term (it reads like "habit"); say Ecosystem.
- **Growth**: what a day's ring earns; it moves the current biome through its phases. Rules: SPEC.md.
- **Biome**: one stage of the Ecosystem (e.g. a seagrass lagoon), listed in the board's `biomes.json`. Each has **phases**; finishing the last saves a **diorama** to the Collection.
- **Phase scenery** (`biomes.json` `phases`): what each phase adds to the scene: a size (how far the floor and camera step out), an optional landmark, and two or three kinds of scenery, each with a fill mode. **Space**: the share of the floor a biome keeps open. Rules: SPEC.md, "How a phase looks".
- **Landmark**: one large scenery piece that rises out of the ground when its phase is reached and sinks if the phase is lost.
- **Fill mode**: how a kind of scenery fills its phase as Growth comes in: **field** (a carpet of many small instanced pieces that starts tiny and grows to full), **scatter** (pieces appear one by one), **cluster** (pieces grow outward from one spot) or **landmark**.
- **Resident** (records in `residents`): a 3D creature living in the Ecosystem, in the biome it settled in. It has its own id, so two of one species are two residents. **Rarity**: common, rare, exotic.
- **Arrival**: the new species the daily routine adds to the current biome's pool on the night before each week starts, as rare as the best egg hatched that week (none while bleached). It reaches the scene by hatching from an egg (SPEC.md, Daily egg).
- **Egg**: the daily egg. One is laid each day with tasks committed (none while bleached); it hatches when the day's ring fills and is lost if the day ends short. Its rarity (common, rare, exotic) is fixed before the day starts.
- **Hatch**: an egg becoming a resident on a full ring.
- **Juvenile**: a hatched resident, shown small until it has been fed on seven days.
- **Trinket**: what a hatch leaves in the scene when its biome already has eight residents.
- **Pool**: the species a biome's eggs can hatch (the biome's creatures in `models/roster.json`). **Fresh** species: ones no resident (of any biome, living, moved on or dead) has been yet; the daily routine keeps `pool.*` of them per rarity.
- **Riddle** (`checks/riddles`): a line the daily routine writes about the next phase (or the next biome) that hints and never names. The Ecosystem shows it as a bottle marker; the board log shows it as a hint line.
- **Hunger**: hungry days in a row, shared by every resident living in the current biome: a finished day with the ring short adds one, a full ring clears it (SPEC.md, Residents).
- **Moved on**: a resident that left because hunger reached `resident.leaveAt` days. Final; its record is kept (SPEC.md, Residents). **Leaving**: moving on or dying, as the scene plays it.
- **Hard mode** (`checks/ui_prefs.hardMode`): an opt-in switch in Settings. With it on, a resident that would move on **dies** instead. Kept as a history, so a switch counts from the next board day and never changes the past (SPEC.md, Residents).
- **Died**: a resident that left in Hard mode. Same timing and finality as moving on; it leaves a memorial.
- **Memorial**: what a death leaves in its biome's scene for the rest of the biome: an empty shell under water, a fallen feather in the air, small bones on land.
- **Resident card**: the dialog a tap on a resident (in the scene or the Collection) opens: its name and the one before, stats, mood, and your note (`residents.note`). **Days with you**: board days from its arrival to today, the day it left, or the day its biome finished, both ends counted.
- **Board log**: short lines about what the game did each day (good, warning, loss, hint), derived by `deriveGame`, never stored as a collection. The last 14 days go to `checks/game_status.log`; the Today tab shows the newest under the Ecosystem. Not the **Logbook** (Grow → Habits), which lists garden and Ecosystem milestones.
- **Push**: moving an open task off a day it was committed to. Counted per task (`pushCount`); never resets its age.
- **Growth loss**: Growth a bad day takes back when it closes (a ring under `tide.lossBelow`, or heavy blight). It can cost a phase, never a finished diorama.
- **Murk**: haze from overdue tasks and, less per task, pushed ones. **Blight**: biome-specific growth from tasks neglected `tide.blightAfter`+ days. **Bleaching**: the scene greys out after a long run of low rings (`bleach.*`). All three reverse. Thresholds: SPEC.md, "Murk and blight".

## Garden

- **Garden**: the habits card's game: one **plot** per habit, one plant at a time in each plot.
- **Habit** (`habits`). **Habit session** (`habit_sessions`, code `habitSessions`): one logged session of a habit on a date. A session logged after its week counts only with an exception (reason + evidence); the rest are `voidHabitSessions`.
- **Floor**: the fewest sessions a week (or day) that keeps a habit's plant alive. **Target**: the number you're aiming for. Beating it earns rarer seeds.
- **Seed**: the next plant for a plot, its rarity set by how the last one did.
- **Gen**: which plant of its plot a plant is (0 for the plot's first). A 3D plant model is matched to its plot by `plot` + `gen`.
- **Pressed plant**: a finished plant (bloomed or withered), kept in the Collection.
- **Collection**: Grow → Collection: dioramas and pressed plants (notes on them in `keepsakes`); each diorama lists its biome's residents and scenery. Not a db collection.
- **Game start** (`game_state`): the day the game began.

## Lessons

- **Source** (`sources`): a book, video, article, talk or note that lessons are made from (the `lesson-make` skill).
- **Lesson** (`lessons`, answers in `lesson_answers`): one short card from a source, resurfacing on a spaced schedule. Its **ladder** is the sequence of formats it climbs as you get it right.
- **Feeding**: one deck of lessons; a day has a few, spread across waking hours. Answering them feeds the Ecosystem's creatures; it never changes growth or points.

## Memory

- **Memory view** (Grow › Memory, `src/packages/ui/grow/memory.ts`): Claude's memory as the `memory-sync` skill last copied it to the board, with **Notes** (a list by store and a reader), **Map** (links between notes, clustered by store) and **Review** (cleanup ideas and the owner's edit requests). The page never reads or changes memory itself.
- **Store** (`memory_notes.store`): where a note lives: `account` (Claude's memory across claude.ai), `project:<name>` (a claude.ai project's memory) or `claude-code:<repo>` (Claude Code's memory for a repo, on the owner's computer). Only a run that can reach a store syncs it or changes it.
- **Title only**: a note whose folder isn't opted in (`checks/memory_sync`), synced with `body: null`, because anyone the board is shared with can read its database. Health and money start this way.
- **Casual note** (`memory_notes.kind: "casual"`): one Claude may know but the owner doesn't want to curate; it never gets cleanup ideas.
- **Cleanup idea** (`memory_suggestions` with `kind: "cleanup"`): a duplicate, contradiction or stale line the weekly memory review found. The owner keeps or dismisses it, like a Rule idea; a kept one is applied by the next run that reaches its store. An **edit request** (`kind: "edit"`) is the owner's own Suggest an edit.

## Agents and jobs

- **Lifeboard Break**: an optional tray app for Linux, Windows and macOS (`break/desktop/`, Electron; skill `break-setup`) that covers every screen with the board during timed breaks. A break ends by **done** (time up or the page's `done()`), **skip**, **postpone** ("N more min") or **escape** (the shortcut); each end is a `logs` row with `kind: 'break'`.
- **Watch app**: a watch-only Apple Watch app of a board's own, made by the `watch-app` skill from `watch/starter/` into `watch/apps/<id>/` (never committed to the public repo). A **cue** is one step of its **routine** (a name, a length and the tap that starts it); a **refresh** rebuilds and reinstalls it before the free account's 7-day signing runs out (`watch/tools/refresh.sh`).
- **Skill**: an agent instruction set in `.agents/skills/`, named for its job (`lifeboard-setup`, `lesson-make`, …). Claude Code finds them through `.claude/skills`.
- **Daily routine**: the nightly scheduled task (template `.agents/skills/daily-routine/schedule.md`, registered by `lifeboard-setup`) that runs the `daily-routine` skill in a board copy. It reads the board's queue and builds only what is queued (biome, scenery, species for the pool, plants, the riddle); on the night before the week starts it also makes the week's arrival and writes the week's summary. It publishes the models when the board's settings pre-approve it (AGENTS.md "This board's settings"). Rules: SPEC.md, "Daily routine".
- **Queue** (`checks/game_status.queue`): what the board needs the daily routine to build, worked out by the board on every load (`boardQueue`). `empty` means the routine stops after one read.
- **Nudge** (`checks/game_status.nudge`): what can still be done today (ring, egg, hunger, habits on their last chance), for a Claude session that nudges the owner off the board (skill `board-nudge`, used by a check-in).
- **Check-in** (skill `check-in`): an agent's regular pass over the board and the owner's connections: carries out the owner's taps on suggestions, adds suggested tasks, keeps any list of its own in step with the board, then says what is due soon and offers the **short version** (a brief summary and a nudge) or the **full version** (the board task by task, changing only what the owner says). The board is the only task list.
- **Connection** (`checks/connections`): a service a check-in may read besides the board, by kind (`mail`, `calendar`, `messages`, `tasks`, `notes`, `other`) with the owner's label for it. `proposed` = a check-in noticed it and asked; only `active` ones are read; `off` = never ask again.
- **Origin key** (`tasks.origin_key`): where a check-in suggestion came from, `<connection kind>:<stable id>`; one task per key. Tapping a suggestion done or dismissing it leaves a `suggestion_done` / `suggestion_dropped` log with the key, so it isn't suggested again.
- **Weekly run**: retired name of the daily routine (skill `weekly-visitor`, once a week). A task registered under it still runs, as a week-start night, until `lifeboard-setup` re-registers it.
- **Widgets**: the owner's iPhone Home and Lock Screen widgets (Today, Habits), built in the board's theme from `widgets/` by `pnpm widgets <theme>` and published by the `widget-setup` skill. They show a snapshot (data.json) that a scheduled task republishes; the board pokes that task when today's tasks or this week's sessions change, only when the profile has a `widget_trigger`.
- **Creature make** (`creature-make`): the pipeline run that makes one new species (brief → build → animate → verify → ship). Called by the daily routine.
- **Pipeline**: the chain of skills that turns a spec into a shipped 3D model (brief → build → animate or grow → verify → ship). Map: [models/pipeline.html](models/pipeline.html); stages: [models/README.md](models/README.md).
- **Golden**: a kind's reference model (`golden` in `models/<kind>/qa_calibration.json`). Its judge-panel scores anchor the judges and set the bar a new model must reach.
- **Judge panel** (gate `judge-panel`): fresh AI judges that score a model's renders against the golden; the kind's pass rule turns their scores into a verdict. Run by `model-verify`.
- **Page-test** (gate `page-test`): a creature loaded into the real Ecosystem page in headless Chromium before it ships (`models/shared/tools/page-test.ts`).
- **Run ledger**: one pipeline run's record and budget (`models/shared/tools/ledger.py`, saved in `models/out/runs/<run>.json`): every build and judge round counts against it, and a run stops when it is spent. Details: [models/README.md](models/README.md), "Run ledger".

## Code structure

- **Package**: a folder under `src/packages/` whose root files are its public entry points; subfolders (`lib/`) are private. See [ADR 0001](docs/adr/0001-modernize-typescript-deep-modules.md).
- **Entry point**: a root file of a package; the only thing other code may import.
- **Seam**: the public interface a test exercises.
- **Eval**: a fixed input (a **case**) fed to one skill in a throwaway sandbox, then graded by script checks plus a short LLM rubric (`evals/README.md`). Costs tokens, so it is not in `pnpm verify`. The judge-panel goldens grade 3D models; evals grade skills whose output is data.

## Code terms (ui package)

- **Board model** (`model`, built by `buildBoardModel`): everything the views read, rebuilt from the store's docs on every change. Its row types (`BoardTask`, `BoardHabit`, …) derive from the db docs.
- **View state** (`viewState`): what the page shows now: tab, selected day, open sheet, sub-views. Not saved to the db.
- **Board prefs** / **device prefs**: UI choices saved per board in `checks/ui_prefs`, so every device matches (theme, mode, density, sound, Ecosystem, Always show names, Garden, Tips, commit lock, voice on new tasks, assistant speeds, Hard mode), or per browser in localStorage (folds, list sorts). A board pref change is written on top of the value the db holds, read just before (`store.rewrite`), so a device with a stale copy changes only its own key. See `shared/prefs.ts`.
- **Redraw registry** (`shared/redraw.ts`): `render` / `scheduleRender` without importing the render loop, so views and actions avoid import cycles.
- **Quick add** (`parseQuickAdd`): the sheet's one-line task box; reads a date, time and repeat out of plain text.
- **Repeat preset** (`REPEAT_PRESETS`, `ruleForPreset`): an entry in the sheet's Repeats menu and the recurrence rule it starts from.
- **Grocery aisle** (`GroceryAisle`, `guessAisle`): the section a grocery is filed under; guessed from its name.
- **List kind** (`ListKind`, `listKindsFor`): one list on the Lists tab (built-in, or one per extra `list_key`).
- **Run write** (`runWrite`): every db write from the UI; shows the toast with Undo and reports failures.
- **Lesson run** (`lessonRun`): the open lesson deck and the current card.
