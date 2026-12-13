// Project-owned: wires the contract check (tests/contract.test.ts) to the task form (spec 110).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { vi } from "vitest";

import { TaskForm } from "@/app/_components/task-form";
import type { ContractAdapter } from "@/lib/contract/engine";
import { validateTask } from "@/lib/tasks/model";

export const adapter: ContractAdapter = {
  base: () => ({ title: "Call Bob", due_date: null }),
  validate: (_endpoint, body) => validateTask(body),
  showResponse: async (_endpoint, { status, body }) => {
    const previousApiUrl = process.env.API_URL;
    process.env.API_URL = "http://task-api.test";
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status }))),
    );
    try {
      render(createElement(TaskForm, { onCreated: () => {} }));
      fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
        target: { value: "Call Bob" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      const titleError = document.getElementById("task-title-error");
      const saveError = screen.getByRole("alert");
      await waitFor(() => {
        if (!titleError?.textContent && !saveError.textContent) throw new Error("no error shown yet");
      });
      const title = titleError?.textContent ?? "";
      const save = saveError.textContent ?? "";
      const fields: Record<string, string> = title ? { title } : {};
      return { fields, form: save || undefined };
    } finally {
      vi.unstubAllGlobals();
      if (previousApiUrl === undefined) delete process.env.API_URL;
      else process.env.API_URL = previousApiUrl;
      cleanup();
    }
  },
};
