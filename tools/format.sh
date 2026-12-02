#!/usr/bin/env bash
# Rewrites files to the formatters' default style: Prettier for everything it supports, Ruff for models/**/*.py.
# `pnpm lint` and `pnpm lint:py` only check. Skips Python when uv is missing.
cd "$(dirname "$0")/.." || exit 2
pnpm -s exec prettier --write --log-level warn . || exit 1
if command -v uv >/dev/null; then uv run ruff check --fix --select I --quiet && uv run ruff format --quiet; else echo "SKIP  ruff format (uv not installed)"; fi
