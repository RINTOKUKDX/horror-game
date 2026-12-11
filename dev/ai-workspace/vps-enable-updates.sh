#!/usr/bin/env bash
# One-time v0.2.6 VPS update supervisor activation, 2026-12-11 JST.
set -Eeuo pipefail
[[ $(id -u) == 0 ]] || { echo 'Administrator required'; exit 1; }
source_dir=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
initial=$(git -C "$source_dir" rev-parse HEAD)
[[ "$initial" =~ ^[0-9a-f]{40}$ && "${1:-}" == "$initial" ]] || { echo 'Revision mismatch'; exit 1; }
[[ $(git -C "$source_dir" branch --show-current) == vps-studio-preview ]] || { echo 'Wrong branch'; exit 1; }
[[ -z $(git -C "$source_dir" status --porcelain --untracked-files=no) ]] || { echo 'Source has local modifications'; exit 1; }
unit=horror-studio.service
base=/opt/horror-studio-preview
drop=/etc/systemd/system/horror-studio.service.d
conf="$drop/20-update-supervisor.conf"
repo=/home/studio/.horror-ai-workspace-v1/update-repo.git
[[ -f "$base/server.cjs" && -f /etc/systemd/system/$unit && ! -e "$conf" && ! -e "$repo" ]] || { echo 'Unexpected installation state; no changes'; exit 1; }
systemctl is-active --quiet "$unit"
cd "$source_dir/dev/ai-workspace"
for f in *.cjs *.js; do node --check "$f"; done
node test.cjs
node request-guard-test.cjs
node runtime-test.cjs
# Clone only the approved branch as the unprivileged account, without credentials.
sudo -iu studio env GIT_TERMINAL_PROMPT=0 git clone --bare --single-branch --branch vps-studio-preview https://github.com/RINTOKUKDX/horror-game.git "$repo"
sudo -iu studio git -C "$repo" cat-file -e "$initial^{commit}"
# Preserve current session and state. Refuse to interrupt an active reply.
sudo -iu studio node -e 'const fs=require("fs"),p=process.env.HOME+"/.horror-ai-workspace-v1/";const s=JSON.parse(fs.readFileSync(p+"state.json"));const a=JSON.parse(fs.readFileSync(p+"vps-session.json"));if(s.schema!==1||!s.streams||!a.paired||!a.secret||Object.values(s.streams).some(v=>v.turns.some(t=>t.status==="running")))process.exit(1);console.log("STATE AND SESSION OK")'
install -m 644 supervisor.cjs "$base/vps-supervisor.cjs"
# The supervisor loads these modules from its own folder.
install -m 644 runtime.cjs recovery-backup.cjs "$base/"
install -d -m 755 "$drop"
rollback(){
  trap - ERR
  echo 'Activation failed; restoring standalone service'
  rm -f "$conf"
  systemctl daemon-reload
  systemctl restart "$unit" || true
  if curl -fsS --retry 10 --retry-connrefused --retry-delay 1 --max-time 2 http://127.0.0.1:8765/ >/dev/null; then echo 'OLD SERVICE HTTP OK'; else echo 'OLD SERVICE NEEDS CHECK'; fi
  exit 1
}
trap rollback ERR
cat >"$conf" <<EOF
[Service]
ExecStart=
ExecStart=/usr/bin/node $base/vps-supervisor.cjs $repo $initial
EOF
systemctl daemon-reload
systemctl restart "$unit"
for i in {1..45}; do
  if curl -fsS --max-time 1 http://127.0.0.1:8765/ 2>/dev/null | grep -q 'content="0.2.6"'; then
    systemctl is-active --quiet "$unit"
    echo 'UPDATE SUPERVISOR OK'
    exit 0
  fi
  sleep 1
done
rollback
