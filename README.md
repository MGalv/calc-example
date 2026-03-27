# Calculator (full-stack exercise)

Monorepo layout: **`api/`** (Go REST service) and **`web/`** (React 19 + TypeScript + Bulma). See [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) for architecture and phased delivery.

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

## Frontend (Phase 3)

The **web** app is a Bulma-styled calculator form: pick **operation**, enter **a** and **b**, then **Calculate**. Results and validation errors come from **`POST /v1/calculate`** (same contract as [`api/docs/openapi.yaml`](api/docs/openapi.yaml)).

- **Docker / Vite dev:** leave **`VITE_API_BASE`** unset so the browser calls **relative** `/v1/calculate` on the Vite origin; the dev server **proxies** `/v1` to the API (see `web/vite.config.ts`).
- **Static build on another origin:** set **`VITE_API_BASE`** at build time (see [`web/.env.example`](web/.env.example)).

```bash
cd web && npm test && npm run build
```

## API usage

Calculator logic runs on the server. **`POST /v1/calculate`** accepts JSON `{ "op", "a", "b" }` with `op` in `add` | `subtract` | `multiply` | `divide`. See the **OpenAPI 3** contract for schemas, headers, and all response codes.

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

## Production API image (no Compose required)

```bash
docker build -f api/Dockerfile -t calc-api:local ./api
docker run --rm -p 8080:8080 calc-api:local
```

## Project layout

```
api/                 # Go module: calc-excercise/api
  docs/            # openapi.yaml (+ redocly.yaml for lint)
  cmd/server/      # HTTP entrypoint
  internal/domain/ # Pure calculator + errors
  internal/app/    # Use case + error mapping
  internal/httpserver/ # Routes, middleware (CORS, rate limit, recovery, …)
  Dockerfile       # Production-oriented image
  Dockerfile.dev   # Dev image used by compose
web/               # Vite + React + TypeScript + Bulma
  src/api/         # fetch client for /v1/calculate
  .env.example     # optional VITE_API_BASE
  Dockerfile.dev   # Dev image used by compose
docker-compose.yml
.env.example
```

## License

Private / exercise — adjust as needed.
