import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskForm } from "@/app/_components/task-form";
import type { Task } from "@/lib/tasks/model";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;

function stub(answer: () => Promise<Response>) {
  fetchMock = vi.fn(answer);
  vi.stubGlobal("fetch", fetchMock);
}

const titleInput = () => screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement;
const dateInput = () => screen.getByLabelText("Due date (optional)") as HTMLInputElement;
const button = () => screen.getByRole("button", { name: /Add task|Adding/ }) as HTMLButtonElement;

function fill(title: string, due = "") {
  fireEvent.change(titleInput(), { target: { value: title } });
  if (due) fireEvent.change(dateInput(), { target: { value: due } });
}

beforeEach(() => {
  process.env.API_URL = "http://task-api.test";
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.API_URL;
});

describe("TaskForm", () => {
  it("shows the required message, keeps values, focuses the title and sends nothing", async () => {
    stub(() => Promise.reject(new Error("unexpected")));
    render(<TaskForm onCreated={() => {}} />);
    fill("   ", "2027-01-31");
    fireEvent.click(button());
    expect(await screen.findByText("Please enter a title.")).toBeTruthy();
    expect(titleInput().value).toBe("   ");
    expect(dateInput().value).toBe("2027-01-31");
    expect(titleInput().getAttribute("aria-invalid")).toBe("true");
    expect(titleInput().getAttribute("aria-describedby")).toBe("task-title-error");
    await waitFor(() => expect(document.activeElement).toBe(titleInput()));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the too-long message for 201 characters", async () => {
    stub(() => Promise.reject(new Error("unexpected")));
    render(<TaskForm onCreated={() => {}} />);
    fill("a".repeat(201));
    fireEvent.click(button());
    expect(await screen.findByText("The title can have at most 200 characters.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the busy label and disables the button while saving", async () => {
    let release: (r: Response) => void = () => {};
    stub(() => new Promise<Response>((resolve) => (release = resolve)));
    render(<TaskForm onCreated={() => {}} />);
    fill("Call Bob");
    fireEvent.click(button());
    const busy = await screen.findByRole("button", { name: "Adding…" });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("form").getAttribute("aria-busy")).toBe("true");
    release(json(201, { id: "1", title: "Call Bob", due_date: null }));
    await screen.findByRole("button", { name: "Add task" });
  });

  it("on 201 reports the task, clears fields, announces and focuses the title", async () => {
    const task: Task = { id: "1", title: "Call Bob", due_date: "2027-01-31" };
    stub(() => Promise.resolve(json(201, task)));
    const onCreated = vi.fn();
    render(<TaskForm onCreated={onCreated} />);
    fill("  Call Bob  ", "2027-01-31");
    fireEvent.click(button());
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(task));
    expect((await screen.findByRole("status")).textContent).toBe("Task added.");
    expect(titleInput().value).toBe("");
    expect(dateInput().value).toBe("");
    await waitFor(() => expect(document.activeElement).toBe(titleInput()));
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toEqual({ title: "Call Bob", due_date: "2027-01-31" });
  });

  it("on 422 for title shows the title message and keeps values", async () => {
    stub(() =>
      Promise.resolve(json(422, { detail: [{ loc: ["body", "title"], type: "string_too_long" }] })),
    );
    render(<TaskForm onCreated={() => {}} />);
    fill("Call Bob");
    fireEvent.click(button());
    expect(await screen.findByText("The title can have at most 200 characters.")).toBeTruthy();
    expect(titleInput().value).toBe("Call Bob");
    await waitFor(() => expect(document.activeElement).toBe(titleInput()));
  });

  it("on 503 shows the save error, keeps values and clears it on the next submit", async () => {
    stub(() => Promise.resolve(json(503, {})));
    render(<TaskForm onCreated={() => {}} />);
    fill("Call Bob", "2027-01-31");
    fireEvent.click(button());
    expect((await screen.findByRole("alert")).textContent).toBe(
      "The task could not be saved. Please try again.",
    );
    expect(titleInput().value).toBe("Call Bob");
    expect(dateInput().value).toBe("2027-01-31");
    expect(titleInput().getAttribute("aria-invalid")).toBeNull();
    fill("");
    fireEvent.click(button());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(""));
  });

  it("names the form by the given heading", () => {
    render(
      <>
        <h2 id="h">New task</h2>
        <TaskForm onCreated={() => {}} headingId="h" />
      </>,
    );
    expect(screen.getByRole("form", { name: "New task" })).toBeTruthy();
  });
});
