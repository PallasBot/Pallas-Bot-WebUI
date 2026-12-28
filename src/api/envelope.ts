import type { ApiOk } from "./pallasTypes";

function unwrap<T>(body: unknown, strict: boolean, path?: string): T {
  const record = body && typeof body === "object" ? body as Record<string, unknown> : null;
  if (record?.ok === false || (strict && record?.ok !== true)) {
    const reason = record?.detail || record?.error || record?.message;
    const message = typeof reason === "object" ? JSON.stringify(reason) : String(reason || "");
    if (path) throw new Error(`${path}: 响应异常${message ? `：${message}` : ""}`);
    throw new Error(message || "request failed");
  }
  if (strict || (record && "data" in record)) return record?.data as T;
  return body as T;
}

/** 旧接口也可能直接返回业务数据 */
export function envelopeData<T>(body: unknown): T {
  return unwrap<T>(body, false);
}

export function unwrapConsoleData<T>(body: ApiOk<T> | null | undefined, path?: string): T {
  return unwrap<T>(body, true, path);
}
