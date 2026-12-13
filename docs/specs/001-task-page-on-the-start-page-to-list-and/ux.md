---
spec_id: 001-task-page-on-the-start-page-to-list-and
spec_hash: 710106694a26
---

# UX — 001 Task page on the start page to list and create tasks

## Flows

The spec has no stories, so the flows follow the two things a person does here: see the tasks, and add a task.

### Flow A: see my tasks

1. The person opens `/` (the brand link in the header also leads here). The server loads the tasks before it sends the page, so the page arrives with the list already in it. (AC-001.1, AC-001.2, AC-001.6)
2. If there are tasks, the person reads them in the order the API returned them, oldest first. Each row shows the title and then the due date, or "No due date". (AC-001.1)
3. If there are no tasks, the person reads "No tasks yet" where the list would be. (AC-001.2)
4. If the tasks could not be loaded (API unreachable, any status other than 200, or no answer within 5 seconds), the page still loads and shows "Tasks could not be loaded. Please try again later." where the list would be. (AC-001.6)
5. In every case the "New task" form is below the list area. (AC-001.1, AC-001.2, AC-001.6)

### Flow B: add a task

1. On `/` the person moves to the "Title" field in the "New task" form and types a title, for example "Call Bob". (AC-001.3)
2. If they want, the person picks a date in the "Due date (optional)" date picker. (AC-001.3)
3. The person presses "Add task" (or Enter in a field). (AC-001.3)
4. The page checks the title before sending, after trimming leading and trailing spaces:
   - Empty or only spaces: "Please enter a title." appears at the title field. Both fields keep what the person entered, nothing is sent, and focus goes to the title field. (AC-001.4)
   - More than 200 characters: "The title can have at most 200 characters." appears at the title field. The same happens as above. (AC-001.4)
5. If the check passes, the page sends the task through a server action, with `due_date` set to the picked date or `null`. The button shows "Adding…" and stays disabled until the answer comes back, so the person cannot submit twice. (AC-001.3)
6. The outcome:
   - 201: the returned task is added to the end of the list without a page reload. If the list was empty, it replaces "No tasks yet". Both fields are cleared, focus goes back to the title field so the person can add the next task, and a screen reader announces "Task added." (AC-001.3)
   - 422 with a `detail` entry whose `loc` ends in `title`: the message the pre-send check would have shown appears at the title field ("The title can have at most 200 characters." for `string_too_long`, else "Please enter a title."). The values are kept and focus goes to the title field. (AC-001.5)
   - Any other answer (5xx, a 422 for another field, any status the contract does not list, a refused connection, or no answer within 5 seconds): "The task could not be saved. Please try again." appears above the "Add task" button. The values are kept and focus stays on the button. (AC-001.7)
7. The person fixes the input or simply submits again. On the next submit the page clears the previous message before it shows a new outcome. (AC-001.4, AC-001.5, AC-001.7)

## Screens

### Start page: Tasks

- **Route:** `/`. This replaces the starter content: the hero, the "What's included" cards and "Get started" go away.
- **Purpose:** see every task and add a new one on the same page.
- **Criteria:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7

What a person sees, top to bottom, inside the existing layout (skip link, `SiteHeader`, `SiteFooter`):

1. `h1` "Tasks"
2. **List section** (`section` labelled by its heading `h2` "Your tasks"), with exactly one of these:
   - an ordered list (`ol`) with one item per task: the title, then the due date shown as a `<time dateTime="YYYY-MM-DD">` with the text exactly as the API sent it (for example "2027-01-31"), or the text "No due date" (AC-001.1)
   - the paragraph "No tasks yet" (AC-001.2)
   - the load error "Tasks could not be loaded. Please try again later." (AC-001.6)
3. **Form section** (`section` labelled by its heading `h2` "New task"), with the form below the list (AC-001.1, AC-001.2):
   - label "Title" with a text input. The input has no native `required` or `maxLength` (the form uses `noValidate`), so the page's own messages show and an over-long value is kept as entered. (AC-001.3, AC-001.4)
   - the title error area directly under the title input, empty unless there is an error (AC-001.4, AC-001.5)
   - label "Due date (optional)" with a date input (`type="date"`) (AC-001.2, AC-001.3)
   - the save error area, empty unless there is an error (AC-001.7)
   - the primary button "Add task" (AC-001.3)
   - a status region you cannot see, for the "Task added." announcement (AC-001.3)

```
+--------------------------------------------------+
| [T] taskboard44-web       Health  Ready  Metrics |  <- SiteHeader (unchanged)
+--------------------------------------------------+
| Tasks                                     (h1)   |
|                                                  |
| Your tasks                                (h2)   |
|  1. Call Bob                        2027-01-31   |
|  2. Buy milk                       No due date   |
|  3. Water plants                   No due date   |
|   -- or --  No tasks yet                         |
|   -- or --  Tasks could not be loaded. Please    |
|             try again later.                     |
|                                                  |
| New task                                  (h2)   |
|  Title                                           |
|  [______________________________________]        |
|  ! Please enter a title.         (title error)   |
|  Due date (optional)                             |
|  [ yyyy-mm-dd  v ]                               |
|  ! The task could not be saved. Please try       |
|    again.                         (save error)   |
|  [ Add task ]                                    |
+--------------------------------------------------+
| SiteFooter (unchanged)                           |
+--------------------------------------------------+
```

**Reuses:** `RootLayout`, `SiteHeader`, `SiteFooter`, `HydrationMarker` (the e2e tests wait for it before any input), and the `globals.css` tokens and classes `.section`, `.section-head`, `.section-title`, `.btn`, `.btn-primary`. The architect may add a few form and list classes in `globals.css` that use the existing tokens.

**New:** a task list (server-rendered) and a task form (client component, `"use client"`). The form keeps the list it shows in its own state, starting from the tasks loaded on the server, so it can add the created task without a reload. `FeatureCard` and the icons are no longer used on this page; the architect decides whether to keep them.

## States

### Start page: list section

| State | When | What a person reads |
|---|---|---|
| Loading | The list is loaded on the server before the page is sent, so the person sees no separate loading state. The browser's own page load covers the wait (at most about 5 seconds, the API timeout). | (nothing extra) |
| Empty | `GET /tasks` answers 200 with `[]` | "No tasks yet" (AC-001.2) |
| Error | API unreachable, any status other than 200, a body that is not a JSON array, or no answer within 5 s. The page still answers 200. | "Tasks could not be loaded. Please try again later." (AC-001.6) |
| Success | 200 with tasks | Each task as "<title>" and then "<YYYY-MM-DD>" or "No due date", in API order (AC-001.1) |
| After a task is added | 201 on submit | The new task is the last item. If the list was empty, "No tasks yet" is replaced by the list. If the list had failed to load, the load error stays, because the page does not know the other tasks, and the new task is listed below it. (AC-001.3) |

### Start page: form

| State | When | What a person reads |
|---|---|---|
| Empty (initial) | The page loads, in all list states | Empty "Title" field, empty "Due date (optional)" field, "Add task" button. No message. (AC-001.2, AC-001.6) |
| Loading (submitting) | After a valid submit, until the server action answers (at most about 5 s) | The button reads "Adding…" and is disabled. Both fields keep their values. (AC-001.3) |
| Validation error, empty | The trimmed title is empty, before sending, or a 422 for `title` with any type other than `string_too_long` | "Please enter a title." under the title field. The values are kept. (AC-001.4, AC-001.5) |
| Validation error, too long | The trimmed title is longer than 200 characters, before sending, or a 422 for `title` with `string_too_long` | "The title can have at most 200 characters." under the title field. The values are kept. (AC-001.4, AC-001.5) |
| Save error | Any other answer to `POST /tasks`, a refused connection, or a timeout | "The task could not be saved. Please try again." above the button. The values are kept. The API's status and body are logged on the server and never shown. (AC-001.7) |
| Success | 201 | Both fields are cleared, no message shows, the task appears in the list, and "Task added." is announced through the status region you cannot see. (AC-001.3) |

Only one message shows at a time: a new submit clears the title error and the save error first.

## Accessibility

- **Headings:** one `h1` "Tasks", then `h2` "Your tasks" and `h2` "New task". Each section is labelled by its heading (`aria-labelledby`). The page renders `<main id="main-content">`, so the existing skip link lands on it.
- **Keyboard order:** skip link, the header links (brand, Health, Ready, Metrics), then the task list (not focusable, it has no actions), the "Title" input, the "Due date (optional)" input, the "Add task" button, then the footer. Enter in either field submits the form. The date input is the native control, so the keyboard works with it as the browser provides.
- **Labels:** every input has a visible `<label for>`: "Title" and "Due date (optional)". The button's visible text is its name: "Add task", and "Adding…" while busy, with `aria-busy` on the form. The task list is an `ol` labelled by "Your tasks". Each due date is a `<time>` element. The text "No due date" is shown literally, not as an icon.
- **Title error:** the error element has an id and is referenced by the title input's `aria-describedby`. While a message shows, the input has `aria-invalid="true"`. Focus moves to the title input, so a screen reader reads the message with the field.
- **Save error:** the save error area is `role="alert"`, so the message is announced when it appears. Focus stays on the "Add task" button so the person can retry with Enter or Space.
- **Load error and empty text:** these are plain text where the list would be, read in normal order. The load error is not `role="alert"`, because it is there when the page loads.
- **Success:** a status region with `role="status"` (polite) that you cannot see announces "Task added.". Focus goes back to the empty title input.
- **Focus after each action:** a submit with a validation error or a 422 for `title` puts focus on the title input. A submit with a save error leaves focus on the button. A 201 puts focus on the title input. While submitting, focus stays on the button, which is disabled but not removed.
- **Colour independence:** every error is its full text (the exact message from the spec). An icon (`aria-hidden`) and the invalid border on the input are only extra cues, never the only signal. Text and borders use the existing tokens, which have enough contrast in light and dark themes, and focus keeps the existing visible focus style.
