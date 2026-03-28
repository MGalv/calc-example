#!/usr/bin/env bash
# Run unit tests with coverage for API (Go) and web (Vitest). From repo root: ./scripts/coverage.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== API (Go) ==="
(
  cd "$ROOT/api"
  go test ./... -coverprofile=coverage.out -covermode=atomic -count=1
  echo ""
  go tool cover -func=coverage.out | tail -5
  echo "(HTML: cd api && go tool cover -html=coverage.out -o coverage.html)"
)

echo ""
echo "=== Web (Vitest) ==="
(
  cd "$ROOT/web"
  npm run test:coverage
)
