import { createPath, parsePath, type Location } from "react-router-dom";

function isTaskPath(pathname: string) {
  const path = pathname.replace(/\/$/, "");
  return path === "/tasks" || path === "/ai/tasks";
}

/** A task-origin log link carries its internal return route including the selected detail. */
export function taskLogReturnState(location: Pick<Location, "pathname" | "search" | "hash">): { returnToTask: string } | undefined {
  if (!isTaskPath(location.pathname)) return undefined;
  return { returnToTask: createPath(location) };
}

/** Only accept our known task route, never an arbitrary URL from history state. */
export function readTaskLogReturn(state: unknown): string | null {
  if (!state || typeof state !== "object" || !("returnToTask" in state)) return null;
  const path = state.returnToTask;
  return typeof path === "string" && isTaskPath(parsePath(path).pathname ?? "") ? path : null;
}
