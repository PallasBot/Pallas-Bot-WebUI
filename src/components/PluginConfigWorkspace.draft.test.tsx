// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { createMemoryRouter, Route, Routes, RouterProvider, useNavigate, useParams } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PluginRow } from "@/api/pallasTypes";
import { DraftProtectionProvider } from "@/components/DraftProtection";
import PluginConfigDialog from "@/components/PluginConfigDialog";
import PluginConfigWorkspace from "@/components/PluginConfigWorkspace";
import { dismissConsoleToast, getConsoleToastItems } from "@/utils/consoleToast";

const api = vi.hoisted(() => ({
  fetchPluginConfig: vi.fn(),
  fetchPluginConfigRaw: vi.fn(),
  putPluginConfig: vi.fn(),
  putPluginConfigRaw: vi.fn(),
  postPluginConfigCheck: vi.fn(),
  consoleOpenapiGet: vi.fn(),
}));

vi.mock("@/api/consoleOpenapiClient", () => ({ consoleOpenapiGet: api.consoleOpenapiGet }));
vi.mock("@/api/console", () => ({ ...api, fetchPluginConfigRawSnapshot: api.fetchPluginConfigRaw }));
vi.mock("@/api/fullConsole", () => ({
  fetchPluginBundledReadme: vi.fn(),
  fetchPluginStoreReadme: vi.fn(),
  fetchPlugins: vi.fn(async () => []),
  postPluginConfigCheck: api.postPluginConfigCheck,
}));
vi.mock("@/components/config/DynamicConfigPanel", async importOriginal => {
  const { default: Panel } = await importOriginal<typeof import("@/components/config/DynamicConfigPanel")>();
  return { default: ({
    fields,
    fieldValues,
    onFieldChange,
  }: {
    fields: Array<{ name: string; kind: string; can_inherit?: boolean }>;
    fieldValues: Record<string, string>;
    onFieldChange: (name: string, value: string) => void;
  }) => fields.some(f => f.can_inherit) ? (
    <Panel guided fields={fields} fieldValues={fieldValues} onFieldChange={onFieldChange} />
  ) : (
    <>
      {fields.map((field) => (
        <label key={field.name} data-config-field={field.name} className="plugin-config-form-item">
          {field.name}
          <input
            aria-label={field.name}
            value={fieldValues[field.name] ?? ""}
            onChange={(event) => onFieldChange(field.name, event.target.value)}
          />
        </label>
      ))}
    </>
  ),
  };
});
vi.mock("@/components/provider/ProviderGatewayPanel", () => ({ default: () => null }));

let serverValue = "server value";
let serverRaw = "original = true\n";
function WorkspacePage() {
  const queryClient = useQueryClient();
  const [dirty, setDirty] = useState(false);
  return (
    <>
      <output aria-label="dirty state">{String(dirty)}</output>
      <button type="button" onClick={() => void queryClient.invalidateQueries({ queryKey: ["plugin-config", "draft-test"] })}>
        refresh plugin
      </button>
      <button type="button" onClick={() => void queryClient.invalidateQueries({ queryKey: ["plugin-config-raw", "draft-test"] })}>
        refresh plugin raw
      </button>
      <PluginConfigWorkspace
        pluginName="draft-test"
        initialPluginRow={{ name: "draft-test" } as PluginRow}
        onStatusChange={(status) => {
          setDirty(Boolean((status as unknown as { dirty?: boolean }).dirty));
        }}
      />
    </>
  );
}

function TestRoot() {
  return (
    <DraftProtectionProvider>
      <Routes>
        <Route path="/edit" element={<WorkspacePage />} />
        <Route path="/repeater" element={<PluginConfigWorkspace compact pluginName="repeater" shouldBlockNavigation={() => false} />} />
        <Route path="/dialog" element={<DialogPage />} />
        <Route path="/draw-dialog" element={<DrawDialogPage />} />
        <Route path="/plugins/:name?" element={<RoutedDialogPage />} />
        <Route path="/away" element={<p>away</p>} />
      </Routes>
    </DraftProtectionProvider>
  );
}

function DialogPage() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <output aria-label="dialog open">{String(open)}</output>
      <PluginConfigDialog
        open={open}
        pluginName="draft-test"
        pluginRow={{ name: "draft-test" } as PluginRow}
        officialExtensions={[]}
        communityPlugins={[]}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function DrawDialogPage() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <output aria-label="dialog open">{String(open)}</output>
      <PluginConfigDialog
        open={open}
        pluginName="draw"
        pluginRow={{ name: "draw" } as PluginRow}
        officialExtensions={[]}
        communityPlugins={[]}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function RoutedDialogPage() {
  const { name } = useParams();
  const navigate = useNavigate();
  return (
      <PluginConfigDialog
        open={Boolean(name)}
        pluginName={name || ""}
        pluginRow={name ? { name } as PluginRow : null}
        officialExtensions={[]}
        communityPlugins={[]}
        closeHandledByNavigation
        onClose={() => navigate("/plugins", { replace: true })}
      />
  );
}

function renderWorkspace(initialEntry = "/edit") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "*", element: <TestRoot /> }], {
    initialEntries: [initialEntry],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function clearToasts() {
  for (const item of getConsoleToastItems()) dismissConsoleToast(item.id);
}

function expectSingleToast(message: string) {
  expect(getConsoleToastItems().map(item => ({ message: item.message, level: item.level })))
    .toEqual([{ message, level: "ok" }]);
}

beforeEach(() => {
  clearToasts();
  vi.clearAllMocks();
  serverValue = "server value";
  serverRaw = "original = true\n";
  api.fetchPluginConfig.mockImplementation(async () => ({
    plugin: "draft-test",
    fields: [{ name: "test_value", kind: "string", current: serverValue }],
  }));
  api.fetchPluginConfigRaw.mockImplementation(async () => ({ toml: serverRaw }));
  api.postPluginConfigCheck.mockResolvedValue({ lines: ["检查通过"] });
  api.putPluginConfig.mockImplementation(async (_name: string, values: Record<string, string>) => {
    serverValue = values.test_value;
    return { application: { saved: true, runtime_status: "applied" } };
  });
  api.putPluginConfigRaw.mockImplementation(async (_name: string, value: string) => {
    serverRaw = value;
    return { application: { saved: true, runtime_status: "restart_required" } };
  });
});

afterEach(() => { cleanup(); clearToasts(); });

it("confirms an individual rollback without resending the old value", async () => {
  api.consoleOpenapiGet.mockResolvedValue([{ id: "batch", actor: "local", at: 1,
    changes: [{ field: "repeat_threshold", label: "次数", before: "4", after: "5" }] }]);
  api.putPluginConfig.mockResolvedValueOnce({ fields: [] });
  renderWorkspace("/repeater?tab=config");
  const history = await screen.findByRole("button", { name: "变更历史" });
  expect(history.getAttribute("aria-expanded")).toBe("false");
  expect(api.consoleOpenapiGet).not.toHaveBeenCalled();
  expect(document.querySelectorAll("[data-config-fields-card]")).toHaveLength(1);
  expect(history.closest("[data-config-fields-card]")).toBeTruthy();
  expect(screen.getByRole("searchbox", { name: "搜索配置项" }).closest("[data-config-fields-card]")).toBeNull();
  await userEvent.click(history);
  expect(history.getAttribute("aria-expanded")).toBe("true");
  await userEvent.click(await screen.findByRole("button", { name: "恢复此项" }));
  expect(api.putPluginConfig).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "确认恢复" }));
  expect(api.putPluginConfig).toHaveBeenCalledWith("repeater", { __rollback__: { id: "batch", field: "repeat_threshold" } });
});

it("removes only the selected override and saves defaults as explicit edits", async () => {
  api.fetchPluginConfig.mockResolvedValue({
    plugin: "repeater",
    fields: ["repeat_threshold", "speak_threshold"].map(name => ({
      name, kind: "int", current: 5, default: 3, value_source: "webui", can_inherit: true,
    })),
    field_groups: [{ id: "reply", title: "接话", field_names: ["repeat_threshold", "speak_threshold"] }],
  });
  renderWorkspace("/repeater?tab=config");
  await userEvent.click((await screen.findAllByText("取消 WebUI 覆盖"))[0]);
  await userEvent.click(screen.getAllByText("恢复默认值")[1]);
  await userEvent.click(screen.getByRole("button", { name: "保存配置" }));
  await waitFor(() => expect(api.putPluginConfig).toHaveBeenCalledWith("repeater", {
    __inherit__: ["repeat_threshold"], speak_threshold: 3,
  }));
});

it("opens the field's section and clears only the field link before editing the speech preset", async () => {
  api.fetchPluginConfig.mockResolvedValue({
    plugin: "repeater",
    fields: [
      { name: "repeater_speak_enabled", kind: "bool", current: true, ui_tier: "common" },
      { name: "speak_threshold", kind: "int", current: 7, ui_tier: "common",
        ui_widget: { kind: "speak_frequency", presets: [{ label: "偶尔", threshold: 10 }] } },
      { name: "repeat_threshold", kind: "int", current: 3 },
    ],
    field_groups: [
      { id: "speech", area: "主动发言", title: "主动发言", field_names: ["repeater_speak_enabled", "speak_threshold"] },
      { id: "repeat", area: "接话与复读", title: "复读", field_names: ["repeat_threshold"] },
    ],
  });
  const router = renderWorkspace("/repeater?tab=config&field=speak_threshold");
  const target = await screen.findByLabelText("speak_threshold");
  await waitFor(() => expect(target.closest(".plugin-config-form-item")?.hasAttribute("data-config-search-highlight")).toBe(true));
  expect(screen.queryByLabelText("repeat_threshold")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "清除配置搜索" }));
  expect(router.state.location.search).toBe("?tab=config");
  await userEvent.click(screen.getByRole("button", { name: "关闭" }));
  await userEvent.click(screen.getByRole("button", { name: "保存配置" }));
  await waitFor(() => expect(api.putPluginConfig).toHaveBeenCalledWith("repeater", { repeater_speak_enabled: false }));
});

it("keeps the preset and percentage drafts across sections and submits only edited fields", async () => {
  api.fetchPluginConfig.mockResolvedValue({
    plugin: "repeater",
    fields: [
      { name: "repeater_answer_enabled", kind: "bool", current: false, ui_tier: "common" },
      { name: "answer_threshold", kind: "int", current: 3, ui_tier: "common",
        ui_widget: { kind: "answer_frequency", presets: [{ label: "安静", threshold: 4, weights: [5, 15, 80] }] } },
      { name: "answer_threshold_weights", kind: "json", current: [7, 23, 70], ui_tier: "common" },
      { name: "reaction_probability", kind: "float", current: 0.1, ui_widget: "percent" },
      { name: "learn_concurrency", kind: "int", current: 8 },
    ],
    field_groups: [
      { id: "reply", area: "接话与复读", title: "接话", field_names: ["answer_threshold", "answer_threshold_weights"] },
      { id: "reaction", area: "表情与互动", title: "回应", field_names: ["reaction_probability"] },
      { id: "advanced", area: "高级设置", title: "学习", field_names: ["learn_concurrency"] },
    ],
  });
  renderWorkspace("/repeater?tab=config");
  await userEvent.click(await screen.findByRole("button", { name: "安静" }));
  expect(screen.queryByLabelText("learn_concurrency")).toBeNull();
  expect(screen.getByText("未保存 3 项")).toBeTruthy();
  expect(screen.getByRole("button", { name: "撤销修改" }).closest("[data-config-fields-card]")).toBeTruthy();
  const search = screen.getByRole("searchbox", { name: "搜索配置项" });
  await userEvent.type(search, "learn");
  expect(screen.getByLabelText("learn_concurrency")).toBeTruthy();
  await userEvent.clear(search);
  await userEvent.click(screen.getByRole("button", { name: "撤销修改" }));
  expect(screen.getByRole("button", { name: "安静" }).getAttribute("aria-pressed")).toBe("false");
  await userEvent.click(screen.getByRole("button", { name: "安静" }));
  await userEvent.click(screen.getByRole("combobox", { name: "切换配置分区" }));
  await userEvent.click(screen.getByRole("option", { name: "表情与互动" }));
  const probability = screen.getByLabelText("reaction_probability") as HTMLInputElement;
  expect(probability.value).toBe("10");
  fireEvent.change(probability, { target: { value: "25" } });
  await userEvent.click(screen.getByRole("button", { name: "保存配置" }));
  await waitFor(() => expect(api.putPluginConfig).toHaveBeenCalledWith("repeater", {
    repeater_answer_enabled: true, answer_threshold: 4, answer_threshold_weights: [5, 15, 80], reaction_probability: 0.25,
  }));
});

it("shows the shared skeleton only on first load, not over an existing form during refresh", async () => {
  let finish!: (data: unknown) => void;
  api.fetchPluginConfig.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const user = userEvent.setup();
  renderWorkspace();
  const loading = await screen.findByRole("status", { name: "加载配置" });
  expect(loading.querySelectorAll(".skel-pulse")).toHaveLength(5);
  expect(screen.queryByLabelText("test_value")).toBeNull();
  finish({ plugin: "draft-test", fields: [{ name: "test_value", kind: "string", current: serverValue }] });
  const field = await screen.findByLabelText("test_value");
  expect(screen.queryByRole("status", { name: "加载配置" })).toBeNull();

  let finishRefresh!: (data: unknown) => void;
  api.fetchPluginConfig.mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve; }));
  await user.click(screen.getByRole("button", { name: "refresh plugin" }));
  await waitFor(() => expect(finishRefresh).toBeTypeOf("function"));
  expect(screen.getByLabelText("test_value")).toBe(field);
  expect(screen.queryByRole("status", { name: "加载配置" })).toBeNull();
  finishRefresh({ plugin: "draft-test", fields: [{ name: "test_value", kind: "string", current: serverValue }] });
});

it("keeps independent form/raw drafts on refetch and exposes their combined dirty state", async () => {
  const user = userEvent.setup();
  api.fetchPluginConfigRaw.mockImplementation(async () => ({ toml: serverRaw, revision: serverRaw }));
  api.fetchPluginConfig.mockImplementation(async () => ({
    plugin: "draft-test", revision: serverValue,
    fields: [{ name: "test_value", kind: "string", current: serverValue }],
  }));
  renderWorkspace();
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "form draft");
  expect(screen.getByLabelText("dirty state").textContent).toBe("true");

  await user.click(screen.getByRole("tab", { name: "Raw TOML" }));
  const raw = await screen.findByRole("textbox") as HTMLTextAreaElement;
  await user.clear(raw);
  await user.type(raw, "raw draft = true");
  await user.click(screen.getByRole("tab", { name: "表单" }));

  serverValue = "remote refresh";
  const formFetchesBeforeRefresh = api.fetchPluginConfig.mock.calls.length;
  await user.click(screen.getByRole("button", { name: "refresh plugin" }));
  await waitFor(() => expect(api.fetchPluginConfig.mock.calls.length).toBeGreaterThan(formFetchesBeforeRefresh));
  expect((screen.getByLabelText("test_value") as HTMLInputElement).value).toBe("form draft");
  expect(screen.getByLabelText("dirty state").textContent).toBe("true");

  await user.click(screen.getByRole("tab", { name: "Raw TOML" }));
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("raw draft = true");
  serverRaw = "remote = true\n";
  const rawFetchesBeforeRefresh = api.fetchPluginConfigRaw.mock.calls.length;
  await user.click(screen.getByRole("button", { name: "refresh plugin raw" }));
  await waitFor(() => expect(api.fetchPluginConfigRaw.mock.calls.length).toBeGreaterThan(rawFetchesBeforeRefresh));
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("raw draft = true");
  api.putPluginConfigRaw.mockRejectedValueOnce(new Error("原始配置已变化"));
  await user.click(screen.getByRole("button", { name: "保存 TOML" }));
  expect(api.putPluginConfigRaw).toHaveBeenCalledWith("draft-test", "raw draft = true", "original = true\n");
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("raw draft = true");
  await user.click(screen.getByRole("tab", { name: "表单" }));
  api.putPluginConfig.mockRejectedValueOnce(new Error("配置已变化"));
  await user.click(screen.getByRole("button", { name: "保存配置" }));
  expect(api.putPluginConfig).toHaveBeenCalledWith("draft-test", { test_value: "form draft" }, "server value");
  expect((screen.getByLabelText("test_value") as HTMLInputElement).value).toBe("form draft");
});

it("announces normal save only globally and preserves the Raw TOML restart requirement", async () => {
  const user = userEvent.setup();
  renderWorkspace();

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "saved form");
  await user.click(screen.getByRole("button", { name: "保存配置" }));
  await waitFor(() => expectSingleToast("配置已保存，已生效"));
  expect(document.querySelector(".plugin-config-page__card-bd p[role=status]")).toBeNull();

  serverValue = "server changed";
  await user.click(screen.getByRole("button", { name: "refresh plugin" }));
  await waitFor(() => expect(document.querySelector("p[role=status]")).toBeNull());

  await user.clear(field);
  await user.type(field, "edited again");
  expect(document.querySelector("p[role=status]")).toBeNull();

  await user.click(screen.getByRole("tab", { name: "Raw TOML" }));
  const raw = await screen.findByRole("textbox") as HTMLTextAreaElement;
  await user.clear(raw);
  await user.type(raw, "raw = true");
  await user.click(screen.getByRole("button", { name: "保存 TOML" }));
  await screen.findByText("原始配置已保存，重启后生效");

});

it("announces reload failure inline after the config refresh", async () => {
  const user = userEvent.setup();
  api.putPluginConfig.mockResolvedValueOnce({
    application: { saved: true, runtime_status: "reload_failed" },
  });
  renderWorkspace();

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "saved form");
  await user.click(screen.getByRole("button", { name: "保存配置" }));

  await waitFor(() => {
    expect(document.querySelector(".plugin-config-page__card-bd p[role=alert]")?.textContent)
      .toBe("配置已保存，但未能更新当前运行的配置");
  });
});

it("keeps the saved result out of a newer concurrent form draft", async () => {
  const user = userEvent.setup();
  let resolveSave!: (value: { application: { saved: true; runtime_status: "applied" } }) => void;
  api.putPluginConfig.mockImplementationOnce(async (_name: string, values: Record<string, string>) => {
    await new Promise<{ application: { saved: true; runtime_status: "applied" } }>((resolve) => {
      resolveSave = resolve;
    });
    serverValue = values.test_value;
    return { application: { saved: true, runtime_status: "applied" } };
  });
  renderWorkspace();

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "saved snapshot");
  await user.click(screen.getByRole("button", { name: "保存配置" }));
  await waitFor(() => expect(api.putPluginConfig).toHaveBeenCalledOnce());

  await user.clear(field);
  await user.type(field, "newer draft");
  resolveSave({ application: { saved: true, runtime_status: "applied" } });

  await waitFor(() => {
    expect((screen.getByLabelText("test_value") as HTMLInputElement).value).toBe("newer draft");
  });
  expect(document.querySelector(".plugin-config-page__card-bd p[role=status]")).toBeNull();
});

it("keeps restart feedback through its own stale config refresh but clears it on a later external refresh", async () => {
  api.putPluginConfig.mockImplementationOnce(async (_name: string, values: Record<string, string>) => {
    serverValue = values.test_value;
    return { application: { saved: true, runtime_status: "restart_required" } };
  });
  const user = userEvent.setup();
  renderWorkspace();

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "saved snapshot");
  api.fetchPluginConfig.mockImplementationOnce(async () => ({
    plugin: "draft-test",
    fields: [{ name: "test_value", kind: "string", current: "stale pre-save value" }],
  }));
  await user.click(screen.getByRole("button", { name: "保存配置" }));

  await waitFor(() => {
    expect(document.querySelector(".plugin-config-page__card-bd p[role=status]")?.textContent)
      .toBe("配置已保存，重启后生效");
  });

  serverValue = "external update";
  await user.click(screen.getByRole("button", { name: "refresh plugin" }));
  await waitFor(() => expect(document.querySelector(".plugin-config-page__card-bd p[role=status]")).toBeNull());
});

it.each([{}, { application: { saved: true, runtime_status: "unknown" } }])(
  "shows a single global save toast for a legacy or unconfirmed plugin runtime response (%j)", async (response) => {
  const user = userEvent.setup();
  api.putPluginConfig.mockImplementationOnce(async (_name: string, values: Record<string, string>) => {
    serverValue = values.test_value;
    return response;
  });
  renderWorkspace("/dialog");

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "legacy response");
  const save = screen.getByRole("button", { name: "保存" }) as HTMLButtonElement;
  await user.click(save);
  await waitFor(() => expectSingleToast("配置已保存"));
  await screen.findByText("没有未保存的修改");
  expect(save.disabled).toBe(true);
  expect(document.querySelector(".plugin-config-dialog__save-feedback")).toBeNull();
  expect(screen.queryByText(/运行状态未知/)).toBeNull();
});

it("shows a single global toast for a legacy Raw TOML success response", async () => {
  const user = userEvent.setup();
  api.putPluginConfigRaw.mockImplementationOnce(async (_name: string, value: string) => {
    serverRaw = value;
    return {};
  });
  renderWorkspace();

  await user.click(await screen.findByRole("tab", { name: "Raw TOML" }));
  const raw = await screen.findByRole("textbox") as HTMLTextAreaElement;
  await user.clear(raw);
  await user.type(raw, "legacy = true");
  await user.click(screen.getByRole("button", { name: "保存 TOML" }));
  await waitFor(() => expectSingleToast("原始配置已保存"));
  expect(document.querySelector(".plugin-config-page__card-bd p[role=status]")).toBeNull();
});

it("keeps the draft and presents an accessible save error", async () => {
  const user = userEvent.setup();
  api.putPluginConfig.mockRejectedValueOnce(new Error("保存失败"));
  renderWorkspace();

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "keep this draft");
  await user.click(screen.getByRole("button", { name: "保存配置" }));

  expect((await screen.findByRole("alert")).textContent).toContain("保存失败");
  expect(field.value).toBe("keep this draft");
});

it("shows a safe partial-save message for the structured HTTP 500 response", async () => {
  const user = userEvent.setup();
  api.putPluginConfig.mockRejectedValueOnce(Object.assign(new Error("Request failed with status code 500"), {
    isAxiosError: true,
    response: {
      status: 500,
      data: {
        ok: false,
        error: "插件配置部分保存失败",
        detail: {
          code: "PLUGIN_CONFIG_PARTIAL_SAVE",
          message: "untrusted upstream detail",
          save_state: "partial",
          saved_sections: ["general"],
          failed_section: "runtime",
        },
      },
    },
  }));
  renderWorkspace();

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "preserved draft");
  await user.click(screen.getByRole("button", { name: "保存配置" }));

  const alert = document.querySelector(".plugin-config-page__card-bd p[role=alert]");
  await waitFor(() => expect(alert?.textContent).toContain("部分配置已保存"));
  expect(alert?.textContent?.match(/草稿仍保留/g)).toHaveLength(1);
  expect(alert?.textContent).toContain("部分配置已保存，其余配置状态未确认");
  expect(alert?.textContent).toContain("请检查后再重试");
  expect(alert?.textContent).not.toContain("另有配置未保存");
  expect(alert?.textContent).not.toContain("untrusted upstream detail");
  expect(field.value).toBe("preserved draft");
});

it("reports a completed upsert with unknown runtime state without suggesting retry", async () => {
  const user = userEvent.setup();
  api.putPluginConfig.mockRejectedValueOnce(Object.assign(new Error("Request failed with status code 500"), {
    isAxiosError: true,
    response: {
      status: 500,
      data: {
        ok: false,
        error: "插件配置部分保存失败",
        detail: {
          code: "PLUGIN_CONFIG_PARTIAL_SAVE",
          message: "untrusted upstream detail",
          save_state: "partial",
          write_state: "written",
          saved_sections: ["general"],
          failed_section: "runtime",
        },
      },
    },
  }));
  renderWorkspace();

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "written draft");
  await user.click(screen.getByRole("button", { name: "保存配置" }));

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("配置已写入，运行状态未知；草稿仍保留，请刷新核对");
  expect(alert.textContent).not.toContain("保存失败");
  expect(alert.textContent).not.toContain("重试");
  expect(alert.textContent).not.toContain("untrusted upstream detail");
  expect(field.value).toBe("written draft");
});

it("does not classify malformed partial-save details as partial saves", async () => {
  const user = userEvent.setup();
  api.putPluginConfig.mockRejectedValueOnce(Object.assign(new Error("Request failed with status code 500"), {
    isAxiosError: true,
    response: {
      status: 500,
      data: {
        ok: false,
        error: "插件配置部分保存失败",
        detail: {
          code: "PLUGIN_CONFIG_PARTIAL_SAVE",
          message: "untrusted upstream detail",
          save_state: "maybe",
          saved_sections: "general",
          failed_section: "runtime",
        },
      },
    },
  }));
  renderWorkspace();

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "preserved draft");
  await user.click(screen.getByRole("button", { name: "保存配置" }));

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("插件配置部分保存失败");
  expect(alert.textContent).not.toContain("部分配置已保存");
  expect(alert.textContent).not.toContain("untrusted upstream detail");
  expect(field.value).toBe("preserved draft");
});

it("uses conservative wording for an unknown write_state", async () => {
  const user = userEvent.setup();
  api.putPluginConfig.mockRejectedValueOnce(Object.assign(new Error("Request failed with status code 500"), {
    isAxiosError: true,
    response: {
      status: 500,
      data: {
        ok: false,
        error: "插件配置部分保存失败",
        detail: {
          code: "PLUGIN_CONFIG_PARTIAL_SAVE",
          message: "do not expose",
          save_state: "partial",
          write_state: "maybe",
          saved_sections: [],
          failed_section: null,
        },
      },
    },
  }));
  renderWorkspace();

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "preserved draft");
  await user.click(screen.getByRole("button", { name: "保存配置" }));

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("写入状态未知");
  expect(alert.textContent).toContain("草稿仍保留");
  expect(alert.textContent).not.toContain("do not expose");
  expect(field.value).toBe("preserved draft");
});

it("shows the conservative partial-save message for an unknown Raw TOML save state", async () => {
  const user = userEvent.setup();
  api.putPluginConfigRaw.mockRejectedValueOnce(Object.assign(new Error("Request failed with status code 500"), {
    isAxiosError: true,
    response: {
      status: 500,
      data: {
        ok: false,
        error: "插件配置部分保存失败",
        detail: {
          code: "PLUGIN_CONFIG_PARTIAL_SAVE",
          message: "do not expose",
          save_state: "unknown",
          saved_sections: [],
          failed_section: null,
        },
      },
    },
  }));
  renderWorkspace();

  await user.click(await screen.findByRole("tab", { name: "Raw TOML" }));
  const raw = await screen.findByRole("textbox") as HTMLTextAreaElement;
  await user.clear(raw);
  await user.type(raw, "preserved = true");
  await user.click(screen.getByRole("button", { name: "保存 TOML" }));

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("部分内容可能已保存");
  expect(alert.textContent).toContain("草稿仍保留");
  expect(alert.textContent).not.toContain("do not expose");
  expect(raw.value).toBe("preserved = true");
});

it("clears actionable save feedback when switching plugins", async () => {
  api.putPluginConfig.mockImplementationOnce(async (_name: string, values: Record<string, string>) => {
    serverValue = values.test_value;
    return { application: { saved: true, runtime_status: "restart_required" } };
  });
  const user = userEvent.setup();
  const router = renderWorkspace("/plugins/draft-test");
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "saved");
  await user.click(screen.getByRole("button", { name: "保存" }));
  await screen.findByText("配置已保存，重启后生效");

  await router.navigate("/plugins/other-plugin");
  await waitFor(() => expect(document.querySelector("p[role=status]")).toBeNull());
});

it("只将修改的核心字段发给后端，避免覆盖其他分区", async () => {
  api.fetchPluginConfig.mockResolvedValue({
    plugin: "pb_core",
    fields: [
      { name: "smtp_server", kind: "string", current: "old" },
      { name: "command_start", kind: "json", current: ["/"] },
    ],
  });
  renderWorkspace("/plugins/pb_core");
  fireEvent.change(await screen.findByLabelText("smtp_server"), { target: { value: "new" } });
  await userEvent.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putPluginConfig).toHaveBeenCalledWith("pb_core", { smtp_server: "new" }));
});

it("disables Raw TOML for pb_core and resets the editor mode across plugin switches", async () => {
  const user = userEvent.setup();
  const router = renderWorkspace("/plugins/draft-test");
  await screen.findByLabelText("test_value");

  await user.click(screen.getByRole("tab", { name: "Raw TOML" }));
  await screen.findByRole("textbox");
  await waitFor(() => expect(api.fetchPluginConfigRaw).toHaveBeenCalledWith("draft-test"));

  await router.navigate("/plugins/pb_core");
  await screen.findByLabelText("test_value");
  expect(screen.queryByRole("tab", { name: "Raw TOML" })).toBeNull();
  expect(api.fetchPluginConfigRaw.mock.calls.some(([name]) => name === "pb_core")).toBe(false);

  await router.navigate("/plugins/draft-test");
  const rawModeTab = await screen.findByRole("tab", { name: "Raw TOML" });
  expect(rawModeTab.getAttribute("data-state")).toBe("inactive");
});

it("asks before Escape closes a dirty plugin dialog", async () => {
  const user = userEvent.setup();
  renderWorkspace("/dialog");
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "dialog draft");

  fireEvent.pointerDown(document.body);
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect(screen.getByRole("dialog")).not.toBeNull();

  await user.keyboard("{Escape}");
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect(screen.getByRole("dialog")).not.toBeNull();

  await user.keyboard("{Escape}");
  await user.click(await screen.findByRole("button", { name: "放弃草稿" }));
  await waitFor(() => expect(screen.getByLabelText("dialog open").textContent).toBe("false"));
});

it("keeps the plugin dialog open during a save", async () => {
  const user = userEvent.setup();
  const saveControl: { finish?: () => void } = {};
  api.putPluginConfig.mockImplementation(async (_name: string, values: Record<string, string>) => {
    await new Promise<void>((resolve) => {
      saveControl.finish = () => {
        serverValue = values.test_value;
        resolve();
      };
    });
  });
  renderWorkspace("/dialog");
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "saving value");
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(saveControl.finish).toBeTypeOf("function"));

  await user.keyboard("{Escape}");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByRole("dialog")).not.toBeNull();
  saveControl.finish?.();
  await waitFor(() => expect(screen.getByRole("button", { name: "已保存" }).getAttribute("data-save-state")).toBe("success"));
  expect((screen.getByRole("button", { name: "已保存" }) as HTMLButtonElement).disabled).toBe(true);
});

it("keeps a draw switch editable when the save echoes the draft but the server still returns the old value", async () => {
  const key = "pallas_image_draw_unlimited";
  const config = (current: boolean) => ({
    plugin: "draw",
    fields: [
      { name: key, kind: "bool", current },
      { name: "pallas_image_draw_per_user_limit", kind: "int", current: 1 },
    ],
  });
  api.fetchPluginConfig.mockResolvedValue(config(false));
  api.putPluginConfig.mockResolvedValue(config(true));
  renderWorkspace("/draw-dialog");
  const field = await screen.findByLabelText(key) as HTMLInputElement;
  fireEvent.change(field, { target: { value: "true" } });
  const save = screen.getByRole("button", { name: "保存" }) as HTMLButtonElement;
  await userEvent.click(save);
  await waitFor(() => expect(api.putPluginConfig).toHaveBeenCalledWith("draw", { [key]: true }));
  await waitFor(() => expect(save.disabled).toBe(false));
  expect(field.value).toBe("true");
  expect(getConsoleToastItems().some(item => item.level === "ok")).toBe(false);
  api.fetchPluginConfig.mockResolvedValue(config(true));
  await userEvent.click(save);
  await waitFor(() => expect(getConsoleToastItems().some(item => item.level === "ok")).toBe(true));
  expect(save.disabled).toBe(true);
});

it("disables only clean saves in the dialog while keeping config checks available", async () => {
  const user = userEvent.setup();
  renderWorkspace("/draw-dialog");

  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  const save = screen.getByRole("button", { name: "保存" }) as HTMLButtonElement;
  const check = screen.getByRole("button", { name: "插件配置检测" }) as HTMLButtonElement;

  expect(save.disabled).toBe(true);
  expect(check.disabled).toBe(false);
  await user.click(check);
  await waitFor(() => expect(api.postPluginConfigCheck).toHaveBeenCalledOnce());
  expect(api.putPluginConfig).not.toHaveBeenCalled();

  await user.clear(field);
  await user.type(field, "changed value");
  expect(save.disabled).toBe(false);
  await user.click(save);
  await waitFor(() => expect(api.putPluginConfig).toHaveBeenCalledOnce());
});

it("confirms a route-backed plugin dialog close only once", async () => {
  const user = userEvent.setup();
  const router = renderWorkspace("/plugins/draft-test");
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "routed draft");

  await user.keyboard("{Escape}");
  const cancelDialog = await screen.findByRole("alertdialog");
  expect(cancelDialog.textContent).toContain("有未保存的配置草稿");
  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect(router.state.location.pathname).toBe("/plugins/draft-test");
  expect(field.value).toBe("routed draft");

  await user.keyboard("{Escape}");
  const closeDialog = await screen.findByRole("alertdialog");
  expect(closeDialog.textContent).toContain("有未保存的配置草稿");
  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "不保存并离开" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/plugins"));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("keeps the failed draft and reports the outcome beside Save, then retries with the shortcut", async () => {
  const user = userEvent.setup();
  api.putPluginConfig.mockRejectedValueOnce(new Error("模拟保存失败"));
  renderWorkspace("/dialog");
  const dialog = screen.getByRole("dialog", { name: "draft-test" });
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  const save = screen.getByRole("button", { name: "保存" }) as HTMLButtonElement;
  await user.click(field);
  await user.keyboard("{Control>}s{/Control}");
  expect(api.putPluginConfig).not.toHaveBeenCalled();
  await user.clear(field);
  await user.type(field, "keep this");
  await user.keyboard("{Control>}s{/Control}");
  const failure = await screen.findByText("模拟保存失败；草稿仍保留");
  expect(failure.closest(".plugin-config-dialog__savebar")).not.toBeNull();
  expect(dialog.contains(failure)).toBe(true);
  expect(field.value).toBe("keep this");
  expect(save.disabled).toBe(false);
  const logsLink = screen.getByRole("link", { name: /查看相关日志.*在新标签页打开/ });
  expect(logsLink.getAttribute("target")).toBe("_blank");
  expect(logsLink.getAttribute("href")).toMatch(/^\/logs\?diagnostic=plugin&at=\d+&plugin=draft-test$/);
  await user.keyboard("{Meta>}s{/Meta}");
  await waitFor(() => expect(getConsoleToastItems().filter(item => item.message === "配置已保存，已生效")).toHaveLength(1));
  await waitFor(() => expect(document.querySelector(".plugin-config-dialog__save-feedback")).toBeNull());
  expect(api.putPluginConfig).toHaveBeenCalledTimes(2);
  expect(api.putPluginConfig).toHaveBeenLastCalledWith("draft-test", { test_value: "keep this" });
  expect(save.disabled).toBe(true);
});

it("links back to an unsaved TOML draft without saving the wrong editor", async () => {
  const user = userEvent.setup();
  renderWorkspace("/dialog");
  await screen.findByLabelText("test_value");
  await user.click(screen.getByRole("tab", { name: "Raw TOML" }));
  const toml = await screen.findByRole("textbox") as HTMLTextAreaElement;
  await user.clear(toml);
  await user.type(toml, "draft = true");
  await user.click(screen.getByRole("tab", { name: "表单" }));
  const showDraft = screen.getByRole("button", { name: "查看TOML草稿" });
  expect((screen.getByRole("button", { name: "保存" }) as HTMLButtonElement).disabled).toBe(true);
  expect(api.putPluginConfig).not.toHaveBeenCalled();
  expect(api.putPluginConfigRaw).not.toHaveBeenCalled();
  await user.click(showDraft);
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("draft = true");
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putPluginConfigRaw).toHaveBeenCalledWith("draft-test", "draft = true"));
});

it("requires one confirmation before changing plugins and keeps the draft on cancel", async () => {
  const user = userEvent.setup();
  const router = renderWorkspace("/plugins/draft-test");
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "leave this here");
  await act(async () => { await router.navigate("/plugins/second", { replace: true }); });
  expect(await screen.findByRole("alertdialog", { name: "有未保存的配置草稿" })).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect(router.state.location.pathname).toBe("/plugins/draft-test");
  expect(field.value).toBe("leave this here");
  // The cancel action closes the confirmation and releases the router blocker asynchronously.
  await waitFor(() => {
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect([...router.state.blockers.values()].every(blocker => blocker.state === "unblocked")).toBe(true);
  });
  await act(async () => { await router.navigate("/plugins/second", { replace: true }); });
  await user.click(await screen.findByRole("button", { name: "不保存并离开" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/plugins/second"));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(api.putPluginConfig).not.toHaveBeenCalled();
});


it("uses the shared inset accent styling for the form and TOML switch", async () => {
  const user = userEvent.setup();
  renderWorkspace("/dialog");
  await screen.findByLabelText("test_value");
  const tabs = screen.getByRole("tablist", { name: "配置编辑模式" });
  expect(tabs.classList.contains("seg-tabs--inset")).toBe(true);
  expect(tabs.classList.contains("seg-tabs--accent")).toBe(true);
  const rawTab = screen.getByRole("tab", { name: "Raw TOML" });
  await user.click(rawTab);
  expect(rawTab.getAttribute("data-state")).toBe("active");
});
