// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import UpdatePage from "@/pages/UpdatePage";

vi.mock("@/api/uiPreferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/uiPreferences")>()),
  fetchMiSansStatus: vi.fn(async () => ({ status: "ready" })),
}));

const api = vi.hoisted(() => ({
  status: vi.fn(),
  save: vi.fn(),
  confirm: vi.fn(),
  run: vi.fn(),
}));
vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchUpdateApplyJobActive: vi.fn(async () => null),
  fetchUpdateCheckAll: vi.fn(async () => ({ webui: {}, bot: {}, plugins: [] })),
  fetchWebuiAutoUpdateStatus: api.status,
  postWebuiAutoUpdateRunOnce: api.run,
  fetchInstances: vi.fn(async () => ({ nonebot_bots: [], db_bot_configs: [], bot_profiles: {} })),
}));
vi.mock("@/api/console", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/console")>()),
  fetchAiInstallStatus: vi.fn(async () => ({})),
  fetchPluginConfig: vi.fn(async () => ({ fields: [] })),
  putPluginConfig: api.save,
}));
vi.mock("@/hooks/useConsoleConfirm", () => ({
  useConsoleConfirm: () => ({ confirm: api.confirm, confirmDialog: null }),
}));
vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: new Set<number>() }),
}));
vi.mock("@/components/BotGitUpdatePanel", () => ({ default: () => null }));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: vi.fn() }));

function state(enabled = true, policy = "compatible") {
  return {
    webui: { enabled: true, last_check_result: "up_to_date", last_check_at: 1797570000 },
    bot: { enabled: false, last_check_result: "failed", last_check_at: 1797570000 },
    plugins: { enabled, policy, skip_locked: true, backup: true, last_check_result: "skipped", skip_reason: "locked_or_policy", last_check_at: 1797570000 },
    schedule_mode: "interval", interval_hours: 6, notify_superusers: true,
  };
}
function mount() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/update?tab=auto"]}><UpdatePage /></MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  api.status.mockResolvedValue(state());
  api.save.mockResolvedValue({});
  api.confirm.mockResolvedValue(false);
});
afterEach(cleanup);

it("direct entry compares all three saved policies and preserves only the existing policy write", async () => {
  const user = userEvent.setup();
  mount();
  const compatible = await screen.findByRole("radio", { name: "兼容更新" }) as HTMLInputElement;
  await waitFor(() => expect(compatible.disabled || compatible.matches(":disabled")).toBe(false));
  expect(compatible.checked).toBe(true);
  expect(screen.getByText("已锁定或不符合策略")).toBeTruthy();
  expect(screen.getByText("已是最新")).toBeTruthy();
  expect(screen.getByText("失败")).toBeTruthy();
  const patch = screen.getByRole("radio", { name: "仅补丁" }) as HTMLInputElement;
  api.status.mockResolvedValue(state(true, "patch"));
  await user.click(patch);
  await waitFor(() => expect(patch.checked).toBe(true));
  expect(api.save).toHaveBeenCalledExactlyOnceWith("pb_webui", { pallas_plugins_auto_update_policy: "patch" });
  await user.click(screen.getByRole("button", {name: "立即检查并应用"}));
  expect(api.confirm).toHaveBeenCalledTimes(1);
  expect(api.run).not.toHaveBeenCalled();
});
it("keeps policy disabled when plugin auto update is off and does not write on click", async () => {
  api.status.mockResolvedValue(state(false));
  const user = userEvent.setup();
  mount();
  const radio = await screen.findByRole("radio", { name: "仅检查" }) as HTMLInputElement;
  await waitFor(() => expect(screen.getByText("已是最新")).toBeTruthy());
  expect(radio.matches(":disabled")).toBe(true);
  await user.click(radio);
  expect(api.save).not.toHaveBeenCalled();
});
it("a failed policy write keeps the last confirmed selection", async () => {
  api.save.mockRejectedValueOnce(new Error("save unavailable"));
  const user = userEvent.setup();
  mount();
  const compatible = await screen.findByRole("radio", { name: "兼容更新" }) as HTMLInputElement;
  await waitFor(() => expect(compatible.matches(":disabled")).toBe(false));
  await user.click(screen.getByRole("radio", { name: "仅检查" }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("save unavailable"));
  expect(compatible.checked).toBe(true);
  expect(api.save).toHaveBeenCalledTimes(1);
});
