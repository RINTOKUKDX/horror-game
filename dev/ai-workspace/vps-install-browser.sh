#!/usr/bin/env bash
# v0.8.0 2026-12-14 JST: one-time setup so the 制作AI can open the game screen and take a screenshot after an implementation.
# Installs Playwright (global) and its Chromium into /opt/pw-browsers, readable by the studio user. No service, data or login changes.
set -euo pipefail
[[ $(id -u) == 0 ]] || { echo 'Run as administrator (sudo)'; exit 1; }
npm install -g playwright@1.56.1
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npx -y playwright@1.56.1 install --with-deps chromium
chmod -R a+rX /opt/pw-browsers
sudo -u studio env PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers NODE_PATH="$(npm root -g)" node -e 'require("playwright").chromium.launch().then(b=>b.close()).then(()=>console.log("BROWSER OK"))'
