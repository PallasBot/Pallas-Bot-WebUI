// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { DraftProtectionProvider, useDraftProtection } from "@/components/DraftProtection";
import AiSectionNav from "./AiSectionNav";
import { useNavigate } from "react-router-dom";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Workspace() {
  const location = useLocation();
  const activeId = location.pathname === "/memory" ? "memory" : "models";
  useDraftProtection(activeId === "models");
  return <AiSectionNav ariaLabel="配置分区" activeId={activeId} items={[
    { id: "models", label: "模型", to: "/models" },
    { id: "memory", label: "记忆", to: "/memory?bot=10001&group=20002#affect" },
  ]} />;
}

it("exposes real scoped links and keeps the selected route when cancelling a dirty transition", async () => {
  const router = createMemoryRouter([{ path: "*", element: <DraftProtectionProvider><Workspace /></DraftProtectionProvider> }], { initialEntries: ["/models"] });
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
  const user = userEvent.setup();
  expect(screen.getByRole("link", { name: "模型" }).getAttribute("aria-current")).toBe("page");
  const next = screen.getByRole("link", { name: "记忆" });
  expect(next.getAttribute("href")).toBe("/memory?bot=10001&group=20002#affect");
  await user.click(next);
  await user.click(await screen.findByRole("button", { name: "取消" }));
  expect(router.state.location.pathname).toBe("/models");
  expect(screen.getByRole("link", { name: "模型" }).getAttribute("aria-current")).toBe("page");
  await user.click(next);
  await user.click(await screen.findByRole("button", { name: "不保存并离开" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/memory"));
  expect(router.state.location.hash).toBe("#affect");
  await waitFor(() => expect(screen.getByRole("link", { name: "记忆" }).getAttribute("aria-current")).toBe("page"));
});

it("shows the active tool subpage and does not send its main action back to the catalog", async () => {
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  function ToolWorkspace() {
    const location = useLocation();
    const navigate = useNavigate();
    const activeId = location.pathname === "/tools" ? "tools" : "models";
    return <AiSectionNav ariaLabel="配置分区" activeId={activeId} items={[
      { id: "models", label: "模型", to: "/models" },
      { id: "tools", label: "工具", to: "/tools" },
    ]} splitItem={{
      id: "tools", label: "工具分区", value: new URLSearchParams(location.search).get("panel") ?? "catalog",
      options: [{ value: "catalog", label: "工具目录" }, { value: "search", label: "联网搜索" }],
      primaryHref: "/tools?panel=catalog", onValueChange: panel => navigate(`/tools?panel=${panel}`),
    }} />;
  }
  const router = createMemoryRouter([{ path: "*", element: <ToolWorkspace /> }], { initialEntries: ["/models"] });
  render(<RouterProvider router={router} />);
  const user = userEvent.setup();
  const nav = screen.getByRole("navigation", { name: "配置分区" });
  await user.click(within(nav).getByRole("link", { name: "工具" }));
  expect(within(nav).getByRole("button", { name: "工具目录，返回顶部" }).getAttribute("aria-current")).toBe("page");
  const arrow = within(nav).getByRole("button", { name: "切换工具分区" });
  await user.click(arrow);
  await user.click(await screen.findByRole("menuitemradio", { name: "联网搜索" }));
  expect(within(nav).getByRole("button", { name: "联网搜索，返回顶部" })).toBeTruthy();
  expect(within(nav).getByRole("group", { name: "工具分区" }).hasAttribute("data-pointer-focus")).toBe(true);
  await user.click(within(nav).getByRole("button", { name: "联网搜索，返回顶部" }));
  expect(router.state.location.search).toBe("?panel=search");
  expect(scroll).toHaveBeenCalledWith(0, 0);
  const group = within(nav).getByRole("group", { name: "工具分区" });
  arrow.focus();
  await user.keyboard("{Enter}");
  expect(group.hasAttribute("data-pointer-focus")).toBe(false);
  await user.keyboard("{Escape}");
  expect(router.state.location.search).toBe("?panel=search");
});
