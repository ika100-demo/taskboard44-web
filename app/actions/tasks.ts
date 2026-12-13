"use server";

import { createTask, type CreateTaskResult } from "@/lib/tasks/api";
import { validateTitle, type NewTask } from "@/lib/tasks/model";

export async function createTaskAction(input: NewTask): Promise<CreateTaskResult> {
  const message = validateTitle(input?.title);
  if (message !== undefined) return { status: "invalid", field: "title", message };
  return createTask(input);
}
