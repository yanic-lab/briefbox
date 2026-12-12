#!/bin/sh
# One-line installer for integrating BriefBox into an existing Glance directory.
# Usage (run inside your Glance folder):
#   curl -fsSL https://raw.githubusercontent.com/yanic-lab/briefbox/main/install.sh | sh
set -eu

IMAGE="${BRIEFBOX_IMAGE:-ghcr.io/yanic-lab/briefbox:latest}"
PORT="${BRIEFBOX_PORT:-8282}"
TAB_NAME="${BRIEFBOX_TAB:-BriefBox}"
TARGET_DIR="${1:-$(pwd)}"

echo "==> Pulling ${IMAGE} ..."
docker pull "${IMAGE}"

echo "==> Configuring Glance directory: ${TARGET_DIR}"
docker run --rm \
  -v "${TARGET_DIR}:/workspace" \
  "${IMAGE}" init --dir /workspace --port "${PORT}" --image "${IMAGE}" --tab-name "${TAB_NAME}"

echo "==> Starting containers ..."
if docker compose version >/dev/null 2>&1; then
  (cd "${TARGET_DIR}" && docker compose up -d && docker compose restart glance)
elif command -v docker-compose >/dev/null 2>&1; then
  (cd "${TARGET_DIR}" && docker-compose up -d && docker-compose restart glance)
else
  echo "Please restart your Glance stack manually to apply changes."
fi

echo "==> Done! Open Glance (/reader) or standalone BriefBox at http://localhost:${PORT}"
