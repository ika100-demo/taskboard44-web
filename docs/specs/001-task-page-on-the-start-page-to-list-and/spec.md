---
spec_id: 001-task-page-on-the-start-page-to-list-and
title: Task page on the start page to list and create tasks
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard44-gitops:001-persistent-tasks-in-postgres-with-web-ui
---

# 001 — Task page on the start page to list and create tasks

## Problem

The taskboard44 Task API keeps tasks in memory: every restart or redeploy of the API loses all tasks, and several running instances would each show a different list. Only clients that speak HTTP/JSON can use it, because the website shows nothing but the starter page. People who want to write down what they have to do cannot rely on the system yet. Durable storage and a page for seeing and creating tasks make taskboard44 usable as a task board.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-with-web-ui` in `ika100-demo/taskboard44-gitops` for `taskboard44-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.3** Given three tasks exist, one with due date "2027-01-31" and two without, when a person opens the website's start page, then it lists the three task titles in creation order, shows "2027-01-31" next to the first and "No due date" next to the others.
- **AC-001.4** Given no task exists, when a person opens the website's start page, then it shows the text "No tasks yet" and the form for creating a task.
- **AC-001.5** Given the start page is open, when a person enters the title "Call Bob", optionally picks a due date, and submits the form, then the new task appears in the list without a manual page reload, the form is cleared, and a following `GET /tasks` on the Task API contains a task with title "Call Bob" and the chosen due date (or `null`).
- **AC-001.6** Given the start page is open, when a person submits the form with an empty title, a title of only spaces, or a title longer than 200 characters, then the page shows an error message at the title field, keeps the entered values, and no task is created.
- **AC-001.7** Given the Task API is not reachable from the website, when a person opens the start page, then the page loads and shows "Tasks could not be loaded. Please try again later." instead of the list; and when a person submits the form in that state, then it shows "The task could not be saved. Please try again." and keeps the entered values.

### Contract

Provider: `taskboard44-api`, in-cluster at `http://taskboard44-api` (the website's `API_URL`). Consumer: `taskboard44-web`, server side only. All bodies are `application/json`; no authentication (A10).

Task object: `{"id": string, "title": string, "due_date": "YYYY-MM-DD" | null}`. `id` is a non-empty opaque string chosen by the server, `title` is the trimmed title (1 to 200 characters), `due_date` is the calendar date as sent or `null`.

`GET /tasks`

- `200` → JSON array of every task in creation order, oldest first, no paging; `[]` when there is none.
- `503` → `{"detail": "The task store is unavailable."}` when the database is not reachable.

`POST /tasks`

- Request: `{"title": string, "due_date": "YYYY-MM-DD" | null}`; `due_date` optional, default `null`; other fields are ignored.
- `201` → the created task object.
- `422` → FastAPI's native validation body, no task created: `{"detail": [{"loc": ["body", "<field>"], "msg": string, "type": string, ...}]}`. The field is `loc[-1]`.
- `503` → `{"detail": "The task store is unavailable."}` when the database is not reachable; no task created.

`GET /ready` answers 503 while the database is unreachable (A8) and 200 once it is back; `GET /health` stays 200. While every API pod is unready the Service has no endpoints, so the website sees a refused or timed-out connection; it treats that like a 503.

### Rules

```yaml
rules:
  - id: title-required
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    code: missing
    provider: taskboard44-api
    consumers: [taskboard44-web]
  - id: title-min
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    code: string_too_short
    provider: taskboard44-api
    consumers: [taskboard44-web]
  - id: title-max
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    code: string_too_long
    provider: taskboard44-api
    consumers: [taskboard44-web]
```

Prose rules no tool checks:

- Title lengths count after trimming leading and trailing whitespace; a title of only spaces breaks `title-min`. The API stores the title trimmed.
- `due_date` is a calendar date `YYYY-MM-DD` or `null`; anything else is 422 with `loc[-1]` `due_date` (`type` `value_error` or `string_type`). The website's date picker only produces valid dates, so it never sends an invalid one.
- Duplicate titles are allowed (A9).

### Errors

`service-python` provider:

```yaml
errors:
  status: 422
  body: {list: detail, field: loc, rule: type, message: msg}
  unlisted: {message: "The task could not be saved. Please try again."}
  shown: {taskboard44-web: fixed}
```

The website shows fixed messages at the title field for a 422 naming `title`, the same as its check before sending (A5): "The title can have at most 200 characters." for `type` `string_too_long`, else "Please enter a title.". Any other answer to `POST /tasks` (503, another 5xx, a 422 for another field, any status the contract does not list, a refused connection or a timeout) shows "The task could not be saved. Please try again." and keeps the entered values. Any answer to `GET /tasks` other than 200 with a JSON array, a refused connection or a timeout shows "Tasks could not be loaded. Please try again later." instead of the list; the page itself still answers 200. The website logs the status and the API's body, never shows it.

### Timeouts

- Website → Task API, `GET /tasks` and `POST /tasks`: 5 seconds per call, no retry (a retried `POST` could create the task twice). On timeout or a refused connection the website behaves as for a 503 (texts above).
- Task API → Postgres: connect timeout 3 seconds, statement timeout 5 seconds; on either, or a lost connection, the request answers 503 within 5 seconds and creates no task. The API reconnects on the next request (a pool that checks connections before use), so it serves again without a restart once the database is back.
- `GET /ready` checks the database with the same 3-second connect timeout, below the probe's timeout.

### Contract rules

Copy: `contract/001-persistent-tasks-in-postgres-with-web-ui.json`, from plan `001-persistent-tasks-in-postgres-with-web-ui` at `ika100-demo/taskboard44-gitops@28756be`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Code | Role |
|---|---|---|---|---|---|---|---|
| title-max | POST /tasks | title | max_length | 200 | 422 | string_too_long | consumer |
| title-min | POST /tasks | title | min_length | 1 | 422 | string_too_short | consumer |
| title-required | POST /tasks | title | required | True | 422 | missing | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `type`, `msg`; the message shown: the repo's own message at the field; responses the contract does not list: show "The task could not be saved. Please try again.".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `API_URL=http://taskboard44-api`

### Notes for this repo

Reads the Task API base URL from API_URL (server-side only, never NEXT_PUBLIC_*): the browser cannot reach http://taskboard44-api, so
the page loads the list on the server and the form submits through a server action or route handler that calls the API.
Replaces the starter content of `/`; document API_URL in docs/env-vars.md.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given the Task API answers `GET /tasks` with three tasks, the first with `due_date` "2027-01-31" and two with `null`, when a person opens the start page `/`, then it lists the three titles in the order the API returned them, shows "2027-01-31" next to the first and "No due date" next to the others, with the create form below the list (system AC-001.3)
- **AC-001.2** Given the Task API answers `GET /tasks` with `[]`, when a person opens the start page, then it shows the text "No tasks yet" and the create form with a title field and a date picker (system AC-001.4)
- **AC-001.3** Given the start page is open, when a person enters the title "Call Bob", optionally picks a due date and submits the form, then the website sends `POST /tasks` with `{"title": "Call Bob", "due_date": "<YYYY-MM-DD>"}` or `"due_date": null`, and on 201 the returned task appears at the end of the list without a page reload and the form is cleared (system AC-001.5)
- **AC-001.4** Given the start page is open, when a person submits the form with an empty title, a title of only spaces, or a title longer than 200 characters after trimming, then the page shows "Please enter a title." or "The title can have at most 200 characters." at the title field, keeps the entered values and sends no `POST /tasks` (system AC-001.6)
- **AC-001.5** Given the Task API answers `POST /tasks` with 422 and a `detail` entry whose `loc` ends in `title`, when a person submits the form, then the page shows at the title field the same message as the check before sending ("The title can have at most 200 characters." for `type` `string_too_long`, else "Please enter a title.") and keeps the entered values (system AC-001.6)
- **AC-001.6** Given the Task API is unreachable, answers `GET /tasks` with a 5xx (including 503) or any status other than 200, or does not answer within 5 seconds, when a person opens the start page, then the page loads with status 200 and shows "Tasks could not be loaded. Please try again later." instead of the list, with the create form (system AC-001.7)
- **AC-001.7** Given the Task API is unreachable, answers `POST /tasks` with a 5xx, a response the contract does not list, or does not answer within 5 seconds, when a person submits the form, then the page shows "The task could not be saved. Please try again." and keeps the entered values (system AC-001.7)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-13 created from the system plan, with its criteria (spec 147)
- 2026-12-13 approved
- 2026-12-13 building
- 2026-12-13 done
