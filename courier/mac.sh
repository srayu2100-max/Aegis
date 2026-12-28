#!/bin/bash
# On a Mac: Courier.app for Apple silicon and Intel together, in dist-courier/.  courier/mac.sh <the engine's folder, from engine.sh>
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd); SRC=$(cd "$1" && pwd); mkdir -p "$H/../dist-courier"; OUT=$(cd "$H/../dist-courier" && pwd)
read -r V ID <<< "$(python3 -c 'import json,sys; c=json.load(open(sys.argv[1])); print(c["version"], c["id"])' "$H/courier.json")"
export MACOSX_DEPLOYMENT_TARGET=11.0; cd "$SRC"
rustup target add aarch64-apple-darwin x86_64-apple-darwin; cargo build --release --locked -p mailcraft -p mailcraft-cli --target aarch64-apple-darwin --target x86_64-apple-darwin
T="${CARGO_TARGET_DIR:-$SRC/target}"; A="$(mktemp -d)/Courier.app"; mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources"
lipo -create -output "$A/Contents/MacOS/Courier" "$T"/{aarch64,x86_64}-apple-darwin/release/mailcraft
lipo -create -output "$OUT/courier-cli" "$T"/{aarch64,x86_64}-apple-darwin/release/mailcraft-cli   # for test-mac.sh, not for people
cp assets/app-icon/mailcraft.icns "$A/Contents/Resources/Courier.icns"; cp NOTICE LICENSE-MIT LICENSE-APACHE "$A/Contents/Resources/"
sed -e "s/@VERSION@/$V/g" -e "s/@ID@/$ID/g" "$H/mac/Info.plist.in" > "$A/Contents/Info.plist"; plutil -lint "$A/Contents/Info.plist"; printf 'APPL????' > "$A/Contents/PkgInfo"
# No paid certificate yet, like the other Aegis apps: signed "ad hoc", so a Mac warns the first time.
codesign --force --sign - "$A"; codesign --verify --strict --deep "$A"
ditto -c -k --keepParent "$A" "$OUT/Courier-$V-Mac-Universal.zip"; ls -l "$OUT"
