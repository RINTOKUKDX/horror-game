#!/usr/bin/env bash
# v0.3.1 / 2026-12-12 JST. Install the stable supervisor bundle (supervisor + its local modules).
# - Installs into a new root-owned folder per commit; existing files are never overwritten.
# - The app's own updater cannot change this folder (supervisor never writes it, studio cannot).
# - Switches by atomically replacing one systemd drop-in; any failure restores the previous one.
# Usage (as root, inside a clean checkout of vps-studio-preview):
#   bash dev/ai-workspace/vps-repair-updater.sh "$(git rev-parse HEAD)"
set -Eeuo pipefail
umask 022
# Keep running if the SSH session drops; output is also kept in a root-only log.
trap '' HUP PIPE
log=/var/log/horror-supervisor-install.log
[[ $(id -u) == 0 ]] || { echo 'Administrator required'; exit 1; }
# Create the log before redirecting (the tee process starts asynchronously).
touch "$log"
chmod 600 "$log"
exec > >(tee -a "$log") 2>&1
echo "=== $(date -Is) supervisor install v0.3.1"
exec 9>/run/horror-supervisor-install.lock
flock -n 9 || { echo 'Another installation is running; no changes'; exit 1; }
fail(){ echo "STOPPED: $1 (no changes made)"; exit 1; }

src=$(git -C "$(dirname "$(readlink -f "$0")")" rev-parse --show-toplevel)
rev=$(git -C "$src" rev-parse HEAD)
[[ "$rev" =~ ^[0-9a-f]{40}$ && "${1:-}" == "$rev" ]] || fail 'Revision mismatch'
[[ $(git -C "$src" branch --show-current) == vps-studio-preview ]] || fail 'Wrong branch'
[[ -z $(git -C "$src" status --porcelain --untracked-files=no) ]] || fail 'Source has local modifications'

unit=horror-studio.service
base=/opt/horror-studio-preview
drop=/etc/systemd/system/horror-studio.service.d
conf="$drop/20-update-supervisor.conf"
home=/home/studio
data="$home/.horror-ai-workspace-v1"
repo="$data/update-repo.git"
bundle="$base/supervisor-$rev"
[[ -f /etc/systemd/system/$unit && -f "$conf" && -d "$repo" && -f "$data/state.json" ]] || fail 'Unexpected installation state'
systemctl is-active --quiet "$unit" || fail 'Service is not running'

# The existing drop-in must have exactly the format written by vps-enable-updates.sh / this script.
mapfile -t lines < <(grep -v '^[[:space:]]*$' "$conf")
[[ ${#lines[@]} == 3 && ${lines[0]} == '[Service]' && ${lines[1]} == 'ExecStart=' ]] || fail 'Unexpected drop-in format'
read -r -a exec_args <<<"${lines[2]#ExecStart=}"
[[ ${#exec_args[@]} == 4 && ${exec_args[0]} == /usr/bin/node && ${exec_args[2]} == "$repo" && ${exec_args[3]} =~ ^[0-9a-f]{40}$ ]] || fail 'Unexpected ExecStart'
old_entry=${exec_args[1]}
initial=${exec_args[3]}
[[ $old_entry == "$base/vps-supervisor.cjs" || $old_entry =~ ^$base/supervisor-[0-9a-f]{40}/supervisor\.cjs$ ]] || fail 'Unexpected supervisor path'
if [[ $old_entry == "$bundle/supervisor.cjs" ]]; then echo 'ALREADY INSTALLED'; exit 0; fi

# The installed source must be the published branch head (no local-only commits).
sudo -iu studio env GIT_TERMINAL_PROMPT=0 git -C "$repo" fetch -q --no-tags https://github.com/RINTOKUKDX/horror-game.git +refs/heads/vps-studio-preview:refs/horror-ai/repair-candidate
[[ $(sudo -iu studio git -C "$repo" rev-parse refs/horror-ai/repair-candidate) == "$rev" ]] || fail 'Checkout is not the published branch head'

# Collect supervisor.cjs and every local module it requires, recursively, so none can be missing.
ws="$src/dev/ai-workspace"
mapfile -t parts < <(node -e '
const fs=require("fs"),path=require("path"),dir=process.argv[1],seen=new Set();
(function walk(n){if(seen.has(n))return;if(!/^[a-z0-9-]+\.cjs$/.test(n))throw Error("bad module "+n);seen.add(n);
 for(const m of fs.readFileSync(path.join(dir,n),"utf8").matchAll(/require\(\x27\.\/([^\x27]+)\x27\)/g))walk(m[1])})("supervisor.cjs");
console.log([...seen].join("\n"))' "$ws")
printf 'Bundle parts: %s\n' "${parts[*]}"
[[ " ${parts[*]} " == *' recovery-backup.cjs '* && " ${parts[*]} " == *' runtime.cjs '* ]] || fail 'Required modules not found'

tmp=$(mktemp -d)
cleanup(){ rm -rf "$tmp"; }
trap cleanup EXIT
chmod 755 "$tmp"
install -m 644 "$ws"/*.cjs "$tmp/"
for f in "${parts[@]}"; do sudo -u studio /usr/bin/node --check "$tmp/$f"; done
# Behaviour checks run as the service account in throwaway folders, never on live data.
# The test copy is separate from the root-owned files that will be installed.
check=$(sudo -u studio mktemp -d)
cp "$tmp"/*.cjs "$check/"; chown -R studio "$check"
for t in recovery-backup-test.cjs supervisor-fixture-test.cjs; do
  (cd "$check" && sudo -u studio env HOME="$check" TMPDIR="$check" /usr/bin/node "$check/$t") || { rm -rf "$check"; fail "Check failed: $t"; }
done
rm -rf "$check"

# Refuse to restart while the app is answering, queued, publishing or recovering.
busy(){
  [[ -e "$data/supervisor/update-transaction.json" || -e "$data/.recovery-pending.json" ]] && { echo 'update or recovery in progress'; return 0; }
  pgrep -u studio -f '(^|/)codex( |$)' >/dev/null && { echo 'AI process running'; return 0; }
  sudo -u studio node -e '
const fs=require("fs"),path=require("path"),d=process.argv[1];const hot=new Set(["running","queued"]);
function scan(v){if(Array.isArray(v))return v.some(scan);if(v&&typeof v==="object")return Object.entries(v).some(([k,x])=>(k==="status"&&hot.has(x))||scan(x));return false}
const files=[path.join(d,"state.json"),path.join(d,"implementation-trial","job.json")];
const drafts=path.join(d,"game-drafts");if(fs.existsSync(drafts))for(const s of fs.readdirSync(drafts)){const p=path.join(drafts,s);if(fs.statSync(p).isDirectory())for(const n of fs.readdirSync(p))if(/^job.*\.json$/.test(n))files.push(path.join(p,n))}
for(const f of files){if(!fs.existsSync(f))continue;if(scan(JSON.parse(fs.readFileSync(f,"utf8")))){console.log("job active: "+path.basename(path.dirname(f))+"/"+path.basename(f));process.exit(3)}}
process.exit(0)' "$data"
  # 0 = idle. Busy (3) and unreadable records (any other code) both block the install.
  [[ $? != 0 ]]
}
if busy; then fail 'App is busy; retry when idle'; fi

# Place the bundle atomically (temporary name in the same folder, then rename).
if [[ -d "$bundle" ]]; then
  for f in "${parts[@]}"; do cmp -s "$tmp/$f" "$bundle/$f" || fail "Existing $bundle differs"; done
else
  stage=$(mktemp -d "$base/.supervisor-stage.XXXXXX")
  for f in "${parts[@]}"; do install -m 644 "$tmp/$f" "$stage/$f"; done
  chmod 755 "$stage"; sync
  mv -T "$stage" "$bundle"
fi
chown -R root:root "$bundle"
[[ $(stat -c %U "$base") == root ]] || fail 'Install folder not owned by root'
sudo -u studio test -w "$bundle" && fail 'Bundle writable by service account'

backup="$base/supervisor-dropin-before-$(date +%Y%m%d%H%M%S).conf"
cp -p "$conf" "$backup"; chmod 600 "$backup"
echo "Previous drop-in saved: $backup"

rollback(){
  trap - ERR
  echo 'Install failed; restoring previous supervisor'
  cp -p "$backup" "$conf.new" && mv -f "$conf.new" "$conf"
  systemctl daemon-reload
  systemctl restart "$unit" || true
  if curl -fsS --retry 20 --retry-connrefused --retry-delay 1 --max-time 2 -o /dev/null http://127.0.0.1:8765/; then echo 'PREVIOUS SUPERVISOR RESTORED, HTTP OK'; else echo 'PREVIOUS SUPERVISOR RESTORED, HTTP NEEDS CHECK'; fi
  exit 1
}
trap rollback ERR

if busy; then fail 'App became busy; retry when idle'; fi
printf '[Service]\nExecStart=\nExecStart=/usr/bin/node %s/supervisor.cjs %s %s\n' "$bundle" "$repo" "$initial" >"$conf.new"
chmod 644 "$conf.new"; sync
mv -f "$conf.new" "$conf"
systemctl daemon-reload
systemctl restart "$unit"

ok=0
for i in {1..60}; do
  pid=$(systemctl show -p MainPID --value "$unit")
  if [[ $pid != 0 ]] && tr '\0' ' ' <"/proc/$pid/cmdline" 2>/dev/null | grep -qF "$bundle/supervisor.cjs" && curl -fsS --max-time 1 -o /dev/null http://127.0.0.1:8765/; then ok=1; break; fi
  sleep 1
done
[[ $ok == 1 ]] || rollback
# Must stay up with the same process (catches an immediate crash loop).
sleep 10
[[ $(systemctl show -p MainPID --value "$unit") == "$pid" ]] && systemctl is-active --quiet "$unit" && curl -fsS --max-time 2 -o /dev/null http://127.0.0.1:8765/ || rollback
trap - ERR
echo "SUPERVISOR INSTALL OK $rev"
