#!/bin/bash
# On Linux: the Windows installer, from Courier.exe built on Windows.  courier/windows.sh <Courier.exe> <the engine's folder>   Needs nsis.
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd); SRC=$(cd "$2" && pwd); mkdir -p "$H/../dist-courier"; OUT=$(cd "$H/../dist-courier" && pwd); V=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' "$H/courier.json"); T=$(mktemp -d); mkdir "$T/app"
cp "$1" "$T/app/Courier.exe"; for f in NOTICE LICENSE-MIT LICENSE-APACHE; do cp "$SRC/$f" "$T/app/$f.txt"; done
{ printf '!define NAME "Courier"\n!define WAS "MailCraft"\n!define EXE "Courier.exe"\n!define VERSION "%s"\n!define SRC "%s"\n!define OUT "%s"\n!define ICON "%s"\n' "$V" "$T/app" "$OUT/Courier-$V-Windows-Setup.exe" "$SRC/assets/app-icon/mailcraft.ico"
  echo '!macro OPENWITH'; for e in pst msg mbox eml ics vcf; do echo "  WriteRegStr HKCU \"Software\\Classes\\.$e\\OpenWithProgids\" \"Aegis.Courier\" \"\""; done; echo '!macroend'
  echo '!macro UNOPENWITH'; for e in pst msg mbox eml ics vcf; do echo "  DeleteRegValue HKCU \"Software\\Classes\\.$e\\OpenWithProgids\" \"Aegis.Courier\""; done; echo '!macroend'
  printf '!include "%s"\n' "$H/../offline/installer.nsi"; } > "$T/app.nsi"
"${MAKENSIS:-makensis}" -V2 "$T/app.nsi"; ls -l "$OUT"
