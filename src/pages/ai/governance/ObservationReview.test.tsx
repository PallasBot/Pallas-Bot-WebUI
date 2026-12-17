// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ObservationReview } from "./ObservationReview";

const review = vi.hoisted(() => vi.fn());
vi.mock("@/api/agentPlatformApi", () => ({
  fetchObservations: async () => [{
    id: "a", version: 4, user: 3, content: "喜欢猫", kind: "person", status: "pending",
    confidence: 0.5, evidence: [{ user: 3, text: "我喜欢猫", time: 1 }],
  }],
  reviewObservation: review,
}));

it("reviews the displayed evidence in the selected group with its version", async () => {
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><ObservationReview bot={1} group={2} /></QueryClientProvider>);
  const section = within(screen.getByRole("region", { name: "群聊发现" }));
  expect(section.getByRole("heading", { name: "群聊发现" })).toBeTruthy();
  expect(section.queryByRole("button", { name: "群聊发现" })).toBeNull();
  expect(section.getByText("群 2")).toBeTruthy();
  expect(section.getByRole("combobox", { name: "筛选群聊发现" })).toBeTruthy();
  await user.click(await section.findByRole("button", { name: /喜欢猫.*人物偏好.*待确认/ }));
  expect(screen.getByText(/我喜欢猫/)).toBeTruthy();
  await user.click(screen.getByText("确认写入"));
  await waitFor(() => expect(review.mock.calls[0][0]).toMatchObject({
    bot_id: 1, group_id: 2, id: "a", version: 4, action: "confirm", content: "喜欢猫",
  }));
});
