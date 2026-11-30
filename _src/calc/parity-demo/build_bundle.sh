#!/bin/sh
# Assemble the demo folder.  Usage: sh build_bundle.sh <template.xlsx> <ldpe-test.xlsx> <out-dir>
set -e
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../../.." && pwd)
TPL="$1"; LDPE="$2"; OUT="$3"
mkdir -p "$OUT/files"
python3 -I "$HERE/make_demo_scenarios.py" "$TPL" "$LDPE" "$REPO/assets/calc/pe-v3-template.json" "$REPO/assets/calc/pe-v3-example.json" "$OUT/files"
cp "$REPO/assets/calc/engine.js" "$OUT/files/engine.js"
{ printf 'window.BEST_MODEL_PE = '; cat "$REPO/assets/calc/pe-v3-template.json"; printf ';\n'; } > "$OUT/files/model-pe.js"
cp "$HERE/files/run-excel.ps1" "$OUT/files/run-excel.ps1"
cp "$TPL" "$OUT/files/BEST_PE_PCF_Calculator_V3_Template.xlsx"
cp "$HERE/Excel vs Web.html" "$OUT/Excel vs Web.html"
cp "$HERE/START DEMO.bat" "$OUT/START DEMO.bat"
cp "$HERE/README.txt" "$OUT/README.txt"
echo "bundle -> $OUT"
