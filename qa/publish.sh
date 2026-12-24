#!/usr/bin/env bash
# نشر دفعة تفريغات جديدة: سحب من الريبو + إعادة البناء + رفع على Cloudflare Pages
# الاستخدام: bash qa/publish.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# التوكن: الخزنة أولًا، وإلا الملف المحلي .deploy/gh-token (0600، مستثنى من git)
GH_TOKEN_FILE="$(ls /home/sandbox/.vault/github-token-dawah-portal*/password 2>/dev/null | head -1 || true)"
if [ -z "${GH_TOKEN_FILE:-}" ] && [ -f .deploy/gh-token ]; then GH_TOKEN_FILE=.deploy/gh-token; fi
if [ -z "${GH_TOKEN_FILE:-}" ]; then echo "✗ لا يوجد توكن GitHub (الخزنة أو .deploy/gh-token)"; exit 1; fi
GH_TOKEN="$(cat "$GH_TOKEN_FILE")"

echo "▶ 1/4 سحب آخر التغييرات من GitHub…"
git pull "https://x-access-token:${GH_TOKEN}@github.com/dr-hayyan/dawah-portal.git" main --no-rebase --no-edit

echo "▶ 2/4 التحقق من ملفات التفريغ…"
node qa/check-transcripts.mjs

echo "▶ 3/4 بناء الموقع…"
# البناء في مجلد محلي سريع: الكتابة على قرص الـworkspace (mount) بطيئة جدًا مع ٨٠٠ ملف
rm -rf /tmp/dp-dist
DP_DIST=/tmp/dp-dist node build/build.mjs

echo "▶ 4/4 الرفع على Cloudflare Pages…"
export CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-api-token-ikhtibarayn-pages-deploy-ade0e9/password)"
export CLOUDFLARE_ACCOUNT_ID=43e262c24c9a7a83e0a0e614dbd2f5c0
npx --yes wrangler@3 pages deploy /tmp/dp-dist --project-name dawah-portal --branch main --commit-dirty=true
echo "✓ تم النشر: https://dawah-portal-73y.pages.dev"
