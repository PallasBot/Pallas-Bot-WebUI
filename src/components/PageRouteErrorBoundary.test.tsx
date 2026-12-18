// @vitest-environment jsdom
import { useEffect, useState } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import PageRouteErrorBoundary from "./PageRouteErrorBoundary";
import RouteRecoveryPage from "./RouteRecoveryPage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const rawError = "private token: rejected test credentials";

function FailingView(): never {
  throw new Error(rawError);
}

it("contains unexpected page failures and recovers through navigation without exposing raw details", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  function Workspace() {
    const location = useLocation();
    return (
      <>
        <nav>Shell remains mounted</nav>
        <PageRouteErrorBoundary>
          {location.pathname === "/" ? <p>仪表盘内容</p> : <FailingView />}
        </PageRouteErrorBoundary>
      </>
    );
  }
  const router = createMemoryRouter([{ path: "*", element: <Workspace /> }], { initialEntries: ["/charts"] });
  render(<RouterProvider router={router} />);
  const heading = await screen.findByRole("heading", { name: "页面加载异常" });
  expect(document.activeElement).toBe(heading);
  expect(screen.queryByText(rawError)).toBeNull();
  expect(screen.getByRole("navigation")).not.toBeNull();
  expect(screen.getByRole("button", { name: "重新加载" })).not.toBeNull();
  await userEvent.click(screen.getByRole("link", { name: "返回仪表盘" }));
  expect(await screen.findByText("仪表盘内容")).not.toBeNull();
  expect(router.state.location.pathname).toBe("/");
  expect(screen.queryByRole("heading", { name: "页面加载异常" })).toBeNull();
});

it("does not remount healthy route editors when query parameters change", async () => {
  const mount = vi.fn();
  function Editor() {
    const [draft, setDraft] = useState("");
    useEffect(() => { mount(); }, []);
    return <input aria-label="编辑器" value={draft} onChange={e => setDraft(e.currentTarget.value)} />;
  }
  const router = createMemoryRouter([{ path: "*", element: <PageRouteErrorBoundary><Editor /></PageRouteErrorBoundary> }], {
    initialEntries: ["/charts?tab=one"],
  });
  render(<RouterProvider router={router} />);
  await userEvent.type(screen.getByRole("textbox", { name: "编辑器" }), "未保存");
  await act(() => router.navigate("/charts?tab=two"));
  expect((screen.getByRole("textbox", { name: "编辑器" }) as HTMLInputElement).value).toBe("未保存");
  expect(mount).toHaveBeenCalledTimes(1);
});

it("provides a safe standalone route errorElement for failures above the page boundary", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const router = createMemoryRouter([
    { path: "/failure", element: <FailingView />, errorElement: <RouteRecoveryPage standalone /> },
    { path: "/", element: <p>仪表盘内容</p> },
  ], { initialEntries: ["/failure"] });
  render(<RouterProvider router={router} />);
  expect(await screen.findByRole("heading", { name: "页面加载异常" })).not.toBeNull();
  expect(screen.queryByText(rawError)).toBeNull();
  await userEvent.click(screen.getByRole("link", { name: "返回仪表盘" }));
  expect(await screen.findByText("仪表盘内容")).not.toBeNull();
});
