// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import AiChatBudgetUsage from "./AiChatBudgetUsage";

const api = vi.hoisted(() => ({ fetchLlmChatBudgetUsage: vi.fn() }));
vi.mock("@/api/consoleApi", () => api);
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it("renders an actual progress indicator only for a positive configured cap", async () => {
  api.fetchLlmChatBudgetUsage.mockResolvedValue({day:"2026-12-18",calls_used:1834,calls_limit:0,tokens_used:4374217,tokens_limit:5000000});
  render(<QueryClientProvider client={new QueryClient()}><AiChatBudgetUsage/></QueryClientProvider>);
  const card = await screen.findByRole("region", {name:"智能对话今日用量"});
  expect(within(card).getByText("1,834")).toBeTruthy();
  expect(within(card).getByText("4,374,217")).toBeTruthy();
  expect(within(card).getByText("不限")).toBeTruthy();
  expect(within(card).queryByRole("progressbar", {name:"调用次数"})).toBeNull();
  expect(within(card).getByRole("progressbar", {name:"总 Token"}).getAttribute("aria-valuemax")).toBe("5000000");
});
