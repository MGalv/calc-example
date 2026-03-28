# Full-Stack Calculator — Implementation Plan

**Goal:** Validate architecture and workflow before coding. This document is the contract for a monorepo (`api/` Go, `web/` React 19 + TypeScript + custom CSS): server-owned math, REST + JSON, production-minded cross-cutting concerns, and a clear **2–4 hour core** vs **stretch** boundary.

**Default stance:** boring and correct over clever.

### Delivery status

| Phase | Status | Summary |
| ----- | ------ | ------- |
| **0** — Repo & tooling | **Done** | `api/` + `web/`, version pins, Docker Compose as default dev path, `go test` / `npm test` / `npm run build` documented |
| **1** — Domain + HTTP | **Done** | `internal/domain` + `internal/app` + `internal/httpserver`; `POST /v1/calculate`; CORS, body limit, request ID, rate limit, recovery; stable JSON errors |
| **2** — OpenAPI | **Done** | `api/docs/openapi.yaml` + `redocly.yaml`; README API section aligned with spec |
| **3** — Frontend UI | **Done** | Keypad UI + `fetch` + stable error envelope, Vitest + RTL + API client tests |
| **4** — Docker polish | **Done** | Compose `api` + `web` + optional Swagger UI; healthchecks (`curl` in dev API image); `.env.example` + README aligned; `docker compose config` sanity check |
| **5** — Tests & coverage | **Done** | Domain + app + HTTP (handler, JSON, middleware, router, CORS OPTIONS, rate limit, recover); `percentSemantics` + RTL; API client edge cases; `./scripts/coverage.sh`; GitHub Actions CI |

---

## 1. Architecture (Hexagonal Boundaries)


| Layer                                           | Responsibility                                                                                                                                          | Must not                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Domain** (`api/internal/domain` or similar)   | Pure calculator operations, typed operands, domain errors (e.g. division by zero).                                                                      | Import HTTP, JSON, logging, or clocks (unless testing time-dependent behavior).                |
| **Application / use case** (`api/internal/app`) | Orchestrate domain calls; map domain errors → stable API error codes; optional idempotency *interface* (no persistence in MVP unless you add it).       | Encode JSON shapes or HTTP status selection duplicated in many places—centralize mapping once. |
| **Driving adapters** (`api/internal/httpserver`) | `net/http`: routes, middleware (CORS, body limit, request ID, rate limit, recovery), handlers that call app layer. | Embed business rules; delegate to app/domain.                                                  |
| **Ports** (interfaces)                          | `Calculator`, `Logger`, `Metrics`, `IdempotencyStore` (stub for future).                                                                                | Leak concrete implementations into domain.                                                     |


**Frontend:** `web/` treats the API as the source of truth. UI validates for UX (empty fields, obvious bad numbers) and displays server errors using the stable JSON envelope. No duplicated business rules for correctness—only for immediate feedback.

---

## 2. Diagrams

### 2.1 System context (monorepo + Docker)

```mermaid
flowchart LR
  subgraph dev["Developer machine"]
    Browser["Browser / Mobile"]
    Compose["docker compose"]
  end

  subgraph stack["Compose stack"]
    Web["web: Vite dev or static nginx"]
    API["api: Go HTTP"]
  end

  Browser --> Web
  Web -->|"REST + JSON"| API
  Compose --> Web
  Compose --> API
```



### 2.2 Hexagonal view (API)

```mermaid
flowchart TB
  subgraph adapters_in["Driving adapters"]
    HTTP["HTTP handlers + middleware"]
    MW["CORS, body limit, rate limit, request ID"]
  end

  subgraph app["Application"]
    UC["Use cases: Calculate, Health"]
    ERR["Error mapper: domain → API envelope"]
  end

  subgraph domain["Domain"]
    CALC["Calculator service"]
    OPS["add, sub, mul, div, …"]
  end

  subgraph ports["Ports"]
    LOG["Logger"]
    MET["Metrics"]
    IDEM["Idempotency (future)"]
  end

  HTTP --> MW
  MW --> UC
  UC --> CALC
  CALC --> OPS
  UC --> ERR
  UC -.-> LOG
  UC -.-> MET
  UC -.-> IDEM
```



### 2.3 Request sequence (happy path + error path)

```mermaid
sequenceDiagram
  participant U as User
  participant W as React UI
  participant API as Go HTTP
  participant MW as Middleware
  participant UC as Use case
  participant D as Domain

  U->>W: Enter operands + operation
  W->>W: Client validation (UX only)
  W->>API: POST /v1/calculate + JSON body + X-Request-ID (optional)

  API->>MW: Chain: limit body, CORS, rate limit, correlation ID
  MW->>UC: Parsed DTO
  UC->>D: Compute(operation, operands)
  alt Success
    D-->>UC: Result
    UC-->>API: 200 + { data: { result } }
    API-->>W: JSON
    W-->>U: Show result
  else Domain error (e.g. div by zero)
    D-->>UC: ErrDivisionByZero
    UC-->>API: 422 + { error: { code, message, request_id } }
    API-->>W: JSON (no stack trace)
    W-->>U: Friendly message
  else Bad input / overflow
    UC-->>API: 400 / 422 per mapping
    API-->>W: Same envelope
  end
```



---

## 3. API Outline (OpenAPI-Aligned)

**Conventions:**

- **Base path:** `/v1` (room for non-breaking evolution).
- **Content-Type:** `application/json`; **max body:** e.g. 8–16 KiB (enough for calculate payloads; stops abuse).
- **Correlation:** Accept `X-Request-ID` from client; if absent, server generates UUID; **always echo** in response headers and in error body.
- **Success envelope (optional but consistent):** `{ "data": { ... } }`.
- **Error envelope (stable):**

```json
{
  "error": {
    "code": "DIVISION_BY_ZERO",
    "message": "Division by zero is not allowed.",
    "request_id": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

**Never** return raw `error` strings from Go or stack traces in JSON for 4xx/5xx in production builds.

### 3.1 Operations mapping


| Operation  | Suggested operands | Notes                                                         |
| ---------- | ------------------ | ------------------------------------------------------------- |
| `add`      | `a`, `b`           | Core                                                          |
| `subtract` | `a`, `b`           | Core                                                          |
| `multiply` | `a`, `b`           | Core                                                          |
| `divide`   | `a`, `b`           | `b === 0` → domain error                                      |
| `power`    | `base`, `exponent` | Stretch                                                       |
| `sqrt`     | `a`                | Stretch; `a < 0` → domain error                               |
| `percent`  | `value`, `of`      | Stretch: define semantics in README (e.g. `value / of * 100`) |


Use **strings or a discriminated union** in JSON so one endpoint stays simple:

```yaml
# Sketch — final OpenAPI in repo (e.g. api/docs/openapi.yaml)
paths:
  /v1/calculate:
    post:
      summary: Perform a calculation
      operationId: calculate
      parameters:
        - name: X-Request-ID
          in: header
          required: false
          schema: { type: string }
        - name: Idempotency-Key
          in: header
          required: false
          schema: { type: string }
          description: Reserved for future mutating/stateful operations; ignored or logged in MVP.
      requestBody:
        required: true
        content:
          application/json:
            schema:
              oneOf:
                - $ref: '#/components/schemas/BinaryOp'
                - $ref: '#/components/schemas/UnaryOp'
      responses:
        '200':
          description: Success
          headers:
            X-Request-ID: { schema: { type: string } }
        '400': { $ref: '#/components/responses/BadRequest' }
        '422': { $ref: '#/components/responses/Unprocessable' }
        '429': { $ref: '#/components/responses/RateLimited' }
        '500': { $ref: '#/components/responses/Internal' }

components:
  schemas:
    BinaryOp:
      type: object
      required: [op, a, b]
      properties:
        op: { type: string, enum: [add, subtract, multiply, divide] }
        a: { type: number }
        b: { type: number }
    UnaryOp:
      type: object
      required: [op, a]
      properties:
        op: { type: string, enum: [sqrt] }
        a: { type: number }
```

*(Adjust enums when you add `power` / `percent`; keep one `POST /v1/calculate` to avoid endpoint sprawl.)*

### 3.2 Health & readiness


| Endpoint       | Purpose                                                         |
| -------------- | --------------------------------------------------------------- |
| `GET /healthz` | Process up (always 200 if serving).                             |
| `GET /readyz`  | Ready to serve traffic (can mirror `healthz` until you add DB). |


Expose minimally in OpenAPI or a short “Operational endpoints” section in README if you exclude them from public API spec.

---

## 4. Cross-Cutting Decisions


| Concern             | MVP plan                                                                                                                                                                                                                                          | Stretch                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| **Rate limiting**   | In-memory token bucket / sliding window per IP (or global) in middleware; 429 + `Retry-After` if easy                                                                                                                                             | Redis-backed limiter             |
| **Structured logs** | JSON logs via `slog` (Go 1.21+); fields: `time`, `level`, `msg`, `request_id`, `path`, `latency_ms`                                                                                                                                               | Log shipping config only in docs |
| **Metrics hooks**   | Interface + no-op; optional Prometheus `/metrics` behind flag or second port                                                                                                                                                                      | Full RED metrics                 |
| **CORS**            | Allowlist origins via env (`CORS_ORIGINS`); default localhost for dev                                                                                                                                                                             | Reflect production origins       |
| **Payload limit**   | `http.MaxBytesReader` or framework equivalent                                                                                                                                                                                                     | Same                             |
| **Secrets**         | No keys in repo; `.env.example` only with placeholders                                                                                                                                                                                            | —                                |
| **Idempotency**     | Document: `Idempotency-Key` header accepted, **stored only when** you add state (history, billing). For pure calculate, return same result for same inputs; optional dedupe cache keyed by `(key, hash(body))` if you add POST side effects later | Persistent idempotency store     |


---

## 5. Edge Cases & Graceful Errors (Explicit)


| Scenario                    | Expected behavior                                                             |
| --------------------------- | ----------------------------------------------------------------------------- |
| Division by zero            | 422, `code: DIVISION_BY_ZERO`, clear message                                  |
| Sqrt of negative            | 422, `code: INVALID_OPERAND` or `DOMAIN_ERROR`                                |
| NaN / Inf in JSON           | Reject at parse/validate; 400                                                 |
| Out-of-range floats         | Define policy: reject or return `422 NUMERIC_RANGE`; document                 |
| Missing/unknown `op`        | 400, `code: VALIDATION_ERROR`                                                 |
| Wrong operand count         | 400                                                                           |
| Oversized body              | 413 or 400 with `code: PAYLOAD_TOO_LARGE`                                     |
| Rate limit                  | 429, stable envelope + optional `Retry-After`                                 |
| Panic in handler            | Recover middleware → 500 generic message, **log with stack server-side only** |
| Client sends `X-Request-ID` | Echo; validate format loosely (optional)                                      |


**Frontend:** Map known `code` values to short UI strings; fallback: show `message` or a generic “Something went wrong” for 5xx.

---

## 6. Phased Plan, Milestones & Acceptance Criteria

### Phase 0 — Repo & tooling (≈30–45 min)

- **Do:** Initialize monorepo layout `api/`, `web/`; `.gitignore`; `goenv` + `go mod`; Node via `nvm`; document versions in README.
- **Acceptance:** `go test ./...` and `npm test` (or `npm run build`) succeed locally from documented commands; small git commits on feature branch.

### Phase 1 — Domain + HTTP shell (core)

- **Do:** Domain package with four operations + error types; use case + error mapper; `POST /v1/calculate`; middleware: request ID, body limit, recovery, CORS; stable JSON errors **without** stack traces in body.
- **Acceptance:** Curl examples in README work; division by zero returns 422 + envelope; garbage JSON returns 400; logs include `request_id`.

### Phase 2 — OpenAPI + polish

- **Do:** `openapi.yaml` in `api/docs/`; `swag` or `oapi-codegen` **or** hand-maintained spec that matches handlers; regenerate or verify in CI/script later optional.
- **Acceptance:** README “API usage” section copies real paths and examples; spec matches implementation.
- **Status (done):** Hand-maintained **`api/docs/openapi.yaml`** (operations, schemas, error codes, headers). **`api/docs/redocly.yaml`** configures Redocly CLI lint. README links the spec and documents `npx @redocly/cli lint`.

### Phase 3 — Frontend

- **Do:** Responsive keypad layout; `fetch` with error handling; mobile-friendly (viewport meta, touch targets).
- **Acceptance:** Works against local API; shows server validation errors; no business logic beyond UX hints.
- **Status (done):** `web/src/App.tsx` + `web/src/api/calculate.ts`; client-side hints for empty/invalid numerics; server messages for API errors; tests in `App.test.tsx` and `calculate.test.ts`; RTL `cleanup` in `src/test/setup.ts`.

### Phase 4 — Docker & docs

- **Do:** `docker compose` for `api` + `web` (dev: Vite proxy via `VITE_DOCKER_API`); `.env.example` for ports and optional CORS / `TRUST_X_FORWARDED_FOR`; API dev image includes `curl` for Compose healthchecks; optional Swagger UI + OpenAPI lint profiles.
- **Acceptance:** One command brings up stack; README documents services, env vars, and `docker compose config`; ports overridable via `.env`.
- **Status (done):** `docker-compose.yml` with `depends_on` + health gate for `web`; README Compose section; production `api/Dockerfile` uses `wget` for healthcheck.

### Phase 5 — Tests & coverage

- **Do:** Go: table tests for domain + handler/integration tests (httptest); app-layer mapping tests; middleware (client IP / XFF, rate limit 429, recover, CORS OPTIONS); JSON envelope; `parseOrigins`; frontend: Vitest + RTL + `calculatorModel` + `percentSemantics` + API client; document coverage + optional CI.
- **Acceptance:** Coverage commands documented; critical paths tested.
- **Status (done):** `middleware_test.go`, `json_test.go`, `router_test.go`, extended `calculate_test.go`; `percentSemantics.ts` + tests; `scripts/coverage.sh`; `.github/workflows/ci.yml`; README coverage + CI pointers.

### Phase 6 — Optional stretch (time permitting)

- Operations: `power`, `sqrt`, `percent`; rate limiting tuned; `/metrics` or structured metrics interface implemented; Dockerfile multi-stage for production-like image.

---

## 7. Scope: 2–4 Hour Slice vs Stretch

**Must ship in the time box (prioritize in order):**

1. Four operations, server-side only as source of truth
2. REST + JSON + validation + division-by-zero + no stack leak
3. Hexagonal split (domain vs HTTP)
4. Request ID + structured logs + recovery
5. OpenAPI file + README examples
6. React UI + responsive keypad + CSS
7. Docker compose dev story
8. Unit tests domain + one integration path; frontend smoke tests

**Cut first if time runs short:**

- Optional ops (`power`, `sqrt`, `percent`)  
- Prometheus metrics (keep interface + no-op)  
- Fancy rate limiting (keep simple in-memory or document-only)  
- Idempotency beyond header + README story  
- High coverage percentages—prefer **right** tests over **many**

**Stretch when time allows:**

- Full `percent` semantics + tests  
- oapi-codegen wired into CI  
- Readiness checks with dependencies  
- Redis rate limit (only if you already know it—otherwise skip)

---

## 8. Docker / Dev Story

- **api:** Dev image (`Dockerfile.dev`) runs `go run ./cmd/server`; **`curl`** installed for Compose healthchecks; expose **`:8080`**.  
- **web:** Vite dev server; **`VITE_DOCKER_API=http://api:8080`** in Compose so `vite.config.ts` proxies `/v1` to the API container.  
- **Compose:** Services **`api`** + **`web`** (+ optional **Swagger UI**); **`web` depends on `api` healthy**; document host ports via **`.env`**.  
- **Production-like (optional):** `api/Dockerfile` multi-stage binary + Alpine + **`wget`** healthcheck; static web build is a stretch beyond the default dev Compose story.

---

## 9. Test Strategy


| Layer              | What to test                                                  | Tooling                        |
| ------------------ | ------------------------------------------------------------- | ------------------------------ |
| Domain             | All ops, divide by zero, invalid unary cases                  | Go table tests, pure functions |
| HTTP               | Status codes, envelope shape, request ID echo, body too large, CORS, rate limit, panic | `httptest`, `middleware_test.go` |
| App/mapper         | Domain error → `code` mapping                                 | `app/calculate_test.go`        |
| Frontend           | Render, submit, error display, `%` unary flow, pure percent helpers | Vitest + RTL, `percentSemantics.test.ts` |
| Contract (stretch) | Optional: schemathesis or openapi diff                        | Later                          |


**Coverage:** Document commands; aim for **meaningful** coverage on domain + one happy/one error HTTP path rather than a arbitrary %.

---

## 10. Git Workflow

- Feature branch from `main`; **small commits**, imperative subjects, e.g. `Add domain calculator and errors`, `Wire calculate handler and middleware`.  
- No secrets; `.env` gitignored.

---

## 11. README Deliverables (Checklist)

- Setup: Go version (goenv), Node (nvm), Docker  
- How to run: local and `docker compose`  
- API examples: `curl` with success and error  
- Design decisions: hexagonal layout, error envelope, why calculate is POST, idempotency story for future state  
- Test & coverage commands

---

## 12. Open Questions (Resolve During Implementation)

- **Float policy:** IEEE754 quirks; document whether you accept scientific notation in JSON (standard JSON numbers).  
- **Percent:** API is **`a/100`**; keypad relative-% rules are in **`docs/PERCENT_TEST_MATRIX.md`**.

---

## 13. Gap analysis vs original brief

This section maps the **exercise brief** and the **initial planning request** (monorepo, server-side math, quality bar) to what shipped, and lists **intentional omissions** or **follow-ups**.

### 13.1 Assignment-style deliverables (typical rubric)

| Expectation | Status | Notes |
|-------------|--------|--------|
| React frontend + Go backend | **Done** | `web/` + `api/`. |
| Core ops: `+ − × ÷` | **Done** | Domain + API + UI. |
| Optional: power, sqrt, percent | **Done** | All wired; `%` has [test matrix](docs/PERCENT_TEST_MATRIX.md). |
| REST + JSON, server validation | **Done** | `POST /v1/calculate`; no stack traces in error JSON. |
| Intuitive UI, errors, responsive | **Done** | Keypad + alerts; CSS layout. |
| Clean structure, tests, README | **Done** | Hexagonal layers; tests + coverage commands; CI workflow. |
| Docker / compose story | **Done** | `docker-compose.yml`, Dockerfiles, `.env.example`. |
| OpenAPI contract | **Done** | `api/docs/openapi.yaml`; optional Swagger UI service. |
| Coverage / test evidence | **Done** | `./scripts/coverage.sh`, README, Phase 5. |
| **Share prompts / AI usage** | **Partial** | See **§15** — transcript snapshot in repo; ongoing chats are not auto-exported. |

### 13.2 Initial plan request vs implementation

| Planned / discussed | Delivered | Gap or note |
|---------------------|-----------|-------------|
| React + **Bulma** | Custom **CSS** (`calculator.css`) | Visual stack changed; Bulma removed from deps as unused. |
| **Metrics** “hooks” / readiness beyond mirror | **Logs** + health endpoints; **no** `/metrics` or Prometheus | Stretch in §6; structured `slog` only. |
| **Idempotency-Key** story | Header **ignored** + documented | No persistence; correct for stateless `calculate`. |
| **Ports** for Logger / Metrics / Idempotency in hex diagram | **Logger** wired; metrics/idempotency **dotted “future”** | Interfaces not extracted as separate packages. |
| **Contract tests** (schemathesis, etc.) | **Not** automated | Manual OpenAPI + Redocly lint / optional `openapi-verify` profile. |
| **Production-like** static web behind nginx | **Not** default path | Dev = Vite in Compose; API has prod `Dockerfile`; full static+nginx is stretch. |
| **2–4 hour** scope guardrails | Phases 0–5 marked **Done** | Phase 6 still “optional stretch” for extra polish. |

### 13.3 Known product / UX gaps (non-blocking)

- **`main.tsx`** not covered by unit tests (bootstrap only).  
- **Keyboard** shortcuts are implemented but not exhaustively enumerated in automated tests.  
- **Offline / API down**: generic network message; no retry or queue.  
- **Accessibility**: some keys rely on visible symbols; not a full WCAG audit.

---

## 14. Security concerns, caveats, and tradeoffs

### 14.1 Security (current posture)

| Topic | Mitigation | Residual risk / caveat |
|-------|------------|-------------------------|
| **Injection** | No `eval`, no SQL; JSON decode with limits and `DisallowUnknownFields`; math is fixed ops on floats | Not an injection surface; **float parsing** is standard library only. |
| **XSS** | React text nodes for display/errors; JSON encoder sets **escape HTML** on responses | If future fields embed HTML, keep escaping discipline. |
| **CORS** | **Allowlist** via `CORS_ORIGINS`; defaults are dev localhost origins | Misconfiguration in prod could block or overexpose; **no credentials** for anonymous API. |
| **DoS / abuse** | **16 KiB** body cap; **in-memory rate limit** per IP | Single-node only; map can grow (bounded + idle prune); **not** a substitute for WAF/edge limits. |
| **Client IP for rate limit** | **`RemoteAddr`** by default; **`TRUST_X_FORWARDED_FOR`** only behind a **trusted** proxy | If enabled without a trusted edge, clients may spoof **X-Forwarded-For**. |
| **TLS** | Not terminated in app | Dev uses HTTP; production should use **TLS at load balancer** or ingress. |
| **AuthN / AuthZ** | **None** (public calculator API) | Anyone who can reach the network can call `calculate`; acceptable for exercise, **not** for sensitive workloads. |
| **Secrets** | `.env` gitignored; no keys in repo | Rotate if any real secret is ever added. |
| **Dependencies** | `go mod`, `npm audit` in CI hygiene | Periodic **`npm audit`** / Go vuln scans recommended. |

### 14.2 Caveats (correctness & operations)

- **IEEE 754**: Binary floats; decimal literals like `0.1` are approximated; **display rounding** is cosmetic—API returns raw `float64`.  
- **Non-finite results** (overflow, `0^negative`) return **`422 INVALID_RESULT`**, not raw `Inf`/`NaN` in JSON.  
- **Rate limiting** is **best-effort** fairness, not cryptographic or anti-bot grade.  
- **Health vs readiness**: both mirror liveness today; **readiness** does not yet check downstream deps (none defined).  
- **Idempotency**: safe to retry `POST` for identical inputs only in the sense of **pure** math—no server-side dedupe by `Idempotency-Key`.

### 14.3 Tradeoffs (why not “everything”)

| Choice | Benefit | Cost |
|--------|---------|------|
| **Monolith API binary** | Simple deploy, one process | No separate “BFF” for web-specific shaping. |
| **Single `POST /v1/calculate`** | One contract, easy OpenAPI | Larger handler; unary/binary share one DTO. |
| **In-memory rate limit** | Zero infra | Not shared across replicas; reset on restart. |
| **Hand-maintained OpenAPI** | No codegen lock-in | Spec can drift—**lint in CI** / Redocly mitigates. |
| **Vite dev in Docker** | Fast HMR, matches README | Not identical to “static nginx prod” without extra image. |

---

## 15. Agent transcript (prompts & AI-assisted planning)

For submissions that ask for **prompts** or a log of AI-assisted work, the repository includes a **snapshot** of the Cursor agent conversation that drove early planning:

- **`docs/transcripts/cursor-agent-transcript.jsonl`** — JSON Lines export (may contain **local file paths** from the developer machine).  
- **`docs/transcripts/README.md`** — Short description of format and privacy note.

Later implementation sessions may exist only in Cursor’s UI unless exported the same way.

---

*This plan is ready for validation; adjust OpenAPI `oneOf` vs separate DTOs once you pick JSON shapes, keeping the stable error envelope fixed.*