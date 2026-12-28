#!/usr/bin/env bash
# Build a watch app from its folder (watch/starter or watch/apps/<id>) and put it on the paired Apple Watch.
# A free Apple account signs it for 7 days; run this again before then, or let --schedule do it.
#
#   watch/tools/refresh.sh <app dir>              build signed with your Apple account and install on your watch
#   watch/tools/refresh.sh <app dir> --check      build for the simulator, unsigned (CI and a quick check)
#   watch/tools/refresh.sh <app dir> --if-due     install only when the last install is 5 or more days old
#   watch/tools/refresh.sh <app dir> --schedule   add a LaunchAgent that runs --if-due every morning at 10:00
#   watch/tools/refresh.sh <app dir> --unschedule  remove that LaunchAgent
#
# Needs macOS, Xcode, XcodeGen (brew install xcodegen), and Xcode signed in to your Apple account. Settings
# (DEVELOPMENT_TEAM, BUNDLE_ID_PREFIX, WATCH_UDID) come from the environment or ~/.config/lifeboard-watch/env;
# the team is found from your Apple Development certificate when unset.
set -euo pipefail

app=$(cd "${1:?usage: refresh.sh <app dir> [--check|--if-due|--schedule|--unschedule]}" && pwd)
mode=${2:-install}
name=$(awk '/^name:/{print $2; exit}' "$app/project.yml")
config="${XDG_CONFIG_HOME:-$HOME/.config}/lifeboard-watch"
stamp="$config/$name.installed"
label="dev.lifeboard.watch.$(echo "$name" | tr '[:upper:]' '[:lower:]')"
agent="$HOME/Library/LaunchAgents/$label.plist"
log="$HOME/Library/Logs/lifeboard-watch.log"
# shellcheck source=/dev/null
[ -f "$config/env" ] && . "$config/env"

fail() {
  echo "refresh: $*" >&2
  if [ "$mode" = --if-due ]; then
    osascript -e "display notification \"$*\" with title \"$name was not refreshed\"" 2>/dev/null || true
  fi
  exit 1
}

case "$mode" in
--unschedule)
  launchctl bootout "gui/$(id -u)" "$agent" 2>/dev/null || true
  rm -f "$agent"
  echo "refresh: removed the daily check for $name"
  exit 0
  ;;
--schedule)
  mkdir -p "$(dirname "$agent")" "$(dirname "$log")"
  xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g'; }
  cat >"$agent" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array>
    <string>$(xml "$(cd "$(dirname "$0")" && pwd)/refresh.sh")</string><string>$(xml "$app")</string><string>--if-due</string>
  </array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>10</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>$(xml "$log")</string>
  <key>StandardErrorPath</key><string>$(xml "$log")</string>
</dict></plist>
PLIST
  launchctl bootout "gui/$(id -u)" "$agent" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$agent"
  echo "refresh: $name is checked every morning at 10:00 and reinstalled when 5 days old (log: $log)"
  exit 0
  ;;
--if-due)
  if [ -f "$stamp" ] && [ $(($(date +%s) - $(cat "$stamp"))) -lt $((5 * 86400)) ]; then exit 0; fi
  ;;
--check | install) ;;
*) fail "unknown option $mode" ;;
esac

command -v xcodegen >/dev/null || fail "XcodeGen is missing: brew install xcodegen"
command -v xcodebuild >/dev/null || fail "Xcode is missing"

if [ "$mode" = --check ]; then
  export DEVELOPMENT_TEAM="" BUNDLE_ID_PREFIX=dev.lifeboard.check
  build_args=(-destination "generic/platform=watchOS Simulator" CODE_SIGNING_ALLOWED=NO)
else
  if [ -z "${DEVELOPMENT_TEAM:-}" ]; then
    DEVELOPMENT_TEAM=$(security find-certificate -c "Apple Development" -p 2>/dev/null |
      openssl x509 -noout -subject -nameopt multiline 2>/dev/null | awk -F' = ' '/organizationalUnitName/{print $2; exit}')
  fi
  [ -n "$DEVELOPMENT_TEAM" ] || fail "no Apple Development certificate: open the project in Xcode once and press Run"
  BUNDLE_ID_PREFIX=${BUNDLE_ID_PREFIX:-dev.lifeboard.$(echo "$DEVELOPMENT_TEAM" | tr '[:upper:]' '[:lower:]')}
  export DEVELOPMENT_TEAM BUNDLE_ID_PREFIX

  if [ -z "${WATCH_UDID:-}" ]; then
    devices=$(mktemp)
    xcrun devicectl list devices --quiet --json-output "$devices" >/dev/null 2>&1 || true
    WATCH_UDID=$(/usr/bin/python3 -c 'import json,sys
for d in json.load(open(sys.argv[1])).get("result",{}).get("devices",[]):
    h=d.get("hardwareProperties",{})
    if h.get("platform")=="watchOS": print(h.get("udid","")); break' "$devices" 2>/dev/null || true)
    rm -f "$devices"
  fi
  [ -n "$WATCH_UDID" ] || fail "no paired watch found: unlock the iPhone and the watch, keep them near this Mac, or set WATCH_UDID"
  build_args=(-destination "id=$WATCH_UDID" -allowProvisioningUpdates -allowProvisioningDeviceRegistration)
fi

xcodegen generate --quiet --spec "$app/project.yml" --project "$app"
xcodebuild -quiet -project "$app/$name.xcodeproj" -scheme "$name" -configuration Debug -derivedDataPath "$app/build" \
  "${build_args[@]}" build || fail "build or signing failed; open $app/$name.xcodeproj in Xcode to see why"
if [ "$mode" = --check ]; then
  echo "refresh: $name builds"
  exit 0
fi
xcrun devicectl device install app --device "$WATCH_UDID" "$app/build/Build/Products/Debug-watchos/$name.app" ||
  fail "install failed; is the watch unlocked, with Developer Mode on?"
mkdir -p "$config"
date +%s >"$stamp"
echo "refresh: $name is on your watch until $(date -v+7d '+%a %b %-d' 2>/dev/null || echo 'a week from now')"
