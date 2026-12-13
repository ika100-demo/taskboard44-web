import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TaskList } from "@/app/_components/task-list";

const tasks = [
  { id: "1", title: "First", due_date: "2027-01-31" },
  { id: "2", title: "Second", due_date: null },
  { id: "3", title: "Third", due_date: null },
];

describe("TaskList", () => {
  it("lists tasks in order with due dates (AC-001.1)", () => {
    render(<TaskList tasks={tasks} loadFailed={false} />);
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((i) => i.querySelector(".task-title")?.textContent)).toEqual([
      "First",
      "Second",
      "Third",
    ]);
    expect(items[0].querySelector("time")?.getAttribute("datetime")).toBe("2027-01-31");
    expect(items[0].textContent).toContain("2027-01-31");
    expect(items[1].textContent).toContain("No due date");
    expect(items[2].textContent).toContain("No due date");
    expect(screen.queryByText("No tasks yet")).toBeNull();
  });

  it("shows the empty text (AC-001.2)", () => {
    render(<TaskList tasks={[]} loadFailed={false} />);
    expect(screen.getByText("No tasks yet")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("shows the load error instead of the list (AC-001.6)", () => {
    render(<TaskList tasks={[]} loadFailed />);
    expect(
      screen.getByText("Tasks could not be loaded. Please try again later."),
    ).toBeTruthy();
    expect(screen.queryByText("No tasks yet")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
