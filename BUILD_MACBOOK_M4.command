#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
chmod +x rust/macos/package_macos_m4.sh
./rust/macos/package_macos_m4.sh
echo ""
echo "Membuka folder berisi CatCursorPet-macOS-M4.dmg..."
open dist_macos
