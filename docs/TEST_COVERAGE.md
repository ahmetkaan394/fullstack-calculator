# Test Coverage Report

## Backend

Backend tests are implemented using Go's standard `testing` and `net/http/httptest` packages.

### Statement Coverage

| Package | Coverage |
|---|---:|
| internal/calculator | 98.0% |
| internal/httpapi | 98.2% |
| cmd/server | 53.3% |
| **Overall** | **94.4%** |

### Coverage Limitations

The remaining uncovered statements consist of a defensive NaN check in the calculator package, a rare `Stat` failure path in the static filesystem wrapper, and server startup and fatal error handling in the application entry point.

These paths were intentionally left uncovered to avoid unnecessary abstractions and artificial test scenarios.

### Reproducing Coverage Results

Run the following commands from the `backend/` directory:

```bash
go test -count=1 -coverprofile=coverage.out ./...
go tool cover -func=coverage.out
go tool cover -html=coverage.out -o coverage.html
```

The generated coverage artifacts are excluded from version control and can be reproduced locally.

## Frontend

Frontend tests use Vitest, React Testing Library, user-event and the V8 coverage provider. Network requests are mocked; tests do not require a running Go backend.

### Overall Coverage

| Metric | Coverage |
|---|---:|
| Statements | 91.69% |
| Branches | 90.10% |
| Functions | 100% |
| Lines | 91.69% |

### Per-file Coverage

| File | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| `src/api/client.ts` | 100% | 100% | 100% | 100% |
| `src/utils/formatDisplay.ts` | 100% | 100% | 100% | 100% |
| `src/hooks/useCalculator.ts` | 92.96% | 87.07% | 100% | 92.96% |
| `src/components/Calculator.tsx` | 82.14% | 90.19% | 100% | 82.14% |
| `src/App.tsx` | 100% | 100% | 100% | 100% |

### Important Tested Behaviors

- Numeric input, leading zeros, temporary `-0`, decimal entry and rejection of a second decimal point
- Sign toggle while entering, while awaiting an operand, and after results (raw precision preserved)
- Backspace editing, error-state reset via backspace/clear, and the 16-character input limit
- All seven API operations with exact request payloads, including unary ops on a pending second operand
- Sequential calculations, operator replacement without an API call, incomplete/`=` no-ops and result continuation
- Structured backend errors, network failures, gateway/proxy failures (502/503/504), malformed/empty responses and non-finite results
- Duplicate in-flight prevention, loading disable semantics, Clear during pending requests, stale success/error responses and outdated requests settling while a newer request is pending
- Request timeout messaging and abort-on-unmount cleanup
- Display formatting for float artifacts, negative zero, scientific boundaries, extreme finite values, rounding and non-finite inputs
- Keyboard mappings, Shift operator combinations, modifier-key ignore behavior, Space activation of focused buttons, Enter equals behavior, editable-target ignore and listener cleanup

### Remaining Coverage Gaps

- A few keyboard shortcut branches in `Calculator.tsx` (for example `.`, `-`, `/`, `^`, `%`) remain unexercised because neighboring mappings already cover the handler structure
- Some defensive or unreachable reducer/command guards in `useCalculator.ts` (loading/error no-ops, null operand guards, default switch arm) stay uncovered
- jsdom tests do not verify responsive CSS layout; that was validated manually

These gaps were left intentionally rather than adding low-value tests or production-only test hooks.

### Reproducing Coverage Results

Run the following commands from the `frontend/` directory:

```bash
npm test
npm run test:coverage
```

The generated coverage artifacts are excluded from version control and can be reproduced locally.
