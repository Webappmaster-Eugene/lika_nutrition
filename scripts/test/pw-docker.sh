#!/usr/bin/env bash
# Запускает Playwright в официальном образе той же версии, что @playwright/test в package.json,
# против nginx-контейнера из scripts/test/nginx.sh (сеть lika-test-net).
# Так скриншоты совпадают локально (macOS/Windows) и в CI (Linux).
#
#   scripts/test/pw-docker.sh --project=visual-375 --project=visual-1440
#   scripts/test/pw-docker.sh --project=visual-375 --project=visual-1440 --update-snapshots
set -euo pipefail

cd "$(dirname "$0")/../.."

PW_VERSION="$(node -p "require('./node_modules/@playwright/test/package.json').version")"
IMAGE="mcr.microsoft.com/playwright:v${PW_VERSION}-noble"
NETWORK="${LIKA_TEST_NETWORK:-lika-test-net}"
NGINX="${LIKA_TEST_CONTAINER:-lika-test-nginx}"

if ! docker ps --format '{{.Names}}' | grep -qx "$NGINX"; then
  echo "контейнер $NGINX не запущен — сначала scripts/test/nginx.sh up" >&2
  exit 1
fi

USER_ARGS=()
# На Linux файлы эталонов должны принадлежать пользователю, а не root.
if [[ "$(uname -s)" == "Linux" ]]; then USER_ARGS=(--user "$(id -u):$(id -g)" -e HOME=/tmp); fi

docker run --rm --name "lika-test-playwright-$$" \
  --network "$NETWORK" --ipc=host --init \
  ${USER_ARGS[@]+"${USER_ARGS[@]}"} \
  -e CI="${CI:-}" \
  -e LIKA_BASE_URL="http://${NGINX}" \
  -v "$PWD:/work" -w /work \
  "$IMAGE" \
  npx playwright test "$@"
