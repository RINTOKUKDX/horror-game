#!/usr/bin/env bash
# v0.2.9 / 2026-12-11 JST. Repair the installed stable supervisor only.
set -Eeuo pipefail
[[ $(id -u) == 0 ]] || exit 1
src=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
rev=$(git -C "$src" rev-parse HEAD)
[[ "$rev" == "${1:-}" && "$rev" =~ ^[0-9a-f]{40}$ ]]
[[ $(git -C "$src" branch --show-current) == vps-studio-preview ]]
[[ -z $(git -C "$src" status --porcelain --untracked-files=no) ]]
unit=horror-studio.service
base=/opt/horror-studio-preview
dest="$base/vps-supervisor.cjs"
[[ -f "$dest" && -f /etc/systemd/system/horror-studio.service.d/20-update-supervisor.conf ]]
systemctl is-active --quiet "$unit"
state=/home/studio/.horror-ai-workspace-v1/state.json
repo=/home/studio/.horror-ai-workspace-v1/update-repo.git
sudo -iu studio node -e 'const fs=require("fs");const s=JSON.parse(fs.readFileSync(process.argv[1]));if(s.schema!==1||!s.streams||Object.values(s.streams).some(v=>v.turns.some(t=>t.status==="running")))process.exit(1)' "$state"
sudo -iu studio env GIT_TERMINAL_PROMPT=0 git -C "$repo" fetch --no-tags https://github.com/RINTOKUKDX/horror-game.git +refs/heads/vps-studio-preview:refs/horror-ai/repair-candidate
[[ $(sudo -iu studio git -C "$repo" rev-parse refs/horror-ai/repair-candidate) == "$rev" ]]
tmp=$(mktemp -d)
chmod 755 "$tmp"
trap 'rm -rf "$tmp"' EXIT
for f in "$src"/dev/ai-workspace/*.cjs "$src"/dev/ai-workspace/*.js; do install -m 644 "$f" "$tmp/"; done
for f in "$tmp"/*.cjs "$tmp"/*.js; do sudo -u studio /usr/bin/node --check "$f"; done
for t in test.cjs request-guard-test.cjs runtime-test.cjs; do sudo -u studio /usr/bin/node "$tmp/$t"; done
backup=$(mktemp "$base/supervisor-before-repair.XXXXXX")
cp "$dest" "$backup"
chmod 600 "$backup"
rollback(){
 trap - ERR
 install -m 644 "$backup" "$dest"
 systemctl restart "$unit" || true
 echo 'REPAIR FAILED: OLD SUPERVISOR RESTORED'
 exit 1
}
trap rollback ERR
install -m 644 "$tmp/supervisor.cjs" "$dest"
systemctl restart "$unit"
for i in {1..45}; do
 if curl -fsS --max-time 1 http://127.0.0.1:8765/ >/dev/null 2>&1 && systemctl is-active --quiet "$unit"; then
  echo 'UPDATE REPAIR OK'
  exit 0
 fi
 sleep 1
done
rollback
