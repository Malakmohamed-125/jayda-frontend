# Jayda HIS Frontend (Phase 1)

Frontend for the Jayda Hospital Information System, Phase 1. It covers:

- **Patient Access:** FAP Module 1.
- **Outpatient Clinics:** FAP Module 8.

> **Phase 1 is mock-ready only.** Every screen runs against a simulated REST API (MSW) built from a **provisional** OpenAPI contract. This build is not production security, is not connected to a real backend, and is **not clinically ready for production**. The simulated sign-in has no passwords and is not an authentication system. Use synthetic data only.

## Quick start

Requirements: Node.js 22 or newer, and npm.

```bash
npm ci
npm run dev:mock        # http://localhost:5173 with the mock REST API
```

Sign in with one of the synthetic demo users below. There is no password. To see every screen of Modules 1 and 2 with one account, use **`demo`** (or the "all-access demo account" button on the sign-in page). It exists only in the mock API; production keeps role-based accounts.

| Username     | Role           | Can do                                                                           |
| ------------ | -------------- | -------------------------------------------------------------------------------- |
| `demo`       | All access     | Every screen and action in Modules 1 and 2; acts as Dr. Osama El-Kady for My day |
| `reception1` | Reception      | Search, register and edit patients; book, reschedule and cancel; check-in; queue |
| `manager1`   | Clinic manager | Everything reception can do, plus **overbook**                                   |
| `doctor1`    | Doctor (doc-1) | Read patients; queue moves; **My day**                                           |
| `nurse1`     | Nurse          | Read patients and the queue only                                                 |
| `admin1`     | Admin          | All provisional permissions                                                      |

Roles and permission codes are provisional (assumption A-05). Hiding a button is never treated as security: the mock server returns 401 or 403 for every operation a user may not perform.

### Mock controls

In mock mode, a **MOCK API ⚙** button sits at the bottom-left of the screen. It can:

- reset the data;
- set the latency;
- inject a failure into the next request: server error, unavailable, timeout, network loss before or after the server commits, 403 or 401.

The same controls are available from the browser console as `window.__jaydaMock`, which the Playwright tests use:

```js
__jaydaMock.reset(); // deterministic seed: 60 synthetic patients, today's clinic schedule
__jaydaMock.setLatency(800);
__jaydaMock.failNext({ kind: 'network_after_commit', method: 'POST', path: '/v1/patients' });
```

In the browser, mock state is kept in `sessionStorage` (synthetic data only) so it survives a reload.

## Scripts

| Script                                                                        | What it does                                                                             |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `npm run dev:mock`                                                            | Dev server with mocks (`.env.mock`)                                                      |
| `npm run dev`                                                                 | Dev server without mocks (needs a real API at `VITE_API_BASE_URL`)                       |
| `npm run build`                                                               | Type-check and production build; the mock worker is removed from `dist/`                 |
| `npm run verify:prod-bundle`                                                  | Fails if any mock code or demo users are found in `dist/`                                |
| `npm run typecheck` / `lint` / `format:check`                                 | Strict TypeScript, ESLint (zero warnings), Prettier                                      |
| `npm run test`                                                                | All Vitest projects (unit, component, integration, contract)                             |
| `npm run test:unit` / `test:component` / `test:integration` / `test:contract` | One test category                                                                        |
| `npm run test:coverage`                                                       | All Vitest tests with coverage thresholds (80% lines/functions/statements, 75% branches) |
| `npm run test:e2e`                                                            | Playwright on desktop (1366×768) and tablet (1024×768, touch), Arabic, Africa/Cairo      |
| `npm run api:generate` / `api:check` / `api:lint`                             | Generate types from the OpenAPI file, check for drift, lint the contract                 |

Playwright uses its bundled Chromium. If that browser can't be downloaded, set `PW_CHROMIUM_PATH` to a local Chrome.

Documentation screenshots: `SCREENSHOTS=1 npx playwright test e2e/screenshots --project desktop`.

## Configuration

Every `VITE_` variable is **public** in the bundle, so never put secrets in them. See `.env.example`.

| Variable                    | Default | Notes                                                                 |
| --------------------------- | ------- | --------------------------------------------------------------------- |
| `VITE_API_BASE_URL`         | `/api`  | Same-origin API, proxied by NGINX in deployment                       |
| `VITE_ENABLE_MOCKS`         | `false` | Honoured **only** outside production builds (`!import.meta.env.PROD`) |
| `VITE_API_TIMEOUT_MS`       | `15000` | Request timeout                                                       |
| `VITE_IDLE_TIMEOUT_MINUTES` | `15`    | Idle sign-out on shared devices (A-09, provisional)                   |

**Moving to the real API later:**

1. Build without mock mode: `npm run build`. A production build can never start the mocks, and the mock worker file is deleted from `dist/`.
2. Point `VITE_API_BASE_URL`, or the NGINX `/api` proxy in `nginx.conf`, at the backend.
3. Replace the simulated `restSessionAdapter` in `src/lib/auth/auth-adapter.ts` with the approved identity flow.
4. Regenerate types from the backend's final OpenAPI (`npm run api:generate`) and fix any type errors.

## Project structure

```
src/
  app/            shell: providers, router, layouts, error boundaries
  features/
    authentication/   simulated sign-in page
    patient-access/   search, registration, profile, edit, related persons, quick registration
                      public.ts = the only entry point for other features
    outpatient/       booking, appointments, check-in, queue, walk-ins, doctor's day
  components/     shared UI (ui/, feedback/, forms/, layout/, patient/)
  lib/            api client and errors, auth, query policy, i18n, dates, validation, monitoring, storage
  contracts/      openapi.provisional.yaml (source of truth for types)
  generated/      generated API types (do not edit)
  mocks/          MSW handlers, fixtures, scenarios (development and tests only)
  test/           test setup, render helpers, contract validator
e2e/              Playwright specs
docs/             plan, traceability matrix, handover, Definition of Done, screenshots
```

ESLint enforces the boundaries:

- Shared layers may not import features or the app shell.
- Features talk to each other only through `features/<name>/public.ts`.
- Production code may not import mocks.

## Further reading

- `docs/phase1/01-requirements-traceability-matrix.md`: requirement → screen → test.
- `docs/phase1/02-implementation-plan.md`: decisions, assumptions (A-01 to A-16), endpoints.
- `docs/handover/backend-handover.md`: endpoint inventory and backend questions.
- `docs/handover/definition-of-done.md`: the DoD with evidence.
- `docs/handover/phase1-completion-report.md`: test results, known issues and the gap checklists.
