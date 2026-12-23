// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import {
  createMemoryRouter,
  Link,
  Route,
  Routes,
  RouterProvider,
} from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import CommonConfigForm from "@/components/CommonConfigForm";
import { DraftProtectionProvider } from "@/components/DraftProtection";

const api = vi.hoisted(() => ({
  fetchCommonConfig: vi.fn(),
  fetchCommonConfigRaw: vi.fn(),
  putCommonConfig: vi.fn(),
  putCommonConfigRaw: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/api/console", () => api);
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: api.toast }));
vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: new Set(), toggleFavorite: vi.fn() }),
}));
vi.mock("@/components/config/DynamicConfigPanel", () => ({
  default: ({
    fields,
    fieldValues,
    onFieldChange,
  }: {
    fields: Array<{ name: string }>;
    fieldValues: Record<string, string>;
    onFieldChange: (name: string, value: string) => void;
  }) => (
    <>
      {fields.map((field) => (
        <label key={field.name}>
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
}));

let serverValue = "server value";
let serverRaw = "original = true\n";

function EditorPage() {
  const [mode, setMode] = useState<"form" | "raw">("form");
  const queryClient = useQueryClient();
  return (
    <>
      <button type="button" onClick={() => setMode((current) => current === "form" ? "raw" : "form")}>
        toggle mode
      </button>
      <button type="button" onClick={() => void queryClient.invalidateQueries({ queryKey: ["common-config", "llm"] })}>
        refresh config
      </button>
      <button type="button" onClick={() => void queryClient.invalidateQueries({ queryKey: ["common-config-raw", "llm"] })}>
        refresh raw
      </button>
      <Link to="/away">leave editor</Link>
      <CommonConfigForm sectionId="llm" mode={mode} />
    </>
  );
}

function SectionSwitchEditor() {
  const [sectionId, setSectionId] = useState("llm");
  return (
    <>
      <button type="button" onClick={() => setSectionId(sectionId === "llm" ? "other" : "llm")}>
        switch section
      </button>
      <CommonConfigForm sectionId={sectionId} />
    </>
  );
}

function TestRoot() {
  return (
    <DraftProtectionProvider>
      <Routes>
        <Route path="/edit" element={<EditorPage />} />
        <Route path="/away" element={<p>away page</p>} />
      </Routes>
    </DraftProtectionProvider>
  );
}

function renderEditor() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "*", element: <TestRoot /> }], {
    initialEntries: ["/edit"],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  vi.clearAllMocks();
  serverValue = "server value";
  serverRaw = "original = true\n";
  api.fetchCommonConfig.mockImplementation(async () => ({
    fields: [{ name: "test_value", kind: "string", current: serverValue }],
  }));
  api.fetchCommonConfigRaw.mockImplementation(async () => serverRaw);
  api.putCommonConfig.mockImplementation(async (_section: string, values: Record<string, string>) => {
    serverValue = values.test_value;
  });
  api.putCommonConfigRaw.mockImplementation(async (_section: string, value: string) => {
    serverRaw = value;
  });
});

afterEach(cleanup);

it("preserves form/raw drafts across mode switches and refetches; failed saves stay dirty", async () => {
  const user = userEvent.setup();
  const router = renderEditor();
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await waitFor(() => expect(field.value).toBe("server value"));
  await user.clear(field);
  await user.type(field, "form draft");

  await user.click(screen.getByRole("button", { name: "toggle mode" }));
  const raw = await screen.findByRole("textbox") as HTMLTextAreaElement;
  await user.clear(raw);
  await user.type(raw, "raw draft = true");
  await user.click(screen.getByRole("button", { name: "toggle mode" }));
  expect((screen.getByLabelText("test_value") as HTMLInputElement).value).toBe("form draft");

  serverValue = "server refresh";
  await user.click(screen.getByRole("button", { name: "refresh config" }));
  await waitFor(() => expect(api.fetchCommonConfig).toHaveBeenCalledTimes(2));
  expect((screen.getByLabelText("test_value") as HTMLInputElement).value).toBe("form draft");

  api.putCommonConfig.mockRejectedValueOnce(new Error("offline"));
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect((screen.getByLabelText("test_value") as HTMLInputElement).value).toBe("form draft");
  expect((await screen.findByRole("alert")).textContent).toContain("草稿仍保留");
  await user.type(screen.getByLabelText("test_value"), " revised");
  expect(screen.queryByRole("alert")).toBeNull();

  await user.click(screen.getByRole("link", { name: "leave editor" }));
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect(router.state.location.pathname).toBe("/edit");

  await user.click(screen.getByRole("button", { name: "toggle mode" }));
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("raw draft = true");
});

it.each([
  [{ saved: true, runtime_status: "applied" }, "配置已保存，已生效", null],
  [{ saved: true, runtime_status: "restart_required" }, "配置已保存，重启后生效", "status"],
  [{ saved: true, runtime_status: "reload_failed" }, "配置已保存，但未能更新当前运行的配置", "alert"],
  [{ saved: true, runtime_status: "unknown" }, "配置已保存", null],
  [undefined, "配置已保存", null],
  [{ saved: false, runtime_status: "unknown" }, "配置保存结果未能确认，请刷新核对", "alert"],
])("announces config application %# once unless action or verification is needed", async (application, message, role) => {
  const user = userEvent.setup();
  api.putCommonConfig.mockImplementationOnce(async (_section: string, values: Record<string, string>) => {
    serverValue = values.test_value;
    return application ? { application } : {};
  });
  renderEditor();
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "new value");
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.toast).toHaveBeenCalledWith(message, role === "alert" ? "err" : "ok"));
  expect(api.toast).toHaveBeenCalledTimes(1);
  if (role) expect((await screen.findByRole(role)).textContent).toContain(message);
  else expect(screen.queryByText(message)).toBeNull();
});

it("shows raw TOML save status from the application response", async () => {
  const user = userEvent.setup();
  api.putCommonConfigRaw.mockImplementationOnce(async (_section: string, toml: string) => {
    serverRaw = toml;
    return { application: { saved: true, runtime_status: "applied" } };
  });
  renderEditor();
  await user.click(screen.getByRole("button", { name: "toggle mode" }));
  const raw = await screen.findByRole("textbox") as HTMLTextAreaElement;
  await user.clear(raw);
  await user.type(raw, "changed = true");
  await user.click(screen.getByRole("button", { name: "保存 TOML" }));
  await waitFor(() => expect(api.toast).toHaveBeenCalledWith("配置已保存，已生效", "ok"));
  expect(screen.queryByText("配置已保存，已生效")).toBeNull();
  await user.type(raw, "\nextra = true");
  expect(screen.queryByText("配置已保存，已生效")).toBeNull();
});

it("clears application feedback after an edit or a refresh that returns different saved values", async () => {
  const user = userEvent.setup();
  api.putCommonConfig.mockImplementationOnce(async (_section: string, values: Record<string, string>) => {
    serverValue = values.test_value;
    return { application: { saved: true, runtime_status: "restart_required" } };
  });
  renderEditor();
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "saved");
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect(await screen.findByText("配置已保存，重启后生效")).toBeTruthy();

  await user.type(field, " changed");
  expect(screen.queryByText("配置已保存，重启后生效")).toBeNull();
  api.putCommonConfig.mockImplementationOnce(async (_section: string, values: Record<string, string>) => {
    serverValue = values.test_value;
    return { application: { saved: true, runtime_status: "restart_required" } };
  });
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect(await screen.findByText("配置已保存，重启后生效")).toBeTruthy();

  serverValue = "external update";
  await user.click(screen.getByRole("button", { name: "refresh config" }));
  await waitFor(() => expect(screen.queryByText("配置已保存，重启后生效")).toBeNull());
});

it("hides feedback immediately when switching to another config section", async () => {
  const user = userEvent.setup();
  api.putCommonConfig.mockImplementationOnce(async (_section: string, values: Record<string, string>) => {
    serverValue = values.test_value;
    return { application: { saved: true, runtime_status: "restart_required" } };
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "*", element: (
    <QueryClientProvider client={queryClient}>
      <DraftProtectionProvider>
        <SectionSwitchEditor />
      </DraftProtectionProvider>
    </QueryClientProvider>
  ) }], { initialEntries: ["/edit"] });
  render(<RouterProvider router={router} />);
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "saved");
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect(await screen.findByText("配置已保存，重启后生效")).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "switch section" }));
  expect(screen.queryByText("配置已保存，重启后生效")).toBeNull();
});

it("does not let an older save response clear edits made while saving", async () => {
  const user = userEvent.setup();
  renderEditor();
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "submitted");

  let resolveSave!: () => void;
  api.putCommonConfig.mockImplementationOnce(() => new Promise<void>((resolve) => {
    resolveSave = () => {
      serverValue = "submitted";
      resolve();
    };
  }));
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledTimes(1));
  await user.clear(field);
  await user.type(field, "newer draft");
  resolveSave();

  await waitFor(() => expect((screen.getByLabelText("test_value") as HTMLInputElement).value).toBe("newer draft"));
  await screen.findByRole("button", { name: "保存" });
  expect((screen.getByRole("button", { name: "保存" }) as HTMLButtonElement).disabled).toBe(false);
});

it("saves only edited llm fields even when another field changed during the draft", async () => {
  const user = userEvent.setup();
  api.fetchCommonConfig.mockImplementation(async () => ({
    fields: [
      { name: "test_value", kind: "string", current: serverValue },
      { name: "unrelated", kind: "string", current: "old" },
    ],
  }));
  renderEditor();
  const field = await screen.findByLabelText("test_value") as HTMLInputElement;
  await user.clear(field);
  await user.type(field, "my draft");
  api.fetchCommonConfig.mockImplementation(async () => ({
    fields: [
      { name: "test_value", kind: "string", current: serverValue },
      { name: "unrelated", kind: "string", current: "updated elsewhere" },
    ],
  }));
  await user.click(screen.getByRole("button", { name: "refresh config" }));
  await user.click(screen.getByRole("button", { name: "保存" }));
  await waitFor(() => expect(api.putCommonConfig).toHaveBeenCalledWith("llm", { test_value: "my draft" }));
});

it("does not overwrite newer configuration with stale raw TOML", async () => {
  const user = userEvent.setup();
  renderEditor();
  await user.click(screen.getByRole("button", { name: "toggle mode" }));
  const raw = await screen.findByRole("textbox") as HTMLTextAreaElement;
  await waitFor(() => expect(raw.value).toBe(serverRaw));
  await user.clear(raw);
  await user.type(raw, "my_draft = true");
  serverRaw = "newer = true\n";
  await user.click(screen.getByRole("button", { name: "保存 TOML" }));
  expect((await screen.findByRole("alert")).textContent).toContain("配置已在其他表单修改");
  expect(api.putCommonConfigRaw).not.toHaveBeenCalled();
  expect(raw.value).toBe("my_draft = true");
  await user.click(screen.getByRole("button", { name: "重新读取" }));
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "取消" }));
  expect(raw.value).toBe("my_draft = true");
  await user.click(screen.getByRole("button", { name: "重新读取" }));
  const dialog = await screen.findByRole("alertdialog");
  const confirm = Array.from(dialog.querySelectorAll("button")).find((button) => button.textContent === "重新读取")!;
  await user.click(confirm);
  await waitFor(() => expect(raw.value).toBe(serverRaw));
  expect(api.putCommonConfigRaw).not.toHaveBeenCalled();
});
