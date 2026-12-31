# Apple Watch apps

Small watch-only apps of your own, built with a free Apple account. Say _"make me a watch app that…"_ in Claude Code
on your Mac, and the `watch-app` skill copies the starter, fits it to what you want, and installs it.

- `starter/`: the template app. It plays a routine of timed taps with the screen off, sends reminders at the times you
  set, and shows when its 7-day install runs out. The routine in it is a made-up interval timer.
- `apps/<id>/`: your own apps, in your board's copy of the repo. The public repo never holds any.
- `tools/refresh.sh`: builds an app and installs it on your watch. A free account's install lasts 7 days, so
  `refresh.sh <app> --schedule` checks every morning and reinstalls it when it expires within 2 days.

You need macOS, Xcode signed in to your Apple account, XcodeGen (`brew install xcodegen`), and Developer Mode on your
iPhone and watch. What a watch app can and can't do (taps, sessions, reminders, account limits):
[the skill's reference](../.agents/skills/watch-app/reference.md).
