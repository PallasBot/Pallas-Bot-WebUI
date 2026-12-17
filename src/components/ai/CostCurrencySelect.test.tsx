// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import CostCurrencySelect from "./CostCurrencySelect";

afterEach(cleanup);
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
HTMLElement.prototype.scrollIntoView = vi.fn();

it("renders a symbol and currency code without changing the saved value", async () => {
  const onValueChange = vi.fn();
  render(<CostCurrencySelect value="CNY" onValueChange={onValueChange} />);
  const trigger = screen.getByRole("combobox", { name: "费用币种" });
  expect(trigger.textContent).toContain("¥");
  expect(trigger.querySelector('span[aria-hidden="true"]')?.getAttribute("style")).toContain("var(--accent)");
  expect(trigger.textContent).toContain("CNY");
  expect(trigger.textContent).not.toContain("人民币");
  expect(onValueChange).not.toHaveBeenCalled();
  await userEvent.setup().click(trigger);
  await userEvent.setup().click(screen.getByRole("option", { name: "USD" }));
  expect(onValueChange).toHaveBeenCalledWith("USD");
});

it("retains an existing unknown code and supports clearing it", async () => {
  const onValueChange = vi.fn();
  render(<CostCurrencySelect value="GBP" onValueChange={onValueChange} />);
  const trigger = screen.getByRole("combobox", { name: "费用币种" });
  expect(trigger.textContent).toBe("GBP");
  await userEvent.setup().click(trigger);
  await userEvent.setup().click(screen.getByRole("option", { name: "未设置" }));
  expect(onValueChange).toHaveBeenCalledWith("");
});

it("limits statistics options to actual recorded currencies, including unknown codes", async () => {
  const onValueChange = vi.fn();
  render(<CostCurrencySelect value="CNY" onValueChange={onValueChange} availableCurrencies={["CNY", "币种未标注"]} />);
  await userEvent.setup().click(screen.getByRole("combobox", { name: "费用币种" }));
  expect(screen.queryByRole("option", { name: "USD" })).toBeNull();
  expect(screen.queryByRole("option", { name: "未设置" })).toBeNull();
  await userEvent.setup().click(screen.getByRole("option", { name: "币种未标注" }));
  expect(onValueChange).toHaveBeenCalledWith("币种未标注");
});
