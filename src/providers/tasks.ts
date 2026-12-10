import type { ToolOutput } from "../../vendor/kit/src/index.ts";
import type { Register } from "../registry.ts";

export function createBoard() {
  const card: ToolOutput<"tasks_read"> = {
    task: {
      id: "T1",
      title: "Try a plugin",
      ref: {
        tracker: "demo",
        host: "example.org",
        scope: "demo",
        key: "T1",
        url: "https://example.org/tasks/T1",
      },
      openedAt: new Date().toISOString(),
      closedAt: null,
    },
    kind: "task",
    column: "ready",
    status: "open",
    statusWhy: "Ready to claim",
    assignees: [],
    prs: [],
    restsOn: [],
  };
  function read(id: string) {
    if (id !== card.task.id) throw new Error("Unknown task");
    return card;
  }
  // A repeat with the same idempotencyKey is the same call. Keys belong to one caller and one tool.
  // This lives outside registerTasks, which runs on every request. A real server keeps each answer
  // for at least 10 minutes, wherever it keeps its claims.
  const answers = new Map<string, unknown>();
  function once<T>(call: (string | undefined)[], key: string | undefined, run: () => T): T {
    if (key === undefined) return run();
    const id = JSON.stringify([...call, key]);
    const earlier = answers.get(id) as T | undefined;
    if (earlier !== undefined) return earlier;
    const result = run();
    answers.set(id, result);
    return result;
  }
  return function registerTasks(add: Register, actor: string) {
    add("tasks_list_boards", () => ({
      boards: [{ id: "demo", title: "Demo board" }],
    }));
    add("tasks_list_tasks", ({ boardId }) => {
      if (boardId !== "demo") throw new Error("Unknown board");
      return { tasks: [card] };
    });
    add("tasks_read", ({ taskId }) => read(taskId));
    add("tasks_claim", ({ taskId, idempotencyKey, machineLabel }) =>
      once([actor, "tasks_claim"], idempotencyKey, () => {
        const task = read(taskId);
        if (task.lease)
          return {
            status: task.lease.holder.id === actor ? "claimed" : "conflict",
          } as const;
        const now = new Date().toISOString();
        task.lease = {
          claim: idempotencyKey,
          machineLabel,
          holder: { id: actor, login: actor },
          state: "active",
          since: now,
          lastSignalAt: now,
          staleAt: "9999-12-31T23:59:59Z",
          expiresAt: "9999-12-31T23:59:59Z",
        };
        return { status: "claimed" } as const;
      }),
    );
    add("tasks_release", ({ taskId, reason, freeToContinue, note, idempotencyKey }) =>
      once([actor, "tasks_release"], idempotencyKey, () => {
        const task = read(taskId);
        if (task.lease?.holder.id !== actor)
          return { status: "not_holder" } as const;
        task.lastRelease = {
          by: task.lease.holder,
          at: new Date().toISOString(),
          reason,
          freeToContinue,
          note,
        };
        delete task.lease;
        return { status: "released" } as const;
      }),
    );
  };
}
