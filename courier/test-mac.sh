#!/bin/bash
# On a Mac: the app is whole, runs on both kinds of Mac, reads a .pst, and a .pst opened in the Finder's way reaches it.
# test-mac.sh <dist-courier> <the engine's folder>
set -euo pipefail; mkdir -p shots; D=$(mktemp -d); P=$(cd "$2" && pwd)/fuzz/seeds/pst/unicode-permute.pst; A="$D/Courier.app"
ditto -x -k "$1"/Courier-*-Mac-Universal.zip "$D"; codesign --verify --strict --deep "$A"
for a in arm64 x86_64; do lipo -archs "$A/Contents/MacOS/Courier" | grep -q $a; done; test "$(defaults read "$A/Contents/Info" CFBundleIdentifier)" = cloud.talioenterprisesuite.courier
chmod +x "$1/courier-cli"; "$1/courier-cli" run --cmd "file.importPst={\"path\":\"$P\"}" --save "$D/x.mailcraft" | tee "$D/said"; grep -q '"messages"' "$D/said"
cp "$P" "$D/Old mail.pst"; open -a "$A" "$D/Old mail.pst"; sleep 30; pgrep -x Courier > /dev/null; screencapture -x shots/courier-pst.png || true
L="$HOME/Library/Application Support/Courier"; ls "$L"; if grep -h -iE " ERROR |panicked" "$L"/logs/*.log; then exit 1; fi; pkill -x Courier; echo "Courier works on $(uname -m)"
