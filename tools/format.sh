#!/usr/bin/env bash
# Rewrites files to the formatters' default style: Prettier for everything it supports, Ruff for models/**/*.py.
# `pnpm lint` and `pnpm lint:py` only check. Skips Python when uv is missing.
cd "$(dirname "$0")/.." || exit 2
# Twice: Prettier's first pass over a long method chain can leave a layout its second pass changes again,
# and `pnpm lint` checks against the stable one.
for _ in 1 2; do prettier --write --cache --log-level warn . || exit 1; done
if command -v uv >/dev/null; then uv run ruff check --fix --quiet && uv run ruff format --quiet; else echo "SKIP  ruff (uv not installed)"; fi
