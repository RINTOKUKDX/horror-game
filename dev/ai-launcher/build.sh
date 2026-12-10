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
javac -d "$out/test" LaunchPolicy.java LaunchPolicyTest.java LaunchSession.java LaunchSessionTest.java
java -cp "$out/test" studio.launcher.LaunchPolicyTest
java -cp "$out/test" studio.launcher.LaunchSessionTest
javac --release 8 -encoding UTF-8 -cp "$platform" -d "$out/classes" LaunchPolicy.java LaunchSession.java TokenVault.java CodespacesApi.java MainActivity.java
jar cf "$out/classes.jar" -C "$out/classes" .
"$bt/d8" --min-api 23 --lib "$platform" --output "$out/dex" "$out/classes.jar"
"$bt/aapt2" link --manifest AndroidManifest.xml -I "$platform" --min-sdk-version 23 --target-sdk-version 35 -o "$out/base.apk"
zip -q -j "$out/base.apk" "$out/dex/classes.dex"
"$bt/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
# Verification build is unsigned. Never generate or upload a release signing key here.
if [[ "${1:-}" == "--output-unsigned" ]]; then
    mkdir -p build
    cp "$out/aligned.apk" build/launcher-unsigned.apk
fi
echo 'Build complete: unsigned; not installable until safely signed.'
