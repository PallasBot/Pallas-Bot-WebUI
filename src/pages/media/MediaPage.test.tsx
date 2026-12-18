// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigationType } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import MediaPage from "./MediaPage";

vi.mock("@/components/ai/AiConfigChromeTools", () => ({ AiConfigPageActions: ({ trailing }: { trailing: ReactNode }) => trailing }));
vi.mock("@/pages/ai/sections/AiConfigMediaSection", () => ({ default: () => <p>媒体内容</p> }));
vi.mock("@/utils/preserveShellScroll", () => ({ preserveShellMainScroll: (update: () => void) => update() }));

afterEach(cleanup);

function LocationProbe() {
  const location = useLocation();
  const type = useNavigationType();
  return <output data-testid="location">{location.search}:{type}</output>;
}

it("uses the same responsive section navigator and preserves query and replace semantics", async () => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={["/media?panel=runtime&scope=kept"]}>
    <MediaPage /><LocationProbe />
  </MemoryRouter>);
  expect(screen.getByRole("link", { name: "媒体服务" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("combobox", { name: "媒体配置分区" }).textContent).toContain("媒体服务");
  await user.click(screen.getByRole("link", { name: "媒体资产" }));
  expect(screen.getByTestId("location").textContent).toBe("?panel=assets&scope=kept:REPLACE");
  expect(screen.getByRole("combobox", { name: "媒体配置分区" }).textContent).toContain("媒体资产");
});

it("links relevant media capabilities to the correct log source and keeps draw on Bot logs", () => {
  for (const [panel, target] of [
    ["service", "/ai/logs"], ["sing", "/ai/logs?kind=celery-media"], ["tts", "/ai/logs?kind=celery-media"],
    ["ncm", "/ai/logs?kind=celery-fast"], ["draw", "/logs"], ["assets", "/ai/logs"],
  ]) {
    const view = render(<MemoryRouter initialEntries={[`/media?panel=${panel}`]}><MediaPage /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "运行日志" }).getAttribute("href")).toBe(target);
    view.unmount();
  }
});
