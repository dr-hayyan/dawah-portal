#!/usr/bin/env bash
# استقبال دفعة تفريغات (zip) ونشرها: فك الضغط → نسخ الملفات → كوميت ودفع → بناء ورفع
# الاستخدام: bash qa/ingest-batch.sh /downloads/transcripts-batch-1.zip
set -euo pipefail
cd "$(dirname "$0")/.."

ZIP="${1:-}"
if [ -z "$ZIP" ] || [ ! -f "$ZIP" ]; then echo "✗ مرّر مسار ملف الـzip"; exit 1; fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
unzip -q "$ZIP" -d "$TMP"

n=0
while IFS= read -r f; do
  base="$(basename "$f")"
  case "$base" in
    *.json|*.vtt) cp -f "$f" "data/transcripts/$base"; n=$((n+1)) ;;
  esac
done < <(find "$TMP" -type f)

echo "▶ وصلت $n ملفات إلى data/transcripts"
if [ "$n" -eq 0 ]; then echo "✗ لا ملفات .json أو .vtt في الـzip"; exit 1; fi

echo "▶ فحص وتوحيد…"
node qa/check-transcripts.mjs

if [ -n "$(git status --porcelain data/transcripts)" ]; then
  git add data/transcripts
  git -c user.email=dev@dawah.local -c user.name="Dawah Portal" commit -qm "دفعة تفريغات: $n ملف"
  GHT="$(cat .deploy/gh-token)"
  git push "https://x-access-token:${GHT}@github.com/dr-hayyan/dawah-portal.git" main:main
fi

bash qa/publish.sh
