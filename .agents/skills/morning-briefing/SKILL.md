---
name: morning-briefing
description: Write the owner's spoken, podcast-style morning news briefing (the news mix they chose, their segments, a "Learn something new" part on how something works, and an optional closing quiz), with every news claim backed by two named sources, then suggest a few lesson cards from the owner's questions (during or after the episode) and missed quiz answers. Use when the owner asks for the morning briefing, today's episode or the morning podcast.
---

# Morning briefing

A short spoken briefing the owner listens to over breakfast or on the way out: a daily news podcast, but their own. Concise and carefully chosen: fewer stories, done well. Spoken aloud when the agent has a voice; read otherwise. Either way the script is written to be heard.

## 0. Target board and profile

The owner's live lifeboard artifact (see `break-setup` for how to pick it). Never hardcode its URL in this repo. Only the learn log, the profile and, on follow-up mornings, lesson cards touch the board.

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
  "show_answers": false,
  "updated_at": 0
}
```

- `minutes` sets the length, at about 130 spoken words a minute (10 minutes is about 1,300 words). Default 10.
- `news_mix` is what the news part covers: world news, the owner's country, local news for a place, or a mix ("mostly country, some local"). `"no preference"` means world news.
- `segments` are what comes after the news, each a name and one line of angle ("sport: just results, no transfer gossip"). Default: technology (real progress, credible risks and forecasts, in plain words) and nothing else.
- `sources` are outlets to lean on and how to balance them. `"no preference"` means wire services and major public broadcasters, balanced across the political spectrum.
- `fun_fact_topics` (an old name, section 3): the categories "Learn something new" rotates through. Default: engineering, space, biology, psychology, economics, power and infrastructure, history of inventions.
- `quiz`: one closing question about what they learned. Default `true`.
- `lesson_cards`: `off`, `show_first` (the default) or `just_add` (section 4).
- `show_answers`: whether suggested cards show their answers straight away (section 4). Default `false`: one question at a time, the answer after a try. Never asked for; change it only when the owner asks.
- Wording follows the board's Voice (GLOSSARY "Voice"); the briefing has no style setting of its own. Facts, names and numbers stay exact.
- Read the owner's name from `checks/profile` to greet them, if it is set. Never ask for it here.

If there is no profile, ask once, in one message before writing, and offer the defaults so "just go" is a full answer: "Before your first briefing: how long should it be? Ten minutes by default. What mix of news do you want: world, your country, local, something else, or a mix? After the news, which segments, such as tech, science or sport? Any outlets you trust most? I'll still use others when a story needs them. I'll end with a quiz question on what you learned, and suggest lesson cards on anything you stop to ask about or miss, unless you'd rather not." Save what was answered and the rest as `"no preference"` (or the default) with `set` and an `updated_at` in ms. Country or local also asks which one, if the owner didn't say.

If the profile lacks a field, use its default for today's episode and ask for it in one line at the end, so the briefing never waits on a question. Save answers as `language-story` section 0 does: `update` with `if_version`, the whole `value` with the field added, `"no preference"` saved too, and never asked again unless the owner brings it up.

## 1. Format (speakable, no markdown in the spoken part)

Open with the date (and the owner's name, if set) and a one-line roadmap. Then:

1. **The news**, from `news_mix`: the top story there, plus one quick world headline only if it is big and the mix isn't already world news.
2. **Each segment** in `segments`, in order, following its angle. Give the owner something they could say to a friend.
3. **Learn something new:** how something works, from the next topic in `fun_fact_topics` (how the power grid keeps supply and demand matched, say), ending with a one-sentence version they could tell a friend. Call it "Learn something new" aloud and in the episode file. Read the log first so nothing repeats. Tell the whole lesson before any question on it: the quiz and the cards test what it taught, so never cut it to a line or skip it.
4. **Quiz** (if `quiz`): one closing question about what they learned. Ask it and wait for the owner's try (or "no idea") before giving the answer, then say what was right and fill in the rest. A miss is noted for section 4.

Close with what to watch next.

**On a voice call,** a long message may be shortened before it is read aloud, so a lesson sent in one post with the news and the quiz can shrink to a sentence. Give "Learn something new" in a turn of its own, short enough to be read whole, and hold the quiz for the next turn. If the lesson was cut short or skipped, explain it before asking.

The owner can stop the episode anywhere to ask something. Answer it, note the question and the part it came from for section 4, and pick up where you left off.

## 2. Sourcing rules

These hold whatever the profile says:

- Every news claim needs at least two named sources saying similar things.
- Lean on the outlets in `sources`, and use any other credible outlet a story needs.
- Say aloud when sources disagree or only one covers something.
- Prefer primary documents. If only search summaries were read, say so in the notes.
- When a story is about the company that makes the agent writing the briefing, say so.
- Mark claims that outside experts haven't checked as unverified in the script.

## 3. Learn log

The part was once called the fun fact, and its stored names keep that wording so existing boards' logs and profiles still read: the `fun_facts` collection, the profile's `fun_fact_topics` and the lesson source `how-things-work`. Never rename or copy them.

The `fun_facts` collection (`src/packages/db/lib/schemas.ts`; optional, the page doesn't read it yet): one doc per episode, id = the day (`YYYY-MM-DD`), fields `day`, `category`, `fact`, `one_liner`.

- Before choosing, list every doc and pick a category not used recently and a fact not told before.
- After the episode, write today's doc with `set`, path `fun_facts/<day>`.
- If the board can't be reached, say so, keep the entry at the bottom of the episode file, and tell the owner to add it later.

## 4. Lesson cards (from the owner's questions and misses)

Skip this when `lesson_cards` is `off`. Cards come from where the owner got curious: a question they stopped the episode to ask (section 1), or one they asked after it, by voice or in chat, about any part of the episode. One real question is enough. A missed quiz answer can join its topic's card as one more question, or be a card of its own. Many mornings there are none.

- Not a card: what they already knew, trivia they didn't care about, and questions about the briefing itself (a source, a name they misheard, a repeat).
- One card per topic, so cards don't pile up. Three questions about how a heat pump works make one card, not three.
- At most 3 cards for the whole morning. With more topics than that, keep the ones the owner asked about most.

**The questions.** Never ask what something is called, and don't let a question give its answer away. Mix these kinds:

- Why or how: "Why does a heat pump use less power than an electric heater?"
- Compare: "How is a heat pump different from an air conditioner?"
- Apply: "Where would you notice this in real life?"
- Explain it simply: "Teach this to a friend in two sentences."

Word them to be heard: plain questions, no `___` blank, choices or symbols that are hard to say.

**Writing the card.** Rows follow `lesson-make` steps 5 and 6 (ids `lessons/how-things-work-<nn>`, continuing the numbering; validate before writing), with these differences:

- Rungs: one or two `recall` (why, how or compare), then one `apply` (apply or explain it simply). The page asks the next one each time the owner gets the card right, so they meet the topic from a new side as it climbs.
- A recall `answer` is the reason in one short sentence, not 1 to 3 words: the owner judges typed answers (SPEC "Typed recall answers are reviewed").
- `due` is tomorrow, not today: the owner has just been over it.
- Chapter: `YYYY-MM-DD: <topic>`.
- Source: one shared source, `sources/how-things-work` (type `note`, ladder `["recall","apply"]`, intervals `[1,3,7,14]`). Create it the first time, then reuse it.

**Offering them.** Ask, don't tell: the owner tries to recall before hearing an answer, because seeing both at once makes a card feel known when it isn't. This replaces `lesson-make`'s list with answers. Asking first is for the quiz and the cards only: it never skips or replaces the lesson (section 1).

- Say how many cards you have, then take them one at a time, and each card's questions one at a time. Ask only the question and wait for a try (or "no idea"), then give the answer and what they missed. After a card's last question, ask whether to keep it. A right answer here doesn't rule the card out: they have only just heard it.
- Not in the mood to try: give only the questions, in one message, and ask which cards to keep. "Show me the answers", or `show_answers` `true`, gives questions and answers together in one message.
- With `show_first`, every card is offered this way and added only after a yes. With `just_add`, add the cards built only from the owner's own questions and name their questions; only a card holding a missed quiz answer is offered, and it waits for a yes.
- In the episode file, list only the questions of the cards added.

## 5. Process

1. Read the profile (asking only what's missing) and the learn log.
2. Search today's news for the `news_mix` and each segment. Check each claim against at least two outlets.
3. Write the script to the profile's length. Put sources and caveats after it, clearly marked as not for reading aloud.
4. Save it as `morning-briefing/YYYY-MM-DD.md` wherever the agent keeps files for the owner (with Claude in a project: the project files), or give it in the chat if there is nowhere. Write the log entry.
5. After the episode, apply section 4.

Don't set up any schedule unless the owner asks.
