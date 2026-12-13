export interface Task {
  id: string;
  title: string;
  due_date: string | null;
}

export interface NewTask {
  title: string;
  due_date: string | null;
}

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

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isTask(value: unknown): value is Task {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    v.id.length > 0 &&
    typeof v.title === "string" &&
    (v.due_date === null ||
      (typeof v.due_date === "string" && DATE_RE.test(v.due_date)))
  );
}

/** undefined = valid. */
export function validateTitle(title: unknown): string | undefined {
  if (typeof title !== "string") return MSG.titleRequired;
  const trimmed = title.trim();
  if (trimmed.length === 0) return MSG.titleRequired;
  if (trimmed.length > TITLE_MAX) return MSG.titleTooLong;
  return undefined;
}

/** {} when valid, else { title: <message> }. */
export function validateTask(body: Record<string, unknown>): Record<string, string> {
  const message = validateTitle(body.title);
  return message === undefined ? {} : { title: message };
}
