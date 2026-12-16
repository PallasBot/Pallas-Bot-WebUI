import { expect, it } from "vitest";
import type { LogEntry } from "@/api/pallasTypes";
import { logDiagnosticPath, matchesLogDiagnostic, readLogDiagnostic } from "./logDiagnostics";

const clock = Date.parse("2026-12-16T06:44:00Z");

function entry(overrides: Partial<LogEntry> = {}): LogEntry {
  return { id: 1, time: "2026-12-16T14:43:59+08:00", scope: "hub/update_api", level: "error", message: "[WebUI] WebUI 更新失败", ...overrides };
}

it("encodes only approved context, dropping arbitrary text or malformed query values", () => {
  const path = logDiagnosticPath("plugin", clock, "pb_duel");
  expect(readLogDiagnostic(path.split("?")[1])).toEqual({ topic: "plugin", at: clock, plugin: "pb_duel", label: "插件配置" });
  expect(logDiagnosticPath("plugin", clock, "password=mock&other=bad")).not.toContain("password");
  expect(readLogDiagnostic("?diagnostic=__proto__&at=1797403440")).toBeNull();
  expect(readLogDiagnostic("?diagnostic=webui&at=2026-12-16")).toBeNull();
});

it("distinguishes update contexts and time zones without filtering old local-time logs by the browser clock", () => {
  const web = readLogDiagnostic(logDiagnosticPath("webui", clock).split("?")[1])!;
  const auto = readLogDiagnostic(logDiagnosticPath("auto", clock).split("?")[1])!;
  expect(matchesLogDiagnostic(entry(), web)).toBe(true);
  expect(matchesLogDiagnostic(entry({ time: "2026-12-16T06:38:58Z" }), web)).toBe(false);
  expect(matchesLogDiagnostic(entry({ scope: "worker-1/other", message: "unrelated" }), web)).toBe(false);
  expect(matchesLogDiagnostic(entry({ time: "2026-12-16T14:43:59", message: "更新 WebUI 时出错" }), web)).toBe(true);
  const automatic = entry({ scope: "hub/webui_auto_update", message: "自动更新失败" });
  expect(matchesLogDiagnostic(automatic, web)).toBe(false);
  expect(matchesLogDiagnostic(automatic, auto)).toBe(true);
  expect(matchesLogDiagnostic(entry({ message: "Bot 仓库更新失败" }), web)).toBe(false);
});

it("uses the exact plugin identifier on warnings and also accepts configuration errors without one", () => {
  const diagnostic = readLogDiagnostic(logDiagnosticPath("plugin", clock, "pb_duel").split("?")[1])!;
  expect(matchesLogDiagnostic(entry({ scope: "worker-3/pb_duel", message: "failed" }), diagnostic)).toBe(true);
  expect(matchesLogDiagnostic(entry({ scope: "worker-3/pb_duel_other", message: "failed" }), diagnostic)).toBe(false);
  expect(matchesLogDiagnostic(entry({ scope: "hub/plugin_config", message: "validation failed" }), diagnostic)).toBe(true);
});
