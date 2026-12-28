# Agent support, feature by feature

Every Lifeboard feature, skill and theme, how Claude does it today, and what stands in for it on another agent. ChatGPT is the first agent mapped ([feature lifeboard#10](https://github.com/BlakeCrowther/lifeboard/issues/10)). The provider overview is in the README's [Agent support](../README.md#agent-support) section.

**Columns.** _Claude today_ is how the feature works now. _ChatGPT equivalent_ is the ChatGPT feature that should stand in for it, from OpenAI's docs. _Status_ is one of:

- **not tested**: mapped from the docs only. Every row starts here.
- **works**: run on a fresh board in ChatGPT, on made-up data, and it behaves like the Claude version.
- **works with differences**: runs, but the difference is written in the row.
- **not possible**: the docs were checked, a real attempt failed, the workarounds were tried, and the row says why. Use it only when no ChatGPT feature covers the need.

_How tested_ says what was run. _Checked_ is the date the row was last checked against OpenAI's docs or a test. _Proof_ links a public record of the test (a pull request, issue comment or screenshot) that shows only made-up data.

The ChatGPT stand-ins used most:

| Claude                                              | ChatGPT                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| claude.ai Artifact (the page) and its database      | A ChatGPT Site and its database                                                 |
| Claude reading and writing the board's database     | Tools (an MCP server) hosted on the same Site, installed in ChatGPT as a plugin |
| Claude in the page (`window.claude.use('sample')`)  | Sign in with ChatGPT, with the visitor's own plan paying for the AI requests    |
| Connectors in the page (`window.claude.use('mcp')`) | A Site's connected apps, each one approved by the visitor                       |
| Skills in `.claude/skills/` and `AGENTS.md`         | The same `SKILL.md` files shipped in the plugin; Codex reads `AGENTS.md`        |
| Scheduled Claude tasks and Duet (the owner's agent) | ChatGPT scheduled tasks, and a dot (ChatGPT's always-on agent)                  |
| Cloud session with Blender (3D models)              | A Codex cloud environment with the repo and a setup script                      |

## Page

| Feature                                                                            | Claude today                                                               | ChatGPT equivalent                                                                           | Status     | How tested | Checked    | Proof |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------- | ---------- | ---------- | ----- |
| Hosted board page with five tabs (Today, Plan, Lists, Life, Grow)                  | Artifact page built from `index.html` and `dist/app.js`                    | The same build served by a Site                                                              | not tested | —          | 2026-12-28 | —     |
| Board data saved (tasks, habits, lists, goals, lessons, game)                      | Artifact database through `window.claude.use('db')`                        | The Site's database behind the same `DbAdapter` interface                                    | not tested | —          | 2026-12-28 | —     |
| Live updates across open tabs and devices                                          | The artifact database pushes changes to every open page                    | Our own code on the Site (polling or WebSockets); not built in                               | not tested | —          | 2026-12-28 | —     |
| Board private to its owner                                                         | Private artifact                                                           | A Site is limited to its owner by default                                                    | not tested | —          | 2026-12-28 | —     |
| Today: tasks, the day's ring, pace, commit lock, Hard mode                         | Page code                                                                  | Same code on the Site                                                                        | not tested | —          | 2026-12-28 | —     |
| Quick add ("dentist fri 3pm", repeats)                                             | Page code                                                                  | Same code on the Site                                                                        | not tested | —          | 2026-12-28 | —     |
| Plan: the week ahead                                                               | Page code                                                                  | Same code on the Site                                                                        | not tested | —          | 2026-12-28 | —     |
| Lists (groceries, pantry, wish list, gifts and the rest)                           | Page code                                                                  | Same code on the Site                                                                        | not tested | —          | 2026-12-28 | —     |
| Life: areas, checklists, big-day countdowns                                        | Page code                                                                  | Same code on the Site                                                                        | not tested | —          | 2026-12-28 | —     |
| Life › Home & Pets: embedded 3D apartment                                          | `window.claude.use('embed')` shows another artifact                        | Not documented for a Site; an iframe of another Site is the likely stand-in                  | not tested | —          | 2026-12-28 | —     |
| Grow: habits, yearly goals, habit review, records                                  | Page code                                                                  | Same code on the Site                                                                        | not tested | —          | 2026-12-28 | —     |
| Garden (one plant per habit)                                                       | three.js in the page                                                       | Same code on the Site; 3D on a Site is not mentioned in the docs                             | not tested | —          | 2026-12-28 | —     |
| Ecosystem (3D scene, biomes, residents, eggs, hunger)                              | three.js in the page, models from the board's roster                       | Same code on the Site; 3D on a Site is not mentioned in the docs                             | not tested | —          | 2026-12-28 | —     |
| Collection, keepsakes, board log, riddle bottle, surprises                         | Page code                                                                  | Same code on the Site                                                                        | not tested | —          | 2026-12-28 | —     |
| Lessons: due cards, typed recall, Apply                                            | Page code                                                                  | Same code on the Site                                                                        | not tested | —          | 2026-12-28 | —     |
| Lessons: ask Claude about a typed answer                                           | Claude in the page (`sample`)                                              | Sign in with ChatGPT, the visitor's plan; documented for Plus and Pro, opt-in                | not tested | —          | 2026-12-28 | —     |
| Ask Claude: a short chat about one task                                            | Claude in the page (`sample`)                                              | Sign in with ChatGPT, the visitor's plan                                                     | not tested | —          | 2026-12-28 | —     |
| Adjust a suggested task                                                            | Claude in the page; without it, saved for the next check-in                | Sign in with ChatGPT; the check-in fallback works through the plugin                         | not tested | —          | 2026-12-28 | —     |
| Break into steps                                                                   | Claude in the page; without it, the owner writes the steps                 | Sign in with ChatGPT; the by-hand fallback is page code                                      | not tested | —          | 2026-12-28 | —     |
| Fill in (a new task from one sentence)                                             | Claude in the page; without it, the quick-add reading                      | Sign in with ChatGPT; the quick-add fallback is page code                                    | not tested | —          | 2026-12-28 | —     |
| Board voice: new task titles reworded, labels for a custom voice                   | Claude in the page (`sample`)                                              | Sign in with ChatGPT; theme and preset voices need no AI                                     | not tested | —          | 2026-12-28 | —     |
| Calendar on Today                                                                  | Google Calendar connector in the page (`mcp`, `list_events`)               | A Site's connected apps; documented for workspace Sites, unclear for a personal account      | not tested | —          | 2026-12-28 | —     |
| Send a task to Duet                                                                | Claude Code Remote connector fires the owner's scheduled agent             | A dot is the closest match; the docs describe no way for a page to hand a dot a task         | not tested | —          | 2026-12-28 | —     |
| Widget refresh poke (a change on the board refreshes the iPhone widgets)           | Claude Code Remote connector fires the widget refresh task                 | No documented way for a page to start a scheduled task; a timed refresh is the fallback      | not tested | —          | 2026-12-28 | —     |
| Grow › Memory view                                                                 | Page code over notes copied in by `memory-sync`                            | Same page code; the copy step depends on `memory-sync` below                                 | not tested | —          | 2026-12-28 | —     |
| Debug log for the agent                                                            | The page writes `debug_log`; Claude reads it with the database tools       | The page writes the Site's database; ChatGPT reads it through a plugin tool                  | not tested | —          | 2026-12-28 | —     |
| Tips, starter tasks, settings, display menu                                        | Page code                                                                  | Same code on the Site                                                                        | not tested | —          | 2026-12-28 | —     |
| Install as a desktop app, app icon, open at login                                  | Claude desktop app or a browser install; `pnpm app-icon`, `pnpm app-login` | A browser install of the Site; the icon and login scripts would need to know the browser app | not tested | —          | 2026-12-28 | —     |
| Settings › Break (start the break app from the page)                               | `window.claude.use('desktop')` in the Claude desktop app                   | Not documented for a Site; run `break-setup` from Codex on the computer instead              | not tested | —          | 2026-12-28 | —     |
| Agent reads and changes the board from a chat ("add a dentist appointment Friday") | Artifact database tools in claude.ai and Claude Code                       | Tools hosted on the Site, used through a plugin; approval prompts for writes not yet checked | not tested | —          | 2026-12-28 | —     |
| Skills and repo rules                                                              | `.claude/skills/*/SKILL.md`, `AGENTS.md`                                   | The same `SKILL.md` files in the plugin; Codex reads `AGENTS.md`                             | not tested | —          | 2026-12-28 | —     |

## Skills

One row per folder in `.agents/skills/` (which `.claude/skills/` links to). In this repo `pnpm verify` fails when a skill has no row or a row names no skill.

| Skill                  | Claude today                                                                     | ChatGPT equivalent                                                                       | Status     | How tested | Checked    | Proof |
| ---------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------- | ---------- | ---------- | ----- |
| `biome-brief`          | Daily routine step; writes `models/biomes.json` in the board copy                | Same skill in a Codex cloud task with the repo                                           | not tested | —          | 2026-12-28 | —     |
| `board-nudge`          | Reads `checks/game_status` with the database tools                               | Same skill in the plugin, reading through the Site's tools                               | not tested | —          | 2026-12-28 | —     |
| `break-setup`          | Claude Code on the computer installs the tray app                                | Codex on the computer, pointing the app at the Site                                      | not tested | —          | 2026-12-28 | —     |
| `check-in`             | Scheduled Claude task with the board and the owner's connectors (mail, calendar) | Scheduled task or a dot with the plugin and ChatGPT's connected apps                     | not tested | —          | 2026-12-28 | —     |
| `creature-animate`     | Headless Blender in a Claude Code session                                        | Headless Blender in a Codex cloud environment                                            | not tested | —          | 2026-12-28 | —     |
| `creature-brief`       | Claude Code writes a spec in the board copy                                      | Codex writes the same spec                                                               | not tested | —          | 2026-12-28 | —     |
| `creature-make`        | Orchestrates the creature pipeline in a Claude Code session                      | Same skill in a Codex cloud environment with Blender                                     | not tested | —          | 2026-12-28 | —     |
| `daily-routine`        | Nightly scheduled Claude task                                                    | Scheduled task, with the model steps in a Codex cloud environment; nightly timer unclear | not tested | —          | 2026-12-28 | —     |
| `demo-board`           | Publishes a demo artifact on made-up data                                        | Publishes a demo Site on made-up data                                                    | not tested | —          | 2026-12-28 | —     |
| `game-reset`           | Backs up and rewrites game collections with the database tools                   | Same steps through the Site's tools                                                      | not tested | —          | 2026-12-28 | —     |
| `improvement-scout`    | Weekly scheduled task with GitHub                                                | Scheduled task with the GitHub connected app, or Codex                                   | not tested | —          | 2026-12-28 | —     |
| `language-story`       | Conversation, typed or spoken; writes lessons to the board                       | Same skill in a chat or voice chat, writing through the plugin                           | not tested | —          | 2026-12-28 | —     |
| `lesson-make`          | Conversation; writes `sources` and `lessons`                                     | Same skill, writing through the plugin                                                   | not tested | —          | 2026-12-28 | —     |
| `lifeboard-contribute` | Claude Code with git and GitHub                                                  | Codex with GitHub                                                                        | not tested | —          | 2026-12-28 | —     |
| `lifeboard-setup`      | Claude Code makes the board copy and publishes the artifact                      | Codex makes the copy and publishes the Site and its plugin                               | not tested | —          | 2026-12-28 | —     |
| `lifeboard-update`     | Claude Code merges upstream and republishes                                      | Codex merges upstream and redeploys the Site                                             | not tested | —          | 2026-12-28 | —     |
| `memory-sync`          | Reads Claude's memory folders note by note into the board                        | ChatGPT memory; unclear whether a skill can read it note by note                         | not tested | —          | 2026-12-28 | —     |
| `model-build`          | Headless Blender in a Claude Code session                                        | Headless Blender in a Codex cloud environment                                            | not tested | —          | 2026-12-28 | —     |
| `model-ship`           | Commits the model and publishes model files to the artifact                      | Commits the model and deploys the files to the Site                                      | not tested | —          | 2026-12-28 | —     |
| `model-verify`         | Code checks, a fresh-eyes judge and an in-page test in Claude Code               | Same checks in Codex; the judge needs image input                                        | not tested | —          | 2026-12-28 | —     |
| `morning-briefing`     | Conversation with web search, two sources per claim; writes `fun_facts`          | Same skill with ChatGPT search, writing through the plugin                               | not tested | —          | 2026-12-28 | —     |
| `plant-brief`          | Claude Code writes a plant spec                                                  | Codex writes the same spec                                                               | not tested | —          | 2026-12-28 | —     |
| `plant-grow`           | Headless Blender in a Claude Code session                                        | Headless Blender in a Codex cloud environment                                            | not tested | —          | 2026-12-28 | —     |
| `release`              | Claude Code with git and GitHub (maintainer only)                                | Codex with GitHub                                                                        | not tested | —          | 2026-12-28 | —     |
| `riddle-write`         | Daily routine step; writes `checks/riddles`                                      | Same step through the Site's tools                                                       | not tested | —          | 2026-12-28 | —     |
| `scenery-make`         | Orchestrates the scenery pipeline in a Claude Code session                       | Same skill in a Codex cloud environment with Blender                                     | not tested | —          | 2026-12-28 | —     |
| `season-seeds`         | Orchestrates the plant pipeline in a Claude Code session                         | Same skill in a Codex cloud environment with Blender                                     | not tested | —          | 2026-12-28 | —     |
| `shopping-research`    | Conversation with web search; writes the wish list                               | Same skill with ChatGPT search, writing through the plugin                               | not tested | —          | 2026-12-28 | —     |
| `stuck-check-in`       | Conversation, typed or spoken; writes answers to the board                       | Same skill in a chat or voice chat, writing through the plugin                           | not tested | —          | 2026-12-28 | —     |
| `suggest`              | Conversation that reads the board                                                | Same skill, reading through the plugin                                                   | not tested | —          | 2026-12-28 | —     |
| `theme-make`           | Claude Code writes `themes/<id>/theme.md` and previews it                        | Codex writes the same file                                                               | not tested | —          | 2026-12-28 | —     |
| `weekly-visitor`       | Retired name that runs `daily-routine`                                           | Not needed on a new ChatGPT board                                                        | not tested | —          | 2026-12-28 | —     |
| `widget-setup`         | Claude app's iPhone widget builder and a scheduled refresh task                  | The only ChatGPT widget found opens a dot; a widget app reading the Site is the fallback | not tested | —          | 2026-12-28 | —     |

## Themes

One row per folder in `themes/`. Themes are page code (colors, type, icons, marks and the board's voice), so each one should carry over with the page. In this repo `pnpm verify` fails when a theme has no row or a row names no theme.

| Theme                       | Claude today        | ChatGPT equivalent     | Status     | How tested | Checked    | Proof |
| --------------------------- | ------------------- | ---------------------- | ---------- | ---------- | ---------- | ----- |
| Blueprint (`blueprint`)     | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Canopy (`canopy`)           | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Cartridge (`cartridge`)     | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Ember (`ember`), default    | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Ledger (`ledger`)           | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Observatory (`observatory`) | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Riso (`riso`)               | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Sorbet (`sorbet`)           | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Sumi (`sumi`)               | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Tidepool (`tidepool`)       | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |
| Trailhead (`trailhead`)     | Built into the page | Same build on the Site | not tested | —          | 2026-12-28 | —     |

## Keeping it current

- **A new feature, skill or theme** gets a row in the same pull request, starting at **not tested** for each agent other than Claude. `pnpm check:agent-support` (part of `pnpm verify`) fails when a skill or theme has no row, a row names one that is gone, or a status is not one of the four above. In a board copy the rows aren't matched to its folders, so its own skills and themes need none (`lifeboard-contribute` adds the row when one is sent upstream). Page features have no automatic check: add the row when you add the feature.
- **A test** changes the row's status, _How tested_, _Checked_ and _Proof_ together. Test on a fresh board with made-up data, and link only proof that shows no personal details.
- **A docs change** at OpenAI (or another provider) updates the _ChatGPT equivalent_ and _Checked_, with a link in the pull request. Recheck the rows marked unclear when a provider's docs change.
- **Another agent** gets its own column pair (equivalent, status) or its own copy of these tables once work on it starts.

Sources for the ChatGPT column, checked 2026-12-28 (OpenAI's pages couldn't be opened from the build machine, so these were read through search results; the first real test should recheck them): [Creating and using ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites), [Hosting a plugin with ChatGPT Sites](https://help.openai.com/en/articles/20001547), [Custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt), [Sites data and connections](https://learn.chatgpt.com/docs/sites/data-and-connections), [Sign in with ChatGPT](https://help.openai.com/en/articles/20001410-sign-in-with-chatgpt), [Using your ChatGPT plan in other apps and sites](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites), [Dots](https://learn.chatgpt.com/codex/dots), [Scheduled tasks](https://learn.chatgpt.com/codex/automations), [Cloud environments](https://learn.chatgpt.com/docs/environments/cloud-environments.md).
