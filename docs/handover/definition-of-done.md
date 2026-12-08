# Definition of Done: Phase 1 (CHK H) with evidence

Evidence was collected on 2026-12-08 on branch `feat/outpatient` / `docs/handover`. It comes from commands run locally and from GitHub Actions on PRs 2 to 4.

**Phase 1 done means frontend mock-ready only.** Real API integration, backend security, clinical safety verification, production deployment and human approval are **not** claimed. They are listed as open at the end.

Legend: ✅ met · ⚠️ met with a documented limitation · ❌ not met / not done · ⏳ needs a human.

## Functional completion

| Item                                                      | Status | Evidence                                                                                                                                       |
| --------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Approved requirements implemented                         | ⚠️     | Every IN and IN-P row in the RTM is built, except OP-16 "request follow-up" (workflow undocumented). CONF and DEF rows are not built by design |
| Acceptance criteria satisfied                             | ⚠️     | No formal acceptance criteria were supplied. RTM rows are verified by the tests listed in each row                                             |
| All approved workflows verified against the mock REST API | ✅     | 59 integration tests, plus 36 Playwright runs (18 specs × desktop and tablet)                                                                  |
| Provisional contract and endpoint inventory documented    | ✅     | `src/contracts/openapi.provisional.yaml`, `docs/handover/backend-handover.md`                                                                  |
| No dependency on a live backend                           | ✅     | Tests fail on any unhandled request (`onUnhandledFrame: 'error'`). The Playwright `blockLiveApi` fixture fails if a call escapes MSW           |
| Loading, empty, error and success states                  | ✅     | Skeletons, `EmptyState`, `ErrorState` (retry only for transient errors), success toasts and confirmations on every page                        |
| No unfinished placeholders                                | ✅     | No TODO/FIXME in `src`. Deferred items are explained in the UI, for example "consultation record is not part of Phase 1"                       |

## Architecture

| Item                                    | Status | Evidence                                                                                                                                |
| --------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Approved stack                          | ✅     | `package.json`. Additions that need approval are listed in plan D-xx (radix-ui umbrella, sonner, lucide, fontsource, axe-core, redocly) |
| Approved structure                      | ✅     | Feature folders. Boundaries are enforced by ESLint `no-restricted-imports`                                                              |
| UI, API, hooks and validation separated | ✅     | `api/`, `hooks/`, `schemas/`, `components/`, `pages/` per feature                                                                       |
| No unauthorized dependencies            | ✅     | No GraphQL, Apollo, Next.js or Redux. Dexie and vite-plugin-pwa are not installed (F-10 deferred)                                       |
| No duplicate server state               | ✅     | Server data only in TanStack Query. Zustand holds only the auth session in memory                                                       |

## Code quality

| Item                      | Status | Evidence                                                                              |
| ------------------------- | ------ | ------------------------------------------------------------------------------------- |
| Typecheck passes          | ✅     | `npm run typecheck` (strict, `noUncheckedIndexedAccess`)                              |
| Lint passes               | ✅     | `npm run lint` with `--max-warnings=0`, typescript-eslint `strictTypeChecked`         |
| Formatting passes         | ✅     | `npm run format:check`                                                                |
| No unexplained `any`      | ✅     | `no-explicit-any` is an error. No `as any`, `@ts-ignore` or `eslint-disable` in `src` |
| No critical TODOs         | ✅     | None                                                                                  |
| No unnecessary debug logs | ✅     | `no-console` allows only warn and error                                               |

## Testing

| Item                               | Status | Evidence                                                                                                                                       |
| ---------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests pass                    | ✅     | 63 / 63                                                                                                                                        |
| Component tests pass               | ✅     | 11 / 11                                                                                                                                        |
| Integration tests pass             | ✅     | 59 / 59                                                                                                                                        |
| Contract and mock conformance pass | ✅     | 3 / 3; all 31 operations validated against the OpenAPI file with Ajv                                                                           |
| Critical mock-backed E2E passes    | ✅     | Playwright 36 passed, 0 failed (3 screenshot specs skipped unless `SCREENSHOTS=1`)                                                             |
| Negative and edge cases covered    | ✅     | 401, 403, 404, 409 (duplicate, version, slot), 422, 500, 503, timeout, network loss before and after commit, double submit, concurrent booking |
| Regression passes                  | ✅     | Full suites re-run after the last code change                                                                                                  |
| Coverage                           | ✅     | 86.5% statements, 81.8% branches, 81.9% functions, 88.7% lines (thresholds 80/75/80/80)                                                        |

## Security and safety

| Item                                                                                       | Status | Evidence                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Simulated authorization UI and API error handling verified; backend security not certified | ✅     | Permission-gated routes and actions; mock returns 401 and 403; tests in `app-shell`, `shared-ui`, registration and outpatient suites                                                                  |
| No sensitive exposure                                                                      | ✅     | No secrets in the repo; national IDs masked in lists; no patient data in localStorage (lint rule); monitoring records templated routes only; production bundle check finds no mock code or demo users |
| Patient identity verified                                                                  | ⚠️     | Identity banner; identity-verified flag; mandatory confirmation at check-in and walk-in; unverified patients cannot be checked in. The procedure itself is provisional (A-04)                         |
| Duplicate handling verified                                                                | ✅     | Live and server checks; block on the same national ID; audited override for warnings; tested in unit, integration and E2E                                                                             |
| Uncertain-outcome recovery verified                                                        | ✅     | `useCriticalMutation` tests; registration E2E with `network_after_commit`                                                                                                                             |
| No unapproved clinical or financial rules                                                  | ⚠️     | No clinical content or fees. Business rules that affect safety are provisional and listed as A-01 to A-16 for approval                                                                                |

## User experience

| Item                            | Status | Evidence                                                                                                                                                                            |
| ------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Design compliance               | ⚠️     | Follows the AI Studio prototype (the only design reference). Needs UI/UX review (A-16)                                                                                              |
| Arabic RTL                      | ✅     | Default language. Identifiers isolated LTR. Screenshots in `docs/screenshots/`                                                                                                      |
| English LTR                     | ✅     | Every string is typed against the Arabic source (`LocaleShape`); E2E switches language and checks `dir`                                                                             |
| Responsive (desktop and tablet) | ✅     | Playwright desktop 1366×768 and tablet 1024×768 with touch. Phones were not targeted                                                                                                |
| Accessibility                   | ✅     | axe (WCAG 2.2 AA tags) on registration, search, profile, appointments, booking, queue and home: no violations. Labelled fields and errors, keyboard combobox, focus-managed dialogs |

## Not done in Phase 1 (by design, not passed)

- Real backend integration and real authentication.
- Backend security assurance and penetration testing.
- Clinical safety verification of the provisional rules.
- Production deployment (NGINX and Docker configuration exists but nothing is deployed).
- ⏳ Developer, technical, UI/UX and clinical/operational reviewer approval.
