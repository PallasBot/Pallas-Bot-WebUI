// @vitest-environment jsdom
import { lazy, Suspense } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/components/ConsoleSetupGuard", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/layout/AppShell", () => ({ default: () => <Outlet /> }));
vi.mock("@/pages/ai/AiObservationLayout", async () => {
  const { AiObservationScopeProvider } = await import("@/components/ai/AiObservationScopeContext");
  return { default: () => <AiObservationScopeProvider><Outlet /></AiObservationScopeProvider> };
});
vi.mock("@/pages/ai/AiHistoryPage", async () => {
  const { useAiObservationScope } = await import("@/components/ai/AiObservationScopeContext");
  return {
    default: () => {
      const location = useLocation();
      const { botId, groupId } = useAiObservationScope();
      return <div>{`${location.pathname}${location.search}|${botId}/${groupId}`}</div>;
    },
  };
});
vi.mock("@/pages/ai/governance/AiGovernancePage", () => ({
  default: () => <div className="gov-target">{`governance:${useLocation().pathname}${useLocation().search}`}</div>,
}));

vi.mock("@/pages/ai/AiGrowthWorkspace", () => ({
  default: ({ kind }: { kind: string }) => <div>{`${kind}:${useLocation().pathname}${useLocation().search}`}</div>,
}));

vi.mock("@/pages/ai/AiConfigPage", () => ({
  default: () => <div data-testid="config-location">{useLocation().search + useLocation().hash}</div>,
}));

vi.mock("@/pages/TasksWorkspacePage", () => ({
  default: () => <h1>任务工作区</h1>,
}));

const App = lazy(() => import("@/App"));
afterEach(cleanup);

function renderApp(initialEntry: string) {
  const router = createMemoryRouter(
    [{ path: "*", element: <Suspense fallback={null}><App /></Suspense> }],
    {
      initialEntries: [initialEntry],
    },
  );
  render(<RouterProvider router={router} />);
  return router;
}

it("retains only the account through the history redirect", async () => {
  renderApp("/ai/history?bot=10001&group=20002&scene=group_chat");

  expect(
    await screen.findByText(
      "/ai/session?bot=10001|10001/",
      {},
      { timeout: 10_000 },
    ),
  ).not.toBeNull();
});

it.each([
  "/ai/memory?view=people&bot=10001&group=20002&scene=group_chat#profile",
  "/ai/governance?tab=people&bot=10001&group=20002&scene=group_chat",
])("redirects %s to the independent People workspace", async (from) => {
  const router = renderApp(from);
  await waitFor(() => expect(router.state.location.pathname).toBe("/ai/people"));
  expect(router.state.location.hash).toBe(from.includes("#") ? "#profile" : "");
  const params = new URLSearchParams(router.state.location.search);
  expect(Object.fromEntries(params)).toEqual({
    bot: "10001", group: "20002", scene: "group_chat",
  });
});

it.each([["/ai/persona", "learning"], ["/ai/memory", "memory"], ["/ai/people", "people"]])("opens the separate growth workspace for %s", async (from, kind) => {
  renderApp(`${from}?bot=10001&group=20002&scene=group_chat`);
  expect(await screen.findByText(`${kind}:/ai/${kind}?bot=10001&group=20002&scene=group_chat`)).not.toBeNull();
});


it("replaces a bookmarked global config URL with its clean form", async () => {
  const router = renderApp("/ai/config/provider?panel=tasks&bot=10001&group=20002&scene=group_chat#models");
  const screenLocation = await screen.findByTestId("config-location");
  expect(screenLocation.textContent).toBe("?panel=tasks#models");
  expect(router.state.historyAction).toBe("REPLACE");
  expect(router.state.location.pathname).toBe("/ai/config/provider");
});

it("keeps a bookmarked group persona URL intact", async () => {
  const router = renderApp("/ai/config/persona?bot=10001&group=20002&scene=group_chat");
  const screenLocation = await screen.findByTestId("config-location");
  expect(screenLocation.textContent).toBe("?bot=10001&group=20002&scene=group_chat");
  expect(router.state.historyAction).toBe("POP");
});

it("replaces the legacy task URL and keeps its original query and hash", async () => {
  const search = "?tab=media&bot=42&group=0&request=req%20old&q=a%20b&q=c";
  const router = renderApp(`/ai/tasks${search}#detail`);
  expect(await screen.findByRole("heading", { name: "任务工作区" })).toBeTruthy();
  expect(router.state.location).toMatchObject({ pathname: "/tasks", search, hash: "#detail" });
  expect(router.state.historyAction).toBe("REPLACE");
});

it.each([
  ["/ai/governance?tab=memory&bot=42&group=99#records", "/ai/memory", "#records"],
  ["/ai/persona?bot=42&group=99#sample", "/ai/learning", "#sample"],
])("preserves anchor and scope through legacy route %s", async (from, pathname, hash) => {
  const router = renderApp(from);
  await waitFor(() => expect(router.state.location.pathname).toBe(pathname));
  expect(router.state.location.hash).toBe(hash);
  expect(new URLSearchParams(router.state.location.search).get("bot")).toBe("42");
  expect(new URLSearchParams(router.state.location.search).get("group")).toBe("99");
});
