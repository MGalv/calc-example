# Percent (`%`) — semantics & test matrix

## API contract (single source of truth)

`POST /v1/calculate` with `op: "percent"` uses **only** operand `a` (and a finite `b`, ignored):

| Rule | Formula | Example request | Result |
|------|---------|-----------------|--------|
| Convert “p percent” to a decimal fraction | `result = a / 100` | `{"op":"percent","a":25,"b":0}` | `0.25` |
| | | `{"op":"percent","a":10,"b":0}` | `0.1` |
| | | `{"op":"percent","a":0,"b":0}` | `0` |
| | | `{"op":"percent","a":100,"b":0}` | `1` |
| | | `{"op":"percent","a":-40,"b":0}` | `-0.4` |

There is **no** `a% of b` as a single API op; the UI composes `percent` + `multiply` / binary ops when needed.

---

## UI behavior (keypad)

### A — Unary `%` (no operation in progress)

User enters a value on the main display, then presses **`%`**.

| Step | Display before | Action | Display after | Preview line (informative) |
|------|----------------|--------|---------------|------------------------------|
| A1 | `25` | `%` | `0.25` | `25% → 0.25` |
| A2 | `10` | `%` | `0.1` | `10% → 0.1` |
| A3 | `0` | `%` | `0` | `0% → 0` |
| A4 | `100` | `%` | `1` | `100% → 1` |

Clears any “pending” chain; same as other unary results.

### B — Relative `%` (binary op already pending)

User has pressed an operator so the preview shows something like `200 +` and the main line is the **second operand** (the “percent” value). Pressing **`%`** rewrites that operand **before** `=`:

| Pending | Display (v) | Meaning | New operand on main line | Preview after `%` |
|---------|-------------|---------|----------------------------|-------------------|
| `+` | `10` | 10% **of the accumulator** | `acc × (10/100)` | `{acc} + {newOperand}` |
| `−` | `10` | same | `acc × (10/100)` | `{acc} − {newOperand}` |
| `×` | `10` | multiply by **10%** (i.e. × 0.1) | `0.1` | `{acc} × {newOperand}` |
| `÷` | `50` | divide by **50%** (i.e. ÷ 0.5) | `0.5` | `{acc} ÷ {newOperand}` |
| `^` | `10` | raise to **10%** as exponent (i.e. ^ 0.1) | `0.1` | `{acc} ^ {newOperand}` |

Examples (accumulator = **200**):

| Case | Pending | v | New operand | `=` result | Notes |
|------|---------|---|-------------|------------|-------|
| B1 | `+` | `10` | `20` | `220` | 10% of 200 |
| B2 | `−` | `10` | `20` | `180` | |
| B3 | `×` | `10` | `0.1` | `20` | 200 × 10% |
| B4 | `÷` | `50` | `0.5` | `400` | 200 ÷ 50% |
| B5 | `^` | `100` | `1` | `200¹` style | 200 ^ 100% = 200^1 |

Accumulator and pending operator **stay** set until **`=`** (or clear).

---

## Manual QA checklist

- [ ] **A1**: `25` `%` → display `0.25`, preview shows arrow form.
- [ ] **B1**: `200` `+` `10` `%` → display `20`, preview `200 + 20`, then `=` → `220`.
- [ ] **B3**: `200` `×` `10` `%` → display `0.1`, preview `200 × 0.1`, `=` → `20`.

---

## Automated tests

- **Domain:** `api/internal/domain/calc_test.go` — `percent` rows.
- **App:** `api/internal/app/calculate_test.go` — error mapping includes non-finite percent results where applicable.
