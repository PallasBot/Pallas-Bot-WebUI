// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import PluginCatalogCard from "./PluginCatalogCard";

import type { PluginRow } from "@/api/pallasTypes";

const api = vi.hoisted(() => ({ confirm: vi.fn(), putGovernance: vi.fn(async () => ({})) }));
vi.mock("@/api/fullConsole", () => ({ putPluginGovernance: api.putGovernance }));
vi.mock("@/hooks/useConsoleConfirm", () => ({
  useConsoleConfirm: () => ({ confirm: api.confirm, confirmDialog: null }),
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function renderCard(description?: string, overrides?: Partial<PluginRow>, onSelect = () => {}, hasUpdate = false) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ul>
        <PluginCatalogCard
          plugin={{ name: "fixture", module: "fixture", metadata: { name: "示例插件", description }, ...overrides }}
          globalDisableRevision="rev"
          hasUpdate={hasUpdate}
          isFavorite={false}
          onToggleFavorite={() => {}}
          onSelect={onSelect}
        />
      </ul>
    </QueryClientProvider>,
  );
}

const repair = vi.hoisted(() => vi.fn());
vi.mock("@/api/consoleApi", () => ({ repairPluginDependencies: repair, invalidatePluginsCache: vi.fn() }));

it("repairs only after confirmation and sends the displayed requirements", async () => {
  api.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  renderCard("", { deps_missing: ["demo>=2"] });
  const button = screen.getByRole("button", { name: /修复依赖/ });
  fireEvent.click(button);
  await waitFor(() => expect(api.confirm).toHaveBeenCalledOnce());
  expect(repair).not.toHaveBeenCalled();
  fireEvent.click(button);
  await waitFor(() => expect(repair).toHaveBeenCalledWith("fixture", ["demo>=2"]));
});

it("shows one version and omits the group source in regular rows", () => {
  renderCard("说明", { plugin_version: "1.0", plugin_source: "core" });
  expect(screen.queryAllByText("内置插件")).toHaveLength(0);
  expect(screen.getByText("v1.0")).toBeTruthy();
  expect(screen.queryByText("可更新")).toBeNull();
});

it("shows available updates alongside load warnings", () => {
  renderCard("说明", { loaded_in_process: false }, undefined, true);
  expect(screen.getByText("可更新")).toBeTruthy();
  expect(screen.getByText("未加载")).toBeTruthy();
});

it("shows the module label only once when no description was provided", () => {
  renderCard();
  expect(screen.getByRole("heading", { name: "示例插件" })).toBeTruthy();
  expect(screen.getAllByText("fixture")).toHaveLength(1);
});

it("keeps a description that is distinct from the module label", () => {
  renderCard("实际插件说明");
  expect(screen.getByText("实际插件说明")).toBeTruthy();
  expect(screen.getAllByText("fixture")).toHaveLength(1);
});

it("keeps the enabled state and skips the mutation when disabling is cancelled", async () => {
  api.confirm.mockResolvedValueOnce(false);
  renderCard();
  const toggle = screen.getByRole<HTMLInputElement>("checkbox", { name: "全局启用「示例插件」" });
  expect(toggle.checked).toBe(true);
  fireEvent.click(toggle);
  await waitFor(() => expect(api.confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: "禁用" })));
  expect(toggle.checked).toBe(true);
  expect(api.putGovernance).not.toHaveBeenCalled();
});

it("sends the same guarded intent and revision after disable confirmation", async () => {
  api.confirm.mockResolvedValueOnce(true);
  renderCard();
  fireEvent.click(screen.getByRole("checkbox", { name: "全局启用「示例插件」" }));
  await waitFor(() => expect(api.putGovernance).toHaveBeenCalledWith("fixture", { global_disable: true, global_disable_revision: "rev" }));
});

it("re-enables the disabled plugin without a duplicate status label", async () => {
  renderCard(undefined, { globally_disabled: true });
  const toggle = screen.getByRole<HTMLInputElement>("checkbox", { name: "全局启用「示例插件」" });
  expect(toggle.checked).toBe(false);
  expect(screen.queryByText("已禁用")).toBeNull();
  fireEvent.click(toggle);
  await waitFor(() => expect(api.putGovernance).toHaveBeenCalledWith("fixture", { global_disable: false, global_disable_revision: "rev" }));
  expect(api.confirm).not.toHaveBeenCalled();
});

it("keeps the protected control disabled with a reason and preserves exception badges", () => {
  renderCard(undefined, { global_disable_protected: true, loaded_in_process: false, deps_missing: ["fixture-extra"] });
  const toggle = screen.getByRole<HTMLInputElement>("checkbox", { name: "全局启用「示例插件」", description: "此插件不可禁用" });
  expect(toggle.checked).toBe(true);
  expect(toggle.disabled).toBe(true);
  expect(screen.getByText("未加载")).toBeTruthy();
  expect(screen.getByRole("button", { name: "修复依赖 (1)" })).toBeTruthy();
});


it("opens the editor from the row content or Edit, but not from the toggle or favourite", () => {
  api.confirm.mockResolvedValue(false);
  const onSelect = vi.fn();
  renderCard("说明", undefined, onSelect);
  fireEvent.click(screen.getByRole("heading", { name: "示例插件" }));
  expect(onSelect).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "收藏「示例插件」" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "全局启用「示例插件」" }));
  expect(onSelect).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "配置" }));
  expect(onSelect).toHaveBeenCalledTimes(2);
});
