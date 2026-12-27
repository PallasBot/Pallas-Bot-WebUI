// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Bot } from "lucide-react";
import ChromeField from "./ChromeField";
import BotAccountCombobox from "./BotAccountCombobox";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Combobox } from "@/components/ui/combobox";

afterEach(cleanup);

it("removes a toolbar selector's visible prefix but preserves the accessible name", () => {
  render(<ChromeField label="账号" icon={Bot}>
    <Select value="one"><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="one">牛妹</SelectItem></SelectContent></Select>
  </ChromeField>);
  const group = screen.getByRole("group", { name: "账号" });
  expect(within(group).queryByText("账号")).toBeNull();
  const trigger = within(group).getByRole("combobox", { name: "账号" });
  expect(trigger.querySelector("svg[data-chrome-prefix-icon]")).toBeTruthy();
});

it("retains explicit names and form labels when requested", () => {
  render(<ChromeField showLabel label="发送通知的 Bot">
    <Combobox value="a" onValueChange={() => undefined} options={[{ value: "a", label: "牛妹" }]} ariaLabel="通知账号" />
  </ChromeField>);
  const group = screen.getByRole("group", { name: "发送通知的 Bot" });
  expect(within(group).getByText("发送通知的 Bot")).toBeTruthy();
  expect(within(group).getByRole("combobox", { name: "通知账号" })).toBeTruthy();
});

it("inherits the hidden field label for a combobox without its own name", () => {
  render(<ChromeField label="费用币种"><Combobox value="cny" onValueChange={() => undefined} options={[{ value: "cny", label: "CNY" }]} /></ChromeField>);
  expect(screen.getByRole("combobox", { name: "费用币种" })).toBeTruthy();
});

it("standalone Bot selector has its type icon before loading and after selection", () => {
  const options = [{ id: "123456", nickname: "牛妹" }];
  const { rerender } = render(<BotAccountCombobox bots={[]} loading value="" onValueChange={() => undefined} />);
  const selector = screen.getByRole("combobox", { name: "当前 Bot 账号" });
  expect(selector.querySelector("svg.lucide-bot[data-chrome-prefix-icon]")).toBeTruthy();
  expect(selector.getAttribute("aria-busy")).toBe("true");
  rerender(<BotAccountCombobox bots={options} value="123456" onValueChange={() => undefined} />);
  expect(selector.querySelector("span svg.lucide-bot")).toBeTruthy();
  expect(selector.textContent).toContain("牛妹");
  rerender(<BotAccountCombobox bots={options} value="999999" onValueChange={() => undefined} />);
  expect(selector.querySelector("svg.lucide-bot[data-chrome-prefix-icon]")).toBeTruthy();
  expect(selector.textContent).toContain("999999");
});
