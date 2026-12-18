// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import SplitSelectionButton from "./SplitSelectionButton";

afterEach(cleanup);
it("separates the primary action from the menu and selects the current option accessibly", async () => {
  const user = userEvent.setup();
  const primary = vi.fn();
  function Fixture() {
    const [value, setValue] = useState("token");
    return <SplitSelectionButton label="统计分类" value={value}
      options={[{value:"token",label:"用量"},{value:"cost",label:"费用"}]}
      onPrimary={primary} onValueChange={setValue} />;
  }
  render(<Fixture />);
  await user.click(screen.getByRole("button", {name:"用量，返回顶部"}));
  expect(primary).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("menu")).toBeNull();
  const arrow = screen.getByRole("button", {name:"切换统计分类"});
  arrow.focus();
  await user.keyboard("{Enter}");
  const menu = await screen.findByRole("menu");
  expect(within(menu).getByRole("menuitemradio", {name:"用量"}).getAttribute("aria-checked")).toBe("true");
  await user.click(within(menu).getByRole("menuitemradio", {name:"费用"}));
  expect(screen.getByRole("button", {name:"费用，返回顶部"})).toBeTruthy();
  expect(primary).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("menu")).toBeNull();
});
