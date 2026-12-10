#!/usr/bin/env bash
# Optional VS Code folder-open task. Never sign in or send an AI request.
set -euo pipefail
umask 077
if [[ "${CODESPACES:-}" != true ]]; then
  echo '非公開Codespaces以外では自動起動しません。'
  exit 0
fi
if [[ ! -d "$HOME/.horror-ai-connection-check-v1" ]]; then
  echo '既存のChatGPT接続設定がないため起動を見送りました。'
  exit 0
fi
cd "$(git rev-parse --show-toplevel)"
exec bash dev/ai-workspace/start.sh
