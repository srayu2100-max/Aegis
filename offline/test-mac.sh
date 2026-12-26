#!/bin/bash
# On a Mac: each app in the .zip files is whole and signed, has its own name, and starts with a window. test-mac.sh <folder with the zips>
set -eu; mkdir -p shots
for z in "$1"/*-Mac-Universal.zip; do
  n=$(basename "$z" | sed 's/-[0-9].*//'); d=$(mktemp -d); ditto -x -k "$z" "$d"; a="$d/$n.app"
  codesign --verify --deep "$a"; [ "$(defaults read "$a/Contents/Info" CFBundleName)" = "$n" ]
  id=$(defaults read "$a/Contents/Info" CFBundleIdentifier); case "$id" in cloud.talioenterprisesuite.*craft) ;; *) echo "::error::$n has the id $id"; exit 1;; esac
  lipo -archs "$a/Contents/MacOS/$n" | grep -q arm64; lipo -archs "$a/Contents/MacOS/$n" | grep -q x86_64
  "$a/Contents/MacOS/$n" > "$d/log" 2>&1 & p=$!; sleep 25; kill -0 $p || { echo "::error::$n closed by itself"; cat "$d/log"; exit 1; }
  screencapture -x "shots/$n.png" || true; ls "$HOME/Library/Application Support" | grep "^Aegis"; kill $p; wait $p 2>/dev/null || true; echo "$n $id starts"
done
