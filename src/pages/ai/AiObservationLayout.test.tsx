// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { useAiObservationScope } from "@/components/ai/AiObservationScopeContext";
import AiObservationLayout from "./AiObservationLayout";

vi.mock("@/components/ai/AiObservationChromeTools", () => ({
  AiObservationPageActions: () => null,
  default: () => null,
}));

function ScopeLocationProbe() {
  const location = useLocation();
  const { botId, groupId } = useAiObservationScope();
  return <div>{`${location.pathname}${location.search}|${botId}/${groupId}`}</div>;
}

it("reads observation scope from the deep link without duplicating the shell navigation", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={["/ai/session?bot=10001&group=20002&scene=group_chat"]}
      >
        <Routes>
          <Route path="/ai" element={<AiObservationLayout />}>
            <Route path="session" element={<ScopeLocationProbe />} />
            <Route path="tasks" element={<ScopeLocationProbe />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect(await screen.findByText("/ai/session?bot=10001&group=20002&scene=group_chat|10001/20002")).not.toBeNull();
  expect(screen.queryByRole("navigation", { name: "AI 观测导航" })).toBeNull();
});
