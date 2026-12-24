#!/usr/bin/env bash
# بناء سريع في مجلد محلي (/tmp/dp-dist) بدل الكتابة على الـmount
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf /tmp/dp-dist
DP_DIST=/tmp/dp-dist node build/build.mjs
echo "✓ /tmp/dp-dist"
