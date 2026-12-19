// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import GroupPersonaSection from "./GroupPersonaSection";
import BasePromptGovernanceSection from "./BasePromptGovernanceSection";

const api = vi.hoisted(() => ({
  fetchLlmPromptOverrides: vi.fn(),
  fetchLlmPromptPreview: vi.fn(),
  postBasePromptContent: vi.fn(),
}));
vi.mock("@/api/console", () => api);
vi.mock("@/components/ai/AiGovernanceScope", () => ({
  useAiGovernanceScope: () => ({ scope: { botId: 10001, groupId: 20002 } }),
}));
vi.mock("@/components/ai/AiGovernanceScopeFields", () => ({ default: () => <div>范围选择</div> }));
vi.mock("@/components/DraftProtection", () => ({ useDraftProtection: () => undefined }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
function mount(component: ReactNode) {
  return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
    <MemoryRouter>{component}</MemoryRouter>
  </QueryClientProvider>);
}

it.each([
  [undefined, "沿用全局"],
  ["append", "本群补充"],
  ["replace", "本群替换"],
  ["disable", "本群已停用"],
])("renders saved group persona mode %s with the common outlined status badge", async (mode, label) => {
  api.fetchLlmPromptOverrides.mockResolvedValue(mode ? { persona: { mode, content: "内容" } } : {});
  api.fetchLlmPromptPreview.mockResolvedValue({ sections: [] });
  mount(<GroupPersonaSection visible />);
  const badge = await screen.findByText(label, { exact: true });
  expect(badge.classList.contains("badge--outline")).toBe(true);
  expect(badge.getAttribute("role")).toBe("status");
});

it.each([[false, "使用内置"], [true, "自定义已启用"]])("uses the same badge for default persona (%s)", async (enabled, label) => {
  api.postBasePromptContent.mockResolvedValue({enabled,mode:"append",text:"",versions:[]});
  mount(<BasePromptGovernanceSection />);
  const badge = await screen.findByText(label, {exact:true});
  expect(badge.classList.contains("badge--outline")).toBe(true);
});


it("shows the Bot baseline separately from the draft in replacement mode", async () => {
  api.postBasePromptContent.mockResolvedValue({
    enabled: true, mode: "replace", text: "自定义", builtin_text: "只读原文",
  });
  mount(<BasePromptGovernanceSection />);
  fireEvent.click(await screen.findByText("内置基础提示词", { exact: true }));
  const original = screen.getByText("只读原文");
  expect(original.closest("details")?.open).toBe(true);
  const editor = screen.getByRole("textbox", { name: "自定义基础提示词" });
  expect((editor as HTMLTextAreaElement).value).toBe("自定义");
  fireEvent.change(editor, { target: { value: "牛 👩‍💻\n abc" } });
  expect(screen.getByText("5 字")).not.toBeNull();
  expect(original.textContent).toBe("只读原文");
});

it("distinguishes an older Bot from an empty built-in prompt", async () => {
  api.postBasePromptContent.mockResolvedValue({ enabled: false, mode: "append", text: "" });
  mount(<BasePromptGovernanceSection />);
  expect(await screen.findByText(/当前 Bot 版本不支持在此读取内置正文/)).not.toBeNull();
});
