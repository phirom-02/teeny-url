#!/usr/bin/env bash
# Idempotently ensures the `teeny-web` bucket + read-only policy exist in RustFS
# and syncs the compiled React `web/dist` extracted from the running `app` container.
#
# Usage: ./scripts/sync-web-rustfs.sh <compose-project> <env-file>
# Example: ./scripts/sync-web-rustfs.sh teeny-uat /etc/teeny-url/uat.env
set -euo pipefail

PROJECT="${1:?Missing compose project name (e.g. teeny-dev)}"
ENV_FILE="${2:?Missing env file path (e.g. /etc/teeny-url/dev.env)}"
BUCKET="${RUSTFS_WEB_BUCKET:-teeny-web}"

if [ ! -r "$ENV_FILE" ]; then
  echo "✖ Cannot read env file: $ENV_FILE" >&2
  exit 1
fi

# Load RustFS credentials and port from the environment file
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

RUSTFS_PORT="${RUSTFS_API_PORT:-9000}"
ENDPOINT="http://127.0.0.1:${RUSTFS_PORT}"

# 1. Wait for RustFS S3 port to accept connections (handles cold start)
echo "⏳ Waiting for RustFS at ${ENDPOINT}..."
for i in $(seq 1 15); do
  if curl -s -o /dev/null "${ENDPOINT}"; then
    break
  fi
  if [ "$i" -eq 15 ]; then
    echo "✖ RustFS did not become reachable at ${ENDPOINT}" >&2
    exit 1
  fi
  sleep 2
done

# 2. Extract freshly built web/dist from the `app` container
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

docker compose -p "$PROJECT" --env-file "$ENV_FILE" cp app:/app/web/dist "${TMP_DIR}/dist"

# 3. Run one-shot AWS CLI container against local RustFS (no host aws CLI required)
aws_s3() {
  docker run --rm --network host \
    -v "${TMP_DIR}/dist:/dist:ro" \
    -e AWS_ACCESS_KEY_ID="${RUSTFS_ACCESS_KEY:-teeny}" \
    -e AWS_SECRET_ACCESS_KEY="${RUSTFS_SECRET_KEY:-teeny}" \
    -e AWS_DEFAULT_REGION="us-east-1" \
    amazon/aws-cli --endpoint-url "${ENDPOINT}" "$@"
}

echo "🪣 Ensuring bucket s3://${BUCKET} exists..."
aws_s3 s3 mb "s3://${BUCKET}" || true

echo "🔓 Applying read-only bucket policy for Nginx..."
POLICY="{\"Version\":\"2012-10-17\",\"Statement\":[{\"Sid\":\"AllowNginxReadObjects\",\"Effect\":\"Allow\",\"Principal\":\"*\",\"Action\":[\"s3:GetObject\"],\"Resource\":[\"arn:aws:s3:::${BUCKET}/*\"]}]}"
aws_s3 s3api put-bucket-policy --bucket "${BUCKET}" --policy "${POLICY}"

echo "🚀 Syncing React assets to s3://${BUCKET}..."
aws_s3 s3 sync /dist/assets/ "s3://${BUCKET}/assets/" \
  --cache-control "public, max-age=31536000, immutable"

aws_s3 s3 cp /dist/index.html "s3://${BUCKET}/index.html" \
  --cache-control "no-cache" \
  --content-type "text/html; charset=utf-8"

if [ -f "${TMP_DIR}/dist/favicon.svg" ]; then
  aws_s3 s3 cp /dist/favicon.svg "s3://${BUCKET}/favicon.svg" \
    --content-type "image/svg+xml"
fi

echo "✔ Frontend synced to RustFS (${ENDPOINT}/${BUCKET})"
