// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Bot } from "lucide-react";
import ChromeField from "./ChromeField";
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
