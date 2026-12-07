# Test Coverage Report

## Backend

Backend tests are implemented using Go's standard `testing` and `net/http/httptest` packages.

### Statement Coverage

| Package | Coverage |
|---|---:|
| internal/calculator | 98.0% |
| internal/httpapi | 100.0% |
| cmd/server | 44.4% |
| **Overall** | **95.5%** |

### Coverage Limitations

The remaining uncovered statements consist of a defensive NaN check in the calculator package and server startup and fatal error handling in the application entry point.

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

Frontend coverage results will be added after frontend implementation and testing are completed.