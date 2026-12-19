// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import MemoryTimelineTab from "./MemoryTimelineTab";

const fetchTimeline = vi.hoisted(() => vi.fn());
vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchConversationKernelMemoryTimeline: fetchTimeline,
}));
vi.mock("@/components/ai/AiGovernanceScope", () => ({
  useAiGovernanceScope: () => ({ scope: { botId: 10001, groupId: 20002 }, botId: "10001", groupId: "20002" }),
}));

it("loads the memory flow and expands evidence", async () => {
  fetchTimeline.mockResolvedValue({
    items: [{
      id: "event:1",
      source: "audit",
      category: "observation",
      action: "accepted",
      bot_id: 10001,
      group_id: 20002,
      title: "喜欢明日方舟",
      summary: "喜欢明日方舟",
      time: 1700000000,
      metadata: { user_id: 42, count: 2, evidence: [{ user: 42, text: "我喜欢明日方舟", time: 1700000000 }] },
    }],
    count: 1,
    limit: 100,
  });
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><MemoryTimelineTab /></QueryClientProvider>);
  expect(await screen.findByText("喜欢明日方舟")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /喜欢明日方舟/ }));
  expect(screen.getByText(/我喜欢明日方舟/)).toBeTruthy();
  expect(fetchTimeline).toHaveBeenCalledWith({
    botId: 10001, groupId: 20002, category: "", query: "", limit: 100, changesOnly: true,
  });
});
