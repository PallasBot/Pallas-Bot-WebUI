// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigationType } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import MediaPage from "./MediaPage";

vi.mock("@/components/ai/AiConfigChromeTools", () => ({ AiConfigPageActions: () => null }));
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
