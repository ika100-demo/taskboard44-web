import { logger } from "@/lib/logger";
import { isTask, MSG, type NewTask, type Task } from "@/lib/tasks/model";

export type LoadResult = { ok: true; tasks: Task[] } | { ok: false };

export type CreateTaskResult =
  | { status: "created"; task: Task }
  | { status: "invalid"; field: "title"; message: string }
  | { status: "failed"; message: string };

const TIMEOUT_MS = 5000;
const PATH = "/tasks";

function baseUrl(): string | undefined {
  const raw = process.env.API_URL?.trim();
  if (!raw) return undefined;
  const base = raw.replace(/\/+$/, "");
  return base.length > 0 ? base : undefined;
}

function logFailure(
  method: string,
  fields: { status?: number; body?: string; error?: string },
): void {
  logger.warn("task api call failed", {
    method,
    path: PATH,
    ...fields,
    ...(fields.body !== undefined ? { body: fields.body.slice(0, 2000) } : {}),
  });
}

type Raw = { status: number; text: string };

async function call(method: "GET" | "POST", payload?: unknown): Promise<Raw | undefined> {
  const base = baseUrl();
  if (!base) {
    logger.warn("task api not configured", { method, path: PATH });
    return undefined;
  }
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    const init: RequestInit = {
      method,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers,
    };
    if (method === "POST") {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(payload);
    }
    const res = await fetch(`${base}${PATH}`, init);
    return { status: res.status, text: await res.text() };
  } catch (error) {
    logFailure(method, { error: error instanceof Error ? error.message : String(error) });
    return undefined;
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export async function listTasks(): Promise<LoadResult> {
  const raw = await call("GET");
  if (!raw) return { ok: false };
  if (raw.status === 200) {
    const data = parse(raw.text);
    if (Array.isArray(data) && data.every(isTask)) return { ok: true, tasks: data };
  }
  logFailure("GET", { status: raw.status, body: raw.text });
  return { ok: false };
}

function locEndsInTitle(loc: unknown): boolean {
  if (Array.isArray(loc)) return loc[loc.length - 1] === "title";
  if (typeof loc === "string") return loc.split(".").pop() === "title";
  return false;
}

export async function createTask(input: NewTask): Promise<CreateTaskResult> {
  const failed: CreateTaskResult = { status: "failed", message: MSG.saveFailed };
  const raw = await call("POST", {
    title: input.title.trim(),
    due_date: input.due_date ? input.due_date : null,
  });
  if (!raw) return failed;
  const data = parse(raw.text);
  if (raw.status === 201 && isTask(data)) return { status: "created", task: data };
  if (raw.status === 422 && typeof data === "object" && data !== null) {
    const detail = (data as { detail?: unknown }).detail;
    if (Array.isArray(detail)) {
      const entry = detail.find(
        (d): d is { loc?: unknown; type?: unknown } =>
          typeof d === "object" && d !== null && locEndsInTitle((d as { loc?: unknown }).loc),
      );
      if (entry) {
        return {
          status: "invalid",
          field: "title",
          message: entry.type === "string_too_long" ? MSG.titleTooLong : MSG.titleRequired,
        };
      }
    }
  }
  logFailure("POST", { status: raw.status, body: raw.text });
  return failed;
}
