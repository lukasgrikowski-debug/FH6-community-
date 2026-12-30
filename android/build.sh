#!/bin/bash
# Baut die Test-App ohne Gradle. Aufruf: build.sh <Schlüsseldatei> <Versionsnummer>
set -euo pipefail
cd "$(dirname "$0")"; KEY=$1; VER=$2
BT=$(ls -d "$ANDROID_HOME"/build-tools/*/ | grep -v -- -rc | sort -V | tail -1)
for v in 35 34 36; do J="$ANDROID_HOME/platforms/android-$v/android.jar"; [ -f "$J" ] && break; done
echo "Werkzeuge: $BT, Plattform: $J"
python3 assets.py "$VER"
rm -rf out; mkdir -p out/classes out/gen
"$BT/aapt2" compile --dir res -o out/res.zip
"$BT/aapt2" link -o out/app.apk -I "$J" --manifest AndroidManifest.xml -A assets --java out/gen \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "$VER" --version-name "0.$VER" --auto-add-overlay out/res.zip
javac -nowarn -source 8 -target 8 -classpath "$J" -encoding UTF-8 -d out/classes src/*.java $(find out/gen -name '*.java')
"$BT/d8" --release --lib "$J" --min-api 26 --output out $(find out/classes -name '*.class')
(cd out && zip -q app.apk classes.dex)
"$BT/zipalign" -f -p 4 out/app.apk out/aligned.apk
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -alias test -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass testtest -keypass testtest -dname "CN=FH6 Community Test"
"$BT/apksigner" sign --ks "$KEY" --ks-pass pass:testtest --key-pass pass:testtest --out out/FH6-Community.apk out/aligned.apk
"$BT/apksigner" verify --verbose out/FH6-Community.apk
"$BT/aapt2" dump badging out/FH6-Community.apk | head -8
