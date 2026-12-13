import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions/tasks";
import HomePage from "@/app/page";

type Answer = Response | Error | "hang";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;

/** Stubs fetch: GET /tasks and POST /tasks answer as given; "hang" only ends when the caller's abort signal fires. */
function stubApi(get: Answer, post?: Answer) {
  fetchMock = vi.fn((_url: string, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const answer = method === "POST" ? post : get;
    if (answer === undefined) return Promise.reject(new Error("unexpected call"));
    if (answer instanceof Error) return Promise.reject(answer);
    if (answer === "hang") {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason ?? new Error("aborted")));
      });
    }
    return Promise.resolve(answer.clone());
  });
  vi.stubGlobal("fetch", fetchMock);
}

const posts = () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method?.toUpperCase() === "POST");

async function openPage() {
  render(await HomePage());
}

const titleInput = () => screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement;
const dateInput = () => screen.getByLabelText("Due date (optional)") as HTMLInputElement;
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Add task" }));

function fill(title: string, date?: string) {
  fireEvent.change(titleInput(), { target: { value: title } });
  if (date) fireEvent.change(dateInput(), { target: { value: date } });
}

const THREE = [
  { id: "1", title: "Call Bob", due_date: "2027-01-31" },
  { id: "2", title: "Buy milk", due_date: null },
  { id: "3", title: "Water plants", due_date: null },
];

beforeEach(() => {
  process.env.API_URL = "http://tasks.test/";
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.API_URL;
});

describe("start page task list", () => {
  it("AC-001.1 lists the tasks in API order with due dates and the form below", async () => {
    stubApi(json(200, THREE));
    await openPage();

    const list = within(screen.getByRole("region", { name: "Your tasks" })).getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Call Bob");
    expect(items[1]).toHaveTextContent("Buy milk");
    expect(items[2]).toHaveTextContent("Water plants");
    expect(items[0]).toHaveTextContent("2027-01-31");
    const time = items[0].querySelector("time");
    expect(time).not.toBeNull();
    expect(time).toHaveAttribute("datetime", "2027-01-31");
    expect(time).toHaveTextContent("2027-01-31");
    expect(items[0]).not.toHaveTextContent("No due date");
    expect(items[1]).toHaveTextContent("No due date");
    expect(items[2]).toHaveTextContent("No due date");

    const listSection = screen.getByRole("region", { name: "Your tasks" });
    const formSection = screen.getByRole("region", { name: "New task" });
    expect(listSection.compareDocumentPosition(formSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(formSection).getByRole("form", { name: "New task" })).toBeInTheDocument();
  });

  it("AC-001.2 shows 'No tasks yet' and the form with title field and date picker for an empty list", async () => {
    stubApi(json(200, []));
    await openPage();

    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(titleInput()).toBeInTheDocument();
    expect(dateInput()).toHaveAttribute("type", "date");
  });
});

describe("start page creating a task", () => {
  it("AC-001.3 posts the trimmed title and date, appends the returned task and clears the form", async () => {
    stubApi(json(200, THREE.slice(0, 1)), json(201, { id: "9", title: "Call Bob", due_date: "2027-02-01" }));
    await openPage();

    fill("  Call Bob ", "2027-02-01");
    submit();

    expect(await screen.findByText("Task added.")).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    const [url, init] = posts()[0] as [string, RequestInit];
    expect(String(url)).toBe("http://tasks.test/tasks");
    expect(JSON.parse(String(init.body))).toEqual({ title: "Call Bob", due_date: "2027-02-01" });

    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent("Call Bob");
    expect(items[1]).toHaveTextContent("2027-02-01");
    await waitFor(() => expect(titleInput()).toHaveValue(""));
    expect(dateInput()).toHaveValue("");
    await waitFor(() => expect(titleInput()).toHaveFocus());
  });

  it("AC-001.3 sends due_date null without a date and replaces 'No tasks yet'", async () => {
    stubApi(json(200, []), json(201, { id: "9", title: "Call Bob", due_date: null }));
    await openPage();

    fill("Call Bob");
    submit();

    await waitFor(() => expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument());
    expect(JSON.parse(String((posts()[0] as [string, RequestInit])[1].body))).toEqual({ title: "Call Bob", due_date: null });
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("No due date");
    await waitFor(() => expect(titleInput()).toHaveValue(""));
    expect(dateInput()).toHaveValue("");
    await waitFor(() => expect(titleInput()).toHaveFocus());
  });
});

describe("start page title validation", () => {
  it.each([
    ["empty", "", "Please enter a title."],
    ["only spaces", "   ", "Please enter a title."],
    ["longer than 200 after trimming", "a".repeat(201), "The title can have at most 200 characters."],
  ])("AC-001.4 shows the message for a title that is %s, keeps values and sends nothing", async (_name, title, message) => {
    stubApi(json(200, []));
    await openPage();

    fill(title, "2027-03-04");
    submit();

    const error = await screen.findByText(message);
    expect(titleInput()).toHaveAccessibleDescription(message);
    expect(titleInput()).toHaveAttribute("aria-invalid", "true");
    expect(error).toBeInTheDocument();
    expect(titleInput()).toHaveValue(title);
    expect(dateInput()).toHaveValue("2027-03-04");
    expect(posts()).toHaveLength(0);
  });

  it("AC-001.4 accepts a title of exactly 200 characters after trimming", async () => {
    const title = "a".repeat(200);
    stubApi(json(200, []), json(201, { id: "1", title, due_date: null }));
    await openPage();

    fill(` ${title} `);
    submit();

    expect(await screen.findByText("Task added.")).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });
});

describe("createTaskAction re-validation", () => {
  it.each([
    ["empty", "", "Please enter a title."],
    ["only spaces", "   ", "Please enter a title."],
    ["longer than 200", "a".repeat(201), "The title can have at most 200 characters."],
    ["longer than 200 after trimming with surrounding spaces", `  ${"a".repeat(201)}  `, "The title can have at most 200 characters."],
  ])("AC-001.4 the server action answers invalid for a title that is %s without calling the API", async (_name, title, message) => {
    stubApi(json(200, []));
    const result = await createTaskAction({ title, due_date: null });

    expect(result).toMatchObject({ status: "invalid", field: "title", message });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.4 the server action sends a title of 200 characters with surrounding spaces trimmed", async () => {
    const title = "a".repeat(200);
    stubApi(json(200, []), json(201, { id: "1", title, due_date: null }));
    const result = await createTaskAction({ title: `  ${title}  `, due_date: null });

    expect(result).toMatchObject({ status: "created" });
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(String((posts()[0] as [string, RequestInit])[1].body))).toEqual({ title, due_date: null });
  });
});

describe("start page API rejections of the title", () => {
  it.each([
    ["string_too_long", "The title can have at most 200 characters."],
    ["string_type", "Please enter a title."],
    ["string_too_short", "Please enter a title."],
    ["missing", "Please enter a title."],
  ])("AC-001.5 maps a 422 of type %s to the title message and keeps values", async (type, message) => {
    stubApi(json(200, []), json(422, { detail: [{ loc: ["body", "title"], msg: "x", type }] }));
    await openPage();

    fill("Call Bob", "2027-03-04");
    submit();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(titleInput()).toHaveAccessibleDescription(message);
    expect(titleInput()).toHaveValue("Call Bob");
    expect(dateInput()).toHaveValue("2027-03-04");
    expect(screen.queryByText("The task could not be saved. Please try again.")).not.toBeInTheDocument();
  });
});

describe("start page API rejections with other shapes", () => {
  const saveFailed = "The task could not be saved. Please try again.";

  it("AC-001.5 maps a 422 whose loc is the plain string title", async () => {
    stubApi(json(200, []), json(422, { detail: [{ loc: "title", msg: "x", type: "string_too_long" }] }));
    await openPage();

    fill("Call Bob", "2027-03-04");
    submit();

    const message = "The title can have at most 200 characters.";
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(titleInput()).toHaveAccessibleDescription(message);
    expect(titleInput()).toHaveValue("Call Bob");
    expect(dateInput()).toHaveValue("2027-03-04");
  });

  it.each([
    ["no detail", {}],
    ["a string detail", { detail: "bad" }],
    ["an object detail", { detail: { loc: ["body", "title"], type: "string_too_long" } }],
    ["a detail array without a title entry", { detail: [] }],
    ["malformed detail entries", { detail: [null, 7, { msg: "x" }] }],
  ])("AC-001.7 shows the save error for a 422 with %s", async (_name, body) => {
    stubApi(json(200, []), json(422, body));
    await openPage();

    fill("Call Bob", "2027-03-04");
    submit();

    expect(await screen.findByText(saveFailed)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(saveFailed);
    expect(screen.queryByText("Please enter a title.")).not.toBeInTheDocument();
    expect(titleInput()).toHaveValue("Call Bob");
    expect(dateInput()).toHaveValue("2027-03-04");
  });
});

describe("start page load failures", () => {
  it.each([
    ["503", json(503, { detail: "down" })],
    ["500", json(500, {})],
    ["404", json(404, {})],
    ["a 200 with a malformed body", json(200, { not: "an array" })],
    ["a 200 array with an invalid item", json(200, [THREE[0], { id: "x", title: 5, due_date: null }])],
    ["a refused connection", new TypeError("fetch failed")],
  ])("AC-001.6 shows the load error with the form on %s", async (_name, answer) => {
    stubApi(answer);
    await openPage();

    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(titleInput()).toBeInTheDocument();
  });

  it("AC-001.6 shows the load error with the form when API_URL is not set", async () => {
    delete process.env.API_URL;
    stubApi(json(200, THREE));
    await openPage();

    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(titleInput()).toBeInTheDocument();
  });

  it("AC-001.6 shows the load error only after the 5 second bound, and the call carries an abort signal", async () => {
    stubApi("hang");
    const started = Date.now();
    await openPage();
    const elapsed = Date.now() - started;

    expect(elapsed).toBeGreaterThanOrEqual(4900);
    expect(elapsed).toBeLessThan(6500);
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(titleInput()).toBeInTheDocument();
  }, 15000);

  it("AC-001.6 keeps the load error and lists a task created afterwards below it", async () => {
    stubApi(json(503, {}), json(201, { id: "9", title: "Call Bob", due_date: null }));
    await openPage();

    fill("Call Bob");
    submit();

    expect(await screen.findByText("Task added.")).toBeInTheDocument();
    const error = screen.getByText("Tasks could not be loaded. Please try again later.");
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Call Bob");
    expect(error.compareDocumentPosition(items[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("start page save failures", () => {
  const saveFailed = "The task could not be saved. Please try again.";

  it.each([
    ["503", json(503, { detail: "down" })],
    ["500", json(500, {})],
    ["an unlisted status", json(418, {})],
    ["a 201 with a malformed body", json(201, { nope: true })],
    ["a 422 for another field", json(422, { detail: [{ loc: ["body", "due_date"], msg: "x", type: "date_parsing" }] })],
    ["a refused connection", new TypeError("fetch failed")],
  ])("AC-001.7 shows the save error and keeps values on %s", async (_name, answer) => {
    stubApi(json(200, []), answer);
    await openPage();

    fill("Call Bob", "2027-03-04");
    submit();

    expect(await screen.findByText(saveFailed)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(saveFailed);
    expect(titleInput()).toHaveValue("Call Bob");
    expect(dateInput()).toHaveValue("2027-03-04");
    expect(screen.queryByText("Task added.")).not.toBeInTheDocument();
  });

  it("AC-001.7 shows the save error in the alert only after the 5 second bound, and the call carries an abort signal", async () => {
    stubApi(json(200, []), "hang");
    await openPage();

    fill("Call Bob");
    const started = Date.now();
    submit();

    const alert = await screen.findByText(saveFailed, undefined, { timeout: 8000 });
    const elapsed = Date.now() - started;
    expect(screen.getByRole("alert")).toHaveTextContent(saveFailed);
    expect(alert).toBeInTheDocument();
    expect(elapsed).toBeGreaterThanOrEqual(4900);
    expect(elapsed).toBeLessThan(6500);
    expect((posts()[0] as [string, RequestInit])[1].signal).toBeInstanceOf(AbortSignal);
    expect(titleInput()).toHaveValue("Call Bob");
  }, 15000);

  it("AC-001.7 shows Adding…, disables the button and sets aria-busy while saving, and focus stays on the button after the error", async () => {
    let finish: (r: Response) => void = () => {};
    fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if ((init?.method ?? "GET").toUpperCase() === "POST") {
        return new Promise<Response>((resolve) => {
          finish = resolve;
        });
      }
      return Promise.resolve(json(200, []));
    });
    vi.stubGlobal("fetch", fetchMock);
    await openPage();

    fill("Call Bob");
    screen.getByRole("button", { name: "Add task" }).focus();
    submit();

    const busy = await screen.findByRole("button", { name: "Adding…" });
    expect(busy).toBeDisabled();
    expect(screen.getByRole("form", { name: "New task" })).toHaveAttribute("aria-busy", "true");

    finish(json(503, {}));
    expect(await screen.findByText(saveFailed)).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Add task" });
    expect(button).toBeEnabled();
    await waitFor(() => expect(button).toHaveFocus());
    expect(screen.getByRole("form", { name: "New task" })).not.toHaveAttribute("aria-busy", "true");
  });
});
