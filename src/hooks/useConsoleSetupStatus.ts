import { useQuery } from "@tanstack/react-query";
import { fetchConsoleSetupStatus } from "@/api/fullConsole";
import type { ConsoleSetupStatus } from "@/api/pallasTypes";
import { isAxiosError } from "axios";

export function useConsoleSetupStatus() {
  return useQuery({
    queryKey: ["auth-setup"],
    queryFn: fetchConsoleSetupStatus,
    staleTime: 30_000,
  });
}

/** 校验运行时响应；旧端或异常代理返回的空对象不表示已设置。 */
export function isKnownSetupStatus(data: unknown): data is ConsoleSetupStatus {
  if (!data || typeof data !== "object") return false;
  const status = data as Partial<ConsoleSetupStatus>;
  return typeof status.requires_setup === "boolean" && typeof status.default_password_active === "boolean";
}

export function setupCheckError(error: unknown): string {
  if (isAxiosError(error) && error.response?.status === 404) {
    return "当前 Bot 未提供首次设置接口；请检查 Bot 与控制台版本";
  }
  return "无法确认首次设置状态；检查 Bot 连接后重新检查";
}
