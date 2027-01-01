#!/usr/bin/env bash
# Runs every cheap check, keeps going after a failure, prints a table, exits 1 if any failed.
# Optional steps that need a missing tool are SKIPped, not failed.
# VERIFY_SKIP_E2E=1 leaves out the browser and Electron checks (CI runs them as their own parallel jobs, see .github/workflows/verify.yml).
cd "$(dirname "$0")/.." || exit 2
rows=(); fail=0
run() { # name, cmd...
  local name=$1; shift
  if out=$("$@" 2>&1); then rows+=("PASS  $name"); else rows+=("FAIL  $name"); fail=1; printf -- '--- %s\n%s\n' "$name" "$out" >&2; fi
}
skip() { rows+=("SKIP  $1 ($2)"); }

run "no stray JavaScript (check:no-js)" pnpm -s check:no-js
run "public repo tracks no board models (check:public-board)" pnpm -s check:public-board
run "release notes for this version (check:release-notes)" pnpm -s check:release-notes
run "agent support table covers every skill and theme (check:agent-support)" pnpm -s check:agent-support
run "themes valid and installed (themes --check)" pnpm -s themes --check
run "no color outside a theme (check:theme-colors)" pnpm -s check:theme-colors
run "iPhone widgets build in every theme (widgets --check)" pnpm -s widgets --check
run "game rules vs SPEC.md" pnpm -s spec-check
run "sim runs (balance report)" pnpm -s sim 20 8
if [ -d node_modules/typescript ]; then
  run "typecheck (tsc)" pnpm -s typecheck
  run "lint (prettier + eslint + boundaries)" pnpm -s lint
  run "build (esbuild)" pnpm -s build
  run "unit tests (vitest)" pnpm -s exec vitest run
else skip "typecheck, lint, build, vitest" "run pnpm bootstrap"; fi
run "eval graders (self-test)" pnpm -s eval --self-test
run "biomes.json valid (check_biome.py)" python3 models/shared/tools/check_biome.py
run "model gate self-checks (check_spec, judge_verdict)" sh -c "python3 models/shared/tools/test_check_spec.py && python3 models/shared/tools/test_judge_verdict.py"
run "run ledger snapshots and restore (test_ledger.py)" python3 models/shared/tools/test_ledger.py
if [ -n "${VERIFY_SKIP_E2E:-}" ]; then skip "break overlay e2e" "VERIFY_SKIP_E2E"
elif [ "$(uname -s)" = Linux ] && command -v xvfb-run >/dev/null && command -v openbox >/dev/null && command -v xdotool >/dev/null && [ -d node_modules/electron ]; then
  run "break overlay e2e (Electron, Xvfb)" tests/e2e/break-overlay.sh
else skip "break overlay e2e" "Linux with xvfb-run, openbox, xdotool (apt-get install xvfb openbox xdotool)"; fi
run "model pipeline map current" python3 models/shared/tools/render_pipeline_map.py --check
if [ -n "${VERIFY_SKIP_E2E:-}" ]; then skip "UI smoke" "VERIFY_SKIP_E2E"
elif [ -d node_modules/playwright ]; then run "UI smoke (headless Chromium)" node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tests/e2e/ui-smoke.ts; else skip "UI smoke" "run pnpm bootstrap"; fi
if [ -n "${VERIFY_SKIP_E2E:-}" ]; then skip "Site smoke" "VERIFY_SKIP_E2E"
elif [ -d node_modules/playwright ]; then run "Site smoke (the board on its site server)" node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --disable-warning=ExperimentalWarning tests/e2e/site-smoke.ts; else skip "Site smoke" "run pnpm bootstrap"; fi
if [ -n "${VERIFY_SKIP_E2E:-}" ]; then skip "Garden flicker" "VERIFY_SKIP_E2E"
elif [ -d node_modules/playwright ]; then run "Garden flicker (headless Chromium)" node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tests/e2e/garden-flicker.ts; else skip "Garden flicker" "run pnpm bootstrap"; fi
if [ -n "${VERIFY_SKIP_E2E:-}" ]; then skip "Theme walk" "VERIFY_SKIP_E2E"
elif [ -d node_modules/playwright ]; then run "Theme walk (every theme, both modes)" node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tests/e2e/theme-walk.ts; else skip "Theme walk" "run pnpm bootstrap"; fi
if command -v uv >/dev/null; then
  run "doc frontmatter" tools/check-doc-frontmatter
  run "python lint (ruff + pyright)" pnpm -s lint:py
else skip "doc frontmatter, python lint" "uv not installed"; fi

printf '\n'; printf '%s\n' "${rows[@]}"
exit $fail
