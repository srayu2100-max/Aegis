#!/bin/bash
# Horizon Browser offers an update only when Courier's own version goes up. Stops here if Courier changed since the last release that had it, but
# "version" in courier.json did not go up.  courier/version.sh   Needs the whole history and the tags.
set -euo pipefail
cd "$(dirname "$0")/.."
version() { python3 -c 'import json,sys; print(json.load(sys.stdin)["version"])'; }
now=$(version < courier/courier.json); last=""
for t in $(git tag --merged HEAD --sort=-creatordate --list 'offline-v*' 'courier-v*'); do
  [ "$t" = "${TAG:-}" ] && continue
  if git cat-file -e "$t:courier/courier.json" 2>/dev/null; then last=$t; break; fi
done
[ -n "$last" ] || { echo "Courier has not been released before"; exit 0; }
was=$(git show "$last:courier/courier.json" | version)
if git diff --quiet "$last" HEAD -- courier ':!courier/README.md' ':!courier/version.sh' ':!courier/test-*'; then echo "Courier is the same as in $last ($was)"; exit 0; fi
if [ "$now" != "$was" ] && [ "$(printf '%s\n%s\n' "$was" "$now" | sort -V | tail -1)" = "$now" ]; then echo "Courier $was -> $now"; exit 0; fi
echo "::error file=courier/courier.json::Courier changed since $last, but its version is $now (it was $was). Raise \"version\" in courier/courier.json, or Horizon will not offer the update."; exit 1
