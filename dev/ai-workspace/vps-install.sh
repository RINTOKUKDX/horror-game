#!/usr/bin/env bash
# v0.2.5 preview, 2026-12-11 JST. No model calls or public exposure.
set -euo pipefail
trap 'echo "Installation stopped at line $LINENO (exit $?)" >&2' ERR
[[ $(id -u) == 0 ]] || { echo 'Run as administrator'; exit 1; }
id studio >/dev/null
origin=$(tailscale status --json | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{let x=JSON.parse(s);if(x.BackendState!=="Running"||!x.Self?.DNSName)process.exit(1);console.log("https://"+x.Self.DNSName.replace(/\.$/,""))})')
[[ "$origin" =~ ^https://[a-z0-9.-]+\.ts\.net$ ]]
cd "$(dirname "$0")"
for f in *.cjs *.js; do node --check "$f"; done
node test.cjs
node request-guard-test.cjs
node runtime-test.cjs
# Do not overwrite an existing installation or migrated state.
[[ ! -e /etc/systemd/system/horror-studio.service && ! -e /opt/horror-studio-preview ]] || { echo 'Existing installation: stop and inspect'; exit 1; }
[[ ! -e /home/studio/.horror-ai-workspace-v1/state.json ]] || { echo 'Existing history: stop and inspect'; exit 1; }
# Codex may report login status on stderr; preserve exit status and inspect both streams.
if ! auth_status=$(sudo -iu studio env CODEX_HOME=/home/studio/.horror-ai-connection-check-v1 codex -c 'forced_login_method="chatgpt"' login status 2>&1); then
 echo 'Codex login status command failed'; exit 1
fi
if ! grep -qi 'logged in using ChatGPT' <<<"$auth_status"; then
 echo 'ChatGPT authentication not verified'; exit 1
fi
echo 'ChatGPT authentication verified'
echo 'Installing private service...'
install -d -m 755 /opt/horror-studio-preview
for f in *.cjs *.js *.html *.css; do install -m 644 "$f" /opt/horror-studio-preview/; done
cat >/etc/systemd/system/horror-studio.service <<EOF
[Unit]
Description=Private horror studio preview v0.2.5
After=network-online.target tailscaled.service
Wants=network-online.target
[Service]
Type=simple
User=studio
Group=studio
WorkingDirectory=/opt/horror-studio-preview
Environment=HOME=/home/studio
Environment=HORROR_RUNTIME=vps
Environment=HORROR_VPS_ORIGIN=$origin
ExecStart=/usr/bin/node /opt/horror-studio-preview/server.cjs
Restart=on-failure
RestartSec=10
UMask=0077
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now horror-studio.service
for i in {1..20}; do
 if curl -fsS --max-time 1 http://127.0.0.1:8765/ >/dev/null; then echo 'LOCAL HTTP OK'; exit 0; fi
 sleep 1
done
systemctl status horror-studio.service --no-pager
exit 1
