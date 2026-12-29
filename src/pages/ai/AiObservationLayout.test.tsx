// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { useRegisterAiObservationChrome } from "@/components/ai/AiObservationChromeContext";
import { useAiObservationScope } from "@/components/ai/AiObservationScopeContext";
import AiObservationLayout from "./AiObservationLayout";

afterEach(cleanup);

vi.mock("@/components/ai/AiObservationChromeTools", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/components/ai/AiObservationChromeTools")>(),
  default: ({ inline }: { inline?: boolean }) => <div data-testid={inline ? "inline-tools" : "separate-tools"} />,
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

  expect(await screen.findByText("/ai/session?bot=10001|10001/")).not.toBeNull();
  expect(screen.queryByRole("navigation", { name: "AI 观测导航" })).toBeNull();
});

it("puts task tabs and refresh in the pinned chrome without runtime navigation", () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/ai/tasks?bot=10001&group=20002&tab=turns"]}>
        <Routes>
          <Route path="/ai" element={<AiObservationLayout />}>
            <Route path="tasks" element={<ScopeLocationProbe />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect(screen.getByRole("heading", { name: "任务" })).not.toBeNull();
  expect(screen.queryByRole("navigation", { name: "运行分区" })).toBeNull();
  expect(screen.queryByText("媒体任务、聊天回合与 AI 提醒")).toBeNull();
  const tabs = screen.getByRole("tablist", { name: "任务类型" });
  expect(tabs.closest(".page-viewport__body")).toBeNull();
  expect(screen.getByRole("button", { name: "刷新" }).closest(".page-viewport__body")).toBeNull();
  expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual(["媒体任务", "聊天回合", "复读记录", "AI 提醒"]);
  expect(screen.getByRole("tab", { name: "聊天回合" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByRole("banner").contains(screen.getByTestId("inline-tools"))).toBe(true);
  expect(screen.getByRole("banner").contains(screen.getByRole("button", { name: "刷新" }))).toBe(false);
  expect(screen.queryByTestId("separate-tools")).toBeNull();
});

it("places the log source beside the title and refresh beside runtime navigation", () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/ai/logs?kind=celery-fast"]}>
        <Routes><Route path="/ai" element={<AiObservationLayout />}><Route path="logs" element={<div>日志内容</div>} /></Route></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const nav = screen.getByRole("navigation", { name: "运行分区" });
  expect(nav.textContent).not.toContain("任务");
  expect(nav.parentElement?.contains(screen.getByRole("button", { name: "刷新" }))).toBe(true);
  expect(screen.getByRole("banner").contains(screen.getByTestId("inline-tools"))).toBe(true);
  expect(screen.getByRole("banner").contains(screen.getByRole("button", { name: "刷新" }))).toBe(false);
  expect(screen.queryByTestId("separate-tools")).toBeNull();
});


const exportAction = <button>导出</button>;
const refreshAction = vi.fn();

function StatisticsChromeProbe() {
  useRegisterAiObservationChrome({ trailing: exportAction, onRefresh: refreshAction });
  return <div>内容</div>;
}

it.each(["overview", "statistics"])("keeps the date toolbar and page-specific actions for %s", (section) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/ai/${section}`]}>
        <Routes><Route path="/ai" element={<AiObservationLayout />}><Route path={section} element={<StatisticsChromeProbe />} /></Route></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  if (section === "overview") {
    const nav = screen.getByRole("navigation", { name: "运行分区" });
    expect(nav.textContent).toBe("运行概览运行日志");
  }
  const header = screen.getByRole("banner");
  expect(header.contains(screen.getByRole("button", { name: "导出" }))).toBe(true);
  expect(screen.getByTestId("separate-tools")).not.toBeNull();
  const refresh = screen.getByRole("button", { name: "刷新" });
  expect(header.contains(refresh)).toBe(section === "statistics");
  expect(refresh.textContent).toBe(section === "overview" ? "刷新" : "");
  refreshAction.mockClear();
  fireEvent.click(refresh);
  expect(refreshAction).toHaveBeenCalledOnce();
});
