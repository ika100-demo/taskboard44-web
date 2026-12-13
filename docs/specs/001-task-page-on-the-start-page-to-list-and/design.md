# Design — 001 Task page on the start page to list and create tasks

## Decisions

- **The browser never talks to the Task API.** The start page is an async Server Component that loads `GET /tasks` on the server; the form creates a task through a **server action** (`createTaskAction`), not a route handler, because it needs no public HTTP surface of its own and the client calls it like a function (spec "Notes for this repo": server action or route handler; the server action is chosen).
- **One server-side client module** `lib/tasks/api.ts` owns every call to the Task API: base URL from `API_URL`, 5 s timeout per call (`AbortSignal.timeout(5000)`), no retry, `cache: "no-store"`, and the mapping of every answer to a small result union. The UI never sees an HTTP status or the API's body (spec Errors: logged, never shown).
- **Validation is one pure function** in `lib/tasks/model.ts`, used by the form before sending, by the server action before calling the API, and by the contract adapter. Lengths count after trimming; the trimmed title is what is sent (AC-001.3, AC-001.4).
- **`API_URL` has no default.** Unset or empty, every call is treated as an unreachable API (load error / save error) and logged once per call as `task api not configured`; a guessed default would hide a missing gitops wiring.
- **The page is dynamic** (`export const dynamic = "force-dynamic"`), so `next build` never prerenders `/` with the API unreachable at build time.
- **Readiness does not check the Task API.** `/api/ready` stays as it is: the page must keep answering 200 while the API is down (AC-001.6), so taking the website out of the Service would make things worse.
- **List state lives in the client `TaskBoard`**, seeded with the server-loaded result; a 201 appends the returned task (AC-001.3). After a failed load the load error stays and created tasks are listed below it (ux.md States).
- **Controlled inputs, `onSubmit` + `useTransition`**, not `<form action>`: React resets an uncontrolled form after a form action, and every error path must keep the entered values (AC-001.4, AC-001.5, AC-001.7). The form has `noValidate`, no `required`, no `maxLength`.
- **422 `loc` is read as string or array.** The field is the last element of an array `loc`, or the last dotted part of a string `loc`; the contract check feeds the plain field name (`"title"`), the real API sends `["body","title"]`.
- `FeatureCard`, `icons.tsx` and the starter CSS (hero, cards, steps) are deleted: nothing else uses them, and unused files under `app/` count against the coverage gate.
- No ADR: every choice here is local to this feature or already decided by the system plan.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/model.ts` | `Task`, `NewTask`, `isTask`, user-facing message constants, `validateTitle`, `validateTask` | new |
| `lib/tasks/api.ts` | server-only Task API client: `listTasks`, `createTask`, 422 parsing, timeout, logging | new |
| `app/actions/tasks.ts` | `"use server"` `createTaskAction`: re-validates, calls `createTask` | new |
| `app/_components/task-list.tsx` | presentational list section content: tasks / "No tasks yet" / load error | new |
| `app/_components/task-form.tsx` | `"use client"` form: validation, submit, messages, focus, status region | new |
| `app/_components/task-board.tsx` | `"use client"` holds the list state; renders both sections | new |
| `app/page.tsx` | async Server Component: `listTasks()` then `TaskBoard` | changed (starter content removed) |
| `app/globals.css` | task list / form / error / visually-hidden classes; starter hero, card, steps styles removed | changed |
| `tests/contract/adapter.ts` | contract check wiring to `validateTask` and `TaskForm` | changed |
| `docs/env-vars.md` | documents `API_URL` | changed |

## Contract

### Module interfaces (binding for testers and coders)

```ts
// lib/tasks/model.ts (pure; imported by client and server)
export interface Task { id: string; title: string; due_date: string | null }   // due_date "YYYY-MM-DD" | null
export interface NewTask { title: string; due_date: string | null }
export function isTask(value: unknown): value is Task;
export const TITLE_MAX = 200;
export const MSG = {
  titleRequired: "Please enter a title.",
  titleTooLong: "The title can have at most 200 characters.",
  saveFailed: "The task could not be saved. Please try again.",
  loadFailed: "Tasks could not be loaded. Please try again later.",
  noTasks: "No tasks yet",
  noDueDate: "No due date",
  taskAdded: "Task added.",
} as const;
/** undefined = valid. Non-string or trimmed-empty -> titleRequired; trimmed length > 200 -> titleTooLong. */
export function validateTitle(title: unknown): string | undefined;
/** {} when valid, else { title: <message> }. Used by the contract adapter. */
export function validateTask(body: Record<string, unknown>): Record<string, string>;

// lib/tasks/api.ts (server only; never import from a client component)
export type LoadResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateTaskResult =
  | { status: "created"; task: Task }
  | { status: "invalid"; field: "title"; message: string }   // message is MSG.titleRequired | MSG.titleTooLong
  | { status: "failed"; message: string };                   // message is MSG.saveFailed
export function listTasks(): Promise<LoadResult>;
export function createTask(input: NewTask): Promise<CreateTaskResult>;

// app/actions/tasks.ts
"use server";
export async function createTaskAction(input: NewTask): Promise<CreateTaskResult>;
```

### Calls to the Task API

Base URL: `process.env.API_URL` with trailing slashes removed; request URL `${base}/tasks`. Header `Accept: application/json`; `POST` also `Content-Type: application/json`.

`listTasks()`

| Answer | Result |
|---|---|
| 200 and body is a JSON array whose every item passes `isTask` | `{ ok: true, tasks }` in the order received (AC-001.1, AC-001.2) |
| any other status, a non-array or malformed body, a refused connection, a timeout (5 s), `API_URL` unset | `{ ok: false }`, logged (AC-001.6) |

`createTask({ title, due_date })` sends `{"title": <title trimmed>, "due_date": <"YYYY-MM-DD"> | null}` (AC-001.3). An empty date input is sent as `null`.

| Answer | Result |
|---|---|
| 201 and body passes `isTask` | `{ status: "created", task }` (AC-001.3) |
| 422 with a `detail` array containing an entry whose `loc` ends in `title` | `{ status: "invalid", field: "title", message }` with `MSG.titleTooLong` when that entry's `type` is `string_too_long`, else `MSG.titleRequired` (AC-001.5) |
| 201 with a malformed body, 422 for another field or without `detail`, 503, any other status, refused connection, timeout, `API_URL` unset | `{ status: "failed", message: MSG.saveFailed }`, logged (AC-001.7) |

`createTaskAction` first runs `validateTitle`; when it fails it returns `invalid` without calling the API (AC-001.4).

Logging (`@/lib/logger`): every non-success is one `logger.warn("task api call failed", { method, path: "/tasks", status?, body?, error? })`; `body` is the response text cut to 2000 characters; never shown in the UI.

### Page DOM (what the acceptance tests query)

Inside `<main id="main-content">`:

- `h1` "Tasks".
- `section` with `aria-labelledby` → `h2` "Your tasks" (role `region`, name "Your tasks"), containing exactly one of:
  - `ol` (role `list`) with one `li` per task: the title, then `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` or the text "No due date" (AC-001.1);
  - `<p>` "No tasks yet" (AC-001.2);
  - `<p>` "Tasks could not be loaded. Please try again later." (AC-001.6); after a later 201 the `ol` with the created tasks follows it.
- `section` with `aria-labelledby` → `h2` "New task" (role `region`, name "New task"), after the list section, containing `<form noValidate aria-labelledby=<h2 id>>` (role `form`, name "New task") with, in order:
  - `<label for>` "Title" + `<input type="text" name="title">` (role `textbox`, name "Title"); `aria-invalid="true"` and `aria-describedby` → the title error while a title message shows;
  - title error `<p id="task-title-error">`, empty unless a title message shows (AC-001.4, AC-001.5);
  - `<label for>` "Due date (optional)" + `<input type="date" name="due_date">` (AC-001.2, AC-001.3);
  - save error `<p role="alert">`, empty unless "The task could not be saved. Please try again." shows (AC-001.7);
  - `<button type="submit">` "Add task"; while submitting it reads "Adding…", is `disabled`, and the form has `aria-busy="true"`;
  - `<p role="status" class="visually-hidden">`, "Task added." after a 201, else empty.
- A submit first clears both messages and the status text. Focus: title input after a title message or a 201; stays on the button after a save error.

Driving it in Vitest: set `process.env.API_URL`, stub `fetch` (`vi.stubGlobal`), then `render(await HomePage())`; the form calls the real server action, which calls the stubbed `fetch`. The page answers 200 in every load state (it never throws for an API failure).

### Contract adapter (`tests/contract/adapter.ts`)

- `base("POST /tasks")` → `{ title: "Call Bob", due_date: null }`.
- `validate(_, body)` → `validateTask(body)`.
- `showResponse(_, { status, body })`: set `API_URL`, stub `fetch` to answer `new Response(JSON.stringify(body), { status })`, render `<TaskForm onCreated={() => {}} />`, type "Call Bob", submit, wait until the title error or the save error is non-empty, return `{ fields: titleError ? { title: titleError } : {}, form: saveError || undefined }`; unstub and clean up afterwards.

## Data

No persistence in this repo. New environment variable `API_URL` (documented in `docs/env-vars.md`, set by the system's gitops repo to `http://taskboard44-api`).
