"use client";

import { useId, useRef, useState, useTransition } from "react";
import type { FormEvent } from "react";

import { createTaskAction } from "@/app/actions/tasks";
import { MSG, validateTitle } from "@/lib/tasks/model";
import type { Task } from "@/lib/tasks/model";

export type TaskFormProps = {
  onCreated: (task: Task) => void;
  /** id of the heading that names the form; without it the form is named "New task" directly. */
  headingId?: string;
};

const TITLE_ERROR_ID = "task-title-error";

export function TaskForm({ onCreated, headingId }: TaskFormProps) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const dueId = `${uid}-due`;
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [titleError, setTitleError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setTitleError("");
    setSaveError("");
    setStatus("");

    const message = validateTitle(title);
    if (message !== undefined) {
      setTitleError(message);
      titleRef.current?.focus();
      return;
    }

    startTransition(async () => {
      const result = await createTaskAction({ title, due_date: dueDate || null });
      if (result.status === "created") {
        onCreated(result.task);
        setTitle("");
        setDueDate("");
        setStatus(MSG.taskAdded);
        titleRef.current?.focus();
      } else if (result.status === "invalid") {
        setTitleError(result.message);
        titleRef.current?.focus();
      } else {
        setSaveError(result.message);
      }
    });
  }

  return (
    <form
      className="task-form"
      noValidate
      onSubmit={onSubmit}
      aria-labelledby={headingId}
      aria-label={headingId ? undefined : "New task"}
      aria-busy={pending ? "true" : undefined}
    >
      <div className="field">
        <label className="field-label" htmlFor={titleId}>
          Title
        </label>
        <input
          ref={titleRef}
          className="field-input"
          id={titleId}
          type="text"
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={titleError ? "true" : undefined}
          aria-describedby={titleError ? TITLE_ERROR_ID : undefined}
        />
        <p className="field-error" id={TITLE_ERROR_ID}>
          {titleError}
        </p>
      </div>
      <div className="field">
        <label className="field-label" htmlFor={dueId}>
          Due date (optional)
        </label>
        <input
          className="field-input"
          id={dueId}
          type="date"
          name="due_date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
      </div>
      <p className="form-error" role="alert">
        {saveError}
      </p>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add task"}
      </button>
      <p className="visually-hidden" role="status">
        {status}
      </p>
    </form>
  );
}
