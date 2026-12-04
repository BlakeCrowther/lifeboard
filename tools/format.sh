#!/usr/bin/env bash
# Rewrites files to the formatters' default style: Prettier for everything it supports, Ruff for models/**/*.py.
# `pnpm lint` and `pnpm lint:py` only check. Skips Python when uv is missing.
cd "$(dirname "$0")/.." || exit 2
prettier=node_modules/.bin/prettier
changed=$($prettier --write --cache --list-different .) || exit 1
# A file Prettier just rewrote can change again on a second pass (long method chains). Re-run only those, uncached:
# the cache marks a written file as already formatted.
[ -z "$changed" ] || printf '%s\n' "$changed" | xargs "$prettier" --write --log-level warn || exit 1
if command -v uv >/dev/null; then uv run ruff check --fix --quiet && uv run ruff format --quiet; else echo "SKIP  ruff (uv not installed)"; fi
