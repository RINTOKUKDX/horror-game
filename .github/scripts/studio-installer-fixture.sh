#!/usr/bin/env bash
# CI-only fixture (disposable GitHub runner, real systemd). Emulates the VPS layout with the
# production commit's files, then runs the unmodified vps-repair-updater.sh against it.
# No network to GitHub for the app, no Codex, no credentials, no real VPS.
set -Eeuo pipefail
PROD=c5ca123a0b4e06593d3f1048497be3d32a9b9f5c
ws=$GITHUB_WORKSPACE
base=/opt/horror-studio-preview
data=/home/studio/.horror-ai-workspace-v1
repo=$data/update-repo.git
remote=/srv/fixture-remote.git
unit=horror-studio.service
drop=/etc/systemd/system/$unit.d
conf=$drop/20-update-supervisor.conf
say(){ echo "::group::$1"; }
end(){ echo "::endgroup::"; }
http(){ curl -fsS --max-time 2 -o /dev/null http://127.0.0.1:8765/; }
main_cmd(){ tr '\0' ' ' <"/proc/$(systemctl show -p MainPID --value $unit)/cmdline"; }
wait_http(){ for i in {1..90}; do http && return 0; sleep 1; done; journalctl -u $unit --no-pager | tail -50; return 1; }

say 'Prepare runner'
ln -sf "$(command -v node)" /usr/bin/node
useradd -m -s /bin/bash studio
# Stand-in for the Codex CLI: only answers the sign-in status query (no model access exists here).
printf '#!/bin/sh\ncase " $* " in *" login status "*) echo "Logged in using ChatGPT"; exit 0;; esac\nexit 1\n' >/usr/local/bin/codex
chmod 755 /usr/local/bin/codex
git config --system safe.directory '*'
git clone -q --bare "$ws" "$remote"
head=$(git -C "$ws" rev-parse HEAD)
git -C "$remote" branch -f vps-studio-preview "$head"
chmod -R a+rX "$remote"
# Confine the fixed GitHub URL used by the supervisor and the installer to the local fixture remote.
git config --system url."$remote".insteadOf https://github.com/RINTOKUKDX/horror-game.git
end

say 'Emulate production install (supervisor and app from the production commit)'
install -d -m 755 "$base"
tmp=$(mktemp -d)
git -C "$ws" archive "$PROD" dev/ai-workspace | tar -x -C "$tmp"
for f in "$tmp"/dev/ai-workspace/*.{cjs,js,html,css}; do install -m 644 "$f" "$base/"; done
install -m 644 "$tmp/dev/ai-workspace/supervisor.cjs" "$base/vps-supervisor.cjs"
sudo -iu studio git clone -q --bare --single-branch --branch vps-studio-preview https://github.com/RINTOKUKDX/horror-game.git "$repo"
cat >/etc/systemd/system/$unit <<UNIT
[Unit]
Description=Fixture horror studio
[Service]
Type=simple
User=studio
Group=studio
WorkingDirectory=$base
Environment=HOME=/home/studio
Environment=HORROR_RUNTIME=vps
Environment=HORROR_VPS_ORIGIN=https://fixture.tail123.ts.net
ExecStart=/usr/bin/node $base/server.cjs
Restart=on-failure
RestartSec=10
UMask=0077
NoNewPrivileges=true
UNIT
install -d -m 755 "$drop"
printf '[Service]\nExecStart=\nExecStart=/usr/bin/node %s/vps-supervisor.cjs %s %s\n' "$base" "$repo" "$PROD" >"$conf"
systemctl daemon-reload
systemctl start $unit
wait_http
[[ -f $data/state.json ]]
main_cmd | grep -qF "$base/vps-supervisor.cjs"
echo 'PRODUCTION-LIKE SERVICE HTTP OK'
end

src=/root/src
git clone -q --branch vps-studio-preview "$remote" "$src"
installer=$src/dev/ai-workspace/vps-repair-updater.sh
before=$(sha256sum "$conf")
state_before=$(sha256sum "$data/state.json")

rm -f /var/log/horror-supervisor-install.log  # first run must create the log itself
say 'Busy app blocks the install without changes'
install -d -o studio -m 700 "$data/game-drafts/fixture"
echo '{"status":"running"}' | sudo -u studio tee "$data/game-drafts/fixture/job.json" >/dev/null
if bash "$installer" "$head"; then echo 'busy install should fail'; exit 1; fi
[[ $(sha256sum "$conf") == "$before" ]]
main_cmd | grep -qF "$base/vps-supervisor.cjs"
rm -rf "$data/game-drafts/fixture"
echo 'PASS: busy refusal'
end

say 'Revision mismatch is refused'
if bash "$installer" 0000000000000000000000000000000000000000; then exit 1; fi
[[ $(sha256sum "$conf") == "$before" ]]
echo 'PASS: revision mismatch refusal'
end

say 'New supervisor failing to start is rolled back'
printf '[Service]\nInaccessiblePaths=-%s/supervisor-%s\n' "$base" "$head" >"$drop/90-ci-break.conf"
systemctl daemon-reload
if out=$(bash "$installer" "$head" 2>&1); then echo "$out"; echo 'broken install should fail'; exit 1; fi
echo "$out"; grep -q 'PREVIOUS SUPERVISOR RESTORED, HTTP OK' <<<"$out"
[[ $(sha256sum "$conf") == "$before" ]]
wait_http
main_cmd | grep -qF "$base/vps-supervisor.cjs"
rm -f "$drop/90-ci-break.conf"; systemctl daemon-reload
echo 'PASS: rollback to previous supervisor'
end

say 'Install succeeds'
bash "$installer" "$head"
main_cmd | grep -qF "$base/supervisor-$head/supervisor.cjs"
for f in supervisor.cjs runtime.cjs recovery-backup.cjs; do [[ -f $base/supervisor-$head/$f && $(stat -c %U:%a "$base/supervisor-$head/$f") == root:644 ]]; done
if sudo -u studio test -w "$base/supervisor-$head"; then exit 1; fi
if sudo -u studio touch "$base/supervisor-$head/supervisor.cjs" 2>/dev/null; then exit 1; fi
[[ -f $base/vps-supervisor.cjs ]]
ls "$base"/supervisor-dropin-before-*.conf >/dev/null
sudo -u studio node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$data/state.json"
wait_http
sleep 5; systemctl is-active --quiet $unit; http
echo "state before: $state_before"; echo "state after:  $(sha256sum "$data/state.json")"
echo 'PASS: install, bundle ownership, service restart and HTTP'
end

say 'Re-run is a no-op'
bash "$installer" "$head" | grep -q 'ALREADY INSTALLED'
echo 'PASS: idempotent'
end
echo 'INSTALLER FIXTURE PASS'
