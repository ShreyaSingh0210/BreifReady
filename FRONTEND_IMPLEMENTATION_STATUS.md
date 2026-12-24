# BriefReady 2.0 frontend status

See [current implementation](README.md#freelancer-and-client-workflow) for the account, project and verified invitation flow. The demo-only findings below describe the earlier build.

## Milestone 1 · Design foundation

Branch `briefready/cloud-inference` at base `04ccd37`. The request analyzer now follows the opening and demo workspace flow described below.

| Feature | Frontend completed | Backend connected | Demo only | Tests completed | Remaining work |
|---|---|---|---|---|---|
| Brand, typography, colors and responsive layout | Yes | No service needed | No | Browser layouts | Review with users |
| Day and night modes | Yes | Browser preference | No | Keyboard toggle and reload | Follow system in M9 |
| Button, text area and privacy dialog | Yes | No service needed | No | Input, Escape and focus return | Reuse on later pages |
| Original request, evidence and review | Existing | Yes | Supports demo and live | Unit and demo browser suite | Full workspace redesign in M4 |
| Drafts, comparisons and client replies | Existing | Yes | Supports demo and live | Unit and demo browser suite | Extended editor and exports in M8 |
| Opening, login, sign-up and named workspace | Yes | No | Account and workspace only | Chrome desktop and mobile | Authentication, recovery and workspace persistence |
| Personal projects, client portal, designs, history and settings | Deferred | No | No | Outside M1 | M3–9 and supporting services |

## Run locally

From the repository root, install packages following README.md. On Windows, use a fresh PowerShell terminal in backend and run the following for a local sample with no model calls.

```powershell
$env:LLM_MODE = "demo"
.\.venv\Scripts\python.exe -m uvicorn app.main:app
```

In a second terminal in frontend run `npm.cmd ci` on a fresh checkout and `npm.cmd run dev`. Visit http://localhost:5173. Do not start another instance if a server is already listening. Check the header before submitting anything. Live mode may transmit input to external providers. The status reports server configuration only.

## Controls for this milestone

- **Sun or moon** changes the theme and remembers it in browser storage when available. Night is the default.
- **Data privacy** explains submission and retention. Close with the X or Escape. Focus returns to the opener.
- **Load sample** requests the server sample and asks before replacing different text.
- **Analyze request** submits once when input fits the server limit. Busy, connection, retry and length states remain intact.
- **Continue manually** keeps an eligible request in this tab for review without extracting requirements. Refresh clears project data.

## Audit and integration boundaries

The audit covered BriefReady.md, README.md, the master prompt and architecture in docs, both upgrade plans, the multi-model plan, cloud setup, React components, Zustand state, TypeScript and Pydantic contracts, API routes, inference and tests. Section 9 project fields, quote offsets, verification flags, proposal approval, revisions and change history remain unchanged.

| FastAPI endpoint | Existing interface |
|---|---|
| GET /api/health | Status, mode and request limit header |
| GET /api/sample | Sample client_request |
| POST /api/analyze | client_request → Analysis with project and warnings |
| POST /api/review | project and reviewActions → Project |
| POST /api/process-reply | project and replyText → ReplyResult |
| POST /api/apply-updates | project, proposals, approvedIds and baseRevision → UpdateResult |
| POST /api/generate-brief | project → brief, deliverables and questions |

The API client and runtime validators remain in src/services. Zustand keeps review data in memory. Model routing, retries, Claim Guard, reply matching and deterministic brief generation remain on the server. No live provider or failover test was run for this milestone.

Future services need account registration, sign-in, Google authorization, recovery and session revocation. Later screens also need authorized workspace, project and client storage, expiring invitations, verified questionnaire delivery, privacy and deletion controls, notifications, document processing and design recommendations. No new service is required to use the design foundation.

## Source files

- Added frontend/src/components/common/Controls.tsx, frontend/src/components/layout/Logo.tsx, frontend/src/components/layout/BriefIllustration.tsx, frontend/tests/foundation.spec.ts and this status report.
- Updated frontend/src/index.css, frontend/src/main.tsx, frontend/src/components/layout/Navbar.tsx, frontend/src/components/request/RequestInput.tsx, frontend/src/pages/HomePage.tsx frontend/src/tests/ui.test.tsx and frontend/tests/review.spec.ts. README.md documents isolated browser test ports.
- Updated frontend/package.json and package-lock.json for bundled fonts. The Vite and Playwright configurations isolate the demo tests on ports 5187 and 8017 from running development services.

## Verification

Commands from frontend are `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` and `npm run e2e -- --timeout=90000`. From backend use the virtual environment Python with `-m pytest -q` and `-m ruff check app tests`. The browser suite uses installed Chrome. Layout checks cover 360, 390, 768, 1024, 1280, 1440 and 1920 pixels. These checks do not establish WCAG certification or physical-device compatibility.

The pre-foundation application passed 151 backend tests, 24 frontend unit tests and 16 browser tests. The browser baseline used separate demo ports because a live server was already running. The backend emitted one Python deprecation warning in app/core/pages.py.
Final Milestone 1 checks

| Check | Passed | Failed |
|---|---:|---:|
| Backend pytest | 151 | 0 |
| Frontend Vitest | 24 | 0 |
| Chrome Playwright | 18 | 0 |

TypeScript, ESLint, production build and Ruff passed. The first updated browser run had two ambiguous text matches between a hidden dialog and the demo badge. The dialog wording was clarified. The complete rerun passed with `npm run e2e -- --timeout=90000 --workers=1`. The two added tests cover persisted theme switching, privacy dialog focus, browser storage, reduced motion and responsive layout.

## API integration follow-up

The browser uses the existing React components, Zustand store, validated API client and FastAPI routes. No visual components or backend settings changed in this pass.

| Interaction | Data flow |
|---|---|
| Open, reconnect, automatic startup retry | GET /api/health supplies mode and X-Max-Request-Length. Invalid limits cause a retryable configuration error. |
| Type a request, check length, replace with a sample | Input stays in the tab. Load sample uses GET /api/sample and prompts before replacing text. |
| Analyze request | POST /api/analyze returns the project, evidence and warnings. A failed submission keeps the input. |
| Continue manually | Creates a local source and empty project. Subsequent reviews and generation use FastAPI. |
| Filter, select, view source and pick options | Local UI uses the validated project and exact evidence offsets. Tentative choices do not confirm scope. |
| Accept, reject, undo, add or edit a requirement | POST /api/review sends the project and a review action. The validated successor replaces the active snapshot. Edit cancellation and note labels stay local. |
| Generate or regenerate | POST /api/generate-brief returns draft text, checklist and questions. Draft edits, checkmarks, comparison, keeping or replacing a draft and clipboard actions run locally. |
| Match reply | POST /api/process-reply sends the project with current question wording and reply text. Older drafts require explicit question IDs for numbered answers. |
| Inspect evidence, approve, reject or return to editing | Decisions remain staged until applied. Editing the reply discards the staged batch. |
| Apply decisions | POST /api/apply-updates sends the matched question wording, source, batch, approval IDs and base revision. Later draft edits remain available in the comparison. |
| Navigate, expand changes, reset, privacy and theme controls | Local actions. Reset requires confirmation. No project persistence endpoint exists. |

Verified that the running frontend proxy returns the same health and sample responses as the local API in live mode, including a 5,000-character limit. The end-to-end approval test checks all seven successful calls exactly once with the isolated demo server. Hosted inference and failover remain unverified.

Changed frontend/src/services/api.ts, frontend/src/store/projectStore.ts, frontend/src/tests/deployment.test.ts and frontend/tests/reply.spec.ts. The tests cover invalid server limits, a response body timeout, edited question approval and stale numbering.

Integration verification passed with 151 backend tests, 26 frontend unit tests and 19 Chrome tests, with zero failures. TypeScript, ESLint, Ruff and the production build passed. The existing Python deprecation warning remains.

## Opening and workspace entry

Open http://localhost:5173 in a fresh tab. Twelve cream documents spin around a galaxy before forming a stack and revealing BriefReady. Skip or reduced motion goes directly to the final layout. Sign up with a username or email and a password of at least 12 characters, or continue as a guest. Enter a workspace name and choose Create Workspace. Paste the client message into Client request, then use Analyze request. Existing API and approval behavior is unchanged.

The demo keeps the workspace name in session storage or, with Remember me, local storage. Returning to that workspace bypasses the introduction. Use Log out to clear the workspace name and replay the introduction. Refreshing discards the request and results. No actual accounts or access controls exist yet. Google, password recovery, and private project storage require backend services.
