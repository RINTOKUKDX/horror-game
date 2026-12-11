#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
fail(){ printf '%s\n' "$1" >&2; exit 1; }
[[ "$#" == 3 ]] || fail 'Usage: bash sign-owner.sh RUN_ID COMMIT_SHA APK_SHA256'
[[ "${CODESPACES:-}" == true && -t 0 ]] || fail 'Owner private Codespace and interactive terminal required.'
run="$1"; commit="$2"; digest="$3"
[[ "$run" =~ ^[0-9]+$ && "$commit" =~ ^[a-f0-9]{40}$ && "$digest" =~ ^[a-f0-9]{64}$ ]] || fail 'Invalid build identifiers.'
repo=RINTOKUKDX/horror-game
cd "$(dirname "$0")"
[[ "$(git rev-parse --show-toplevel)" == /workspaces/horror-game ]] || fail 'Unexpected checkout.'
for cmd in gh java keytool sha256sum flock mktemp git; do command -v "$cmd" >/dev/null || fail "Missing tool: $cmd"; done
signer="$(command -v apksigner || true)"
if [[ -z "$signer" ]]; then
    sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
    [[ -n "$sdk" && -x "$sdk/build-tools/35.0.0/apksigner" ]] && signer="$sdk/build-tools/35.0.0/apksigner"
fi
[[ -n "$signer" ]] || fail 'apksigner not installed. No keys created; ask for the signing tool setup.'
[[ "$(gh run view "$run" -R "$repo" --json headSha,conclusion,workflowName --jq '.headSha + " " + .conclusion + " " + .workflowName')" == "$commit success Android owner unsigned APK" ]] || fail 'Build identity or result does not match.'
work="$(mktemp -d)"
trap 'unset OWNER_STORE_PASS; rm -rf -- "$work"' EXIT
gh run download "$run" -R "$repo" -n studio-launcher-owner-unsigned-v0.2.3 -D "$work" || fail 'Artifact download failed; no signing attempted.'
input="$work/launcher-unsigned.apk"
[[ -f "$input" && ! -L "$input" && "$(wc -c < "$input")" -le 1048576 ]] || fail 'Invalid APK.'
[[ "$(sha256sum "$input" | cut -d' ' -f1)" == "$digest" ]] || fail 'APK digest mismatch.'
# Store encrypted owner key outside git checkout, in persistent /workspaces.
private=/workspaces/.studio-launcher-signing-v1
[[ ! -L "$private" ]] || fail 'Unsafe key directory.'
mkdir -p -m 700 "$private"
[[ -O "$private" && "$(stat -c %a "$private")" == 700 ]] || fail 'Unsafe key directory permissions.'
exec 9>"$private/sign.lock"
flock -n 9 || fail 'Another signing process is active.'
key="$private/owner-signing.p12"
[[ ! -L "$key" ]] || fail 'Unsafe key path.'
if [[ -e "$key" ]]; then
    [[ -f "$key" && -O "$key" && "$(stat -c %a "$key")" == 600 ]] || fail 'Unsafe key permissions.'
    printf 'Existing key will be reused. Enter your signing passphrase.\n'
else
    printf 'Create your personal signing passphrase (12+ characters). Keep it privately; do not send it in chat.\n'
fi
IFS= read -r -s -p 'Signing passphrase: ' OWNER_STORE_PASS
printf '\n'
[[ "${#OWNER_STORE_PASS}" -ge 12 ]] || fail 'Passphrase too short.'
if [[ ! -e "$key" ]]; then
    IFS= read -r -s -p 'Repeat passphrase: ' again
    printf '\n'
    [[ "$again" == "$OWNER_STORE_PASS" ]] || fail 'Passphrases do not match.'
    unset again
    export OWNER_STORE_PASS
    keytool -genkeypair -alias studio-owner -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Studio Owner Launcher' -keystore "$work/owner.p12" -storetype PKCS12 -storepass:env OWNER_STORE_PASS -keypass:env OWNER_STORE_PASS >/dev/null
    install -m 600 "$work/owner.p12" "$key"
    printf 'Owner key created in private storage. Back it up securely before future deletion of this Codespace.\n'
fi
export OWNER_STORE_PASS
"$signer" sign --ks "$key" --ks-type PKCS12 --ks-key-alias studio-owner --ks-pass env:OWNER_STORE_PASS --key-pass env:OWNER_STORE_PASS --out "$work/studio-launcher-v0.2.3.apk" "$input"
cert="$(keytool -exportcert -alias studio-owner -keystore "$key" -storetype PKCS12 -storepass:env OWNER_STORE_PASS | sha256sum | cut -d' ' -f1)"
unset OWNER_STORE_PASS
"$signer" verify --verbose --print-certs "$work/studio-launcher-v0.2.3.apk" > "$work/verify.txt"
grep -Fx 'Verified using v2 scheme (APK Signature Scheme v2): true' "$work/verify.txt" >/dev/null || fail 'APK v2 signature verification failed.'
grep -Fx "Signer #1 certificate SHA-256 digest: $cert" "$work/verify.txt" >/dev/null || fail 'Signer certificate mismatch.'
# Only signed APK and checksum enter the git-ignored output directory.
[[ ! -L build ]] || fail 'Unsafe output directory.'
mkdir -p -m 700 build
[[ ! -L build/studio-launcher-v0.2.3.apk && ! -L build/studio-launcher-v0.2.3.apk.sha256 ]] || fail 'Unsafe output path.'
install -m 600 "$work/studio-launcher-v0.2.3.apk" build/studio-launcher-v0.2.3.apk
(cd build && sha256sum studio-launcher-v0.2.3.apk > studio-launcher-v0.2.3.apk.sha256)
printf 'SIGN OK\nAPK: dev/ai-launcher/build/studio-launcher-v0.2.3.apk\n'
printf 'Signer certificate SHA256: %s\n' "$cert"
