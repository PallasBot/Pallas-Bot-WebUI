// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import PluginConfigFormSection from "./PluginConfigFormSection";

afterEach(cleanup);

it("reopens collapsed settings on every router anchor visit without remounting an open form", async () => {
  const user = userEvent.setup();
  const form = (revealKey?: string) => (
    <PluginConfigFormSection title="安装与运行" defaultOpen={false} revealKey={revealKey}>
      <input aria-label="配置草稿" defaultValue="" />
    </PluginConfigFormSection>
  );
  const view = render(form());
  expect(screen.queryByRole("textbox", { name: "配置草稿" })).toBeNull();
  view.rerender(form("first"));
  const draft = screen.getByRole("textbox", { name: "配置草稿" }) as HTMLInputElement;
  await user.type(draft, "未保存");
  view.rerender(form("second"));
  expect(screen.getByRole("textbox", { name: "配置草稿" })).toBe(draft);
  expect(draft.value).toBe("未保存");
  await user.click(screen.getByRole("button", { name: "收起安装与运行" }));
  expect(screen.queryByRole("textbox", { name: "配置草稿" })).toBeNull();
  view.rerender(form("third"));
  expect(screen.getByRole("textbox", { name: "配置草稿" })).not.toBeNull();
});
