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
  cmd/server/      # HTTP entrypoint (health/readiness for now)
  Dockerfile       # Production-oriented image
  Dockerfile.dev   # Dev image used by compose
web/               # Vite + React + TypeScript + Bulma
  Dockerfile.dev   # Dev image used by compose
docker-compose.yml
.env.example
```

## License

Private / exercise — adjust as needed.
