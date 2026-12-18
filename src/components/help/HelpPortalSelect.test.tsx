// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HelpPortalSelect from "./HelpPortalSelect";

afterEach(cleanup);

it("retains the complete selected label and keeps long custom options readable", () => {
  const value = "very-long-custom-group-id-for-overflow-test";
  const label = "非常长的自定义帮助分组名称";
  const onValueChange = vi.fn();
  render(<HelpPortalSelect value={value} options={[{value, label}]} onValueChange={onValueChange} />);
  const trigger = screen.getByRole("combobox");
  expect(trigger.getAttribute("title")).toBe(label);
  fireEvent.click(trigger);
  const option = screen.getByRole("button", { name: new RegExp(label) });
  expect(option.textContent).toContain(value);
  expect(option.querySelector("[class*='overflow-wrap:anywhere']")).toBeTruthy();
  fireEvent.click(option);
  expect(onValueChange).toHaveBeenCalledWith(value);
});
