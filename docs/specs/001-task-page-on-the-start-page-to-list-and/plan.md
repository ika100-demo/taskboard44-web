---
spec_id: 001-task-page-on-the-start-page-to-list-and
shape: web-nextjs
spec_hash: 710106694a26
summary: Start page lists tasks from the Task API (server side) and creates tasks through a server action
tasks:
  - id: t1
    title: Task model, messages and title validation
    files: [lib/tasks/model.ts, tests/tasks-model.test.ts]
    covers: [AC-001.4]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: Server-side Task API client and createTaskAction
    files: [lib/tasks/api.ts, app/actions/tasks.ts, docs/env-vars.md, tests/tasks-api.test.ts]
    covers: [AC-001.3, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t3
    title: Task list component (tasks, empty text, load error)
    files: [app/_components/task-list.tsx, tests/task-list.test.tsx]
    covers: [AC-001.1, AC-001.2, AC-001.6]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t4
    title: Task form client component and contract adapter
    files: [app/_components/task-form.tsx, tests/contract/adapter.ts, tests/task-form.test.tsx]
    covers: [AC-001.3, AC-001.4, AC-001.5, AC-001.7]
    parallel_safe: true
    depends_on: [t1, t2]
    done: true
  - id: t5
    title: Start page with TaskBoard replaces the starter content
    files: [app/page.tsx, app/_components/task-board.tsx, app/globals.css, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.6]
    parallel_safe: true
    depends_on: [t2, t3, t4]
    done: true
---

# Plan — 001 Task page on the start page to list and create tasks

Contract, module interfaces and the page DOM are in [design.md](design.md). Levels: t1 → t2, t3 → t4 → t5.

## t1 — Task model, messages and title validation

**Files:** lib/tasks/model.ts, tests/tasks-model.test.ts
**Covers:** AC-001.4
**Goal:** the pure, shared module every other task imports: the `Task`/`NewTask` types, `isTask`, `TITLE_MAX`, the `MSG` constants with the exact texts of the spec, `validateTitle` and `validateTask` as in design.md.

**Implementation notes:**
- No imports from Node, Next or React: the client form imports it.
- `validateTitle`: non-string, or `trim()` empty -> `MSG.titleRequired`; `trim().length > 200` -> `MSG.titleTooLong`; else `undefined`.
- `validateTask(body)` -> `{ title: msg }` or `{}`; a missing `title` key is required-invalid.
- `isTask`: `id` non-empty string, `title` string, `due_date` `null` or a string matching `^\d{4}-\d{2}-\d{2}$`.
- Unit tests: empty, spaces only, 200 and 201 characters after trimming, padded 200-character title valid, `isTask` accepts/rejects.

**Done when:** `devbox run test-fast` passes the unit tests; `devbox run typecheck` is clean.

## t2 — Server-side Task API client and createTaskAction

**Files:** lib/tasks/api.ts, app/actions/tasks.ts, docs/env-vars.md, tests/tasks-api.test.ts
**Covers:** AC-001.3, AC-001.5, AC-001.6, AC-001.7
**Goal:** `listTasks`, `createTask` and the `"use server"` `createTaskAction` with exactly the answer-to-result mapping in design.md, so the UI tasks only branch on result unions.

**Implementation notes:**
- Base URL from `process.env.API_URL`, read per call (tests set it), trailing slashes stripped; unset or empty -> failure result, logged.
- `fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000), headers })`; no retry; any thrown error (refused, abort/timeout) -> failure.
- `listTasks`: only 200 + JSON array of `isTask` items is `ok`; parse JSON in a try.
- `createTask`: send `{ title: title.trim(), due_date }` with `due_date` `null` for `""`/`null`; 201 + `isTask` -> created; 422 -> find a `detail[]` entry whose `loc` ends in `title` (array: last element; string: last dotted part) -> invalid with the message by `type`; everything else -> failed.
- Every failure: one `logger.warn("task api call failed", { method, path: "/tasks", status?, body?, error? })`, body cut to 2000 characters.
- `createTaskAction(input)`: `validateTitle` first and return `invalid` without a call; else `createTask(input)`.
- `docs/env-vars.md`: add `API_URL` under a new "Upstream services" table: no default, Task API base URL, server side only, deployed value `http://taskboard44-api` from the gitops repo; never `NEXT_PUBLIC_`.
- Unit tests with a stubbed `fetch`: 200 list, `[]`, 503, non-array, thrown error, timeout (fake `AbortSignal.timeout` or a rejecting fetch), 201, 422 title with `["body","title"]` and with `"title"`, 422 `due_date`, 500, unset `API_URL`; request body and URL asserted.

**Done when:** the acceptance tests for AC-001.6 and AC-001.7 that exercise the API client pass, plus the unit tests; `devbox run typecheck` is clean.

## t3 — Task list component (tasks, empty text, load error)

**Files:** app/_components/task-list.tsx, tests/task-list.test.tsx
**Covers:** AC-001.1, AC-001.2, AC-001.6
**Goal:** a presentational component `TaskList({ tasks, loadFailed }: { tasks: Task[]; loadFailed: boolean })` that renders the list section content as in design.md "Page DOM".

**Implementation notes:**
- No `"use client"` of its own (it renders inside `TaskBoard`), no state, no effects.
- `loadFailed` -> `<p className="task-load-error">` with `MSG.loadFailed`, then the `ol` only when `tasks` is non-empty.
- Not failed and empty -> `<p className="task-empty">` with `MSG.noTasks`.
- `ol.task-list` > `li.task-item` > `span.task-title` + `<time className="task-due" dateTime={d}>{d}</time>` or `span.task-due.task-due-none` with `MSG.noDueDate`; key `task.id`; order as given.
- Unit tests for the three states and the order.

**Done when:** `devbox run test-fast` passes the unit tests; typecheck clean.

## t4 — Task form client component and contract adapter

**Files:** app/_components/task-form.tsx, tests/contract/adapter.ts, tests/task-form.test.tsx
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.7
**Goal:** `"use client"` `TaskForm({ onCreated }: { onCreated: (task: Task) => void })` with the DOM, messages, busy state and focus rules of design.md and ux.md, and the contract check wired to it.

**Implementation notes:**
- Controlled `title` and `dueDate` state; `<form noValidate onSubmit>`; `preventDefault`; clear title error, save error and status text first.
- `validateTitle(title)` fails -> set the title error, focus the title input (in an effect or after state commit, via ref), no action call.
- Else `startTransition(async () => { const r = await createTaskAction({ title, due_date: dueDate || null }); ... })`; while pending: button "Adding…", `disabled`, form `aria-busy`.
- `created` -> `onCreated(r.task)`, clear both fields, status "Task added.", focus title. `invalid` -> title error = `r.message`, focus title. `failed` -> save error = `r.message`, focus stays on the button.
- Title input: `aria-invalid` and `aria-describedby="task-title-error"` only while a title error shows; ids via `useId` except the fixed error id from design.md.
- Classes: `task-form`, `field`, `field-label`, `field-input`, `field-error`, `form-error`, `visually-hidden` (styles land in t5).
- `tests/contract/adapter.ts` exactly as design.md "Contract adapter"; restore `fetch` and `API_URL` and call `cleanup()` after each `showResponse`.
- Unit tests (findBy/waitFor for effect state): pre-send messages, values kept, busy label, 201 clears and announces, 422 title, 503 keeps values.

**Done when:** the acceptance tests for AC-001.3, AC-001.4, AC-001.5 and AC-001.7 that render the form pass, and `tests/contract.test.ts` passes all its cases.

## t5 — Start page with TaskBoard replaces the starter content

**Files:** app/page.tsx, app/_components/task-board.tsx, app/globals.css, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.6
**Goal:** `/` renders the "Tasks" page: an async Server Component that loads the tasks on the server and hands them to the client `TaskBoard`, with the starter content gone and the existing tests updated to the new page.

**Implementation notes:**
- `app/page.tsx`: `export const dynamic = "force-dynamic"`; `export default async function HomePage()`; `const result = await listTasks()`; `<main id="main-content">` + `h1` "Tasks" + `<TaskBoard initialTasks={result.ok ? result.tasks : []} loadFailed={!result.ok} />`; never throws for an API failure.
- `task-board.tsx` (`"use client"`): `tasks` state seeded from props; list section (`h2` "Your tasks", `TaskList`) then form section (`h2` "New task", `TaskForm onCreated={(t) => setTasks((ts) => [...ts, t])}`), each `section.section` with `aria-labelledby`.
- Delete `app/_components/feature-card.tsx` and `app/_components/icons.tsx`.
- `globals.css`: remove `.hero`, `.eyebrow`, `.dot`, `.hero-title`, `.actions`, `.grid`, `.card*`, `.steps*` and the hero animation (keep `.lead`, `.state*`, used by error/not-found); add the task list, form, field, error and `.visually-hidden` classes on existing tokens; errors carry an `aria-hidden` icon or border cue only as extra.
- `tests/page.test.tsx`: replace the starter assertions with the page's landmark, single `h1` "Tasks", and section order (stub `fetch`, `render(await HomePage())`).
- `e2e/home.spec.ts`: h1 "Tasks" instead of "taskboard44-web"; drop the "Check health" link test (keep the `/api/health` request check against the header's Health link); keep 404 and phone-width tests.
- `e2e/smoke.spec.ts`: keep the read-only root check, add a read-only `@smoke` check that the "Your tasks" region does not show the load error, and a `@smoke @writes` test that adds `smoke-<uuid>` via the form (after `gotoHydrated`) and sees it in the list.

**Done when:** the acceptance tests for AC-001.1, AC-001.2, AC-001.3 and AC-001.6 at page level pass; `devbox run ci` is green (coverage thresholds included); `devbox run build` succeeds without `API_URL`.
