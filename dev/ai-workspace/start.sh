#!/usr/bin/env bash
# v0.2.4 — One-time installation / recovery. Owner-controlled private Codespaces only.
set -euo pipefail
umask 077
[[ "${CODESPACES:-}" == true ]] || { echo 'Private Codespaces only'; exit 1; }
cd "$(git rev-parse --show-toplevel)"
repo="$PWD"
root="$HOME/.horror-ai-workspace-v1/supervisor"
mkdir -p "$root"
chmod 700 "$root"
# Prevent two launchers from running concurrently.
command -v flock >/dev/null && command -v fuser >/dev/null && command -v setsid >/dev/null && command -v curl >/dev/null || { echo 'flock, fuser, setsid and curl required'; exit 1; }
http_ready(){ [[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 1 http://127.0.0.1:8765/ || true)" == 200 ]]; }
exec 9>"$root/install.lock"
flock -n 9 || { echo 'Setup already in progress'; exit 1; }
if [[ -f "$root/pid" ]]; then
  pid="$(cat "$root/pid")"
  if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
    if http_ready; then
      echo '制作AIの更新管理はすでに起動しています。チャットを開いてください。'
      exit 0
    fi
    echo 'Existing PID but HTTP not ready; nothing was stopped.'
    exit 1
  fi
fi
# Only stop the known older workspace server, not arbitrary port users.
pids="$(fuser 8765/tcp 2>/dev/null || true)"
for pid in $pids; do
  [[ "$pid" =~ ^[0-9]+$ ]] || exit 1
  mapfile -d '' -t args < "/proc/$pid/cmdline" || exit 1
  cwd="$(readlink -f "/proc/$pid/cwd")"
  if [[ "${#args[@]}" -ne 2 || "$(basename "${args[0]}")" != node || "$cwd" != "$repo" || ( "${args[1]}" != dev/ai-workspace/server.cjs && "${args[1]}" != "$repo/dev/ai-workspace/server.cjs" ) ]]; then
    echo '8765 is occupied by another process. Nothing was stopped.'; exit 1
  fi
done
for pid in $pids; do kill -TERM "$pid" 2>/dev/null || true; done
for i in {1..20}; do
  if ! fuser 8765/tcp >/dev/null 2>&1; then break; fi
  sleep .25
done
if fuser 8765/tcp >/dev/null 2>&1; then echo 'Old server is still stopping'; exit 1; fi
commit="$(git rev-parse HEAD)"
for f in supervisor.cjs runtime.cjs recovery-backup.cjs; do cp "dev/ai-workspace/$f" "$root/$f"; done
# Close the installer lock and detach from the lifecycle command process group.
nohup setsid --fork node "$root/supervisor.cjs" "$repo" "$commit" 9>&- </dev/null >"$root/start.log" 2>&1 &
for i in {1..40}; do
  if grep -q 'PRIVATE PORT ONLY' "$root/start.log" 2>/dev/null && http_ready; then cat "$root/start.log"; exit 0; fi
  sleep .5
done
cat "$root/start.log"
echo '起動完了を確認できませんでした。上の表示を確認してください。'
exit 1
