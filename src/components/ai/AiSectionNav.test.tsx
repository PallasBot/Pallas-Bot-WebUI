// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { expect, it } from "vitest";
import { DraftProtectionProvider, useDraftProtection } from "@/components/DraftProtection";
import AiSectionNav from "./AiSectionNav";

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
  expect(screen.getByRole("link", { name: "记忆" }).getAttribute("aria-current")).toBe("page");
});
