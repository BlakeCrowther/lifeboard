---
name: watch-app
description: Make a small Apple Watch app of the owner's own (watch-only, SwiftUI), or change or refresh one, from the starter in watch/starter. The app plays taps at times you choose inside a session, schedules its own reminders, and is signed with a free Apple account that must be refreshed every 7 days. Use when the owner says "make me a watch app", "an Apple Watch app that…", wants custom haptics or reminders on their watch, or says "refresh my watch app". Needs a Mac with Xcode to build and install.
---

# Watch app

Makes a watch-only Apple Watch app in `watch/apps/<id>/`, copied from `watch/starter/`. Read [reference.md](reference.md) before promising anything: it lists what a watch app can and can't do, and what a free Apple account allows.

The starter is a routine of timed taps (`Routine.swift`): each **cue** has a name, a length in seconds, the tap that starts it, and optional ticks inside it. `CueSession.swift` plays the taps in an extended runtime session, so they keep coming with the screen off. `Reminders.swift` schedules daily reminders on the watch, and tapping one starts the routine. `SigningExpiry.swift` shows how many days the install has left.

## 0. Where you are

- **A board's own copy** (origin is not `BlakeCrowther/lifeboard`): make apps here. They live in `watch/apps/<id>/` and are committed with the copy.
- **The public repo**: don't make an app here. `pnpm verify` fails on anything tracked under `watch/apps/` (`tools/check-public-board.ts`). Change only the starter, `watch/tools/` and this skill, and keep examples made up.
- **A cloud session** can write the Swift and run nothing. Building, signing and installing need the owner's Mac. Hand those steps to a session on the Mac, or give the owner the exact commands.

## 1. Ask what the app is for

One or two questions in plain words: what the watch should do, when, and how it should feel ("a tap every 4 seconds for 2 minutes", "remind me at 10 and 3"). Then map it onto the starter's parts and say plainly what can't be done. Three limits come up most:

- A reminder's tap is always the system's notification tap. A custom pattern plays only once the app is open and a session has started.
- Taps in the background need an extended runtime session, and an app gets one session type. Pick it now (reference.md, "Sessions").
- Nothing can reach the watch from outside: a free account has no push. Reminders are scheduled on the watch.

Suggest the smallest version that does the job, and say what you left for later.

## 2. Check the Mac

```bash
xcode-select -p && xcodebuild -version   # Xcode, from the App Store
command -v xcodegen || brew install xcodegen
```

The owner also needs:

- Xcode signed in to their Apple account: Xcode > Settings > Accounts. A free account is fine.
- The watch paired to an iPhone, both unlocked and near the Mac on the same Wi-Fi.
- Developer Mode on the iPhone and the watch: Settings > Privacy & Security > Developer Mode. The watch shows the switch only after Xcode has seen it once.

## 3. Make the app

1. Pick a short id in lowercase (`timer`, `stretch`). Copy `watch/starter/` to `watch/apps/<id>/`.
2. In `project.yml`: set `name` and the target name to the app's name in CamelCase without spaces, `CFBundleDisplayName` to its name on the watch, the `PRODUCT_BUNDLE_IDENTIFIER` suffix to the id, and `WKBackgroundModes` to the session type from step 1.
3. Rename `StarterApp` in `StarterApp.swift`.
4. Replace `Routine.example` with the owner's routine and `Reminders.times` with their times. Change the reminder's words.
5. Add or remove features using reference.md. Keep each file doing one job, as the starter does.

Check it builds (unsigned, for the simulator):

```bash
watch/tools/refresh.sh watch/apps/<id> --check
```

## 4. Install it

The first install goes through Xcode, which registers the watch and makes the signing certificate:

1. Run `watch/tools/refresh.sh watch/apps/<id> --check` once, so that the Xcode project exists. Then `open watch/apps/<id>/<Name>.xcodeproj`.
2. Under Signing & Capabilities, choose the owner's Personal Team. Choose the watch as the run destination, then press Run.
3. If the watch says the developer isn't trusted, trust it in Settings > General > VPN & Device Management.

After that, the script does it from the command line:

```bash
watch/tools/refresh.sh watch/apps/<id>            # build, sign, install
watch/tools/refresh.sh watch/apps/<id> --schedule # check every morning at 10:00, reinstall when it expires within 2 days
```

If the script can't find the watch, set `WATCH_UDID` in `~/.config/lifeboard-watch/env`. Get the UDID from Xcode > Window > Devices and Simulators, then try again. The script also reads `DEVELOPMENT_TEAM` and `BUNDLE_ID_PREFIX` from that file. They never go in the repo.

## 5. A backup for the weekly refresh

The Mac job misses when the Mac is asleep at 10:00 or can't see the watch. It also fails when Xcode reused an old profile, so the expiry didn't move. Each failure shows a Mac notification. Offer a board task as the backup, and ask before adding it, because it changes the owner's board. First look in the live board's `tasks` for `origin_key` `watch:<id>`, any status; if one exists, leave it. Otherwise, with their yes, add:

```json
{
  "title": "Refresh <App> on your watch",
  "notes": "From Claude: run watch/tools/refresh.sh watch/apps/<id> on your Mac",
  "origin_key": "watch:<id>",
  "status": "open",
  "due_date": "<today + 6, YYYY-MM-DD>",
  "recurrence_rule": { "kind": "interval", "every": 6, "unit": "day", "basis": "completion" },
  "created_at": <ms now>
}
```

The app shows "Expires in N days" as well, so a missed refresh is never a surprise.

## 6. Finish

- Commit `watch/apps/<id>/` in the board copy. The generated Xcode project, `Info.plist` and `build/` are gitignored.
- Say what the app does, what was left out and why, and when it next needs a refresh.
- A fix to the starter, the script or this skill goes upstream with `lifeboard-contribute`.
- Then do the AGENTS.md "Improve as you go" loop, with a line in `LESSONS.md` for anything that cost a retry.
