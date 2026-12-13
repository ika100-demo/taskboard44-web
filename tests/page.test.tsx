import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";

describe("HomePage", () => {
  beforeEach(() => {
    process.env.API_URL = "http://api.test";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { status: 200 })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.API_URL;
  });

  it("owns the main landmark the skip link targets", async () => {
    render(await HomePage());
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });

  it("renders a single level-1 heading", async () => {
    render(await HomePage());
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Tasks" })).toBeInTheDocument();
  });

  it("orders the list section before the form section", async () => {
    render(await HomePage());
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Your tasks", "New task"]);
  });
});
