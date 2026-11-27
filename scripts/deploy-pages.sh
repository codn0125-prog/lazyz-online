#!/usr/bin/env bash
# GitHub Pages 배포: 정적 빌드(out/)를 gh-pages 브랜치에 올려요.
# 사용: npm run deploy   (Supabase 키는 .env.local 에서 읽어요)
set -euo pipefail
cd "$(dirname "$0")/.."
REPO_URL="$(git remote get-url origin)"
NAME="$(basename -s .git "$REPO_URL")"
rm -rf .next out
NEXT_PUBLIC_BASE_PATH="/$NAME" npm run build
touch out/.nojekyll
cd out
git init -q -b gh-pages
git add -A
git commit -q -m "deploy $(date '+%Y-%m-%d %H:%M')"
git push -f -q "$REPO_URL" gh-pages
rm -rf .git
echo "배포 완료: 1~2분 뒤 https://$(git -C .. remote get-url origin | sed -E 's#.*github.com[:/]([^/]+)/.*#\1#').github.io/$NAME/"
