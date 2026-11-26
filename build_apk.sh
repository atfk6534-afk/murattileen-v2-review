#!/bin/bash
# Build the APK: aapt2 -> javac -> d8 -> zipalign -> apksigner
set -e
cd "$(dirname "$0")"
export PATH="$(pwd)/dl/jdk-17.0.21.1+2/bin:$PATH"
BT=bt/android-14
PLATFORM=platform/android-35/android.jar
PROJ=proj
OUT=build
rm -rf $OUT gen classes
mkdir -p $OUT gen classes

echo "[1/6] aapt2 compile"
$BT/aapt2 compile --dir $PROJ/res -o $OUT/res.zip

echo "[2/6] aapt2 link"
$BT/aapt2 link -o $OUT/app-unsigned.apk \
  -I $PLATFORM \
  --manifest $PROJ/AndroidManifest.xml \
  --java gen \
  -A $PROJ/assets \
  $OUT/res.zip

echo "[3/6] javac"
find gen $PROJ/src -name '*.java' > $OUT/sources.txt
javac -source 8 -target 8 -bootclasspath $PLATFORM -d classes @$OUT/sources.txt

echo "[4/6] d8"
$BT/d8 --lib $PLATFORM --output $OUT $(find classes -name '*.class')

echo "[5/6] add dex + align"
cp $OUT/app-unsigned.apk $OUT/app-dex.apk
cd $OUT && zip -qj app-dex.apk classes.dex && cd ..
$BT/zipalign -f 4 $OUT/app-dex.apk $OUT/app-aligned.apk

echo "[6/6] sign"
if [ ! -f ../build/keystore/murattileen.keystore ]; then
  mkdir -p ../build/keystore
  PW=$(head -c 18 /dev/urandom | base64 | tr -dc 'a-zA-Z0-9' | head -c 20)
  echo "$PW" > ../build/keystore/storepass.txt
  chmod 600 ../build/keystore/storepass.txt
  keytool -genkeypair -v -keystore ../build/keystore/murattileen.keystore \
    -alias murattileen -keyalg RSA -keysize 2048 -validity 10950 \
    -storepass "$PW" -keypass "$PW" \
    -dname "CN=Murattileen, OU=Apps, O=Murattileen, C=EG"
fi
PW=$(cat ../build/keystore/storepass.txt)
$BT/apksigner sign --ks ../build/keystore/murattileen.keystore \
  --ks-pass "pass:$PW" --key-pass "pass:$PW" \
  --out "$OUT/مرتلين.apk" $OUT/app-aligned.apk
$BT/apksigner verify "$OUT/مرتلين.apk"
ls -la "$OUT/مرتلين.apk"
echo BUILD_OK
