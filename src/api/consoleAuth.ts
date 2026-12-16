import axios, { isAxiosError } from "axios";

const baseRoot = () => ((import.meta.env.BASE_URL as string) || "/pallas/").replace(/\/$/, "");
const apiBase = () => `${baseRoot()}/api`;

/** 登录页 / 401 跳转共用：校验 next，必须落在控制台基址下。 */
export function sanitizeConsoleNext(raw: string | null | undefined): string {
  const root = baseRoot();
  const fallback = `${root}/`;
  const next = raw?.trim();
  if (!next?.startsWith("/") || next.startsWith("//")) return fallback;
  try {
    const base = "https://pallas.invalid";
    const url = new URL(next, base);
    if (url.origin !== base || /%(?:2f|5c|25)/i.test(url.pathname)) return fallback;
    const path = decodeURIComponent(url.pathname);
    if (path !== root && !path.startsWith(`${root}/`)) return fallback;
    if (path === `${root}/login` || path.startsWith(`${root}/login/`)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export function isConsoleLoginPath(pathname = typeof window !== "undefined" ? window.location.pathname : ""): boolean {
  return pathname.endsWith("/login") || pathname.endsWith("/login/");
}

/** 会话失效：整页进入 SPA 登录（携带 next + reason）。 */
export function redirectToConsoleLogin(reason: string) {
  if (typeof window === "undefined") return;
  if (isConsoleLoginPath()) return;
  const root = baseRoot();
  const next = `${window.location.pathname || ""}${window.location.search || ""}${window.location.hash || ""}`;
  const q = new URLSearchParams();
  if (reason.trim()) q.set("reason", reason.trim());
  const safeNext = sanitizeConsoleNext(next);
  if (safeNext !== `${root}/`) q.set("next", safeNext);
  const qs = q.toString();
  window.location.assign(`${root}/login${qs ? `?${qs}` : ""}`);
}

/** POST /api/auth/login —— 不走全局 401 拦截，避免密码错误时循环跳转。 */
export async function postConsoleAuthLogin(password: string): Promise<void> {
  try {
    await axios.post(
      `${apiBase()}/auth/login`,
      { password },
      {
        timeout: 20000,
        withCredentials: true,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (e) {
    if (isAxiosError(e) && e.response?.status === 401) {
      throw new Error("登录密钥不正确，请重试。");
    }
    if (isAxiosError(e)) {
      const d = e.response?.data;
      if (d && typeof d === "object") {
        const detail = (d as { detail?: unknown }).detail;
        if (typeof detail === "string" && detail.trim()) {
          throw new Error(detail);
        }
        const err = (d as { error?: unknown }).error;
        if (typeof err === "string" && err.trim() && err !== "validation_error") {
          throw new Error(err);
        }
      }
      if (e.response?.status === 422) {
        throw new Error("登录请求无效，请刷新页面后重试；若仍失败请重启 Bot。");
      }
      throw new Error(e.message || "登录失败");
    }
    throw e instanceof Error ? e : new Error(String(e));
  }
}


async function postConsoleAuthWithoutCookies(
  endpoint: "/auth/login" | "/security/console-login",
  body: Record<string, string>,
  sessionToken?: string,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${apiBase()}${endpoint}`, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(sessionToken ? { "X-Pallas-Token": sessionToken } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (endpoint === "/auth/login" && response.status === 401) {
      throw new Error("当前密钥不正确，未作修改。");
    }
    if (response.status === 429) throw new Error("尝试过于频繁，请稍后再试。");
    if (endpoint === "/security/console-login" && (response.status === 401 || response.status === 403)) {
      throw new Error("验证已失效，请重新输入当前密钥后再试。");
    }
    if (!response.ok) {
      throw new Error(endpoint === "/auth/login" ? "暂时无法验证当前密钥，请稍后再试。" : "未确认密钥是否已更新。请先尝试用新密钥登录。");
    }
    let payload: { ok?: unknown; data?: unknown } | null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (payload?.ok !== true) {
      throw new Error(endpoint === "/auth/login" ? "服务未返回有效的验证结果。" : "未确认密钥是否已更新。请先尝试用新密钥登录。");
    }
    return payload.data;
  } catch (error) {
    if (error instanceof TypeError || controller.signal.aborted) {
      throw new Error(endpoint === "/auth/login" ? "连接中断，未验证当前密钥。请检查网络后再试。" : "连接中断，未确认密钥是否已更新。请先尝试用新密钥登录。");
    }
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

/** 重新验证当前密钥；一次操作内持有会话凭证，不写 Cookie 或浏览器存储。 */
export async function changeConsoleLoginFromSignIn(currentPassword: string, newPassword: string): Promise<void> {
  const data = await postConsoleAuthWithoutCookies("/auth/login", { password: currentPassword });
  const token = typeof data === "object" && data !== null && "token" in data ? data.token : null;
  if (typeof token !== "string" || !token.trim()) throw new Error("服务未返回有效的验证凭证。");
  await postConsoleAuthWithoutCookies("/security/console-login", { new_password: newPassword }, token);
}
