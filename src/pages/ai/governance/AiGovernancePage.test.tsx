// @vitest-environment jsdom
import { lazy, Suspense } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const fetchLlmPromptPreview = vi.fn().mockResolvedValue({
  preview_mode: true,
  decision_source: "preview_default",
  system_prompt: "人格\n\n本轮策略",
  sections: [
    { id: "persona", title: "人设", source: "persona", active: true, content: "人格" },
    { id: "turn_policy", title: "本轮策略", source: "turn_policy", active: true, content: "本轮策略" },
    { id: "memory", title: "记忆", source: "memory", active: false, content: "" },
  ],
});
const fetchLlmPromptOverrides = vi.fn().mockResolvedValue({});
const saveLlmPromptOverrides = vi.fn().mockResolvedValue({});
const tryLlmPrompt = vi.fn().mockResolvedValue({
  text: "可以，周末一起玩",
  model: "test-model",
  elapsed_ms: 321,
  test_call: true,
});

vi.mock("@/api/console", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/console")>()),
  fetchLlmPromptPreview,
  fetchLlmPromptOverrides,
  saveLlmPromptOverrides,
  tryLlmPrompt,
}));
vi.mock("@/components/ConsoleSetupGuard", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/layout/AppShell", async () => {
  const { DraftProtectionProvider } = await import("@/components/DraftProtection");
  return { default: () => <DraftProtectionProvider><Outlet /></DraftProtectionProvider> };
});
vi.mock("@/components/ai/AiGovernanceScopeFields", () => ({ default: () => <div /> }));

const App = lazy(() => import("@/App"));

function renderRoute(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{ path: "*", element: <Suspense fallback={null}><App /></Suspense> }],
    { initialEntries: [entry] },
  );
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, client, router };
}

describe("AiGovernancePage route", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("redirects the old governance URL to standalone reply diagnostics", async () => {
    renderRoute("/ai/governance");

    expect(await screen.findByRole("heading", { name: "回复诊断" }, { timeout: 10000 })).not.toBeNull();
    expect(screen.queryByRole("tab", { name: "回复画像" })).toBeNull();
  }, 15000);

  it("builds a scoped prompt preview and removes only the local preview section", async () => {
    const user = userEvent.setup();
    renderRoute("/ai/governance?bot=10001&group=20002&scene=group_chat");

    await user.type(await screen.findByRole("textbox", { name: "用户 QQ" }), "90003");
    await user.type(screen.getByRole("textbox", { name: "模拟消息" }), "明天一起打游戏吗？");
    await user.click(screen.getByRole("button", { name: "刷新本轮上下文" }));

    await waitFor(() => expect(fetchLlmPromptPreview).toHaveBeenCalledWith({
      botId: 10001,
      groupId: 20002,
      userId: 90003,
      queryText: "明天一起打游戏吗？",
    }));
    expect(await screen.findByText("本轮 Prompt 组装")).not.toBeNull();
    expect(screen.getAllByText("人格").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "从预览移除人设" }));
    await user.click(screen.getByRole("button", { name: "打开当前组装结果" }));
    const result = document.querySelector(".ai-governance-prompt-result");
    expect(result?.textContent).not.toContain("人格");
    expect(result?.textContent).toContain("本轮策略");
  });

  it("saves an edited prompt section for the current bot and group", async () => {
    const user = userEvent.setup();
    renderRoute("/ai/governance?bot=10001&group=20002&scene=group_chat");

    await user.type(await screen.findByRole("textbox", { name: "用户 QQ" }), "90003");
    await user.type(screen.getByRole("textbox", { name: "模拟消息" }), "明天一起打游戏吗？");
    await user.click(screen.getByRole("button", { name: "刷新本轮上下文" }));

    await user.click(await screen.findByRole("button", { name: "切换到本轮策略" }));
    const editor = await screen.findByRole("textbox", { name: "本轮策略覆盖内容" });
    await user.clear(editor);
    await user.type(editor, "新的本轮策略");
    await user.click(screen.getByRole("button", { name: "保存本轮策略覆盖" }));

    await waitFor(() => expect(saveLlmPromptOverrides).toHaveBeenCalledWith({
      botId: 10001,
      groupId: 20002,
      sections: { turn_policy: { mode: "replace", content: "新的本轮策略" } },
    }));
  });

  it("uses persona edits only for the local prompt, links the scoped group profile, and protects the draft on navigation", async () => {
    const user = userEvent.setup();
    const { router } = renderRoute("/ai/diagnostics?bot=10001&group=20002&scene=group_chat");
    const editor = await screen.findByRole("textbox", { name: "人设本轮内容" });
    const link = screen.getByRole("link", { name: "前往群聊人格" });
    expect(link.getAttribute("href")).toBe("/ai/config/persona?panel=group&bot=10001&group=20002&scene=group_chat");
    expect(screen.queryByRole("button", { name: "保存人设覆盖" })).toBeNull();
    await user.clear(editor);
    await user.type(editor, "仅本轮的人格");
    await user.click(screen.getByRole("button", { name: "打开当前组装结果" }));
    expect(document.querySelector(".ai-governance-prompt-result")?.textContent).toContain("仅本轮的人格");
    await user.click(screen.getByRole("button", { name: "回复流水线" }));
    await user.click(screen.getByRole("link", { name: "前往群聊人格" }));
    expect(await screen.findByText("有未保存的配置草稿")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "取消" }));
    expect(router.state.location.pathname).toBe("/ai/diagnostics");
    expect((screen.getByRole("textbox", { name: "人设本轮内容" }) as HTMLTextAreaElement).value).toBe("仅本轮的人格");
    expect(saveLlmPromptOverrides).not.toHaveBeenCalled();
  });

  it("does not issue a scoped persona link or fetch a preview for an invalid group", async () => {
    renderRoute("/ai/diagnostics?bot=10001&group=1e3&scene=group_chat");
    await screen.findByText("本轮 Prompt 组装");
    expect(screen.queryByRole("link", { name: "前往群聊人格" })).toBeNull();
    expect(fetchLlmPromptPreview).not.toHaveBeenCalled();
    expect(saveLlmPromptOverrides).not.toHaveBeenCalled();
  });

  it("calls the model only after an explicit try-answer action", async () => {
    const user = userEvent.setup();
    renderRoute("/ai/governance?bot=10001&group=20002&scene=group_chat");

    await user.type(await screen.findByRole("textbox", { name: "用户 QQ" }), "90003");
    await user.type(screen.getByRole("textbox", { name: "模拟消息" }), "明天一起打游戏吗？");
    await user.click(screen.getByRole("button", { name: "刷新本轮上下文" }));
    await user.click(await screen.findByRole("button", { name: "打开当前组装结果" }));
    await user.click(screen.getByRole("button", { name: "调用模型试答" }));

    await waitFor(() => expect(tryLlmPrompt).toHaveBeenCalledWith(expect.objectContaining({
      botId: 10001,
      groupId: 20002,
      userId: 90003,
      queryText: "明天一起打游戏吗？",
    })));
    expect(await screen.findByText("可以，周末一起玩")).not.toBeNull();
    expect(screen.getByText("未发送到群聊")).not.toBeNull();
  });

  it("does not send stale recalled context and keeps the last reply tied to its original inputs", async () => {
    const user = userEvent.setup();
    renderRoute("/ai/diagnostics?bot=10001&group=20002");
    const qq = await screen.findByRole("textbox", { name: "用户 QQ" });
    const message = screen.getByRole("textbox", { name: "模拟消息" });
    await user.type(qq, "90003");
    await user.type(message, "第一条消息");
    await user.click(screen.getByRole("button", { name: "刷新本轮上下文" }));
    await screen.findByText("已按消息召回");
    await user.type(message, "已修改");
    const run = screen.getByRole("button", { name: "调用模型试答" });
    expect((run as HTMLButtonElement).disabled).toBe(true);
    expect(tryLlmPrompt).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "刷新本轮上下文" }));
    await waitFor(() => expect((run as HTMLButtonElement).disabled).toBe(false));
    await user.click(run);
    expect(await screen.findByText("可以，周末一起玩")).not.toBeNull();
    await user.type(message, "再次修改");
    const result = screen.getByLabelText("模型试答结果");
    expect(within(result).getByText("第一条消息已修改")).not.toBeNull();
    expect(within(result).getByText(/仍显示上一次试答/)).not.toBeNull();
  });

  it("shows a readable failure in place and only retries after another click", async () => {
    const user = userEvent.setup();
    tryLlmPrompt.mockRejectedValueOnce({ isAxiosError: true, response: { status: 502, data: { detail: "raw-provider-detail" } } });
    renderRoute("/ai/diagnostics?bot=10001&group=20002");
    const qq = await screen.findByRole("textbox", { name: "用户 QQ" });
    await user.type(qq, "1e5");
    await user.type(screen.getByRole("textbox", { name: "模拟消息" }), "测一下");
    const run = screen.getByRole("button", { name: "调用模型试答" });
    expect((run as HTMLButtonElement).disabled).toBe(true);
    await user.clear(qq);
    await user.type(qq, "90003");
    await waitFor(() => expect((run as HTMLButtonElement).disabled).toBe(false));
    await user.click(run);
    const failure = await screen.findByRole("alert");
    expect(failure.textContent).toContain("模型请求失败");
    expect(failure.textContent).not.toContain("raw-provider-detail");
    expect(tryLlmPrompt).toHaveBeenCalledTimes(1);
    expect(screen.getByText("仅使用固定片段")).not.toBeNull();
    await user.click(run);
    expect(await screen.findByText("可以，周末一起玩")).not.toBeNull();
    expect(tryLlmPrompt).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("试答失败")).toBeNull();
  });

  it("shows one editable pipeline stage at a time and preserves drafts while switching", async () => {
    const user = userEvent.setup();
    renderRoute("/ai/governance?bot=10001&group=20002&scene=group_chat");

    await user.type(await screen.findByRole("textbox", { name: "用户 QQ" }), "90003");
    await user.type(screen.getByRole("textbox", { name: "模拟消息" }), "明天一起打游戏吗？");
    await user.click(screen.getByRole("button", { name: "刷新本轮上下文" }));

    const personaEditor = await screen.findByRole("textbox", { name: "人设本轮内容" });
    await user.clear(personaEditor);
    await user.type(personaEditor, "暂存的人设草稿");
    await user.click(screen.getByRole("button", { name: /切换到本轮策略/ }));

    expect(screen.queryByRole("textbox", { name: "人设本轮内容" })).toBeNull();
    expect(await screen.findByRole("textbox", { name: "本轮策略覆盖内容" })).not.toBeNull();

    await user.click(screen.getByRole("button", { name: /切换到人设/ }));
    expect((screen.getByRole("textbox", { name: "人设本轮内容" }) as HTMLTextAreaElement).value).toBe("暂存的人设草稿");
  });

  it("preserves unsaved drafts across refresh and marks the last snapshot accurately", async () => {
    const user = userEvent.setup();
    renderRoute("/ai/diagnostics?bot=10001&group=20002&scene=group_chat");

    const editor = await screen.findByRole("textbox", { name: "人设本轮内容" });
    await user.clear(editor);
    await user.type(editor, "我的草稿");
    const message = screen.getByRole("textbox", { name: "模拟消息" });
    await user.type(message, "第一条消息");
    expect(screen.getByText("固定片段预览")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "刷新本轮上下文" }));
    expect(await screen.findByText("已按消息召回")).not.toBeNull();
    expect((editor as HTMLTextAreaElement).value).toBe("我的草稿");
    await user.type(message, "改动");
    expect(screen.getByText("消息有变，待重新召回")).not.toBeNull();
    expect(saveLlmPromptOverrides).not.toHaveBeenCalled();
  });

  it("keeps the active stage title in one place", async () => {
    const user = userEvent.setup();
    renderRoute("/ai/governance?bot=10001&group=20002&scene=group_chat");

    await user.type(await screen.findByRole("textbox", { name: "用户 QQ" }), "90003");
    await user.type(screen.getByRole("textbox", { name: "模拟消息" }), "明天一起打游戏吗？");
    await user.click(screen.getByRole("button", { name: "刷新本轮上下文" }));

    const editor = screen.getByRole("main");
    expect(within(editor).getAllByRole("heading", { name: "人设" })).toHaveLength(1);
  });

  it("switches the main panel from pipeline editing to assembled prompt", async () => {
    const user = userEvent.setup();
    renderRoute("/ai/governance?bot=10001&group=20002&scene=group_chat");

    await user.type(await screen.findByRole("textbox", { name: "用户 QQ" }), "90003");
    await user.type(screen.getByRole("textbox", { name: "模拟消息" }), "明天一起打游戏吗？");
    await user.click(screen.getByRole("button", { name: "刷新本轮上下文" }));
    await user.click(await screen.findByRole("button", { name: "打开当前组装结果" }));

    expect(screen.queryByRole("textbox", { name: "人设本轮内容" })).toBeNull();
    expect(screen.getByRole("heading", { name: "当前组装结果" })).not.toBeNull();
  });
  it("protects a saved-scope override draft if the target group changes", async () => {
    const user = userEvent.setup();
    const { router } = renderRoute("/ai/governance?bot=10001&group=20002&scene=group_chat");
    const editor = await screen.findByRole("textbox", { name: "人设本轮内容" }, { timeout: 10000 });
    await user.clear(editor);
    await user.type(editor, "群 A 草稿");
    void router.navigate("/ai/diagnostics?bot=10001&group=20003&scene=group_chat");
    expect(await screen.findByText("有未保存的配置草稿")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "取消" }));
    expect(router.state.location.search).toContain("group=20002");
    expect((editor as HTMLTextAreaElement).value).toBe("群 A 草稿");
    expect(saveLlmPromptOverrides).not.toHaveBeenCalled();
  });

});
