#!/bin/bash
# Gets the engine at the commit in courier.json and turns it into Courier: courier/engine.sh <new folder>
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd); read -r repo tag commit <<< "$(python3 -c 'import json,sys; e=json.load(open(sys.argv[1]))["engine"]; print(e["repo"], e["tag"], e["commit"])' "$H/courier.json")"
git -c advice.detachedHead=false clone -q --depth 1 --branch "$tag" "$repo" "$1"; test "$(git -C "$1" rev-parse HEAD)" = "$commit"
python3 "$H/prepare.py" "$1"
