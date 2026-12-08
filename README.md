# Fullstack Calculator

A responsive web calculator with a React frontend and a Go HTTP API. All seven arithmetic operations run on the backend. The UI handles input editing, sign toggling, display formatting, request lifecycle and error recovery.

![Calculator interface](docs/images/calculator.png)

**Stack:** React 19, TypeScript, Vite 8 and Vitest on the frontend; Go 1.27.4 (standard library only) on the backend; multi-stage Docker image; GitHub Actions CI.

**Features:** addition, subtraction, multiplication, division, exponentiation, square root and percentage; immediate-execution chaining; keyboard input; structured API errors; development via Vite + Go, or a single Go process serving the built UI and API.

---

## Quick start (Docker)

Docker is the simplest way to run the full application. You do **not** need Node or Go on the host.

**Prerequisite:** [Docker Desktop](https://www.docker.com/products/docker-desktop/), [OrbStack](https://orbstack.dev/), or another Docker-compatible engine.

```bash
docker build -t fullstack-calculator .
docker run --rm -p 8080:8080 fullstack-calculator
```

Open [http://localhost:8080](http://localhost:8080). The container serves the UI, `GET /health` and `POST /api/v1/calculate` on port **8080**.

---

## Local development

### Prerequisites

| Tool | Version |
|------|---------|
| Node.js | **22.12 or later within the Node 22 line** (CI and Docker use Node 22; Node **26** was also verified locally) |
| Go | **1.27.4** |
| npm | comes with Node |

`.nvmrc` pins Node 22 to match CI and Docker. Dependency engines require at least Node 22.12 for the frontend toolchain.

### Run the API and UI

Terminal 1 — Go API (API-only when `STATIC_DIR` is unset; default port **8080**):

```bash
cd backend
go run ./cmd/server
```

Terminal 2 — Vite UI (default port **5173**; proxies `/api` to the backend):

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Health checks hit the backend directly: [http://localhost:8080/health](http://localhost:8080/health).

Optional: set `PORT` to change the Go listen port (update the Vite proxy target if you do).

### Production-style serving without Docker

Build the frontend, then point the Go server at the `dist` directory. `STATIC_DIR` serves those built files from disk; they are **not** embedded into the Go binary.

```bash
cd frontend
npm ci
npm run build

cd ../backend
STATIC_DIR=../frontend/dist go run ./cmd/server
```

Open [http://localhost:8080](http://localhost:8080). At startup the server validates that `STATIC_DIR` exists and contains `index.html`. Missing files and unknown paths return **404**. Unknown `/api/...` paths also return **404** and never return HTML.

---

## Architectures

### Development

```mermaid
flowchart LR
  Browser[Browser]
  Vite["Vite :5173"]
  GoAPI["Go API :8080"]
  Calc[internal/calculator]

  Browser -->|UI assets| Vite
  Browser -->|"POST /api/v1/calculate"| Vite
  Vite -->|"proxy /api"| GoAPI
  GoAPI --> Calc
  Browser -.->|"GET /health"| GoAPI
```

### Production (Docker or `STATIC_DIR`)

```mermaid
flowchart LR
  Browser[Browser]
  GoServer["Go server :8080"]
  Static["STATIC_DIR built files"]
  Calc[internal/calculator]

  Browser -->|"GET / and assets"| GoServer
  GoServer -->|"reads files from"| Static
  Browser -->|"POST /api/v1/calculate"| GoServer
  GoServer --> Calc
  Browser -->|"GET /health"| GoServer
```

---

## Project structure

```
fullstack-calculator/
├── frontend/                 # React + Vite + Vitest
│   └── src/
│       ├── api/              # fetch client + response validation
│       ├── components/       # Calculator UI
│       ├── hooks/            # useCalculator state and requests
│       ├── types/
│       └── utils/            # display formatting
├── backend/
│   ├── cmd/server/           # process entry, PORT / STATIC_DIR
│   └── internal/
│       ├── calculator/       # arithmetic (no HTTP)
│       └── httpapi/          # routes, JSON, static files
├── docs/                     # coverage report and AI prompt history
├── Dockerfile                # multi-stage production image
└── .github/workflows/ci.yml
```

### Design decisions

- **Backend arithmetic, local editing.** All seven operations call `POST /api/v1/calculate`. Digit entry, backspace, clear, sign toggle and display formatting stay on the client.
- **`useReducer` in `useCalculator`.** Modes (`entering`, `awaitingOperand`, `result`) and related fields change together; a reducer keeps those transitions explicit and testable instead of scattering interdependent `useState` updates.
- **HTTP-free calculator package.** `internal/calculator` performs float64 math and returns typed domain errors with no knowledge of JSON or HTTP, so it can be tested in isolation while `httpapi` maps results and errors to responses.
- **Unrounded results.** The frontend keeps the API’s JavaScript `number` for chaining; the display is formatted separately (12 significant digits; scientific notation for `|x| ≥ 1e12` or `0 < |x| < 1e-6`).
- **Request cancellation.** Each calculation uses an `AbortController` and a monotonic request ID. Clear, unmount and starting a new calculation abort the in-flight request; a 10-second timer aborts with a timeout message. Clear/unmount/replace aborts are silent. Responses whose request ID no longer matches are ignored.
- **Single-server production.** One Go process serves static files (when `STATIC_DIR` is set) and the API on one port. Local development still uses Vite + API-only Go.

---

## Calculator behavior

- **Immediate execution:** `2 + 3 ×` evaluates `2 + 3` before applying `×`. There is no operator precedence or expression parser.
- **Percentage:** unary `percentage` divides the operand by 100 on the backend.
- **Incomplete / repeated equals:** `=` does nothing while awaiting a second operand, with no pending operation, or after a completed result (pending state is cleared). There is no “repeat last operation.”
- **Operator replacement:** changing `+` to `−` while awaiting the right operand updates the pending op without an API call.
- **Unary ops (`%`, `√`):** ignored while awaiting a second operand; if a second operand is already entered, they apply to it and keep any pending binary operation.
- **Input:** string entry while typing; 16-character limit; temporary `-0` for negatives; sign toggle is local (not an API call).
- **Floating point:** backend and frontend use IEEE-754 `float64` / JS `number`. Display rounding does not change stored values; overflow and non-finite results return `INVALID_RESULT`; domain errors (for example negative square root, `0^0`) return `INVALID_DOMAIN`.

### Keyboard

| Key | Action |
|-----|--------|
| `0`–`9` | Digit |
| `.` | Decimal |
| `+` `-` `*` `/` `^` | Binary operations |
| `%` | Percentage |
| `Enter` or `=` | Equals |
| `Backspace` | Backspace |
| `Escape` | Clear |

Shortcuts are ignored with Ctrl/Meta/Alt and when focus is in an editable field. Square root and sign toggle are available on the keypad only (no dedicated keys).

---

## API

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Liveness: `{"status":"ok"}` |
| `POST` | `/api/v1/calculate` | Perform one arithmetic operation |

Request body limit: **1 MiB**. Unknown fields and trailing JSON values are rejected. Unknown `/api/...` routes return plain **404**.

### Operations

| `operation` | Operands | Notes |
|-------------|----------|--------|
| `add` | 2 | |
| `subtract` | 2 | |
| `multiply` | 2 | |
| `divide` | 2 | Division by ±0 → `DIVISION_BY_ZERO` |
| `power` | 2 | See domain rules below |
| `sqrt` | 1 | Negative → `INVALID_DOMAIN` |
| `percentage` | 1 | `operand / 100` |

**Power domain rules:** `0^0`, `0^negative`, and negative bases with non-integer exponents are `INVALID_DOMAIN`. Negative bases with integer exponents are allowed.

### Examples

```bash
curl -s http://localhost:8080/health
# {"status":"ok"}

curl -s -H 'Content-Type: application/json' \
  -d '{"operation":"add","operands":[12,8]}' \
  http://localhost:8080/api/v1/calculate
# {"result":20}

curl -s -H 'Content-Type: application/json' \
  -d '{"operation":"divide","operands":[1,0]}' \
  http://localhost:8080/api/v1/calculate
# {"error":{"code":"DIVISION_BY_ZERO","message":"Cannot divide by zero."}}
```

### Error handling

Structured errors use:

```json
{
  "error": {
    "code": "DIVISION_BY_ZERO",
    "message": "Cannot divide by zero."
  }
}
```

| Code | Typical HTTP status |
|------|---------------------|
| `INVALID_REQUEST` | 400 |
| `INVALID_OPERATION` | 400 |
| `INVALID_OPERANDS` | 400 |
| `DIVISION_BY_ZERO` | 400 |
| `INVALID_DOMAIN` | 400 |
| `INVALID_RESULT` | 400 |
| `REQUEST_TOO_LARGE` | 413 |
| `METHOD_NOT_ALLOWED` | 405 (`Allow` set; JSON on `/health` and `/api/v1/calculate`) |
| `INTERNAL_ERROR` | 500 |

Wrong methods on static file routes return plain-text **405**, not the JSON error envelope.

---

## Testing and CI

### Frontend (`frontend/`)

```bash
npm ci
npm run lint
npm run build
npm test
npm run test:coverage
```

The frontend includes **66** automated tests. Network-dependent tests mock `fetch`, so a running backend is not required. After `npm run test:coverage`, open `frontend/coverage/index.html` for the HTML report.

### Backend (`backend/`)

```bash
go test -count=1 ./...
go test -count=1 -coverprofile=coverage.out ./...
go tool cover -func=coverage.out
go tool cover -html=coverage.out -o coverage.html
```

Open `backend/coverage.html` for the HTML report. CI also runs `gofmt`, `go vet`, `go test -race` and `go build`.

### Coverage (verified)

| Area | Coverage |
|------|----------|
| Backend overall statements | **94.4%** |
| Backend `internal/calculator` | **98.0%** |
| Backend `internal/httpapi` | **98.2%** |
| Frontend statements | **91.69%** |
| Frontend branches | **90.10%** |
| Frontend functions | **100%** |
| Frontend lines | **91.69%** |

Details, gaps and reproduction steps: [docs/TEST_COVERAGE.md](docs/TEST_COVERAGE.md).

### GitHub Actions

On push and pull request, three jobs run:

1. **Frontend** — `npm ci`, lint, build, test with coverage (artifact: `frontend-coverage`)
2. **Backend** — format check, vet, race tests with coverage, build (artifact: `backend-coverage`)
3. **Docker** — image build and smoke tests for `/`, static assets, `/health`, calculate success, division-by-zero and unknown routes

---

## Known limitations

- IEEE-754 floating-point precision and display rounding artifacts.
- Incomplete or repeated `=` does not repeat the last operation.
- No keyboard shortcuts for square root or sign toggle.
- jsdom tests do not cover responsive CSS layout (validated manually).
- A few keyboard branches and defensive reducer guards remain uncovered; see [docs/TEST_COVERAGE.md](docs/TEST_COVERAGE.md).

---

## AI assistance

This project was built with AI assistance. The prompts used across each phase are recorded in [docs/AI_PROMPTS.md](docs/AI_PROMPTS.md).
