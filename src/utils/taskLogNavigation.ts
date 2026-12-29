import type { Location } from "react-router-dom";

/** A task-origin log link carries its internal return route including the selected detail. */
export function taskLogReturnState(location: Pick<Location, "pathname" | "search">): { returnToTask: string } | undefined {
  if (location.pathname !== "/ai/tasks" && location.pathname !== "/tasks") return undefined;
  return { returnToTask: location.pathname + location.search };
}

/** Only accept our known task route, never an arbitrary URL from history state. */
export function readTaskLogReturn(state: unknown): string | null {
  if (!state || typeof state !== "object" || !("returnToTask" in state)) return null;
  const path = state.returnToTask;
  return typeof path === "string" && (path === "/ai/tasks" || path.startsWith("/ai/tasks?") || path === "/tasks" || path.startsWith("/tasks?")) ? path : null;
}
