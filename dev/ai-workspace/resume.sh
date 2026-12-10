#!/usr/bin/env bash
# Optional Codespaces lifecycle / VS Code task. Never sign in or send a model request.
set -euo pipefail
umask 077
if [[ "${CODESPACES:-}" != true ]]; then
  echo '非公開Codespaces以外では自動起動しません。'
  exit 0
fi
if [[ ! -d "$HOME/.horror-ai-connection-check-v1" ]] || ! command -v codex >/dev/null; then
  echo '既存のChatGPT接続設定またはCodex CLIが未準備のため起動を見送りました。'
  exit 0
fi
cd "$(git rev-parse --show-toplevel)"
logdir="$HOME/.horror-ai-workspace-v1/supervisor"
mkdir -p "$logdir"
chmod 700 "$logdir"
log="$logdir/resume.log"
touch "$log"
chmod 600 "$log"
# Keep pairing information out of lifecycle and editor task logs.
if bash dev/ai-workspace/start.sh >"$log" 2>&1; then
  echo '制作AIの起動処理を実行しました。'
else
  echo '制作AIの起動処理に失敗しました。非公開のresume.logを所有者が確認してください。'
  exit 1
fi
