#!/usr/bin/env bash
# Build the web app and put it on boonfay.com/app (the six-pack-stack site repo, next to this one).
# Vercel skips folders named node_modules, so the fonts folder is renamed to nm and every reference updated.
set -euo pipefail
SITE="${1:-../six-pack-stack}"
OUT="$(mktemp -d)"
EXPO_BASE_URL=/app npx expo export -p web --output-dir "$OUT"
mv "$OUT/assets/node_modules" "$OUT/assets/nm"
grep -rl "/app/assets/node_modules/" "$OUT/_expo" | xargs sed -i 's#/app/assets/node_modules/#/app/assets/nm/#g'
cp "$SITE/app/apple-touch-icon.png" "$OUT/apple-touch-icon.png" 2>/dev/null || true
rm -rf "$SITE/app" && cp -r "$OUT" "$SITE/app"
echo "Built into $SITE/app. Commit and push the site repo to publish."
