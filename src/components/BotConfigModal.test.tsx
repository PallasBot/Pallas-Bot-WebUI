// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import BotConfigModal from "@/components/BotConfigModal";
import type { BotConfigPublic } from "@/api/pallasTypes";

const put = vi.hoisted(() => vi.fn(async (_account: number, _body: unknown) => ({})));
vi.mock("@/api/fullConsole", () => ({ putBotConfig: put }));

const base: BotConfigPublic = {
  account: 10001, admins: [10002], auto_accept_friend: false, auto_accept_group: false,
  security: false, taken_name: {}, drunk: {}, disabled_plugins: [], community_roster_show_qq: true,
  persona: { seed: { baseline: "historic" }, seed_override: { tone: "gentle" } },
  account_profile_effective: { energy: -0.14, warmth: 0.16, mischief: 0.16, restraint: 0.15, source: "derived" },
};
beforeEach(() => put.mockClear());
afterEach(cleanup);
function open(config = base) {
  render(<BotConfigModal account={10001} isInit={false} initialConfig={config} plugins={[]} onClose={vi.fn()} onSaved={vi.fn()} />);
  return userEvent.setup();
}
async function save(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
  return put.mock.calls[0]?.[1] as unknown;
}
it("preserves original automatic profile and legacy seed when changing basic settings", async () => {
  const user = open();
  await user.click(screen.getByRole("checkbox", { name: "复读发送失败后屏蔽" }));
  await user.click(screen.getByRole("tab", { name: "账号人格" }));
  expect(screen.queryByText("表达基调")).toBeNull();
  expect(screen.getAllByRole("slider").every(el => (el as HTMLInputElement).disabled)).toBe(true);
  await user.click(screen.getByRole("button", { name: "手动调整" }));
  expect(screen.getAllByRole("slider").map(el => Number((el as HTMLInputElement).value))).toEqual([0, 0.2, 0.2, 0]);
  await user.click(screen.getByRole("button", { name: "恢复自动" }));
  expect(screen.getAllByRole("slider").map(el => Number((el as HTMLInputElement).value))).toEqual([-0.14, 0.16, 0.16, 0.15]);
  await user.click(screen.getByRole("tab", { name: "插件" }));
  await user.click(screen.getByRole("tab", { name: "基础与权限" }));
  expect((screen.getByRole("checkbox", { name: "复读发送失败后屏蔽" }) as HTMLInputElement).checked).toBe(true);
  expect(await save(user)).toEqual({ security: true, admins: [10002], auto_accept_friend: false, auto_accept_group: false,
    disabled_plugins: [], community_roster_show_qq: true });
});
it("allows explicit neutral manual profile and never sends seed_override", async () => {
  const user = open();
  await user.click(screen.getByRole("tab", { name: "账号人格" }));
  await user.click(screen.getByRole("button", { name: "手动调整" }));
  fireEvent.change(screen.getByRole("slider", { name: "亲和" }), { target: { value: "0" } });
  fireEvent.change(screen.getByRole("slider", { name: "调皮" }), { target: { value: "0" } });
  expect(await save(user)).toMatchObject({ persona: { account_profile: {
    energy: 0, warmth: 0, mischief: 0, restraint: 0, source: "manual",
  } } });
  expect((put.mock.calls[0]?.[1] as { persona: object }).persona).not.toHaveProperty("seed_override");
});
it("clears only manual profile when restoring automatic from persisted manual", async () => {
  const manual = { energy: 0.5, warmth: 0.2, mischief: 0, restraint: 0, source: "manual" as const };
  const user = open({ ...base, persona: { ...base.persona, account_profile: manual }, account_profile_effective: manual });
  await user.click(screen.getByRole("tab", { name: "账号人格" }));
  await user.click(screen.getByRole("button", { name: "恢复自动" }));
  expect(screen.getByText("保存后由 Bot 派生并回读气质")).toBeTruthy();
  expect(await save(user)).toMatchObject({ persona: { account_profile: null } });
  expect((put.mock.calls[0]?.[1] as { persona: object }).persona).toEqual({ account_profile: null });
});
