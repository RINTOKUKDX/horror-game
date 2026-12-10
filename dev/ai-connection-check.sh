#!/usr/bin/env bash
# AI connection check v0.1.0 (2026-12-10 JST).
# Run ONLY on an owner-controlled private Linux host; never in public CI or Pages.
set -euo pipefail
umask 077
mode="${1:---status}"
case "$mode" in --status|--login|--send|--logout) ;; *) echo 'Usage: bash dev/ai-connection-check.sh [--status|--login|--send|--logout]'; exit 2;; esac
command -v codex >/dev/null || { echo 'Codex CLI is not installed. Install the official @openai/codex first.'; exit 2; }
# Separate credentials and configuration from normal Codex, never in the repository.
export CODEX_HOME="$HOME/.horror-ai-connection-check-v1"
mkdir -p "$CODEX_HOME"
chmod 700 "$CODEX_HOME"
if [[ ! -f "$CODEX_HOME/config.toml" ]]; then
  printf '%s\n' 'forced_login_method = "chatgpt"' 'cli_auth_credentials_store = "file"' 'sandbox_mode = "read-only"' 'approval_policy = "never"' > "$CODEX_HOME/config.toml"
fi
chmod 600 "$CODEX_HOME/config.toml"
# No API-key or alternate endpoint fallback.
unset OPENAI_API_KEY CODEX_API_KEY CODEX_ACCESS_TOKEN OPENAI_BASE_URL OPENAI_API_BASE CODEX_BASE_URL
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
cd "$work"
cli(){ command codex -c 'forced_login_method="chatgpt"' "$@"; }
chatgpt_login(){ local s; s="$(cli login status 2>&1)" || return 1; printf '%s\n' "$s" | grep -qi 'logged in using ChatGPT'; }
if [[ "$mode" == --login ]]; then
  echo 'Complete the official device sign-in yourself. Do not share the code, token, or auth file.'
  cli login --device-auth
elif [[ "$mode" == --logout ]]; then
  cli logout
  exit 0
fi
if ! chatgpt_login; then
  echo 'Not verified as ChatGPT subscription sign-in. No model request made.'
  echo 'Run --login to authorize the connection, then --status.'
  exit 3
fi
echo 'ChatGPT sign-in detected. API key fallback disabled.'
if [[ "$mode" != --send ]]; then
  echo 'No model request made. Use --send to run ONE text test against the included Codex allowance.'
  exit 0
fi
command -v timeout >/dev/null || { echo 'timeout is required; no request made.'; exit 2; }
# No repo files, shell tool instructions or write permission, no retries.
# Only print PASS on an exact response from a successfully completed process.
if result="$(timeout 180s codex -c 'forced_login_method="chatgpt"' -c 'approval_policy="never"' exec --sandbox read-only --skip-git-repo-check --ephemeral 'Reply with exactly HORROR_AI_CONNECTION_OK. Do not run tools, read files, or make changes.' </dev/null 2>"$work/check-error.log")"; then
  if [[ "$(printf '%s' "$result" | tr -d '\r' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')" == HORROR_AI_CONNECTION_OK ]]; then
    echo 'PASS: completed text round trip via Codex CLI with ChatGPT sign-in.'
    exit 0
  fi
fi
echo 'FAIL: text round trip was not verified. No automatic retry or API fallback. Check your usage and sign-in.'
exit 4
