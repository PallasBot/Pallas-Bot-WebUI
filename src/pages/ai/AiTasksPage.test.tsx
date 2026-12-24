// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AiObservationScopeProvider } from "@/components/ai/AiObservationScopeContext";
import { useAiObservationScope } from "@/components/ai/AiObservationScopeContext";
import AiTasksPage from "./AiTasksPage";

const api = vi.hoisted(() => ({
  cancelAgentTask: vi.fn(),
  setAgentTaskPaused: vi.fn(),
  createAgentReminder: vi.fn(),
  fetchAgentTasks: vi.fn(),
  copyTextToClipboard: vi.fn(),
}));

vi.mock("@/api/agentPlatformApi", () => api);
vi.mock("@/utils/clipboard", () => ({ copyTextToClipboard: api.copyTextToClipboard }));
vi.mock("@/components/ai/AiObservationChromeContext", () => ({
  useRegisterAiObservationChrome: vi.fn(),
}));

function ScopeChangeButton() {
  const { setGroupId } = useAiObservationScope();
  return <button onClick={() => setGroupId("20002")}>切换范围</button>;
}

function renderPage(
  entry = "/ai/tasks?tab=reminders&bot=10001&group=0&scene=group_chat",
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  showScopeChange = false,
) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <AiObservationScopeProvider>
          {showScopeChange ? <ScopeChangeButton /> : null}
          <AiTasksPage />
        </AiObservationScopeProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchAgentTasks.mockResolvedValue({
    items: [{
      task_id: "private-reminder",
      name: "reminder",
      status: "pending",
      payload: { text: "私聊提醒" },
      bot_id: 10001,
      group_id: 0,
      user_id: 20001,
      run_at: 1797081000,
    }],
    count: 1,
    total: 2,
    scope: { bot_id: 10001, group_id: 0 },
    open_tasks: 1,
    task_count: 2,
  });
  api.copyTextToClipboard.mockResolvedValue(true);
  api.cancelAgentTask.mockResolvedValue({});
  api.createAgentReminder.mockResolvedValue({
    task_id: "new-reminder",
    status: "pending",
    bot_id: 10001,
    group_id: 0,
    user_id: 20001,
    name: "remind",
    payload: { text: "带伞" },
  });
});

afterEach(cleanup);

it("requests the selected scope and server-side page/state, and displays server totals", async () => {
  renderPage();

  await screen.findByText("私聊提醒");
  expect(screen.getByRole("heading", { name: "Bot 10001 · 私聊" })).toBeTruthy();
  expect(screen.getByText("仅统计提醒和主动跟进")).toBeTruthy();
  expect(screen.getByText("Bot 10001 · 私聊")).toBeTruthy();
  expect(api.fetchAgentTasks).toHaveBeenCalledWith({
    botId: 10001,
    groupId: 0,
    limit: 20,
    offset: 0,
    state: "open",
  });
  expect(screen.getByRole("button", { name: "未完成 1" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "已结束 1" })).toBeTruthy();
  expect(screen.getByText("第 1–1 条，共 2 条")).toBeTruthy();
  expect(screen.getByText("提醒")).toBeTruthy();
  expect(screen.getByText("Bot 10001")).toBeTruthy();
  expect(screen.getByText("用户 20001")).toBeTruthy();
  expect(screen.getAllByText(/^计划时间/).some((node) => (node.textContent || "").length > 12)).toBe(true);
});

it("labels authorized proactive followups and allows revoking them", async () => {
  api.fetchAgentTasks.mockResolvedValue({
    items: [{
      task_id: "follow-1", name: "followup", status: "pending", payload: { text: "问问面试结果" },
      bot_id: 10001, group_id: 20002, user_id: 20001, run_at: 1797081000,
    }],
    count: 1, total: 1, scope: { bot_id: 10001, group_id: 20002 }, open_tasks: 1, task_count: 1,
  });
  renderPage("/ai/tasks?tab=reminders&bot=10001&group=20002");
  expect(await screen.findByText("主动跟进")).toBeTruthy();
  expect(screen.getByText(/主动跟进需用户确认/)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "取消" }));
  await userEvent.click(await screen.findByRole("button", { name: "确认取消" }));
  expect(api.cancelAgentTask).toHaveBeenCalledWith({ taskId: "follow-1", botId: 10001, groupId: 20002, userId: 20001 });
});

it("shows real error and artifacts, distinguishes historical task types, and explains unowned pending reminders", async () => {
  api.fetchAgentTasks.mockResolvedValue({
    items: [
      { task_id: "failed", name: "reminder", status: "failed", error: "执行超时", bot_id: 10001, group_id: 20002, user_id: 20003 },
      { task_id: "done", name: "reminder", status: "done", artifacts: [{ kind: "text", content: "雨伞已放进包里".repeat(40) }], bot_id: 10001, group_id: 20002, user_id: 20003 },
      { task_id: "old-reminder", name: "reminder", status: "pending" },
      { task_id: "old-research", name: "research", status: "pending" },
      { task_id: "unknown", name: "custom.legacy", status: "pending" },
      { task_id: "wake", name: "task.wait", status: "pending", bot_id: 10001, group_id: 20002, user_id: 20003 },
      { task_id: "schedule", name: "task.schedule", status: "pending", bot_id: 10001, group_id: 20002, user_id: 20003 },
    ],
    count: 7,
    total: 7,
    scope: { bot_id: null, group_id: null },
    open_tasks: 5,
    task_count: 7,
  });
  renderPage("/ai/tasks?tab=reminders");

  expect(await screen.findByText(/失败原因：执行超时/)).toBeTruthy();
  const failedRow = screen.getByText(/失败原因：执行超时/).closest("li");
  expect(within(failedRow!).getByRole("link", { name: "报错日志" }).getAttribute("href")).toBe("/log-errors?q=failed");
  const details = screen.getByText("雨伞已放进包里".repeat(40)).closest("details");
  expect(details?.open).toBe(false);
  await userEvent.click(screen.getByText("执行结果"));
  expect(details?.open).toBe(true);
  expect(screen.getByText(/旧提醒 · 缺少有效归属（Bot、群和用户），不会执行/)).toBeTruthy();
  expect(screen.getAllByText(/其他任务类型 · 执行情况请查看后端/)).toHaveLength(2);
  const rows = screen.getAllByRole("listitem");
  expect(within(rows[0]).queryByText(/旧类型/)).toBeNull();
  expect(within(rows[1]).queryByText(/旧类型/)).toBeNull();
  const wakeRow = rows[5];
  const scheduleRow = rows[6];
  expect(within(wakeRow!).queryByText(/其他任务类型/)).toBeNull();
  expect(within(scheduleRow!).queryByText(/其他任务类型/)).toBeNull();
});

it("switches task details and returns to the same list", async () => {
  const items = ["查公告", "查天气"].map(text => ({
    task_id: text, name: "reminder", payload: { text }, status: "pending",
    bot_id: 10001, group_id: 20002, user_id: 20003,
  }));
  api.fetchAgentTasks.mockResolvedValue({
    items, count: 2, total: 2, scope: { bot_id: null, group_id: null }, open_tasks: 2, task_count: 2,
  });
  renderPage("/ai/tasks?tab=reminders");
  await userEvent.click(await screen.findByRole("button", { name: "查看详情：查公告" }));
  const panel = screen.getByRole("region", { name: "任务详情" });
  expect(within(panel).getByText("查公告")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: /查天气/ }));
  expect(within(panel).getByText("查天气")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "返回列表" }));
  expect(screen.queryByRole("region", { name: "任务详情" })).toBeNull();
  expect(screen.getAllByRole("button", { name: /查看详情/ })).toHaveLength(2);
});

it("shows background research progress only for the verified scope", async () => {
  const row = {task_id: "a", bot_id: 10001, group_id: 0, user_id: 20001, statuses: ["empty", "timeout", "pending"]};
  api.fetchAgentTasks.mockResolvedValue({
    count: 0, total: 0, open_tasks: 0, task_count: 0, scope: {bot_id: 10001, group_id: 0}, items: [],
    research: [row, {...row, task_id: "b", group_id: 2, user_id: 20002}],
  });
  renderPage();
  expect(await screen.findByText("后台调研")).toBeTruthy();
  expect(screen.getByText("第 1 步 · 无匹配结果")).toBeTruthy();
  expect(screen.getByText("第 2 步 · 超时")).toBeTruthy();
  expect(screen.getByText("第 3 步 · 查询中")).toBeTruthy();
  expect(screen.queryByText(/20002/)).toBeNull();
  expect(screen.queryByText("当前没有未完成任务")).toBeNull();
});

it("pauses and resumes a verified private reminder with its remaining time", async () => {
  const user = userEvent.setup();
  const item = { task_id: "timer", name: "reminder", bot_id: 10001, group_id: 0, user_id: 20001, run_at: 1999999999 };
  const page = { count: 1, total: 1, open_tasks: 1, task_count: 1, scope: { bot_id: 10001, group_id: 0 }, pausable_names: ["reminder"] };
  api.fetchAgentTasks.mockResolvedValueOnce({ ...page, items: [{...item, status: "pending"}] })
    .mockResolvedValue({ ...page, items: [{...item, status: "paused", remaining_sec: 60}] });
  renderPage();
  await user.click(await screen.findByRole("button", {name: "暂停"}));
  const target = { taskId: "timer", botId: 10001, groupId: 0, userId: 20001 };
  expect(api.setAgentTaskPaused).toHaveBeenCalledWith({...target, paused: true});
  expect(await screen.findByText("继续后 1 分钟执行")).toBeTruthy();
  await user.click(screen.getByRole("button", {name: "继续"}));
  expect(api.setAgentTaskPaused).toHaveBeenCalledWith({...target, paused: false});
});

it("passes the actual row ownership after an explicit cancel confirmation", async () => {
  const user = userEvent.setup();
  renderPage();

  await user.click(await screen.findByRole("button", { name: "取消" }));
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  expect(api.cancelAgentTask).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "确认取消" }));
  await waitFor(() => expect(api.cancelAgentTask).toHaveBeenCalledWith({
    taskId: "private-reminder",
    botId: 10001,
    groupId: 0,
    userId: 20001,
  }));
});

it("does not cancel a reminder that has already stopped being open while confirmation is displayed", async () => {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderPage(undefined, client);
  await user.click(await screen.findByRole("button", { name: "取消" }));
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  await act(async () => {
    client.setQueriesData({queryKey: ["agent-tasks"]}, (old: unknown) => {
      return old && typeof old === "object" ? { ...old, items: [] } : old;
    });
  });
  await user.click(screen.getByRole("button", { name: "确认取消" }));
  expect(api.cancelAgentTask).not.toHaveBeenCalled();
});

it("keeps the current scoped rows read only when a background refresh fails", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderPage(undefined, client);
  expect(await screen.findByText("私聊提醒")).toBeTruthy();
  api.fetchAgentTasks.mockRejectedValueOnce(new Error("network failure"));
  await act(async () => { await client.refetchQueries({ queryKey: ["agent-tasks"] }); });
  expect(await screen.findByText(/刷新失败，仍显示上次任务列表/)).toBeTruthy();
  expect(screen.getByText("私聊提醒")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "取消" })).toBeNull();
  expect(screen.queryByRole("button", { name: "新建提醒" })).toBeNull();
});

it("blocks reminder submission when an open draft loses its verified task scope", async () => {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderPage(undefined, client);
  await user.click(await screen.findByRole("button", { name: "新建提醒" }));
  await user.type(screen.getByLabelText("用户 QQ"), "20001");
  await user.type(screen.getByLabelText("提醒内容"), "草稿保留");
  api.fetchAgentTasks.mockRejectedValueOnce(new Error("network failure"));
  await act(async () => { await client.refetchQueries({ queryKey: ["agent-tasks"] }); });

  expect(await screen.findByText("任务列表刷新失败，恢复连接后可继续创建")).toBeTruthy();
  expect((screen.getByRole("button", { name: "创建提醒" }) as HTMLButtonElement).disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: "重试刷新" }));
  await waitFor(() => expect((screen.getByRole("button", { name: "创建提醒" }) as HTMLButtonElement).disabled).toBe(false));
  expect((screen.getByLabelText("提醒内容") as HTMLTextAreaElement).value).toBe("草稿保留");
  expect(api.createAgentReminder).not.toHaveBeenCalled();
});

it("shows and copies the task id needed to query task.status", async () => {
  const user = userEvent.setup();
  renderPage();

  await user.click(await screen.findByRole("button", { name: "复制 ID" }));
  expect(api.copyTextToClipboard).toHaveBeenCalledWith("private-reminder");
  expect(await screen.findByRole("button", { name: "已复制" })).toBeTruthy();
});

it("marks legacy unowned tasks and never offers cancellation", async () => {
  api.fetchAgentTasks.mockResolvedValue({
    items: [{ task_id: "legacy", status: "running", name: "remind", payload: { text: "旧服务任务" } }],
    count: 1,
  });
  renderPage("/ai/tasks?tab=reminders");

  const task = await screen.findByText("旧服务任务");
  const row = task.closest("li");
  expect(row).not.toBeNull();
  expect(within(row!).getByText("归属未知 · 旧版服务")).toBeTruthy();
  expect(within(row!).queryByRole("button", { name: "取消" })).toBeNull();
  expect(screen.getByRole("button", { name: "未完成" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "全部" })).toBeTruthy();
});

it("does not show task totals or legacy messaging while the request is loading or failed", async () => {
  api.fetchAgentTasks.mockRejectedValue(new Error("offline"));
  renderPage();

  await screen.findByText(/offline/);
  expect(screen.queryByText(/未完成 \d+/)).toBeNull();
  expect(screen.queryByText(/旧版服务/)).toBeNull();
});

it("does not show unverified legacy rows under a selected scope", async () => {
  api.fetchAgentTasks.mockResolvedValue({
    items: [{ task_id: "legacy", status: "running", name: "remind", payload: { text: "范围未确认" } }],
    count: 1,
  });
  renderPage();

  await screen.findByText(/当前服务不支持按 Bot 或群筛选/);
  expect(screen.queryByText("范围未确认")).toBeNull();
});

it("hides rows whose ownership conflicts with the verified task scope", async () => {
  api.fetchAgentTasks.mockResolvedValue({
    items: [
      { task_id: "matching", status: "running", bot_id: 10001, group_id: 0, user_id: 20001, payload: { text: "匹配范围" } },
      { task_id: "wrong-bot", status: "running", bot_id: 10002, group_id: 0, user_id: 20001, payload: { text: "错误 Bot" } },
    ],
    count: 2,
    total: 2,
    scope: { bot_id: 10001, group_id: 0 },
    open_tasks: 2,
    task_count: 2,
  });
  renderPage();

  await screen.findByText("匹配范围");
  expect(screen.queryByText("错误 Bot")).toBeNull();
  expect(screen.getByRole("alert").textContent).toContain("部分任务归属");
  expect(screen.getAllByRole("button", { name: "取消" })).toHaveLength(1);
  expect(screen.getByRole("button", { name: "未完成" })).toBeTruthy();
  expect(screen.queryByText("任务总数")).toBeNull();
  expect(screen.queryByRole("button", { name: "未完成 2" })).toBeNull();
  expect(screen.queryByText("第 1–2 条，共 2 条")).toBeNull();
});

it("switches state and paginates by resetting or increasing the server offset", async () => {
  const user = userEvent.setup();
  api.fetchAgentTasks.mockResolvedValue({
    items: [{
      task_id: "one",
      status: "running",
      name: "remind",
      payload: { text: "page one" },
      bot_id: 10001,
      group_id: 0,
      user_id: 20001,
    }],
    count: 1,
    total: 41,
    scope: { bot_id: 10001, group_id: 0 },
    open_tasks: 21,
    task_count: 60,
  });
  renderPage();

  await screen.findByText("page one");
  await user.click(screen.getByRole("button", { name: "下一页" }));
  await waitFor(() => expect(api.fetchAgentTasks).toHaveBeenLastCalledWith({
    botId: 10001,
    groupId: 0,
    limit: 20,
    offset: 20,
    state: "open",
  }));
  await user.click(screen.getByRole("button", { name: "已结束 39" }));
  await waitFor(() => expect(api.fetchAgentTasks).toHaveBeenLastCalledWith({
    botId: 10001,
    groupId: 0,
    limit: 20,
    offset: 0,
    state: "closed",
  }));
});

it("does not let invalid scope values enable or submit a cancel", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["agent-tasks", null, null, "open", 0, 20], {
    items: [{ task_id: "global-cache", status: "running", bot_id: 10001, group_id: 0, user_id: 20001 }],
    count: 1,
    total: 1,
    scope: { bot_id: null, group_id: null },
    open_tasks: 1,
    task_count: 1,
  });
  renderPage("/ai/tasks?tab=reminders&bot=1e4&group=-1", client);

  expect((await screen.findByRole("alert")).textContent).toContain("Bot QQ 和群号必须是有效的非负整数");
  expect(screen.queryByRole("button", { name: "取消" })).toBeNull();
  expect(screen.queryByText("global-cache")).toBeNull();
  expect(api.cancelAgentTask).not.toHaveBeenCalled();
  expect(api.fetchAgentTasks).not.toHaveBeenCalled();
});

function localDateTimeAfter(ms: number): string {
  const date = new Date(Date.now() + ms);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

it("creates a locally scheduled reminder only for a verified explicit bot and group scope", async () => {
  const user = userEvent.setup();
  renderPage();

  await user.click(await screen.findByRole("button", { name: "新建提醒" }));
  expect(screen.getByText("Bot 10001 · 私聊（群 0）")).toBeTruthy();
  await user.type(screen.getByLabelText("用户 QQ"), "20001");
  await user.type(screen.getByLabelText("提醒内容"), "  带伞  ");
  const when = localDateTimeAfter(60 * 60 * 1000);
  await user.type(screen.getByLabelText("提醒时间（本地时间）"), when);
  await user.click(screen.getByRole("button", { name: "创建提醒" }));

  await waitFor(() => expect(api.createAgentReminder.mock.calls[0]?.[0]).toEqual({
    botId: 10001,
    groupId: 0,
    userId: 20001,
    text: "带伞",
    runAt: Math.floor(new Date(when).getTime() / 1000),
  }));
  expect(await screen.findByText("已创建提醒；到期后会主动发送到所选群聊或私聊")).toBeTruthy();
});

it("hides reminder creation when bot or group is not explicitly selected", async () => {
  renderPage("/ai/tasks?tab=reminders&bot=10001");

  await waitFor(() => expect(api.fetchAgentTasks).toHaveBeenCalled());
  expect(screen.queryByRole("button", { name: "新建提醒" })).toBeNull();
});

it("rejects empty reminder text and times outside the next seven days", async () => {
  const user = userEvent.setup();
  renderPage();
  await user.click(await screen.findByRole("button", { name: "新建提醒" }));
  await user.type(screen.getByLabelText("用户 QQ"), "20001");
  await user.type(screen.getByLabelText("提醒时间（本地时间）"), localDateTimeAfter(8 * 24 * 60 * 60 * 1000));
  await user.click(screen.getByRole("button", { name: "创建提醒" }));

  expect(await screen.findByText("请填写有效的用户 QQ 和 1–200 字的提醒内容，并选择未来 7 天内的时间")).toBeTruthy();
  expect(api.createAgentReminder).not.toHaveBeenCalled();
});

it("shows the full reminder content after creation", async () => {
  const user = userEvent.setup({ delay: null });
  const fullText = "长".repeat(200);
  api.createAgentReminder.mockResolvedValue({
    task_id: "full-reminder",
    status: "pending",
    bot_id: 10001,
    group_id: 0,
    user_id: 20001,
    name: "reminder",
    payload: { text: fullText },
  });
  api.fetchAgentTasks.mockImplementation(async () => ({
    items: [{ task_id: "full-reminder", status: "pending", bot_id: 10001, group_id: 0, user_id: 20001, name: "reminder", payload: { text: fullText } }],
    count: 1,
    total: 1,
    scope: { bot_id: 10001, group_id: 0 },
    open_tasks: 1,
    task_count: 1,
  }));
  renderPage();
  await user.click(await screen.findByRole("button", { name: "新建提醒" }));
  await user.type(screen.getByLabelText("用户 QQ"), "20001");
  await user.type(screen.getByLabelText("提醒内容"), fullText);
  await user.type(screen.getByLabelText("提醒时间（本地时间）"), localDateTimeAfter(60 * 60 * 1000));
  await user.click(screen.getByRole("button", { name: "创建提醒" }));

  const rendered = await screen.findByText(fullText);
  expect(rendered.textContent).toBe(fullText);
  expect(rendered.getAttribute("title")).toBeNull();
});

it("shows the reminder creation failure reason", async () => {
  const user = userEvent.setup();
  api.createAgentReminder.mockRejectedValue(new Error("提醒服务拒绝了请求"));
  renderPage();
  await user.click(await screen.findByRole("button", { name: "新建提醒" }));
  await user.type(screen.getByLabelText("用户 QQ"), "20001");
  await user.type(screen.getByLabelText("提醒内容"), "带伞");
  await user.type(screen.getByLabelText("提醒时间（本地时间）"), localDateTimeAfter(60 * 60 * 1000));
  await user.click(screen.getByRole("button", { name: "创建提醒" }));

  expect(await screen.findByText("提醒服务拒绝了请求")).toBeTruthy();
});

it("clears reminder drafts and success feedback when the scope changes", async () => {
  const user = userEvent.setup();
  api.fetchAgentTasks.mockImplementation(async (params: { botId?: number | null; groupId?: number | null }) => ({
    items: [{
      task_id: "private-reminder",
      name: "reminder",
      status: "pending",
      bot_id: params.botId ?? 10001,
      group_id: params.groupId ?? 0,
      user_id: 20001,
      payload: { text: "已有提醒" },
    }],
    count: 1,
    total: 1,
    scope: { bot_id: params.botId ?? 10001, group_id: params.groupId ?? 0 },
    open_tasks: 1,
    task_count: 1,
  }));
  renderPage("/ai/tasks?tab=reminders&bot=10001&group=0", undefined, true);

  await user.click(await screen.findByRole("button", { name: "新建提醒" }));
  await user.type(screen.getByLabelText("用户 QQ"), "20001");
  await user.type(screen.getByLabelText("提醒内容"), "scope draft");
  await user.type(screen.getByLabelText("提醒时间（本地时间）"), localDateTimeAfter(60 * 60 * 1000));
  await user.click(screen.getByRole("button", { name: "创建提醒" }));
  await screen.findByText("已创建提醒；到期后会主动发送到所选群聊或私聊");

  await user.click(screen.getByRole("button", { name: "切换范围" }));
  await waitFor(() => expect(screen.queryByText("已创建提醒；到期后会主动发送到所选群聊或私聊")).toBeNull());
  await user.click(await screen.findByRole("button", { name: "新建提醒" }));
  expect((screen.getByLabelText("用户 QQ") as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("提醒内容") as HTMLTextAreaElement).value).toBe("");
  expect((screen.getByLabelText("提醒时间（本地时间）") as HTMLInputElement).value).toBe("");
});

it("shares the divider-only list and selected task detail styles", async () => {
  const user = userEvent.setup();
  renderPage();
  const list = await screen.findByRole("list", { name: "提醒任务列表" });
  expect(list.className).toContain("divide-[var(--surface-divider)]");
  expect(list.closest(".ai-task-list-plain")).toBeTruthy();
  expect(list.closest(".ai-task-list-plain")?.parentElement?.className).toContain("has-[>.ai-task-list-plain:first-child]:pt-0");
  expect(list.parentElement?.className.split(" ")).not.toContain("border");
  await user.click(within(list).getByRole("button", { name: "查看详情：私聊提醒" }));
  const detail = await screen.findByRole("region", { name: "任务详情" });
  // Geometry and conditional desktop edge are checked in the real-browser layout suite.
  expect(detail.classList.contains("ai-task-detail")).toBe(true);
  expect(detail.closest(".ai-task-detail-workspace")).not.toBeNull();
  const records = within(detail).getByRole("list", { name: "任务记录" });
  expect(records.closest(".ai-task-list-plain")).toBeNull();
  expect(within(records).getByRole("listitem").className).toContain("py-3");
  expect(within(detail).getByRole("button", {name:"返回列表"}).getAttribute("data-control-size")).toBe("sm");
  expect(within(detail).queryByRole("region", { name: "阶段耗时" })).toBeNull();
});
