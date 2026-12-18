// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import App from "@/App";

vi.mock("@/components/ConsoleSetupGuard", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/layout/AppShell", () => ({ default: () => <><nav>导航</nav><Outlet /></> }));
vi.mock("@/pages/HomePage", () => ({ default: () => <p>仪表盘内容</p> }));
afterEach(cleanup);

it("shows a localized not-found page within the guarded console without redirecting unknown URLs", async () => {
  const router = createMemoryRouter([{ path: "*", element: <App /> }], {
    initialEntries: ["/missing-resource?token=do-not-display"],
  });
  render(<RouterProvider router={router} />);
  expect(await screen.findByRole("heading", { name: "页面不存在" })).not.toBeNull();
  expect(screen.getByRole("navigation")).not.toBeNull();
  expect(screen.queryByText(/do-not-display/)).toBeNull();
  expect(router.state.location.pathname).toBe("/missing-resource");
  expect(screen.queryByRole("button", { name: "重新加载" })).toBeNull();
  await userEvent.click(screen.getByRole("link", { name: "返回仪表盘" }));
  expect(await screen.findByText("仪表盘内容")).not.toBeNull();
  expect(router.state.location.pathname).toBe("/");
});
