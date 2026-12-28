# What a watch app can do

Checked against Apple's docs in December 2026. These limits change with each watchOS release, so check
[Using extended runtime sessions](https://developer.apple.com/documentation/watchkit/using-extended-runtime-sessions)
and [Choosing a membership](https://developer.apple.com/support/compare-memberships) before promising something new.

## Taps

- `WKInterfaceDevice.current().play(_:)` plays one of a fixed set of system taps (`WKHapticType`): `notification`,
  `directionUp`, `directionDown`, `success`, `failure`, `retry`, `start`, `stop`, `click`, and a few navigation and
  underwater ones. There is no Core Haptics on the watch: you choose which tap and when, not its strength or texture.
- Some taps also play a short sound unless the watch is silenced. Try them on the watch before building a routine
  around one.
- From an app in the background, taps play only inside a session (below) or a workout (`HKWorkoutSession`).

## Sessions

An extended runtime session keeps the app running after the wrist goes down, so its taps keep coming. An app gets one
type, set in `WKBackgroundModes` (`project.yml`), and must start it while the app is open.

| Type (`WKBackgroundModes`)            | Runs                                                          | Scheduled ahead                    | Limit  |
| ------------------------------------- | ------------------------------------------------------------- | ---------------------------------- | ------ |
| Mindfulness (`mindfulness`)           | frontmost; ends on the crown or another app                   | no                                 | 1 hour |
| Self care (`self-care`)               | frontmost                                                     | no                                 | 10 min |
| Physical therapy (`physical-therapy`) | background                                                    | no                                 | 1 hour |
| Smart alarm (`alarm`)                 | background; must call `notifyUser(hapticType:repeatHandler:)` | yes, up to 36 hours, one at a time | 30 min |

Pick the type for what the app is for, as Apple asks. A smart alarm shows a system alarm screen when the app isn't
open, and the system offers to turn the app's alarms off if one plays no tap, so use it only for a real alarm.

## Reminders

- `UNUserNotificationCenter` on the watch schedules local reminders: daily at set times, on weekdays, or after an
  interval. At most 64 can be waiting at once.
- The tap is the system's notification tap. The app can't choose it.
- A reminder's action with `.foreground` opens the app, which can then start a session (`AppDelegate` in the starter).
- Time-sensitive reminders (breaking through Focus) may need an entitlement a free account lacks. Untested.
- Developers report watch reminders sometimes arriving a few minutes late.

## On the watch face

A complication is a WidgetKit extension: a second target in `project.yml` (`type: app-extension`, an
`NSExtensionPointIdentifier` of `com.apple.widgetkit-extension`), with its own bundle id under the app's. It uses
one more App ID (below). Tapping it opens the app.

## A free Apple account

| Limit                       | Free (Personal Team)       | Paid ($99 a year) |
| --------------------------- | -------------------------- | ----------------- |
| How long an install lasts   | 7 days, then it won't open | 1 year            |
| Devices                     | 3 per platform             | 100 per platform  |
| App IDs                     | 10, each lasting 7 days    | unlimited         |
| Push, iCloud, App Groups    | no                         | yes               |
| TestFlight, sharing a build | no                         | yes               |

- Each watch app uses one App ID, or two with a complication. One free account can keep a few apps going.
- Reinstalling over the same bundle id keeps the app's saved settings.
- Each person who uses the template builds with their own account. Nobody shares a build.
- HealthKit on a free account isn't confirmed. Leave it out unless the app needs it, and test it first.

## What needs the Mac

Signing needs Xcode on a Mac with the owner's account, and the watch app installs through the paired iPhone. A cloud
or scheduled Claude task can't do it. The weekly refresh is a LaunchAgent on the Mac (`refresh.sh --schedule`), with a
board task as the backup. Some recent Xcode versions don't list a paired watch for command-line installs. When that
happens, setting `WATCH_UDID` or one run from Xcode usually fixes it.

## Talking to the board

The watch can't reach the board's database directly. Ideas for later, none built: log a finished routine through a
Shortcut on the iPhone, or read reminder times from a file the board publishes.
