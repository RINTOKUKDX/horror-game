#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
[[ -n "$sdk" ]] || { echo 'Android SDK required'; exit 2; }
platform="$sdk/platforms/android-35/android.jar"
bt="$sdk/build-tools/35.0.0"
[[ -f "$platform" && -x "$bt/aapt2" && -x "$bt/d8" && -x "$bt/zipalign" ]] || { echo 'Android 35 SDK + build-tools 35.0.0 required'; exit 2; }
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/test" "$out/classes" "$out/dex"
manifest=AndroidManifest.xml
if [[ "${1:-}" == "--output-trial" ]]; then
    sed -e 's/package="studio.launcher"/package="studio.launcher.trial"/' -e 's/制作AI 起動器/制作AI 起動器 試験版/' -e '/android.permission.INTERNET/d' AndroidManifest.xml > "$out/trial-manifest.xml"
    manifest="$out/trial-manifest.xml"
fi
javac -d "$out/test" LaunchPolicy.java LaunchPolicyTest.java LaunchSession.java LaunchSessionTest.java
java -cp "$out/test" studio.launcher.LaunchPolicyTest
java -cp "$out/test" studio.launcher.LaunchSessionTest
javac --release 8 -encoding UTF-8 -cp "$platform" -d "$out/classes" LaunchPolicy.java LaunchSession.java TokenVault.java CodespacesApi.java MainActivity.java
jar cf "$out/classes.jar" -C "$out/classes" .
"$bt/d8" --min-api 23 --lib "$platform" --output "$out/dex" "$out/classes.jar"
"$bt/aapt2" link --manifest "$manifest" -I "$platform" --min-sdk-version 23 --target-sdk-version 35 -o "$out/base.apk"
zip -q -j "$out/base.apk" "$out/dex/classes.dex"
"$bt/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
# Verification build is unsigned. Never generate or upload a release signing key here.
if [[ "${1:-}" == "--output-unsigned" ]]; then
    mkdir -p build
    cp "$out/aligned.apk" build/launcher-unsigned.apk
elif [[ "${1:-}" == "--output-trial" ]]; then
    [[ -x "$bt/apksigner" ]] || exit 2
    # Temporary test key: never upload or use for production.
    export TRIAL_STORE_PASS="$(openssl rand -hex 24)"
    keytool -genkeypair -alias trial -keyalg RSA -keysize 2048 -validity 365 -dname "CN=Studio Offline Trial" -keystore "$out/trial.p12" -storetype PKCS12 -storepass:env TRIAL_STORE_PASS -keypass:env TRIAL_STORE_PASS >/dev/null 2>&1
    mkdir -p build/trial
    "$bt/apksigner" sign --ks "$out/trial.p12" --ks-key-alias trial --ks-pass env:TRIAL_STORE_PASS --key-pass env:TRIAL_STORE_PASS --out build/trial/launcher-trial.apk "$out/aligned.apk"
    unset TRIAL_STORE_PASS
    "$bt/apksigner" verify --verbose --print-certs build/trial/launcher-trial.apk
    "$bt/aapt2" dump badging build/trial/launcher-trial.apk | grep -F "package: name='studio.launcher.trial'" || exit 1
    if "$bt/aapt2" dump permissions build/trial/launcher-trial.apk | grep -q "android.permission.INTERNET"; then echo "Unexpected internet permission"; exit 1; fi
    [[ "$(wc -c < build/trial/launcher-trial.apk)" -le 1048576 ]] || exit 1
    (cd build/trial && sha256sum launcher-trial.apk > SHA256SUMS.txt)
    echo "Offline trial signed and verified; no production key retained."
fi
if [[ "${1:-}" != "--output-trial" ]]; then
    echo 'Build complete: unsigned; not installable until safely signed.'
fi
