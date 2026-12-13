import { MSG } from "@/lib/tasks/model";
import type { Task } from "@/lib/tasks/model";

export type TaskListProps = { tasks: Task[]; loadFailed: boolean };

export function TaskList({ tasks, loadFailed }: TaskListProps) {
  return (
    <>
      {loadFailed ? <p className="task-load-error">{MSG.loadFailed}</p> : null}
      {!loadFailed && tasks.length === 0 ? (
        <p className="task-empty">{MSG.noTasks}</p>
      ) : null}
      {tasks.length > 0 ? (
        <ol className="task-list">
          {tasks.map((task) => (
            <li className="task-item" key={task.id}>
              <span className="task-title">{task.title}</span>{" "}
              {task.due_date ? (
                <time className="task-due" dateTime={task.due_date}>
                  {task.due_date}
                </time>
              ) : (
                <span className="task-due task-due-none">{MSG.noDueDate}</span>
              )}
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}
