---
name: language-story
description: Run an interactive story or audio-style episode in the language the owner is learning, pitched at their level, and at the end offer to turn what they missed or asked about into lifeboard lessons. Works for any language. Use when the owner says "tell me a story in <language>", "practice <language>", "language podcast", "interactive episode", or asks to review what they got wrong after a story.
---

# Language story

A short interactive story or podcast-style episode in the language the owner is learning. The agent narrates and plays the characters, the owner answers in the target language (or asks for help), and the episode ends by offering to put the owner's gaps into the lessons pool, where spaced review takes over. Practice first, flashcards only for what actually tripped them up.

## 0. Learner profile

Read `checks/language_profile` on the live board (the board data tool, as `lesson-make` does). Shape of `value`:

```json
{
  "language": "<target language>",
  "level": "A2",
  "native": "English",
  "interests": ["food", "travel"],
  "dialect": "<a region or variety, or \"no preference\">",
  "style": "<e.g. formal, casual, slangy, or \"no preference\">",
  "help": "gentle",
  "corrections": "<recap, light or every, or \"no preference\">"
}
```

- `level` is a CEFR level (A1 to C2) or plain words ("beginner").
- `help` is `gentle` (hints and translations on request) or `immersive` (target language only, gestures and rephrasing). It covers hints only; `corrections` covers mistakes. An older profile's `coach` reads as `gentle` with `corrections: "every"`.
- `corrections` is how much to correct the owner's mistakes during the story: `recap` (none mid-story, all of them in the recap), `light` (fix only a slip that changes the meaning, in one line) or `every` (fix every slip in one line as it happens). `"no preference"` means `recap`. Every slip still goes in the recap whatever the level.
- `dialect` is the regional variety to speak. `style` is the register of the stories and of what the owner learns: `formal`, `casual`, `slangy` or the owner's own words. Either can be `"no preference"`; section 2 says how they are used.
- If there is no profile, ask the questions above in one message, offer defaults, and save the answer with `set` and an `updated_at` in ms. Never invent a language or level.
- If the profile lacks `style`, `dialect` or `corrections`, ask once, only for the missing ones, in the same message as the premise offer (step 1), or on its own if the owner already gave a premise: "Do you have a preferred style for the stories and what you learn, such as formal, casual or slangy? And is there a dialect you'd like, such as a particular country or region? How much should I correct you as we go: not until the recap, only mistakes that change the meaning, or every slip?" Save the answer, even `"no preference"`, with `update` and `if_version` from your read, sending the whole `value` with the new fields added and a fresh `updated_at`. If the owner has already said they want none, save `"no preference"` without asking. The owner can change any of them any time by asking.

An owner learning several languages: ask which one, and keep one profile doc per language (`checks/language_profile` for the first, `checks/language_profile_<code>` after).

## 1. Pick the episode

Offer two or three premises tied to `interests`, one line each (a missed train in a small town, ordering for a table, a neighbour's mystery). Take the owner's pick, or choose one if they say "surprise me". Say the length: about 10 to 15 exchanges, or whatever they ask for.

## 2. Run it

- Narrate and speak in the target language at the owner's level: short sentences, common words, the present tense first at A1 and A2, new vocabulary introduced with context. Add about 3 new words or phrases per scene, never more than the owner can carry.
- Each turn ends with something for the owner to do: answer, choose, or ask. Keep the story moving when they ask for help, then return to it.
- Follow `help`. In `gentle` mode, put a short translation or hint in parentheses only when asked, or after two misses in a row.
- Quietly note, in your own working list, three kinds of thing: **slips** (a wrong word, ending, gender, order or tense, with the corrected form), **asks** (words or phrases the owner asked about or had you translate) and **wins** (a hard thing they got right, worth a line of praise).
- Do not interrupt the story for grammar lectures. Correct mid-story only as `corrections` says, in one line, then carry on.
- Use the `dialect` for vocabulary and spelling, and the `style` for register: word choice, how formal the characters are with each other, and how much slang appears. The recap and the lessons use the same dialect and style for the target-language text; English asides and lesson wording follow the board's voice, as `lesson-make` says. With `"no preference"`, use a neutral, widely understood variety at an everyday register. When the owner supplies an audio tool or voice, say lines in short turns; otherwise text is fine.

## 3. Wrap up

1. Close the story with a satisfying last beat.
2. Show a short recap: what they did well (wins), then a list of up to 8 items (slips first, then asks), each as the target phrase, its meaning, and the corrected or natural form.
3. Offer, in one question, to **add these to the lessons pool**: "Want these as lessons? I'd make N cards." Options: yes, pick which ones, no thanks. Never add without a yes.

## 4. Add to the lessons pool

On a yes, follow `lesson-make` (read its SKILL.md) with these settings, without re-interviewing:

- One source per episode: `type: "note"`, title like "<Language> story: <premise>", `summary` of two sentences, `ladder: ["recall","apply"]`, `intervals: [1,3,7,14]` (the language default), size 1, salience 2 (3 when the owner says it matters).
- One lesson per chosen item. `recall` rung: a sentence with `___` for the blank, or "How do you say '<meaning>'?"; `answer` is the target form with accepted alternatives separated by `|`; give `choices` only for grammar picks where distractors are the real confusions (the wrong form the owner used makes the best distractor). `apply` rung: a concrete prompt like "Say this to someone at the shop today" or "Write one new sentence with <word>".
- Keep answers one to three words. Recall answers are reviewed by the owner, not graded by the page, so accents and spelling are theirs to compare.
- Validate each doc before writing, as `lesson-make` step 6 says. Then report: source added, N lessons, and that they start showing as the lesson pool feeds the day.

Tell the owner in one line that the lessons pool view (Grow › Lessons) shows how full the pool is, if their board has it.

## Notes

- Never put the owner's real name, location or other personal details into the story or the lessons unless they offered them for it.
- If the Ecosystem is off, lessons do not show; say so after adding them.
- Rerun a story at the next level up once the owner clears most of the cards from earlier episodes. Suggest it, do not change `level` without asking.
