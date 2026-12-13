import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTask, listTasks } from "@/lib/tasks/api";
import { MSG } from "@/lib/tasks/model";

const fetchMock = vi.fn();
const task = { id: "1", title: "Call Bob", due_date: null };

function reply(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

beforeEach(() => {
  process.env.API_URL = "http://api///";
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.API_URL;
});

describe("listTasks", () => {
  it("returns tasks on 200", async () => {
    reply(200, [task]);
    expect(await listTasks()).toEqual({ ok: true, tasks: [task] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api/tasks");
    expect(init.cache).toBe("no-store");
    expect(init.headers.Accept).toBe("application/json");
  });
  it("accepts an empty list", async () => {
    reply(200, []);
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });
  it.each([
    [503, []],
    [200, { a: 1 }],
    [200, [{ id: 1 }]],
  ])("fails on %s %j", async (status, body) => {
    reply(status, body);
    expect(await listTasks()).toEqual({ ok: false });
  });
  it("fails on thrown error and timeout", async () => {
    fetchMock.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockRejectedValueOnce(new DOMException("t", "TimeoutError"));
    expect(await listTasks()).toEqual({ ok: false });
  });
  it("fails when API_URL is unset", async () => {
    delete process.env.API_URL;
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("createTask", () => {
  it("posts the trimmed title and due date", async () => {
    reply(201, { ...task, due_date: "2026-01-02" });
    const r = await createTask({ title: "  Call Bob ", due_date: "2026-01-02" });
    expect(r.status).toBe("created");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api/tasks");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ title: "Call Bob", due_date: "2026-01-02" });
  });
  it("sends null for an empty due date", async () => {
    reply(201, task);
    await createTask({ title: "Call Bob", due_date: "" as unknown as null });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).due_date).toBeNull();
  });
  it.each([
    [["body", "title"], "string_too_long", MSG.titleTooLong],
    ["body.title", "string_too_short", MSG.titleRequired],
  ])("maps 422 at %j", async (loc, type, message) => {
    reply(422, { detail: [{ loc, type }] });
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      status: "invalid",
      field: "title",
      message,
    });
  });
  it.each([
    [422, { detail: [{ loc: ["body", "due_date"], type: "x" }] }],
    [422, {}],
    [500, {}],
    [503, {}],
    [201, { id: 1 }],
  ])("fails on %s %j", async (status, body) => {
    reply(status, body);
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      status: "failed",
      message: MSG.saveFailed,
    });
  });
  it("fails on thrown error and unset API_URL", async () => {
    fetchMock.mockRejectedValueOnce(new Error("boom"));
    expect((await createTask({ title: "x", due_date: null })).status).toBe("failed");
    delete process.env.API_URL;
    expect((await createTask({ title: "x", due_date: null })).status).toBe("failed");
  });
});
