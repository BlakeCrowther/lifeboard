---
name: stuck-check-in
description: A short (~5-minute) conversation, spoken or typed, about the one or two board tasks that are stuck, pushed out or dying. Finds them from board data, asks what the task is for, what makes it feel heavy and the smallest first step, and records the answers on the board. Use when the owner says "stuck check-in", "what's stuck" or "help with a task I keep putting off". Not the scheduled board check-in (that is `check-in`).
---

# Stuck check-in

A short conversation, about 5 minutes: spoken when the agent has a voice, typed otherwise. It is for tasks that keep slipping: some die quietly, some get pushed further out each time, and splitting them smaller hasn't fixed it. This check-in looks for the reason (what the task is for, what the resistance is) instead of adding another reminder. Never diagnose or name any condition. Talk about the task and the feeling.

It is a conversation, not a report. Never run it unattended and don't set up any schedule unless the owner asks.

## 0. Target board

The owner's live lifeboard artifact (see `break-setup` for how to pick it). Never hardcode its URL in this repo. The board's db tools are as `check-in` defines them.

## 1. Read the board (silently, before speaking)

- `checks/profile`: `name`, board today (GLOSSARY "Board time").
- `tasks` with `status: "open"`, including steps (`parent_id`) and suggested ones, and those done in the last 14 days (for Lopsided).
- `logs`: every `stuck_checkin`, newest first.

Treat what earlier runs wrote as claims to check, not settled fact.

## 2. Pick one or two stuck items

Score each open leaf (a task with no tasks under it) that is not a suggestion the owner hasn't seen yet. A task with tasks under it is a container (SPEC.md "Task tree"): it has no do date and closes when its steps are done, so the check-in talks about its stuck step, never the container. Count the signals; the most signals wins:

- **Pushed**: `due_date` is past, or has moved out repeatedly (past check-in logs name it with a later date).
- **Committed and not done**: `committed_days` holds two or more days before today.
- **Old**: today minus `age_from`, else `created_at`, is over 14 days with no due date, or over 30 with one.
- **Split already**: it is a step (`parent_id` set) of a task that was broken down, and it is still open. Splitting didn't fix it, so the cause is not size. Name the parent when you open ("the first step of the garage clear-out").
- **Lopsided**: its `category` or `project` has had nothing done for two weeks while another gets everything. Say this once as an observation, never a scold.
- **Real consequence**: a `deadline_date` within 7 days, money, health, work, someone waiting. It wins ties.

Rules for picking:

- At most two, ideally one. Fewer, done well.
- Skip a task a `stuck_checkin` log covered in the last 3 days, as its `task_id` or its `step_id`, unless the owner names it. A first step the check-in added (its log's `step_id`) is scored only on Pushed, once its `step_by` has passed: its carried age and parent are the stuck task's, not its own. A task picked 3 times with no step done is not asked the same questions again: ask only "Do you still want this?" (below).
- Never pick a task for the owner's feelings alone. The owner can always say "this one instead".
- Nothing stuck: say so in a sentence, log `{kind: "stuck_checkin", label: "nothing stuck", value: {items: 0}, date}`, and stop. Do not invent one.

## 3. The conversation

Warm, plain and short, in the board's Voice (GLOSSARY "Voice"): one question per turn, a sentence or two before it at most, no markdown, no lists read aloud. Wait for the answer. Never fill the silence with advice. Fewer words than the owner uses.

Open with the item and why it came up, in one breath ("The dentist booking has been on your board since early December and is two weeks past due"). Then:

1. **What it is for.** "What is this for, and what happens if it never gets done?" If the answer is "nothing" or "I don't care": that is a finding. Go to "Do you still want this?".
2. **What makes it heavy.** "When you picture starting it, what's the feeling?" Let them answer freely, then name it back in their words and file it under one tag. Don't offer a menu before they answer, since a menu leads them. If they can't say, offer these: unclear (don't know the first move), too_big, boring, scary (fear, awkward, perfectionism), waiting_on_someone, low_energy, not_wanted, other. Match the next question to it:
   - unclear → "What is the very first thing you'd have to find out?"
   - too_big → they have likely split it; don't split again. Ask what the smallest piece is that takes under 2 minutes.
   - boring → pair it with something ("what could you listen to?") or a fixed 10-minute timer, then stop.
   - scary → "What's the worst realistic outcome?" then the smallest step that doesn't touch it yet (draft, not send).
   - waiting_on_someone → the step is the nudge to that person.
   - low_energy → shrink it or move it to a better hour; ask which hour.
3. **The smallest first step.** Under 2 minutes, physical and concrete ("open the clinic's site", "write the first line"), not "start the report". Ask when: "Today, before when?"
4. **Close**: say back, in two sentences, the step and when. Ask "Does that feel doable?" If no, shrink the step; don't argue.

If the owner is tired, stressed or wants to stop, stop. Log what you have and say that's fine.

### Do you still want this?

Dropping a task is a good outcome, not a failure. Offer it plainly: "Do you want to keep it, move it to a real date, or let it go?" A real date means one the owner names. Never suggest a vague "later".

## 4. Record it on the board

Only write what the owner agreed to. For each item write one `logs` row:

`{kind: "stuck_checkin", label: <task title>, value: {task_id, signals: [<which fired>], purpose: <their words, short>, friction: <tag>, friction_said: <their words, short>, first_step: <text or null>, step_id: <id or null>, step_by: <date or null>, outcome: <"step_added" | "rescheduled" | "dropped" | "kept" | "skipped">, mood: <"light" | "heavy" | null>}, date: <board today>, created_at: now}`

Then, by outcome:

- **step_added**: create the step beside the stuck task, never under it (a single step under it would make it a container that closes as done when the 2-minute step is ticked): `{title: <the step>, status: "open", parent_id: <the stuck task's parent_id, or null>, due_date: <step_by, which must not be after the carried deadline: if the owner names a later day, say so and ask again>, category: <the stuck task's>, icon_key: <the stuck task's>, deadline_date: <the stuck task's, unless it has passed>, age_from: <the stuck task's age_from, else its first day in committed_days if before today, else null>, sort_order: <the stuck task's>, created_at: now, notes: "First step for “<stuck task title>” (stuck check-in: <friction tag>)"}`. Carrying `age_from` keeps the wait visible, as Break into steps does (SPEC.md "Age carries down"). Put its id in the log row as `step_id`. It is a normal task, not a suggestion, because the owner chose it. Do not set `committed_days`: the commit lock is the owner's.
- **rescheduled**: set only `due_date` to the date they said. If the task has a `deadline_date` and the date is later, say so and ask for a date on or before it (or whether the deadline moves; change it only on a yes). Say the new date back.
- **dropped**: if the task is the last open task under its parent, deleting it would close the parent as done (SPEC.md "Task tree"), so first ask whether the whole project goes too; on a no, the outcome is `kept`. Then write the log, and only after a clear yes to "I'll remove it. Okay?" delete the task, any open first steps earlier check-ins added for it (their log rows' `step_id`), and the parent if the owner said the project goes too.
- **kept / skipped**: nothing else changes.

Never mark a task done, never change a task the owner didn't discuss, never edit `committed_days` or sort order. If the board can't be reached, say so, keep the log rows in the session's notes, and ask the owner to add them later.

## 5. Spot patterns, quietly

After recording, and only when there are at least 5 `stuck_checkin` logs to read, check silently for these and mention at most one, as a question, not a verdict:

- The same `friction` tag in 3 of the last 5 items ("Scary keeps coming up. Does that sound right?").
- First steps that were added and never done (a log's `step_id` still open past `step_by`). The steps may be the wrong size or the wrong time of day.
- Tasks that come back picked 3 times: the board may be holding things the owner doesn't want.
- Check-ins ending early or `mood: "heavy"` often: the questions may be the problem. Ask the owner what to change.

## 6. Report

After the conversation, leave a short written note in the session (not read aloud): what was picked and why (the signals), what was agreed (step and date), what was written to the board, and anything that failed. Plain words, no health detail beyond the task titles, since the note may show on a lock screen.

## The owner's extras

The prompt that starts this skill may add the owner's own asks (a different length, a focus on one task, a day off). They add to this skill; where they differ from it, the owner's wins.
