// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { fetchConsoleSetupStatus, changeConsoleLogin } from "@/api/fullConsole";
import ConsoleSetupGuard from "./ConsoleSetupGuard";
import SetupWizardPage from "@/pages/SetupWizardPage";
import { pushConsoleToast } from "@/utils/consoleToast";

vi.mock("@/api/fullConsole", () => ({
  fetchConsoleSetupStatus: vi.fn(),
  changeConsoleLogin: vi.fn(),
}));

vi.mock("@/utils/consoleToast", async (load) => ({
  ...await load<typeof import("@/utils/consoleToast")>(),
  pushConsoleToast: vi.fn(),
}));

const fetchStatus = vi.mocked(fetchConsoleSetupStatus);
const changeLogin = vi.mocked(changeConsoleLogin);
const ready = {
  requires_setup: false, default_password_active: false, setup_completed: true, auth_configured: true,
  first_completed_at: null, updated_at: null,
};
const pending = { ...ready, requires_setup: true, default_password_active: true, setup_completed: false };

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

function wrap(children: React.ReactNode, path = "/media?view=x#detail") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { ...render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>{children}</MemoryRouter></QueryClientProvider>), client };
}

function SetupDestination() {
  const loc = useLocation();
  return <div>设置目标：{new URLSearchParams(loc.search).get("redirect")}</div>;
}

function GuardRoutes() {
  return <ConsoleSetupGuard><Routes>
    <Route path="/setup" element={<SetupDestination />} />
    <Route path="*" element={<div>业务页面</div>} />
  </Routes></ConsoleSetupGuard>;
}

it("does not mount the business page while the first check is pending or failed", async () => {
  let reject!: (error: Error) => void;
  fetchStatus.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; })).mockResolvedValueOnce(ready);
  wrap(<GuardRoutes />);
  expect(screen.getByRole("status", { name: "加载中" })).not.toBeNull();
  expect(screen.queryByText(/首次设置/)).toBeNull();
  expect(screen.queryByText("业务页面")).toBeNull();
  reject(new Error("503"));
  expect((await screen.findByRole("alert")).textContent).toContain("无法确认");
  expect(screen.queryByText("业务页面")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "重新检查" }));
  expect(await screen.findByText("业务页面")).not.toBeNull();
  expect(fetchStatus).toHaveBeenCalledTimes(2);
});

it("shows ordinary loading after a full reload and still checks the server before mounting the page", async () => {
  fetchStatus.mockResolvedValueOnce(ready);
  const first = wrap(<GuardRoutes />);
  expect(await screen.findByText("业务页面")).not.toBeNull();
  first.unmount();

  let resolve!: (status: typeof ready) => void;
  fetchStatus.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  wrap(<GuardRoutes />);
  expect(screen.getByRole("status", { name: "加载中" })).not.toBeNull();
  expect(screen.queryByText(/首次设置/)).toBeNull();
  expect(screen.queryByText("业务页面")).toBeNull();
  resolve(ready);
  expect(await screen.findByText("业务页面")).not.toBeNull();
  expect(fetchStatus).toHaveBeenCalledTimes(2);
});

it("redirects known required setup before mounting a business page and preserves deep link", async () => {
  fetchStatus.mockResolvedValue(pending);
  wrap(<GuardRoutes />);
  expect(await screen.findByText("设置目标：/media?view=x#detail")).not.toBeNull();
  expect(screen.queryByText("业务页面")).toBeNull();
  expect(fetchStatus).toHaveBeenCalledTimes(1);
});

it("does not trust a successful but malformed setup payload", async () => {
  fetchStatus.mockResolvedValue({} as typeof ready);
  wrap(<GuardRoutes />);
  expect(await screen.findByRole("alert")).not.toBeNull();
  expect(screen.queryByText("业务页面")).toBeNull();
});

it("shares the confirmed setup query when opening the wizard and permits form submission", async () => {
  fetchStatus.mockResolvedValueOnce(pending).mockResolvedValueOnce(ready);
  changeLogin.mockResolvedValue({ message: "已保存" });
  wrap(<ConsoleSetupGuard><SetupWizardPage /></ConsoleSetupGuard>, "/setup");
  const first = await screen.findByLabelText("新密钥", { exact: true });
  const second = screen.getByLabelText("确认密钥", { exact: true });
  expect(fetchStatus).toHaveBeenCalledTimes(1);
  fireEvent.change(first, { target: { value: "newkey123" } });
  fireEvent.change(second, { target: { value: "newkey123" } });
  fireEvent.submit(first.closest("form")!);
  await waitFor(() => expect( (screen.getByRole("button", { name: "继续到 仪表盘" }) as HTMLButtonElement).disabled).toBe(false));
  expect(changeLogin).toHaveBeenCalledTimes(1);
  expect(fetchStatus).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(/密钥已保存；无法确认首次设置状态/)).toBeNull();
  expect(pushConsoleToast).toHaveBeenCalledTimes(1);
  expect(pushConsoleToast).toHaveBeenCalledWith("控制台密钥已更新");
});

it("disables setup password and continuation on a failed status check, and recovers on retry", async () => {
  fetchStatus.mockRejectedValueOnce(new Error("503")).mockResolvedValueOnce(pending);
  wrap(<SetupWizardPage />, "/setup");
  expect(await screen.findByRole("alert")).not.toBeNull();
  const input = screen.getByLabelText("新密钥", { exact: true }) as HTMLInputElement;
  const save = screen.getByRole("button", { name: "保存密钥" }) as HTMLButtonElement;
  expect(input.disabled).toBe(true);
  expect(save.disabled).toBe(true);
  expect((screen.getByRole("button", { name: "继续到 仪表盘" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.submit(input.closest("form")!);
  expect(changeLogin).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "重新检查" }));
  await waitFor(() => expect(save.disabled).toBe(false));
  expect(fetchStatus).toHaveBeenCalledTimes(2);
  expect(input.disabled).toBe(false);
  expect(changeLogin).not.toHaveBeenCalled();
});

it("keeps the wizard retryable after a password save succeeds but its status refresh fails", async () => {
  fetchStatus.mockResolvedValueOnce(pending).mockRejectedValueOnce(new Error("503")).mockResolvedValueOnce(ready);
  changeLogin.mockResolvedValue({ message: "已保存" });
  wrap(<ConsoleSetupGuard><SetupWizardPage /></ConsoleSetupGuard>, "/setup");
  const first = await screen.findByLabelText("新密钥", { exact: true }) as HTMLInputElement;
  fireEvent.change(first, { target: { value: "newkey123" } });
  fireEvent.change(screen.getByLabelText("确认密钥", { exact: true }), { target: { value: "newkey123" } });
  fireEvent.submit(first.closest("form")!);
  expect((await screen.findByRole("alert")).textContent).toContain("密钥已保存；无法确认首次设置状态");
  expect(first.disabled).toBe(true);
  expect(first.value).toBe("");
  fireEvent.submit(first.closest("form")!);
  expect(changeLogin).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "重新检查" }));
  await waitFor(() => expect((screen.getByRole("button", { name: "继续到 仪表盘" }) as HTMLButtonElement).disabled).toBe(false));
  expect(changeLogin).toHaveBeenCalledTimes(1);
  expect(fetchStatus).toHaveBeenCalledTimes(3);
  expect(screen.queryByText(/密钥已保存；无法确认首次设置状态/)).toBeNull();
});

function EditingBusinessPage() {
  const client = useQueryClient();
  return <div>
    <label htmlFor="edit-draft">配置草稿</label>
    <input id="edit-draft" defaultValue="" />
    <button type="button" onClick={() => void client.invalidateQueries({ queryKey: ["auth-setup"] })}>后台复检</button>
  </div>;
}

it("preserves an already confirmed business draft when a background check temporarily fails", async () => {
  fetchStatus.mockResolvedValueOnce(ready).mockRejectedValueOnce(new Error("503")).mockResolvedValueOnce(pending);
  const { client } = wrap(<ConsoleSetupGuard><Routes><Route path="/setup" element={<SetupDestination />} /><Route path="*" element={<EditingBusinessPage />} /></Routes></ConsoleSetupGuard>);
  const draft = await screen.findByLabelText("配置草稿") as HTMLInputElement;
  fireEvent.change(draft, { target: { value: "未保存配置" } });
  fireEvent.click(screen.getByRole("button", { name: "后台复检" }));
  await waitFor(() => expect(client.getQueryState(["auth-setup"])?.status).toBe("error"));
  expect(fetchStatus).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByLabelText("配置草稿")).toBe(draft);
  expect(draft.value).toBe("未保存配置");
  fireEvent.click(screen.getByRole("button", { name: "后台复检" }));
  expect(await screen.findByText("设置目标：/media?view=x#detail")).not.toBeNull();
  expect(fetchStatus).toHaveBeenCalledTimes(3);
});

it("does not grant initial access when the old Bot lacks the setup endpoint", async () => {
  fetchStatus.mockRejectedValueOnce({ isAxiosError: true, response: { status: 404 } });
  wrap(<GuardRoutes />);
  expect((await screen.findByRole("alert")).textContent).toContain("当前 Bot 未提供首次设置接口");
  expect(screen.queryByText("业务页面")).toBeNull();
});
