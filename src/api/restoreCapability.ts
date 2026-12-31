import { http } from "./http";

/** 只读检测恢复路由；旧版或代理无法明确确认时不承诺可撤销。 */
export async function probeRestoreSupport(path: "/files/restore" | "/draw-archive/restore"): Promise<boolean> {
  try {
    const response = await http.options(path, { timeout: 3000, validateStatus: status => status === 405 });
    return response.status === 405 && String(response.headers.allow ?? "").split(",").some(method => method.trim().toUpperCase() === "POST");
  } catch {
    return false;
  }
}
