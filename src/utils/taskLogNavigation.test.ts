import { expect, it } from "vitest";
import { readTaskLogReturn, taskLogReturnState } from "./taskLogNavigation";

it.each(["/tasks", "/tasks/", "/ai/tasks"])("round-trips the task return URL from %s", (pathname) => {
  const location = { pathname, search: "?tab=media&bot=42&group=0&request=req%20old", hash: "#detail" };
  expect(readTaskLogReturn(taskLogReturnState(location))).toBe(pathname + location.search + location.hash);
});

it("accepts a return anchor without query parameters", () => {
  expect(readTaskLogReturn({ returnToTask: "/tasks#detail" })).toBe("/tasks#detail");
});

it.each(["/tasks/other", "/ai/tasks-old", "//example.org/tasks", "/tasks\\external"])("rejects unrelated return path %s", (returnToTask) => {
  expect(readTaskLogReturn({ returnToTask })).toBeNull();
});
