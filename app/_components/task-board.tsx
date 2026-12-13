"use client";

import { useState } from "react";

import type { Task } from "@/lib/tasks/model";

import { TaskForm } from "./task-form";
import { TaskList } from "./task-list";

export type TaskBoardProps = { initialTasks: Task[]; loadFailed: boolean };

export function TaskBoard({ initialTasks, loadFailed }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);

  return (
    <>
      <section className="section" aria-labelledby="tasks-title">
        <h2 id="tasks-title" className="section-title">
          Your tasks
        </h2>
        <TaskList tasks={tasks} loadFailed={loadFailed} />
      </section>
      <section className="section" aria-labelledby="new-task-title">
        <h2 id="new-task-title" className="section-title">
          New task
        </h2>
        <TaskForm headingId="new-task-title" onCreated={(task) => setTasks((ts) => [...ts, task])} />
      </section>
    </>
  );
}
