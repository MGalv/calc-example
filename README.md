# Calculator (full-stack exercise)

Monorepo layout: **`api/`** (Go REST service) and **`web/`** (React 19 + TypeScript + Bulma). See [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) for architecture and phased delivery.

## Prerequisites

| Tool | Purpose | Notes |
|------|---------|--------|
| [goenv](https://github.com/go-nvm/goenv) + Go | API | **`goenv`** reads **`.go-version`** (1.23.6). Alternatively, **Homebrew** `go` works if it satisfies the `go` directive in `api/go.mod`. |
| [nvm](https://github.com/nvm-sh/nvm) + Node | Frontend | **`nvm install`** / **`nvm use`** — **`.nvmrc`** pins Node **22** (matches Vite 6 / React 19). |
| Docker | Later phases | Dev/prod parity (Phase 4). |

### Version pins (authoritative)

- **Go:** `1.23.6` — see **`.go-version`**
- **Node:** `22` — see **`.nvmrc`** (use an LTS release that satisfies `engines.node` in `web/package.json`, e.g. `22.12+`)

```bash
# From repo root
goenv install 1.23.6   # if missing
goenv local              # picks up .go-version

cd web && nvm install && nvm use
```

## Quick start (Phase 0)

### API

```bash
cd api
go test ./...
```

### Web

```bash
cd web
npm install
npm test
npm run build
```

### One-liners from repo root

```bash
(cd api && go test ./...)
(cd web && npm test && npm run build)
```

**Phase 0 acceptance:** both commands exit 0 (use `nvm use` in `web/` so Node matches `.nvmrc`).

## Project layout

```
api/          # Go module: calc-excercise/api
web/          # Vite + React + TypeScript + Bulma
```

## License

Private / exercise — adjust as needed.
