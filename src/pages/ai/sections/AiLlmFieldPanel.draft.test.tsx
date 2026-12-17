// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, Link, Route, RouterProvider, Routes, useLocation, useSearchParams } from "react-router-dom";
import { MessagesSquare, Search } from "lucide-react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DraftProtectionProvider } from "@/components/DraftProtection";
import AiLlmFieldPanel from "@/pages/ai/sections/AiLlmFieldPanel";

const api = vi.hoisted(() => ({ fetchCommonConfig: vi.fn(), putCommonConfig: vi.fn() }));
vi.mock("@/api/console", () => api);

function LocationOutput() {
  const location = useLocation();
  return <output aria-label="location">{`${location.pathname}${location.search}`}</output>;
}

function DialogueRoute() {
  const [params] = useSearchParams();
  const isSession = params.get("panel") === "session";
  const isSearch = params.get("panel") === "search";
  return (
    <>
      <LocationOutput />
      <Link to="?panel=session&focus=field">keep this panel</Link>
      <Link to="?panel=arknights">leave session panel</Link>
      {isSearch ? (
        <AiLlmFieldPanel
          icon={Search}
          title="联网搜索"
          lead="搜索服务"
          detailKeys={["web_search_api_url"]}
          savedMessage="saved"
          navigationPanel="search"
          saveOnlyChanged
        />
      ) : isSession ? (
        <AiLlmFieldPanel
          icon={MessagesSquare}
          title="会话"
          lead="session settings"
          masterKey="llm_session_enabled"
          masterLabel="启用会话"
          detailKeys={[]}
          savedMessage="saved"
          showApplicationFeedback
          navigationPanel="session"
        />
      ) : <p>other panel</p>}
    </>
  );
}

function TestRoot() {
  return (
    <DraftProtectionProvider>
      <Routes>
        <Route path="/ai/config/dialogue" element={<DialogueRoute />} />
      </Routes>
    </DraftProtectionProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchCommonConfig.mockResolvedValue({
    fields: [{ name: "llm_session_enabled", kind: "bool", current: "true" }],
  });
  api.putCommonConfig.mockResolvedValue(undefined);
});

afterEach(cleanup);

it("allows same-panel query changes but confirms leaving a dirty query subpanel", async () => {
  const user = userEvent.setup();
  const router = createMemoryRouter([{ path: "*", element: <TestRoot /> }], {
    initialEntries: ["/ai/config/dialogue?panel=session"],
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("checkbox", { name: "启用会话" });
  await user.click(screen.getByRole("link", { name: "keep this panel" }));
  expect(screen.getByLabelText("location").textContent).toBe("/ai/config/dialogue?panel=session&focus=field");

  await user.click(screen.getByRole("checkbox", { name: "启用会话" }));
  await user.click(screen.getByRole("link", { name: "leave session panel" }));
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect(router.state.location.search).toBe("?panel=session&focus=field");

  // Return to baseline, make a new draft, and accept leaving it.
  await user.click(screen.getByRole("checkbox", { name: "启用会话" }));
  await user.click(screen.getByRole("checkbox", { name: "启用会话" }));
  await user.click(screen.getByRole("link", { name: "leave session panel" }));
  await user.click(await screen.findByRole("button", { name: "不保存并离开" }));
  await waitFor(() => expect(router.state.location.search).toBe("?panel=arknights"));
});

it("shows the returned runtime status for the session config helper", async () => {
  const user = userEvent.setup();
  api.fetchCommonConfig.mockResolvedValue({
    fields: [{ name: "llm_session_enabled", kind: "bool", current: "false" }],
  });
  api.putCommonConfig.mockResolvedValueOnce({
    application: { saved: true, runtime_status: "restart_required" },
  });
  const router = createMemoryRouter([{ path: "*", element: <TestRoot /> }], {
    initialEntries: ["/ai/config/dialogue?panel=session"],
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const toggle = await screen.findByRole("checkbox", { name: "启用会话" });
  await user.click(toggle);
  expect(await screen.findByText(/待保存 1 项/)).toBeTruthy();
  await user.click(await screen.findByRole("button", { name: "保存" }));
  expect(await screen.findByText("saved，重启后生效")).toBeTruthy();
  expect(screen.queryByText(/待保存/)).toBeNull();
  await user.click(toggle);
  expect(screen.queryByText("saved，重启后生效")).toBeNull();
});

it("protects search drafts and saves only changed search fields", async () => {
  const user = userEvent.setup();
  api.fetchCommonConfig.mockResolvedValue({
    fields: [
      { name: "web_search_api_url", label: "搜索服务地址", kind: "string", current: "" },
      { name: "tavily_api_key", kind: "string", secret: true, current: "stored-secret" },
      { name: "llm_session_enabled", kind: "bool", current: "true" },
    ],
  });
  const router = createMemoryRouter([{ path: "*", element: <TestRoot /> }], {
    initialEntries: ["/ai/config/dialogue?panel=search"],
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const address = await screen.findByRole("textbox");
  await user.type(address, "https://example.test/search");
  await user.click(screen.getByRole("link", { name: "leave session panel" }));
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect(router.state.location.search).toBe("?panel=search");
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledWith("llm", {
    web_search_api_url: "https://example.test/search",
  }));
});
