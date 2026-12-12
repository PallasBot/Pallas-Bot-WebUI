import { beforeEach, expect, it, vi } from "vitest";
import { cancelAgentTask, createAgentReminder, fetchAgentTasks } from "./agentPlatformApi";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("./http", () => ({ http }));

beforeEach(() => {
  vi.clearAllMocks();
  http.get.mockResolvedValue({ data: { ok: true, data: {} } });
  http.post.mockResolvedValue({ data: { ok: true, data: {} } });
});

it("serializes task scope, paging, and state filters", async () => {
  await fetchAgentTasks({
    botId: 10001,
    groupId: 0,
    limit: 20,
    offset: 40,
    state: "closed",
  });

  expect(http.get).toHaveBeenCalledWith("/llm/agent-platform/tasks", {
    params: {
      bot_id: 10001,
      group_id: 0,
      limit: 20,
      offset: 40,
      state: "closed",
    },
  });
});

it("sends reminder identity and local run time as Unix seconds", async () => {
  await createAgentReminder({
    botId: 10001,
    groupId: 0,
    userId: 20001,
    text: "带伞",
    runAt: 1_797_081_000,
  });

  expect(http.post).toHaveBeenCalledWith("/llm/agent-platform/tasks/reminder", {
    bot_id: 10001,
    group_id: 0,
    user_id: 20001,
    text: "带伞",
    run_at: 1_797_081_000,
  });
});

it("sends all row ownership fields when cancelling a task", async () => {
  await cancelAgentTask({
    taskId: "reminder-1",
    botId: 10001,
    groupId: 0,
    userId: 20001,
  });

  expect(http.post).toHaveBeenCalledWith("/llm/agent-platform/tasks/cancel", {
    task_id: "reminder-1",
    bot_id: 10001,
    group_id: 0,
    user_id: 20001,
  });
});
