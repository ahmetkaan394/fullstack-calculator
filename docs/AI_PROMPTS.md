# AI Prompts

This document records prompts used while building the fullstack calculator take-home assignment.

## Phase 0 — Original prompt

```
We're building a fullstack calculator as a take home assignment. We have around 2–4 hours to complete it, so I want to keep things simple and focus on code quality and testing.

For the frontend, we'll use react with typeScript and vite. For the backend, we'll use go with its standard HTTP library. All calculations should eventually be performed by the backend.

Let's start by setting up the project before implementing any calculator functionality.

Remove the default Vite demo code and assets, and create a minimal App component. Make sure strict typeScript checking is enabled.

I'd like to use vitest and react testing library for frontend tests. Set up jsdom and V8 coverage reporting and add npm scripts for running tests and generating coverage reports. Write a simple smoke test to make sure everything is configured correctly.

Configure the vite development proxy so that requests starting with /api are forwarded to the go backend on port 8080.

Also, create a root .gitignore that covers frontend and backend build artifacts, dependencies, coverage reports, environment files and IDE specific files.

I'd like to keep track of the prompts used throughout this project since that's part of the assignment. Create a docs/AI_PROMPTS.md file and include this prompt.

Before making any changes, inspect the existing project structure and tell me what files you would modify, what dependencies we need and how we can verify that the setup works.

For now, don't implement the calculator UI or backend functionality.

Don't commit or push anything yet.
```

## Phase 0 — Revision prompt

```
The plan looks good, but I'd like to make a few adjustments before proceeding.

Let's keep vitest, react testing library, jsdom, jest-dom, user-event and the V8 coverage provider as development dependencies. Check that their versions are compatible with our current node.js and vite versions.

I noticed that the project already has some vite devtools dependencies. Check whether we actually need them, and remove them if we don't. Keep Oxlint since it's already configured.

Also, remove any remaining react or vite branding, including the default favicon if necessary.

For coverage reporting, make sure source files that aren't imported by any tests are still included in the report. We can exclude test files, test setup files, typeScript declaration files and main.tsx. I'd like to have text, HTML and JSON summary reports.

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
