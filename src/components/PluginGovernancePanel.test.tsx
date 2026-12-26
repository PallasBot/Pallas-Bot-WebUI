// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { putPluginGovernance } from "@/api/fullConsole";
import PluginGovernancePanel from "./PluginGovernancePanel";

vi.mock("@/api/fullConsole", () => ({ putPluginGovernance: vi.fn(), fetchPluginsGroupFleetWhitelist: vi.fn() }));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function showPanel(disabled = false) {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
  const both = { command_id: "daily", label: "签到", trigger_condition: "/check" };
  const permission = { effective_level: "all", default_level: "all" };
  const cooldown = { default_cd_sec: 10, effective_cd_sec: 20 };
  client.setQueryData(["plugin-governance", "demo"], {
    runtime: { global_disable: disabled, global_disable_revision: "rev", help_hidden: false },
    perm_ui_filtered: { levels: [{ id: "all", label: "所有人" }], plugins: [{ commands: [
      { ...both, ...permission }, { command_id: "reset", label: "重置", ...permission },
    ] }] },
    limits_ui_filtered: { plugins: [{ commands: [
      { ...both, ...cooldown }, { command_id: "play", label: "播放", ...cooldown },
    ] }] },
  });
  render(<MemoryRouter><QueryClientProvider client={client}><PluginGovernancePanel pluginName="demo" presentation="dialog" /></QueryClientProvider></MemoryRouter>);
}

it("merges commands and preserves filtered cooldown overrides when resetting to default", async () => {
  showPanel();
  expect(screen.getAllByText("签到")).toHaveLength(1);
  expect(screen.getByRole("combobox", { name: "重置 权限" })).toBeTruthy();
  expect(screen.getByRole("spinbutton", { name: "播放 冷却秒数" })).toBeTruthy();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "CHECK" } });
  expect(screen.queryByText("播放")).toBeNull();
  const input = screen.getByRole("spinbutton", { name: "签到 冷却秒数" });
  fireEvent.change(input, { target: { value: "" } });
  fireEvent.blur(input);
  await waitFor(() => expect(putPluginGovernance).toHaveBeenCalledWith("demo", { command_limit_overrides: { play: 20 } }));
});

it("enables a disabled plugin using the current revision", async () => {
  showPanel(true);
  fireEvent.click(screen.getByRole("checkbox", { name: "启用插件" }));
  await waitFor(() => expect(putPluginGovernance).toHaveBeenCalledWith("demo", { global_disable: false, global_disable_revision: "rev" }));
});

it("does not silently save a fractional cooldown as an integer", () => {
  showPanel();
  const input = screen.getByRole("spinbutton", { name: "签到 冷却秒数" }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "1.5" } });
  fireEvent.blur(input);
  expect(input.value).toBe("20");
  expect(putPluginGovernance).not.toHaveBeenCalled();
});

it("requires confirmation before disabling the plugin", async () => {
  showPanel();
  fireEvent.click(screen.getByRole("checkbox", { name: "启用插件" }));
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
  expect(putPluginGovernance).not.toHaveBeenCalled();
});
