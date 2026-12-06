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
