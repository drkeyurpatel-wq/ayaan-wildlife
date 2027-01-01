#!/bin/bash
# Builds and signs the two app files: wild-india.aab for the store, and wild-india.apk to try on a phone.
# Needs: Java 17 or newer, Gradle 8.11 or newer, ANDROID_HOME with build-tools 36.0.0 and platform 36, and the key folder (never in this repository):
#   KEYS=/path/to/keys ./android/build.sh      (keys/android.keystore and keys/password.txt)
set -euo pipefail
cd "$(dirname "$0")"; : "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}" "${KEYS:?Set KEYS to the folder with android.keystore and password.txt}"
KEYS=$(cd "$KEYS" && pwd); BT="$ANDROID_HOME/build-tools/36.0.0"; O=project/app/build/outputs
[ -d project ] || { echo "Run node android/make.cjs first"; exit 1; }
echo "sdk.dir=$ANDROID_HOME" > project/local.properties
(cd project && gradle ${GRADLE_ARGS:-} --no-daemon bundleRelease assembleRelease lintRelease)
mkdir -p out
"$BT/zipalign" -f -P 16 4 "$O/apk/release/app-release-unsigned.apk" out/wild-india.apk
"$BT/apksigner" sign --v4-signing-enabled false --ks "$KEYS/android.keystore" --ks-key-alias wildindia --ks-pass "file:$KEYS/password.txt" out/wild-india.apk
cp "$O/bundle/release/app-release.aab" out/wild-india.aab
jarsigner -keystore "$KEYS/android.keystore" -storepass:file "$KEYS/password.txt" -sigalg SHA256withRSA -digestalg SHA-256 out/wild-india.aab wildindia > /dev/null
"$BT/apksigner" verify --print-certs out/wild-india.apk | grep "SHA-256"
jarsigner -verify out/wild-india.aab | grep -i "jar verified"
ls -l out
