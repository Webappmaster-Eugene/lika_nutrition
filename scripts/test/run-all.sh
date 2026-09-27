#!/usr/bin/env bash
# Полный локальный прогон в том же порядке, что CI: от быстрых проверок к медленным.
# Контейнеры lika-test-* останавливаются в конце даже при падении.
set -euo pipefail
cd "$(dirname "$0")/../.."

cleanup() { scripts/test/nginx.sh down; }
trap cleanup EXIT

npm run lint
npm run typecheck
npm run test:content
npm run test:build
npm run test:integration:build
scripts/test/nginx.sh up "${1:-image}"      # --out — быстрее, без сборки образа
npm run test:integration:nginx
scripts/test/pw-docker.sh --project=e2e --project=a11y --project=visual-375 --project=visual-1440
echo "Не блокирующие проверки:"
node scripts/test/lighthouse.mjs --no-fail || true
node scripts/test/check-external-links.mjs || true
