import { describe, expect, it } from "vitest";
import { MSG, isTask, validateTask, validateTitle } from "@/lib/tasks/model";

describe("validateTitle", () => {
  it("rejects empty and whitespace-only titles", () => {
    expect(validateTitle("")).toBe(MSG.titleRequired);
    expect(validateTitle("   ")).toBe(MSG.titleRequired);
  });
  it("rejects non-strings", () => {
    expect(validateTitle(undefined)).toBe(MSG.titleRequired);
    expect(validateTitle(5)).toBe(MSG.titleRequired);
  });
  it("accepts 200 and rejects 201 characters", () => {
    expect(validateTitle("a".repeat(200))).toBeUndefined();
    expect(validateTitle("a".repeat(201))).toBe(MSG.titleTooLong);
  });
  it("trims before counting", () => {
    expect(validateTitle(`  ${"a".repeat(200)}  `)).toBeUndefined();
  });
});

describe("validateTask", () => {
  it("returns {} when valid", () => {
    expect(validateTask({ title: "Buy milk" })).toEqual({});
  });
  it("treats a missing title as required", () => {
    expect(validateTask({})).toEqual({ title: MSG.titleRequired });
  });
  it("reports too long", () => {
    expect(validateTask({ title: "a".repeat(201) })).toEqual({
      title: MSG.titleTooLong,
    });
  });
});

describe("isTask", () => {
  it("accepts valid tasks", () => {
    expect(isTask({ id: "1", title: "x", due_date: null })).toBe(true);
    expect(isTask({ id: "1", title: "x", due_date: "2026-01-31" })).toBe(true);
  });
  it("rejects invalid values", () => {
    expect(isTask(null)).toBe(false);
    expect(isTask([])).toBe(false);
    expect(isTask("x")).toBe(false);
    expect(isTask({ id: "", title: "x", due_date: null })).toBe(false);
    expect(isTask({ id: "1", title: 3, due_date: null })).toBe(false);
    expect(isTask({ id: "1", title: "x", due_date: "31/01/2026" })).toBe(false);
    expect(isTask({ id: "1", title: "x" })).toBe(false);
  });
});
