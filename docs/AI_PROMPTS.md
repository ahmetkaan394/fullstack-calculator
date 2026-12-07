# AI Prompts

This document records prompts used while building the fullstack calculator take-home assignment.

## Phase 0 — Original prompt

```
We're building a fullstack calculator as a take home assignment. We have around 2–4 hours to complete it, so I want to keep things simple and focus on code quality and testing.

For the frontend, we'll use react with typeScript and vite. For the backend, we'll use go with its standard HTTP library. All calculations should eventually be performed by the backend.

Let's start by setting up the project before implementing any calculator functionality.

Remove the default Vite demo code and assets, and create a minimal App component. Make sure strict typeScript checking is enabled.

I would like to use vitest and react testing library for frontend tests. Set up jsdom and V8 coverage reporting and add npm scripts for running tests and generating coverage reports. Write a simple smoke test to make sure everything is configured correctly.

Configure the vite development proxy so that requests starting with /api are forwarded to the go backend on port 8080.

Also, create a root .gitignore that covers frontend and backend build artifacts, dependencies, coverage reports, environment files and IDE specific files.

I would like to keep track of the prompts used throughout this project since that's part of the assignment. Create a docs/AI_PROMPTS.md file and include this prompt.

Before making any changes, inspect the existing project structure and tell me what files you would modify, what dependencies we need and how we can verify that the setup works.

For now, don't implement the calculator UI or backend functionality.

Don't commit or push anything yet.
```

## Phase 0 — Revision prompt

```
The plan looks good, but I would like to make a few adjustments before proceeding.

Let's keep vitest, react testing library, jsdom, jest-dom, user-event and the V8 coverage provider as development dependencies. Check that their versions are compatible with our current node.js and vite versions.

I noticed that the project already has some vite devtools dependencies. Check whether we actually need them, and remove them if we don't. Keep Oxlint since it's already configured.

Also, remove any remaining react or vite branding, including the default favicon if necessary.

For coverage reporting, make sure source files that aren't imported by any tests are still included in the report. We can exclude test files, test setup files, typeScript declaration files and main.tsx. I would like to have text, HTML and JSON summary reports.

Make sure the package-lock.json file is updated so that someone cloning the repository can install the dependencies using npm ci.

You can proceed with the implementation now. Once you're done, run the following commands:
npm run lint, npm run build, npm test, npm run test:coverage and npm ci.

Let me know whether each command passes, what files were changed and whether you encountered any warnings or had to deviate from the plan.

Add both the original prompt and this one to docs/AI_PROMPTS.md.

Keep the changes limited to the project setup. We'll implement the calculator functionality in the following phases.

Don't commit or push anything yet.
```

## Phase 1 — Go Calculator Backend

````
Now that the frontend setup is complete, let's move on to the backend.

I want to use go's standard library without any external frameworks. Since this is a relatively small application, let's keep the architecture simple but make sure the code is easy to maintain and test.

I'm thinking of separating the backend into three packages:

-> cmd/server for starting and configuring the HTTP server.
-> internal/calculator for arithmetic operations and mathematical validation.
-> internal/httpapi for handling HTTP requests, responses and errors.

The calculator package shouldn't know anything about HTTP or JSON so that we can test it independently.

I would like to support all seven operations: addition, subtraction, multiplication, division, exponentiation, square root and percentage. The first five operations should accept two operands, while square root and percentage should accept one. Percentage should simply divide the operand by 100.

Use float64 for calculations.

Let's use a single endpoint, POST /api/v1/calculate, rather than creating a separate endpoint for each operation.

An example request in json would be:

{
  "operation": "add",
  "operands": [12, 8]
}

And the response should be:

{
  "result": 20
}

I would like errors to have a consistent structure so that we can handle them easily on the frontend later. For example:

{
  "error": {
    "code": "DIVISION_BY_ZERO",
    "message": "Cannot divide by zero."
  }
}

Also, add a GET /health endpoint that returns {"status":"ok"}. The server should run on port 8080 by default since that's what we configured in the vite proxy.

For request validation, make sure we handle malformed JSON, missing fields, unsupported operations, incorrect operand counts and invalid operand types. Reject unknown JSON fields and additional JSON content after a valid request.

Pay attention to how go handles null values during JSON decoding. We shouldn't accidentally treat a null operand as zero.

For the calculations themselves, handle division by zero including negative zero, negative square roots, invalid exponentiation, NaN, infinity and arithmetic overflow.

Let's use the following error codes consistently: INVALID_REQUEST, INVALID_OPERATION, INVALID_OPERANDS, DIVISION_BY_ZERO, INVALID_DOMAIN, INVALID_RESULT, METHOD_NOT_ALLOWED and INTERNAL_ERROR.

Return HTTP 400 for invalid input or mathematical errors, 405 for unsupported methods, 413 for oversized requests and 500 for unexpected internal errors. Make sure the responses have the correct content type and include the allow header when returning 405.

Since calculator requests should be small, I would also like a reasonable request body limit and basic HTTP server timeouts. Don't expose internal implementation details to the client.

For testing, use go standard testing package and write tests for the calculator logic. Cover all operations with positive, negative, zero and decimal values, along with the mathematical edge cases mentioned above. Use floating point tolerances when necessary. Use httptest for the HTTP layer.

Before implementing anything, inspect the repository and propose a plan covering the file structure, function signatures, error handling, request validation, server configuration and tests. Let me know if there are any ambiguous mathematical cases or issues with the API contract that we should decide on first.

Keep this phase limited to the backend.

Add this prompt to docs/AI_PROMPTS.md and don't commit or push anything yet. Wait for my approval before implementing the plan.
````

## Phase 1 — Plan Approval and Revisions

````
I've reviewed the plan and I'm happy with the proposed file structure and separation between the calculator and HTTP packages. There are a few things I would like to clarify before we proceed.

For routing, let's register the paths using http.NewServeMux and check the HTTP methods inside the handlers instead of relying entirely on method-aware routing. I want to make sure unsupported methods return our structured JSON error response rather than Go's default response.

Return 405 with METHOD_NOT_ALLOWED and the appropriate allow header. For simplicity, we won't support HEAD requests to /health.

I like the idea of using pointers when decoding operands because it allows us to distinguish null values from valid zeros. Let's keep that approach.

Make sure we explicitly handle empty request bodies, incorrect JSON types, missing or empty operations, missing operands, null array elements and incorrect operand counts.

We should also reject unknown fields, numbers outside the float64 range and additional JSON objects after the request. Trailing whitespace should still be accepted.

The proposed 1 MiB request body limit is fine. Since we're decoding twice to check for trailing content, make sure we check for http.MaxBytesError in both decoding operations. Let's introduce a separate error code REQUEST_TOO_LARGE for HTTP 413 responses.

For validation errors, I would like to keep the distinction between the following cases:

-> INVALID_REQUEST for malformed JSON, incorrect JSON types and numeric decoding failures.
-> INVALID_OPERANDS for missing or null operands, null elements, incorrect operand counts and non finite values.
- >INVALID_OPERATION for missing, null, empty or unsupported operations.

Regarding exponentiation, let's explicitly decide how we handle some of the ambiguous cases instead of relying entirely on math.Pow.

-> Zero raised to zero should return INVALID_DOMAIN.
-> Zero raised to a negative exponent should return INVALID_DOMAIN.
-> Negative bases with fractional exponents should return INVALID_DOMAIN.
-> Negative bases with integer exponents should be valid.
-> Negative exponents should be supported for valid non zero bases.

Division by positive or negative zero should return DIVISION_BY_ZERO and square roots of negative numbers should return INVALID_DOMAIN. Overflow and non finite results should return INVALID_RESULT.

Make sure operand counts are validated before accessing array elements and non finite operands are rejected before performing calculations.

Let's keep the raw float64 result in the API response. We can handle display precision on the frontend later. I don't think we need arbitrary exponent limits or arbitrary-precision arithmetic.

The proposed typed calculator errors look good. Use errors.As where appropriate to map them to HTTP responses. Keep unexpected internal error messages generic, but don't introduce custom panic recovery middleware or additional error handling abstractions.

For the tests, make sure we cover the following:

-> All seven operations.
-> Actual negative zero.
-> Negative exponents and valid negative bases.
-> Zero raised to a negative exponent.
-> Empty bodies and top level JSON null.
-> Incorrect JSON types, including strings and booleans as operands.
-> Empty operand arrays.
-> Numbers outside the float64 range.
-> Valid trailing whitespace and multiple JSON objects.
-> Oversized trailing content that reaches the body limit.
-> Unsupported methods, including HEAD on /health.
-> Correct allow and content type headers.

Keep the tests deterministic. I would rather have meaningful assertions than tests written purely to increase coverage. The proposed PORT environment variable is fine. Keep 8080 as the default.

You can proceed with the implementation now.

Add the original Phase 1 prompt and this revision prompt to docs/AI_PROMPTS.md.

Keep the changes limited to the backend.

Don't commit or push anything yet.
````

## Phase 2 — React Calculator Frontend and Backend Integration

````
Now that the go backend is complete with 95.5% test coverage, let's implement the react frontend.

I would like a traditional calculator interface using react, typescript and plain CSS. Keep the UI, state management, API client, types and number formatting separate. A custom useCalculator hook should handle the calculator state and request lifecycle.

Use native fetch and the existing vite proxy to communicate with POST /api/v1/calculate. Inspect the backend for the exact API contract. All seven arithmetic operations should be performed by the backend, not react. Validate API responses at runtime and handle backend errors, network failures and unexpected responses.

The calculator should support:

-> All seven arithmetic operations.
-> Integer, decimal and negative inputs.
-> Clear, backspace and sign toggle.
-> Sequential calculations and operator replacement.
-> Continuing from a previous result.
-> Keyboard input.
-> Loading states and error recovery.

Use immediate execution semantics rather than operator precedence or an expression parser. Sign toggling can be handled locally as input editing.

Keep input as a string while the user is typing. Prevent invalid inputs, multiple decimal points, incomplete operands and duplicate submissions.

Make sure we preserve the full numeric result internally, even if the displayed value is rounded. Handle floating-point artifacts, scientific notation and very large or small numbers.

Pay particular attention to asynchronous requests. Clearing the calculator during a pending request should not allow a late response to restore the previous state.

For the design, keep it clean, accessible and responsive. Use semantic buttons, visible keyboard focus, readable displays and adequately sized touch targets. Avoid unnecessary UI libraries.

Add foundational tests using our existing vitest and react testing library setup. Cover input handling, API payloads, successful calculations, errors and recovery. Mock fetch so the tests don't depend on a running backend. We'll improve coverage further in Phase 3.

Before implementing anything, inspect the repository and propose a plan covering the architecture, state model, API integration, formatting, asynchronous handling and tests. Point out any ambiguous calculator behavior we should clarify first.

Keep the backend unchanged and avoid new production dependencies or unrelated features. Document this prompt in docs/AI_PROMPTS.md. Don't commit or push anything yet.
````

## Phase 2 — Frontend Implementation Plan Approval and Revisions

````
I've reviewed the plan and I'm happy with the proposed architecture. There are a few things I would like to clarify before implementation.

Consider using explicit input modes such as entering, awaitingOperand and result instead of overlapping state fields. Use useState or useReducer depending on which keeps the transitions clearer.

Make sure subsequent calculations use the raw backend result rather than the rounded display value. Manually editing a number should invalidate or update the stored raw result. Keep the operand resolution logic in one place.

Keep immediate-execution semantics, operator replacement and no-op behavior for incomplete or repeated equals.

For unary operations, ignore them when we're waiting for a second operand. If the second operand has already been entered, apply the unary operation to it without losing the pending binary operation.

Allow -0 as a temporary input so negative operands can be entered naturally. Sign toggling while awaiting a second operand should start a new negative operand. For computed results, preserve raw precision when changing the sign.

Backspace should only edit active input. Ignore it while awaiting an operand or displaying a result, and reset the calculator if it's in an error state. Never leave a standalone minus sign. Use a reasonable input length limit.

Keep the typed API client with runtime validation. Handle malformed or empty responses, invalid results, structured errors and network failures without exposing technical details.

The AbortController and request ID approach looks good. Make sure duplicate submissions are prevented synchronously, Clear cancels pending requests, and outdated responses or finally blocks cannot affect newer requests.

Cancel pending requests on unmount. Add a simple 10-second timeout with understandable feedback, but don't show errors for intentional cancellation or introduce automatic retries.

After an error, entering a digit or decimal should start a completely fresh calculation. Clear and backspace should reset everything, while operation buttons should be ignored until recovery.

Keep the proposed 12-significant-digit display policy. Use scientific notation for values at or above 1e12 or non-zero absolute values below 1e-6. Trim unnecessary zeros and display computed negative zero as zero.

The proposed charcoal design is fine. Maintain mobile responsiveness, readable results, and touch targets.

For keyboard handling, avoid duplicate native button activation, stale callbacks and interference with browser shortcuts or editable elements. Preserve normal tab navigation and clean up event listeners.

In addition to the proposed tests, cover:

-> Sequential calculations and exact API payloads.
-> Operator replacement without unnecessary requests.
-> Raw precision preservation.
-> Unary operations on second operands.
-> Cancellation and stale responses.
-> Duplicate request prevention.
-> Backend and network error recovery.

Use mocked fetch responses and deferred promises where needed.

Proceed with implementation.

Keep the backend unchanged, avoid new dependencies and unrelated features and document the prompt in docs/AI_PROMPTS.md.

Don't commit or push anything yet.
````

## Phase 3 — Frontend Testing and Coverage Improvements

````
Phase 2 is complete, and I've manually verified the calculator's functionality, error handling and responsive design. Let's now focus on improving frontend test coverage and reliability.

Start by reviewing the existing tests and identifying meaningful coverage gaps. I would like to aim for at least 90% statement, line and function coverage, and 85% branch coverage. Prioritize useful tests rather than chasing percentages.

Expand the existing tests to cover numeric input, negative numbers, sign toggling, backspace, input limits, all arithmetic operations, sequential calculations, operator replacement and incomplete calculations. Pay particular attention to state transitions, unary operations, numerical precision and error recovery.

Review the API client tests for malformed responses, invalid results, HTTP errors, network failures and cancellation.

During manual testing, I noticed that stopping the go backend displays "Unexpected response from the server." I would like a more helpful message while still distinguishing service failures from malformed responses and structured backend errors. Don't assume every HTTP 500 means the backend is unavailable.

Make sure asynchronous tests cover duplicate requests, loading states, cancellation, stale responses, timeouts and unmount cleanup. Use deferred promises and fake timers where appropriate.

Also improve formatting tests around scientific notation, rounding boundaries and extreme values. Cover keyboard interaction, modifier keys, native button activation and accessibility. Keep responsive layout verification separate from jsdom tests.

Continue using our existing testing setup. Mock network requests, avoid duplicate tests and focus on observable behavior and actual API payloads. Don't refactor production code just to increase coverage. If you find a genuine bug, propose a minimal fix with a regression test.

Update docs/TEST_COVERAGE.md with all four frontend coverage metrics, tested behaviors, remaining gaps and reproduction commands. Preserve the backend section.

Keep the backend unchanged and avoid new dependencies or unrelated features. Record this prompt in docs/AI_PROMPTS.md.

First inspect the repository and propose an implementation plan. Wait for my approval before implementing anything. Don't commit or push.
````

## Phase 3 — Plan Approval and Revisions

````
The plan looks good. I have a few minor clarifications before we proceed.

Capture the actual baseline coverage first. Keep our targets of 90% statement, line and function coverage and 85% branch coverage, without adding artificial tests just to meet them.

Before changing the API client, reproduce the stopped-backend issue and inspect the actual HTTP response. The proposed gateway error handling makes sense, but preserve structured backend errors and don't classify every HTTP 500 as a connectivity failure.

Regarding expressionDuringLoad, if it's genuinely unused, remove it after confirming that it doesn't affect existing behavior. Don't remove legitimate defensive code just to improve coverage.

For asynchronous tests, make sure an old request settling while a newer one is pending cannot affect its result, error or loading state. This should also catch problems with outdated finally blocks.

Include negative formatting boundaries, extreme finite values, rounding boundaries and non-finite values. Avoid mocking built in functions just to reach defensive branches.

For keyboard tests, also cover Enter on focused buttons, native Space activation, Shift combinations, editable elements and listener cleanup.

Otherwise, proceed with the proposed plan. Avoid duplicate tests and unnecessary abstractions. Use deferred promises and fake timers to keep asynchronous tests deterministic.

Run lint, build, tests and coverage afterward. Reproduce the backend outage again and confirm that the improved error message appears and the calculator recovers without a page refresh.

Update docs/TEST_COVERAGE.md with the measured coverage, tested behaviors, reproduction commands and remaining gaps.

Report the before and after coverage, tests added, production changes, verification results and limitations.

Record both phase 3 prompts in docs/AI_PROMPTS.md.

Keep the backend unchanged, don't introduce new dependencies and don't commit or push anything yet.
````

## Phase 4 — Original prompt

````
# Phase 4 — Docker and Continuous Integration

The calculator implementation and testing are complete. We have 95.5% backend statement coverage and 91.69% frontend statement coverage, with all tests passing.

I'd now like to make the application easy to build, run and verify in a production-like environment.

**Production serving and Docker**

Currently, the frontend runs through Vite and communicates with the Go backend through the development proxy.

For production, I'd prefer a single Go server that serves both the built React static files and the existing REST API. This should avoid requiring Node.js, Vite or an additional reverse proxy at runtime.

Inspect the existing server and propose a minimal way to serve the frontend without breaking API routes, health checks, existing HTTP behavior or local development.

Use a multi-stage Dockerfile with a frontend build stage, a Go build stage and a minimal runtime image. Keep development dependencies and build tools out of the final image, and run as a non-root user where practical.

Add an appropriate .dockerignore and use reproducible dependency installation. Use versions compatible with the actual project configuration.

The entire application should be runnable with a simple docker build and docker run command, exposing a single port. Consider Docker Compose only if it provides meaningful convenience.

**Continuous integration**

Add a GitHub Actions workflow for pushes and pull requests.

The frontend job should install dependencies, run lint, build, tests and coverage.

The backend job should check formatting, run go vet, tests with race detection and coverage, and build the application.

I'd also like to verify that the Docker image builds and that the running container serves the frontend, health endpoint and calculation API.

Keep CI simple and avoid introducing deployment infrastructure or publishing images.

**Verification**

Make sure both existing local development and the Docker-based production setup work.

Verify:

- The frontend loads from the Go server.
- All static assets load correctly.
- API requests work without the Vite proxy.
- The health endpoint works.
- Mathematical errors still return the expected responses.
- Unknown routes and API requests are handled appropriately.
- Existing frontend and backend tests continue to pass.

Add focused regression tests for any new production-serving behavior.

Keep the calculator logic and API contract unchanged. Don't introduce unnecessary production dependencies.

Report the files changed, production architecture, Docker build and run commands, CI configuration, verification results and any remaining limitations.

Record this prompt verbatim in docs/AI_PROMPTS.md.

First inspect the repository and propose an implementation plan. Wait for my approval before implementing anything. Don't commit or push automatically.
````

## Phase 4 — Plan Approval and Revisions

````
I've reviewed the plan and agree with the single-container architecture, multi-stage Docker build, STATIC_DIR configuration and CI jobs. I'd like to simplify a few things before implementation.

**Production serving**

Our calculator has no client-side routing, so I don't think we need SPA fallback logic or file-extension detection. Serve the frontend at /, serve existing static assets and return 404 for unknown paths.

Preserve the existing API behavior, including status codes, response formats and method restrictions. Make sure unknown API paths return 404 regardless of HTTP method and never return frontend HTML. There's no need to introduce a new NOT_FOUND error code.

Keep API-only mode unchanged when STATIC_DIR is unset. When it is configured, validate the directory and index.html at startup so an invalid configuration fails clearly. Avoid exposing directory listings.

Add focused regression tests for static serving, missing files, unknown paths, HTTP methods, invalid configuration and existing API behavior.

**Docker**

The backend only uses the Go standard library, so the absence of go.sum is expected. Don't create an empty go.sum or make the Docker build depend on one.

Inspect the actual Node and Go version configuration and keep local development, Docker and CI consistent where practical. Verify that the selected Docker images and GitHub Actions versions are supported.

Keep the proposed multi-stage build, minimal runtime image, non-root user and .dockerignore. I agree that Compose is unnecessary.

**CI**

Proceed with the three frontend, backend and Docker jobs. Avoid running the same test suite twice unnecessarily if coverage already executes it.

Configure Go caching appropriately given that go.sum doesn't exist. Use read-only repository permissions and reasonable job timeouts.

Make sure Docker smoke tests assert HTTP statuses, static asset loading, health responses, calculation results, mathematical errors and unknown-route behavior. Use bounded startup retries and always clean up the container, including on failure. Print container logs if verification fails.

Consider uploading the generated coverage reports as CI artifacts.

**Verification and documentation**

Verify that the existing Vite development workflow still works and that the production application runs entirely through the Go server.

Run all frontend and backend checks, build and run the Docker image, and verify the production UI and API.

Recalculate backend coverage after introducing static serving and update docs/TEST_COVERAGE.md with the actual results. Keep meaningful backend coverage above 90% where practical.

Report the files changed, final production architecture, Docker commands, CI configuration, test results, coverage and remaining limitations. Distinguish locally verified checks from GitHub Actions checks that can only be confirmed after pushing.

Append both Phase 4 prompts verbatim to docs/AI_PROMPTS.md.

Keep calculator logic, frontend source code and the existing API contract unchanged. Don't introduce new production dependencies or unrelated infrastructure.

Proceed with implementation. Don't commit or push automatically.
````
