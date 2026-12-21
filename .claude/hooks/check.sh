#!/bin/bash
# When Claude finishes a turn that touched code, run typecheck and tests.
# Exit 2 hands the failure back to Claude to fix.
cd "$CLAUDE_PROJECT_DIR" || exit 0

# Already retrying because of this hook: let Claude stop and report.
grep -q '"stop_hook_active": *true' && exit 0
[ -z "$(git status --porcelain -- services package.json 2>/dev/null)" ] && exit 0

# Claude may have been started from a shell on an older Node.
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" && nvm use >/dev/null

if ! out=$(npm run check 2>&1); then
  echo "npm run check failed. Fix it, or say plainly why it can't pass:" >&2
  echo "$out" | tail -60 >&2
  exit 2
fi
