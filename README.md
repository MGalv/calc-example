# Calculator (full-stack exercise)

Monorepo layout: **`api/`** (Go REST service) and **`web/`** (React 19 + TypeScript + custom CSS). See [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) for architecture and phased delivery.

## Prerequisites

| Tool | Purpose | Notes |
|------|---------|--------|
| **Docker** + **Docker Compose** | **Default dev environment** | Run API + web without local Go/Node. |
| [goenv](https://github.com/go-nvm/goenv) + Go | Optional (local `go test` / IDE) | **`goenv`** reads **`.go-version`** (1.23.6). Homebrew `go` is fine if it satisfies `api/go.mod`. |
| [nvm](https://github.com/nvm-sh/nvm) + Node | Optional (local `npm test` / `npm run build`) | **`.nvmrc`** pins Node **22**. |

### Version pins (authoritative)

- **Go:** `1.23.6` — see **`.go-version`** (Docker API images use **Go 1.23** bookworm)
- **Node:** `22` — see **`.nvmrc`**

## Quick start (Docker Compose)

From the **repository root**:

```bash
docker compose up --build
```

- **API:** [http://localhost:8080](http://localhost:8080) — `GET /healthz` and `GET /readyz` return `{"status":"ok"}`
- **Web (Vite dev):** [http://localhost:5173](http://localhost:5173)

The web container proxies **`/v1/*`** to the API service (`VITE_DOCKER_API=http://api:8080`), so the browser talks to Vite only and avoids CORS during development.

**Ports:** override with **`API_PORT`** / **`WEB_PORT`** (see [`.env.example`](.env.example)). If **5173** is already in use on your machine, e.g.:

```bash
WEB_PORT=5174 docker compose up --build
```

Stop: `Ctrl+C` or `docker compose down`.

### Compose services and env

| Service | Role |
|--------|------|
| **`api`** | `go run ./cmd/server` with `./api` bind-mounted; **`Dockerfile.dev`** installs **`curl`** for the Compose **healthcheck** (not present in the stock `golang` image). |
| **`web`** | `npm ci` then Vite on **5173**; depends on **`api`** being healthy. **`VITE_DOCKER_API=http://api:8080`** drives the Vite proxy for `/v1/*`. |
| **`swagger-ui`** (optional) | Serves Swagger UI with the mounted **`openapi.yaml`** — [http://localhost:8091](http://localhost:8091) by default; set **`SWAGGER_UI_PORT`**. |
| **`openapi-lint` / `openapi-verify`** | Profiles **`lint`** and **`docs`** — one-shot spec checks, not started by `docker compose up`. |

**API environment (see [`.env.example`](.env.example)):**

- **`CORS_ORIGINS`** — comma-separated browser origins allowed for CORS.
- **`TRUST_X_FORWARDED_FOR`** — set to `1` / `true` / `yes` only when the API runs **behind a trusted reverse proxy** that sets **`X-Forwarded-For`** correctly. Otherwise the rate limiter uses **`RemoteAddr`** only (clients cannot spoof their IP via `X-Forwarded-For`).
- Per-IP rate limiting evicts **idle** IPs after **30 minutes** and caps tracked IPs at **4096** (single-node dev; not a distributed limiter).

Validate the compose file without starting containers:

```bash
docker compose config
```

## Frontend

The **web** app is a **responsive keypad calculator** (digits, operators, `^`, `√`, `%`, etc.). All math runs on the API: each evaluation calls **`POST /v1/calculate`** (same contract as [`api/docs/openapi.yaml`](api/docs/openapi.yaml)); the UI shows API error messages (e.g. division by zero, invalid operands, non-finite results).

- **Docker / Vite dev:** leave **`VITE_API_BASE`** unset so the browser calls **relative** `/v1/calculate` on the Vite origin; the dev server **proxies** `/v1` to the API (see `web/vite.config.ts`).
- **Static build on another origin:** set **`VITE_API_BASE`** at build time (see [`web/.env.example`](web/.env.example)).

```bash
cd web && npm test && npm run build
```

## API usage

Calculator logic runs on the server. **`POST /v1/calculate`** accepts JSON `{ "op", "a", "b" }`; supported operations include **`add`**, **`subtract`**, **`multiply`**, **`divide`**, **`power`**, **`sqrt`**, **`percent`** (see **OpenAPI** for unary vs binary rules). The **`percent`** op is **`a/100`** at the API; the keypad builds relative-% behavior on top (documented in **[`docs/PERCENT_TEST_MATRIX.md`](docs/PERCENT_TEST_MATRIX.md)**). See **`api/docs/openapi.yaml`** for schemas, headers, and all response codes.

### OpenAPI

The machine-readable contract lives at **`api/docs/openapi.yaml`**.

Lint the spec **without installing Node locally** (uses the same Node 22 image family as `web`):

```bash
docker compose --profile lint run --rm openapi-lint
```

Or with a local Node / `npx`:

```bash
cd api/docs && npx @redocly/cli lint openapi.yaml
```

This does **not** start with `docker compose up` by design (lint is a one-shot check). Default `up` still only runs **`api`** + **`web`**.

### Curl examples

These match the paths and shapes in `openapi.yaml` (default base URL `http://localhost:8080`).

**Success (200):**

```bash
curl -sS -X POST "http://localhost:8080/v1/calculate" \
  -H "Content-Type: application/json" \
  -H "X-Request-ID: demo-1" \
  -d '{"op":"add","a":2,"b":3}'
# {"data":{"result":5}}
```

**Division by zero (422, stable error shape):**

```bash
curl -sS -w "\nHTTP %{http_code}\n" -X POST "http://localhost:8080/v1/calculate" \
  -H "Content-Type: application/json" \
  -d '{"op":"divide","a":1,"b":0}'
```

**Invalid JSON (400):**

```bash
curl -sS -w "\nHTTP %{http_code}\n" -X POST "http://localhost:8080/v1/calculate" \
  -H "Content-Type: application/json" \
  -d 'not-json'
```

Structured logs use **JSON** (`slog`) and include **`request_id`** when handling requests. Configure allowed browser origins with **`CORS_ORIGINS`** (see [`.env.example`](.env.example)).

## Local tooling (optional)

Useful for fast iteration without Docker, or CI-style checks:

```bash
# API
cd api && go test ./...

# Web (use nvm so Node matches .nvmrc)
cd web && npm install && npm test && npm run build
```

### One-liners from repo root

```bash
(cd api && go test ./...)
(cd web && npm test && npm run build)
```

### Coverage reports (Phase 5)

**One command (API + web):**

```bash
./scripts/coverage.sh
```

**API (Go) only:**

```bash
cd api && go test ./... -coverprofile=coverage.out -covermode=atomic && go tool cover -func=coverage.out
```

Optional HTML report: `cd api && go tool cover -html=coverage.out -o coverage.html` (then open `coverage.html`).

**Web (Vitest) only:**

```bash
cd web && npm run test:coverage
```

Writes text + HTML under `web/coverage/` (gitignored).

**CI:** GitHub Actions runs **`go test ./... -race -cover`** and **`npm test`** + **`npm run build`** on push/PR (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Production API image (no Compose required)

```bash
docker build -f api/Dockerfile -t calc-api:local ./api
docker run --rm -p 8080:8080 calc-api:local
```

## Project layout

```
scripts/           # coverage.sh — run API + web tests with coverage
.github/workflows/ # CI: Go + Node
docs/              # PERCENT_TEST_MATRIX.md, transcripts/ (Cursor agent JSONL export)
api/                 # Go module: calc-excercise/api
  docs/            # openapi.yaml (+ redocly.yaml for lint)
  cmd/server/      # HTTP entrypoint
  internal/domain/ # Pure calculator + errors
  internal/app/    # Use case + error mapping
  internal/httpserver/ # Routes, middleware (CORS, rate limit, recovery, …)
  Dockerfile       # Production-oriented image
  Dockerfile.dev   # Dev image used by compose
web/               # Vite + React + TypeScript + calculator UI CSS
  src/api/         # fetch client for /v1/calculate
  src/calculator/  # Calculator.tsx, useCalculator.ts, calculatorModel.ts, CSS
  .env.example     # optional VITE_API_BASE
  Dockerfile.dev   # Dev image used by compose
docker-compose.yml
.env.example
```

## Design decisions (summary)

- **Server-side math:** The Go API is the source of truth for all operations; the React app sends operands and `op` as JSON and renders returned errors. This avoids client/server drift and keeps edge cases (division by zero, non-finite operands/results) in one place.
- **Layering:** `domain` (pure math + errors) → `app` (maps domain errors to stable API codes) → `httpserver` (JSON, limits, middleware). No database, so **N+1 queries do not apply**.
- **Security:** JSON bodies are size-limited, `DisallowUnknownFields()` is enabled, and responses use `json.Encoder` with HTML escaping. UI text is rendered as React text nodes (no `dangerouslySetInnerHTML`). Configure **`CORS_ORIGINS`** for browser clients. Rate limiting uses **`RemoteAddr`** by default; set **`TRUST_X_FORWARDED_FOR=1`** only behind a **trusted** proxy that sets **`X-Forwarded-For`** correctly.
- **Frontend structure:** Pure display/parsing helpers live in **`calculatorModel.ts`**; interaction state and effects live in **`useCalculator.ts`**; **`Calculator.tsx`** is presentation only.

## License

Private / exercise — adjust as needed.
