# lifeboard

A personal life dashboard that runs as a claude.ai Artifact (a page published on claude.ai, with its own database): tasks, habits, lists, goals and lessons on one page, with a small game on top. Claude can read and change your board too, so "add a dentist appointment for Friday" or "make lessons from this book" shows up on the page.

The game: your habits grow a **Garden** (one plant per habit), finishing the day's tasks grows an **Ecosystem** (a 3D scene that moves through biomes and that a new creature visits each week), and short daily **lessons** from things you've read feed its creatures. Every term is defined in [GLOSSARY.md](GLOSSARY.md); the rules are in [SPEC.md](SPEC.md).

**See it:** open this repo in Claude Code and say _"run demo-board"_. It publishes a demo board on made-up data, marked "Demo", to your own claude.ai account, so you can look around before setting up yours.

## What's on the page

| Tab       | What it holds                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------- |
| **Today** | Today's tasks and the day's ring (done ÷ your pace), the Ecosystem, habit plants, calendar, due lessons |
| **Plan**  | The week ahead, day by day                                                                              |
| **Lists** | Groceries, wish list, recipes, pantry, gifts, books, movies, shows, and any list you add                |
| **Life**  | Health, Money, Home & Pets, Hobbies: tasks by area, small checklists, big-day countdowns                |
| **Grow**  | Habits, yearly goals, and the Collection (finished biomes and pressed plants)                           |

A new board starts with a few starter tasks that explain the scoring as you go, and info buttons (tips) on the cards.

## Start your board

You need a Claude account with Artifacts and Claude Code (the desktop app, claude.ai/code, or the CLI), and a GitHub account to hold your private copy of the repo. GitHub is required in a cloud session (claude.ai/code), because the cloud machine is thrown away afterwards; only a session on your own computer can keep the copy there instead. Lifeboard works only with Claude for now; see [Agent support](#agent-support).

**Not technical? Three steps, no terminal.**

1. Open this repo in Claude Code: start a session on `github.com/BlakeCrowther/lifeboard`.
2. Say _"run lifeboard-setup"_ and choose **do it all**. It makes your own private copy of the repo, picks sensible settings, publishes your board as your own private artifact, and sets up the daily routine. (Choose **a few choices** or **everything** instead to set your name, week start and the rest yourself.)
3. Open the link it gives you and pin it in claude.ai. From then on, start Claude Code sessions in your copy, not here.

**Technical? Clone and run it locally first.** You need git, Node 22.18 or newer, pnpm (`corepack enable`) and python3; `pnpm verify` also runs the Python lint and doc checks when [uv](https://docs.astral.sh/uv/) is installed (it skips them otherwise).

```bash
git clone https://github.com/BlakeCrowther/lifeboard && cd lifeboard
pnpm bootstrap   # install dependencies and the headless browser for the UI check
pnpm demo:mock   # write made-up board data to mockdata.js (gitignored)
pnpm dev         # build, watch, and serve on port 8765 (PORT overrides)
```

Open http://127.0.0.1:8765/test.html: the page running on the made-up data, with an in-memory stand-in for the database (the real one exists only on claude.ai). Run `pnpm verify` before you call a change done. To publish a real board, say _"run lifeboard-setup"_ in Claude Code from this clone; it turns the clone into your board copy and publishes from there.

**Optional extras:**

- **3D models**: new creatures for the Ecosystem and a plant for each habit, made by the daily routine (a nightly Claude task that builds only what the board has queued). Setup checks Blender, ImageMagick and Node, offers to install them with `./setup.sh` (macOS, Linux, Windows, or a cloud environment's setup script) and registers the daily routine. See [models/README.md](models/README.md).
- **Lifeboard Break** (Linux, Windows, macOS): a tray app that covers your screens with the board during timed breaks. Say _"run break-setup"_.
- **Apple Watch apps** (needs a Mac): say _"make me a watch app that…"_ (the `watch-app` skill): a small watch-only app of your own, with taps the watch plays at the times you choose and reminders it schedules itself, signed with a free Apple account and refreshed every week. See [watch/README.md](watch/README.md).
- **Lessons**: say _"make lessons from &lt;book, video, article&gt;"_ (the `lesson-make` skill).
- **Language practice**: say _"tell me a story in &lt;language&gt;"_ (the `language-story` skill): an interactive episode at your level that ends by offering to turn what you missed into lessons.
- **Shopping research**: say _"research my wish list"_ or _"is this a good price?"_ (the `shopping-research` skill): one pick for what you care about, live prices, a buy-or-wait verdict, written onto the wish list.
- **Morning briefing**: say _"morning briefing"_ (the `morning-briefing` skill): a short spoken news podcast in the mix you choose, with two sources behind every claim, a "Learn something new" part and an optional quiz.
- **Stuck check-in**: say _"what's stuck?"_ (the `stuck-check-in` skill): a five-minute talk about a task you keep putting off, ending in one small first step on the board.
- **Not sure how to fit an idea in?** Say _"I want something that…"_ and the `suggest` skill offers two or three ways to build it into your board.

## Install as a desktop app

Your board can run as its own app, with a window and a Dock or taskbar icon. Install it either way:

- **Claude desktop app**: open the board's artifact and use its install-as-app option (Mac, Windows, Linux).
- **A browser**: open the board's artifact link in Chrome or Edge, then ⋮ → Cast, save and share → Install page as app.

Either way the app starts with claude.ai's generic artifact icon, because claude.ai sets it, not the board. To give it the board's own icon (your theme's paper color with "lb" in its wordmark font), run this from your copy of the repo:

```bash
pnpm app-icon --theme ember --mode light   # your theme's id; dark for the dark-mode icon
```

On a Mac it sets the icon on every installed board app in `~/Applications` (Claude's and the browser's) without touching the app's signed files. On Windows or Linux, add `--png-only` and set `.artifacts/app-icon/<theme>-<mode>.png` as the app's icon in its shortcut. Claude and the browser rebuild the app when they update it, which brings back the generic icon: run `pnpm app-icon` again. `pnpm app-icon --reset` removes the custom icon.

To have the board open when you log in to your Mac (setup does this for you):

```bash
pnpm app-login          # adds it to System Settings → General → Login Items
pnpm app-login --off    # stops it
```

With both a Claude and a browser install, it opens the Claude one. On Windows or Linux, add the app to your startup apps by hand.

## Themes

Pick the board's look at setup, or later from the display menu: colors, type, shapes, the day's progress mark, habit marks and the board's voice. Each is shown below on a small board with made-up data, in your GitHub light or dark mode ([themes/gallery.html](themes/gallery.html) has them all with a light/dark switch, once cloned). [themes/README.md](themes/README.md) says how to make your own.

<details>
<summary><b>See every theme</b></summary>

<!-- themes:gallery:start -->
<table>
<tr><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/ember-dark.jpg"><img src="themes/previews/ember-light.jpg" width="250" alt="Ember theme: The current board, turned up. Same billboard wordmark, warm paper and cut-paper icons, now with rings that glow like embers, a spark on every header, a dusk backdrop and a sunburst in the corner."></picture><br><b>Ember</b> · Default</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/blueprint-dark.jpg"><img src="themes/previews/blueprint-light.jpg" width="250" alt="Blueprint theme: A drawing sheet on the drafting table. One technical pen, hand-ruled lines that overshoot their corners, architect lettering, dimension lines for headers and a compass arc for each day. Dark mode is a cyanotype blueprint."></picture><br><b>Blueprint</b> · Drafting pen</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/canopy-dark.jpg"><img src="themes/previews/canopy-light.jpg" width="250" alt="Canopy theme: Lichen paper, moss and fern greens, bark brown. Icons are one-ink linocut stamps, days fill like tree rings, and a fern grows in from the corner."></picture><br><b>Canopy</b> · Forest</td></tr>
<tr><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/cartridge-dark.jpg"><img src="themes/previews/cartridge-light.jpg" width="250" alt="Cartridge theme: The board as a handheld game. A 16-color pixel palette, icons redrawn on a 12-pixel grid, hearts for each day, coins for sessions, and wording that hands out quests and XP."></picture><br><b>Cartridge</b> · Arcade</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/ledger-dark.jpg"><img src="themes/previews/ledger-light.jpg" width="250" alt="Ledger theme: Swiss and plain. White cards, black hairlines, one signal red. Square-cut line icons, tally marks, a meter in place of a ring, and a mono face that logs everything like a receipt."></picture><br><b>Ledger</b> · Minimal</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/observatory-dark.jpg"><img src="themes/previews/observatory-light.jpg" width="250" alt="Observatory theme: Dark-first. Deep navy over a starfield, starlight gold, thin glowing line icons. Each day is a moon that waxes as you finish things, and sessions are stars. Light mode turns to dawn."></picture><br><b>Observatory</b> · Night sky</td></tr>
<tr><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/riso-dark.jpg"><img src="themes/previews/riso-light.jpg" width="250" alt="Riso theme: A two-ink risograph print: fluoro pink and blue on newsprint, slightly out of register. Icons overprint where the inks cross, headers are stuck-on labels, everything has a hard offset shadow."></picture><br><b>Riso</b> · Zine</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/sorbet-dark.jpg"><img src="themes/previews/sorbet-light.jpg" width="250" alt="Sorbet theme: Lilac haze with peach and violet. Pill shapes, no outlines, candy-colored icons on soft tiles, a flower that gains a petal for each thing done, and friendly lowercase wording."></picture><br><b>Sorbet</b> · Playful</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/sumi-dark.jpg"><img src="themes/previews/sumi-light.jpg" width="250" alt="Sumi theme: Black ink on rice paper, with red used only for the seal. Each day is a brushed circle that closes as you finish, icons are single brush strokes, and the backdrop is mountains fading into mist."></picture><br><b>Sumi</b> · Ink brush</td></tr>
<tr><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/tidepool-dark.jpg"><img src="themes/previews/tidepool-light.jpg" width="250" alt="Tidepool theme: Sea-glass teal, wet sand and coral. Big soft corners, two-tone icons in round pools, days that fill like the tide and bubbles for sessions."></picture><br><b>Tidepool</b> · Coast</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="themes/previews/trailhead-dark.jpg"><img src="themes/previews/trailhead-light.jpg" width="250" alt="Trailhead theme: A park poster you can check things off. Kraft paper, pine and sunset ochre, tall condensed type, sewn-patch icons, trail-sign headers and a summit that fills as the day goes."></picture><br><b>Trailhead</b> · Outdoors</td></tr>
</table>
<!-- themes:gallery:end -->

</details>

## How your board works

| Piece                     | What it is                                                                                                            | How it changes                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Your board copy**       | Your own private copy of this repo, made by setup: the code, the skills, and your board's 3D models (`models/board/`) | You and Claude change it; it publishes your board                                                                              |
| **Your board's artifact** | The page on claude.ai and its database, which holds all your data (tasks, habits, lessons)                            | You use the page; Claude reads and writes the database                                                                         |
| **Updates**               | New releases of lifeboard from this repo (**upstream**), each with notes in [docs/releases/](docs/releases/README.md) | Say _"run lifeboard-update"_ in your copy: it merges the newest release in and keeps your models and changes                   |
| **Contributing**          | A fix you made in your copy, sent back here                                                                           | Say _"run lifeboard-contribute"_: it sends only that change, checked for personal data. See [CONTRIBUTING.md](CONTRIBUTING.md) |
| **The demo board**        | A board on made-up data, separate from any real board: this repo's own, or one from your copy to show friends         | Say _"run demo-board"_; this repo never publishes anyone's real board                                                          |

Your data never enters any repo: it lives in your artifact's database. Your models live in your copy, never here.

## Agent support

Lifeboard is built for Claude. Other agents are planned ([feature lifeboard#10: agent-agnostic lifeboard](https://github.com/BlakeCrowther/lifeboard/issues/10)) and not supported yet. What each provider offers natively for the things lifeboard needs:

| Provider                         | Lifeboard     | Hosted page                | Page db     | Agent reads/writes the db                      | In-page AI                                                | Scheduled runs                               | Skills + `AGENTS.md`                                  | Checked    |
| -------------------------------- | ------------- | -------------------------- | ----------- | ---------------------------------------------- | --------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------- | ---------- |
| Claude (claude.ai + Claude Code) | **supported** | yes                        | yes         | yes                                            | yes                                                       | yes                                          | yes                                                   | 2026-11-24 |
| ChatGPT / Codex                  | not yet       | yes ([Sites][sites], beta) | yes (10 GB) | via a [plugin hosted on the Site][site-plugin] | via [Sign in with ChatGPT][siwc-plan] (Plus, Pro; opt-in) | yes ([scheduled tasks][tasks], [dots][dots]) | yes (`SKILL.md` in a plugin; Codex reads `AGENTS.md`) | 2026-12-28 |
| Cursor                           | not yet       | yes (Apps, paid)           | yes         | not documented                                 | not documented                                            | yes                                          | yes                                                   | 2026-11-24 |
| Gemini                           | not yet       | yes (Canvas)               | yes         | no (tested)                                    | yes                                                       | not for apps                                 | yes                                                   | 2026-11-24 |
| GitHub Copilot                   | not yet       | no                         | no          | no                                             | no                                                        | yes                                          | yes                                                   | 2026-11-24 |
| Grok                             | not yet       | unverified                 | no          | no                                             | unverified                                                | unverified                                   | unverified                                            | 2026-11-24 |

[sites]: https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites
[site-plugin]: https://help.openai.com/en/articles/20001547
[siwc-plan]: https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites
[tasks]: https://learn.chatgpt.com/codex/automations
[dots]: https://learn.chatgpt.com/codex/dots

The blocker everywhere else is the agent reading and writing the board's data: the daily routine and the skills depend on it. On ChatGPT a plugin hosted on the board's Site should cover it, which is the first thing to test. OpenAI's pages disagree on which plans get full read and write access through a custom plugin ([custom MCP servers](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) names Business and Enterprise; the Sites plugin article says every plan), so that is part of the test.

**Feature by feature:** [docs/agent-support.md](docs/agent-support.md) has one row per page feature, skill and theme: how Claude does it, the ChatGPT equivalent, a status (not tested, works, works with differences, not possible), how it was tested, the date and the proof. Every ChatGPT row is **not tested** so far. Add a row with each new feature, skill or theme; `pnpm verify` fails when a skill or theme has none.

## Working on the code

`index.html` loads one bundle, `dist/app.js` (built from `src/main.ts` by `pnpm build` or `pnpm dev`); the `garden` and `ecosystem` packages load on demand from `dist/chunks/`. The code lives in `src/packages/`: domain logic (dates, recurrence, tasks, habits, game), the data layer (db) and the views (ui, one folder per tab).

| Read this                            | For                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| [AGENTS.md](AGENTS.md)               | How the code is laid out and the rules for changing it                                               |
| [CONTRIBUTING.md](CONTRIBUTING.md)   | Sending a change to this repo, opening an issue                                                      |
| [RELEASING.md](RELEASING.md)         | Cutting a release (maintainer); what each release changed: [docs/releases/](docs/releases/README.md) |
| [SPEC.md](SPEC.md)                   | Game rules: what earns what. The source of truth                                                     |
| [GLOSSARY.md](GLOSSARY.md)           | Project terms (ring, plot, biome, resident, board copy, …)                                           |
| [models/README.md](models/README.md) | The 3D model pipelines                                                                               |
| [LESSONS.md](LESSONS.md)             | Mistakes made so far and what changed because of them                                                |

## License

[AGPL-3.0](LICENSE). Copyright (c) 2026 Blake Crowther. You can use, change and share lifeboard, your own board copy included. If you share a changed version or run it as a service for others, you must offer its full source under the same license. Versions released before this change stay MIT.
