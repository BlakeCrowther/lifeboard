---
name: morning-briefing
description: Write the owner's spoken, podcast-style morning news briefing (the news mix they chose, their segments, a how-things-work fun fact and an optional closing quiz), with every news claim backed by two named sources, then turn real follow-up questions into a few lesson cards. Use when the owner asks for the morning briefing, today's episode or the morning podcast.
---

# Morning briefing

A short spoken briefing the owner listens to over breakfast or on the way out: a daily news podcast, but their own. Concise and carefully chosen: fewer stories, done well. Spoken aloud when the agent has a voice; read otherwise. Either way the script is written to be heard.

## 0. Target board and profile

The owner's live lifeboard artifact (see `break-setup` for how to pick it). Never hardcode its URL in this repo. Only the fun-fact log, the profile and, on follow-up mornings, lesson cards touch the board.

Read `checks/briefing_profile` (the board data tool, as `lesson-make` does). Shape of `value`:

```json
{
  "minutes": 10,
  "news_mix": "<world, country: <name>, local: <place>, a mix in the owner's words, or \"no preference\">",
  "segments": [
    { "name": "technology", "angle": "<one line in the owner's words>" }
  ],
  "sources": "<outlets to lean on and how to balance them, or \"no preference\">",
  "fun_fact_topics": ["<topic>", "..."],
  "quiz": true,
  "lesson_cards": "show_first",
  "updated_at": 0
}
```

- `minutes` sets the length, at about 130 spoken words a minute (10 minutes is about 1,300 words). Default 10.
- `news_mix` is what the news part covers: world news, the owner's country, local news for a place, or a mix ("mostly country, some local"). `"no preference"` means world news.
- `segments` are what comes after the news, each a name and one line of angle ("sport: just results, no transfer gossip"). Default: technology (real progress, credible risks and forecasts, in plain words) and nothing else.
- `sources` are outlets to lean on and how to balance them. They are never the only outlets allowed: use any other credible outlet a story needs. `"no preference"` means wire services and major public broadcasters, balanced across the political spectrum.
- `fun_fact_topics`: the categories the fun fact rotates through. Default: engineering, space, biology, psychology, economics, power and infrastructure, history of inventions.
- `quiz`: one closing question about the fun fact. Default `true`.
- `lesson_cards`: `off`, `show_first` (show the cards and add them after a yes; the default) or `just_add`.
- Wording follows the board's Voice (GLOSSARY "Voice"); the briefing has no style setting of its own. Facts, names and numbers stay exact.
- Read the owner's name from `checks/profile` to greet them, if it is set. Never ask for it here.

If there is no profile, ask once, in one message before writing, and offer the defaults so "just go" is a full answer: "Before your first briefing: how long should it be? Ten minutes by default. What mix of news do you want: world, your country, local, something else, or a mix? After the news, which segments, such as tech, science or sport? Any outlets you trust most? I'll still use others when a story needs them. I'll end with a quiz question on the fun fact, and offer lesson cards when you ask follow-up questions, unless you'd rather not." Save what was answered and the rest as `"no preference"` (or the default) with `set` and an `updated_at` in ms. Country or local also asks which one, if the owner didn't say.

If the profile lacks a field, ask only for that one, in one line before writing, and save it with `update` and `if_version` from your read, sending the whole `value` with the field added and a fresh `updated_at`. If the owner has already said they want none, save `"no preference"` without asking. The owner can change any of them any time by asking; save the change the same way.

## 1. Format (speakable, no markdown in the spoken part)

Open with the date (and the owner's name, if set) and a one-line roadmap. Then:

1. **The news**, from `news_mix`: the top story there, plus one quick world headline only if it is big and the mix isn't already world news.
2. **Each segment** in `segments`, in order, following its angle. Give the owner something they could say to a friend.
3. **How things work:** a fun fact from the next topic in `fun_fact_topics`, ending with a one-sentence version they could tell a friend. Read the log first so nothing repeats.
4. **Quiz** (if `quiz`): one closing question about the fun fact.

Close with what to watch next.

## 2. Sourcing rules

These hold whatever the profile says:

- Every news claim needs at least two named sources saying similar things.
- Lean on the outlets in `sources`, and use any other credible outlet a story needs.
- Say aloud when sources disagree or only one covers something.
- Prefer primary documents. If only search summaries were read, say so in the notes.
- When a story is about the company that makes the agent writing the briefing, say so.
- Mark claims that outside experts haven't checked as unverified in the script.

## 3. Fun-fact log

The `fun_facts` collection (`src/packages/db/lib/schemas.ts`; optional, the page doesn't read it yet): one doc per episode, id = the day (`YYYY-MM-DD`), fields `day`, `category`, `fact`, `one_liner`.

- Before choosing, list every doc and pick a category not used recently and a fact not told before.
- After the episode, write today's doc with `set`, path `fun_facts/<day>`.
- If the board can't be reached, say so, keep the entry at the bottom of the episode file, and tell the owner to add it later.

## 4. Lesson cards (only after follow-up questions)

Skip this when `lesson_cards` is `off`. Most mornings add no cards. Only when the owner follows up on the episode with real questions (by voice after the episode, or in chat) do the questions become cards, the way `language-story` turns stuck points into cards. Skip it if the owner just listens, or asks one passing question.

- Be very selective: 1 to 3 cards for the whole morning, never more (the briefing runs every day, so even one is fine), and only for what the owner asked about or got wrong, not the whole episode. Skip anything the owner already knew and trivia they didn't care about.
- One idea per card. Name the chapter `YYYY-MM-DD: <fact title>`.
- Source: one shared source, `sources/how-things-work` (type `note`, ladder `["recall","apply"]`, intervals `[1,3,7,14]`). Create it the first time, then reuse it.
- Rows: follow `lesson-make` steps 5 and 6 (a `recall` prompt with a blank and a short answer, plus an `apply` prompt; `lessons/how-things-work-<nn>`, continuing the numbering). Validate them before writing.
- With `show_first`, show the cards and add them after a yes. With `just_add`, add them and say so. Mention in the episode file which cards were added.

## 5. Process

1. Read the profile (asking only what's missing) and the fun-fact log.
2. Search today's news for the `news_mix` and each segment. Check each claim against at least two outlets.
3. Write the script to the profile's length. Put sources and caveats after it, clearly marked as not for reading aloud.
4. Save it as `morning-briefing/YYYY-MM-DD.md` wherever the agent keeps files for the owner (with Claude in a project: the project files), or give it in the chat if there is nowhere. Write the log entry.
5. After any follow-up questions, apply section 4.

Don't set up any schedule unless the owner asks.
