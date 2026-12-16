// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { changeConsoleLoginFromSignIn, sanitizeConsoleNext } from "./consoleAuth";

beforeEach(() => vi.stubEnv("BASE_URL", "/pallas/"));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

it("keeps sign-in redirects inside the console, excluding the sign-in page", () => {
  expect(sanitizeConsoleNext("/pallas/logs?q=one#more")).toBe("/pallas/logs?q=one#more");
  for (const unsafe of [
    "https://unrelated.example/", "//unrelated.example/", "/pallas-other/logs",
    "/pallas/../elsewhere", "/pallas/%2e%2e/outside", "/pallas/login#loop", "/pallas/l%6fgin",
    "/pallas/%2felsewhere", "/pallas/%5celsewhere", "/pallas\\..\\outside",
  ]) expect(sanitizeConsoleNext(unsafe)).toBe("/pallas/");
});

it("changes the key only with a fresh server-verified session, without cookies or a URL token", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(json({ ok: true, data: { token: "test-in-memory-token" } }))
    .mockResolvedValueOnce(json({ ok: true, data: { message: "已保存" } }));
  vi.stubGlobal("fetch", fetch);
  await changeConsoleLoginFromSignIn("test-old-key", "新密钥-test");
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[0]).toEqual(["/pallas/api/auth/login", expect.objectContaining({
    credentials: "omit", redirect: "error", body: JSON.stringify({ password: "test-old-key" }),
  })]);
  expect(fetch.mock.calls[1]).toEqual(["/pallas/api/security/console-login", expect.objectContaining({
    credentials: "omit", redirect: "error", body: JSON.stringify({ new_password: "新密钥-test" }),
    headers: { "Content-Type": "application/json", "X-Pallas-Token": "test-in-memory-token" },
  })]);
});

it("does not send the new key after a rejected current key or a bogus login response", async () => {
  for (const response of [
    json({ detail: "密码错误" }, 401),
    json({ ok: true, data: {} }),
    new Response("<html>login</html>"),
  ]) {
    const fetch = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetch);
    await expect(changeConsoleLoginFromSignIn("test-old-key", "test-new-key")).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  }
});

it("does not retry an unconfirmed write on its own", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(json({ ok: true, data: { token: "test-in-memory-token" } }))
    .mockRejectedValueOnce(new TypeError("Network interrupted"));
  vi.stubGlobal("fetch", fetch);
  await expect(changeConsoleLoginFromSignIn("test-old", "test-new-key")).rejects.toThrow(/先尝试用新密钥登录/);
  expect(fetch).toHaveBeenCalledTimes(2);
});
