// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LoginPage from "./LoginPage";

const api = vi.hoisted(() => ({ login: vi.fn(), change: vi.fn() }));
vi.mock("@/api/consoleAuth", () => ({
  postConsoleAuthLogin: api.login,
  changeConsoleLoginFromSignIn: api.change,
  sanitizeConsoleNext: () => "/pallas/",
}));

beforeEach(() => {
  api.login.mockReset();
  api.change.mockReset();
});
afterEach(cleanup);

function openPage(path = "/login") {
  render(<MemoryRouter initialEntries={[path]}><LoginPage /></MemoryRouter>);
}

it("does not display arbitrary notices from the sign-in URL", () => {
  openPage("/login?reason=arbitrary-link-message");
  expect(screen.queryByText("arbitrary-link-message")).toBeNull();
});

it("separates recovery from changing a key and returns to a blank sign-in after a verified change", async () => {
  const user = userEvent.setup();
  api.change.mockResolvedValue(undefined);
  openPage();
  const signIn = screen.getByLabelText("登录密钥", { exact: true }) as HTMLInputElement;
  expect(signIn.name).toBe("password");
  expect(signIn.autocomplete).toBe("current-password");
  expect(signIn.form).not.toBeNull();
  const recovery = screen.getByRole("link", { name: "忘记密钥？" });
  expect(recovery.getAttribute("href")).toContain("#forgot-console-password");
  await user.click(screen.getByRole("button", { name: "更换登录密钥" }));
  const current = screen.getByLabelText("当前密钥", { exact: true });
  expect(document.activeElement).toBe(current);
  expect(current.getAttribute("autocomplete")).toBe("current-password");
  await user.type(current, "test-current-key");
  const next = screen.getByLabelText("新密钥", { exact: true });
  expect(next.getAttribute("autocomplete")).toBe("new-password");
  await user.type(next, "test-new-key");
  const confirmation = screen.getByLabelText("确认新密钥", { exact: true });
  await user.type(confirmation, "different");
  const save = screen.getByRole("button", { name: "更换密钥" });
  await user.click(save);
  expect(screen.getByRole("alert").textContent).toContain("不一致");
  expect(api.change).not.toHaveBeenCalled();
  await user.clear(confirmation);
  expect(screen.queryByRole("alert")).toBeNull();
  await user.type(confirmation, "test-new-key");
  await user.click(save);
  await waitFor(() => expect(screen.getByRole("heading", { name: "登录控制台" })).not.toBeNull());
  expect(screen.getByRole("status").textContent).toContain("请使用新密钥重新登录");
  expect((screen.getByLabelText("登录密钥", { exact: true }) as HTMLInputElement).value).toBe("");
  expect(api.change).toHaveBeenCalledExactlyOnceWith("test-current-key", "test-new-key");
  expect(api.login).not.toHaveBeenCalled();
});
