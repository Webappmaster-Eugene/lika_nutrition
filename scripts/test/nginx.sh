#!/usr/bin/env bash
# Поднимает продовый nginx для интеграционных и e2e-тестов.
#
#   scripts/test/nginx.sh up            # продовый образ из Dockerfile (как в Dokploy)
#   scripts/test/nginx.sh up --out      # быстро: локальный out/ + nginx.conf в nginx:alpine
#   scripts/test/nginx.sh down
#
# Контейнеры и сеть — с префиксом lika-test-, порт по умолчанию 8090
# (параллельные агенты занимают другие порты).
set -euo pipefail

cd "$(dirname "$0")/../.."

NAME="${LIKA_TEST_CONTAINER:-lika-test-nginx}"
IMAGE="${LIKA_TEST_IMAGE:-lika-test-site:local}"
NETWORK="${LIKA_TEST_NETWORK:-lika-test-net}"
PORT="${LIKA_TEST_PORT:-8090}"
SITE_URL="${NEXT_PUBLIC_SITE_URL:-https://likanutrition.ru}"

down() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
}

wait_ready() {
  for _ in $(seq 1 60); do
    if curl -fsS -o /dev/null "http://localhost:${PORT}/" 2>/dev/null; then
      echo "nginx готов: http://localhost:${PORT}/ (контейнер ${NAME})"
      return 0
    fi
    sleep 0.5
  done
  echo "nginx не ответил за 30 с" >&2
  docker logs "$NAME" >&2 || true
  exit 1
}

up() {
  local mode="${1:-image}"
  down
  docker network inspect "$NETWORK" >/dev/null 2>&1 || docker network create "$NETWORK" >/dev/null

  if [[ "$mode" == "--out" ]]; then
    [[ -f out/index.html ]] || { echo "нет out/ — сначала npm run build" >&2; exit 1; }
    # Тот же финальный этап, что в Dockerfile: nginx:alpine + out/ + nginx.conf.
    docker run -d --name "$NAME" --network "$NETWORK" -p "${PORT}:80" \
      -v "$PWD/out:/usr/share/nginx/html:ro" \
      -v "$PWD/nginx.conf:/etc/nginx/conf.d/default.conf:ro" \
      -v "$PWD/nginx-security-headers.conf:/etc/nginx/snippets/security-headers.conf:ro" \
      nginx:alpine >/dev/null
  else
    docker build --build-arg "NEXT_PUBLIC_SITE_URL=${SITE_URL}" -t "$IMAGE" .
    docker run -d --name "$NAME" --network "$NETWORK" -p "${PORT}:80" "$IMAGE" >/dev/null
  fi
  wait_ready
}

case "${1:-}" in
  up) up "${2:-image}" ;;
  down) down ;;
  *) echo "использование: $0 up [--out] | down" >&2; exit 2 ;;
esac
