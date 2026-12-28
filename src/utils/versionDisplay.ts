import type { BotUpdateCheckData, CommunityVersionCountData, UpdateCheckData } from "@/api/pallasTypes";
import type { HealthResponse } from "@/api/health";

import { shortenWebuiDevTag } from "./webuiDevTag";

/** 运行环境展示用：去掉常见 git 哈希片段（短/长 hex、+g…、尾段 ` · abcd123` 等） */
export function displayVersionWithoutSha(input: string | null | undefined): string {
  const raw = (input ?? "").trim();
  if (!raw) return "";
  let s = shortenWebuiDevTag(raw);
  s = s.replace(/\s*·\s*[0-9a-f]{4,40}\b/gi, "");
  s = s.replace(/\s+git\s+[0-9a-f]{4,40}\s*$/i, "");
  s = s.replace(/\+g[0-9a-f]{4,40}/gi, "");
  s = s.replace(/\[[0-9a-f]{4,40}\]/gi, "");
  s = s.replace(/\s*\(\s*[0-9a-f]{7,40}\s*\)\s*$/gi, "");
  return s.trim();
}

/** 与发版 tag（v*）对齐：已有 v 则保留，纯数字 semver 补 v */
export function withVersionVPrefix(input: string): string {
  const s = input.trim();
  if (!s || s === "—") return s;
  if (/^v/i.test(s)) return `v${s.slice(1)}`;
  if (/^\d/.test(s)) return `v${s}`;
  return s;
}

function pickCleanVersion(input: string | null | undefined): string {
  const raw = (input ?? "").trim();
  if (!raw) return "";
  const cleaned = displayVersionWithoutSha(raw);
  return cleaned || raw;
}

/** The process reports this identity at boot; never fill it with the current checkout. */
export function botStartupVersion(health: Pick<HealthResponse, "pallas_bot"> | null | undefined): string | undefined {
  const version = health?.pallas_bot?.trim();
  return version && !/^(?:unknown|—)$/i.test(version) ? version : undefined;
}

export type ConsoleResourceVersionOptions = {
  /** 构建时 package.json 版本（__WEBUI_VERSION__） */
  webuiBuildVersion?: string;
  /** 显式 dev 模式；缺省时读 health.console.pallas_webui_dev_mode */
  devMode?: boolean;
};

/** 侧栏/首页统一的控制台资源版本展示 */
export function consoleResourceVersionLabel(
  health: HealthResponse | null | undefined,
  webUpdate?: UpdateCheckData | null,
  options?: ConsoleResourceVersionOptions,
): string {
  const buildVer = pickCleanVersion(options?.webuiBuildVersion);

  // 优先展示当前浏览器已加载的 bundle 版本（与 package.json / 构建产物一致），
  // 避免 /health 缓存或 dist 内 console-version.json 滞后时侧栏仍显示旧号。
  if (buildVer) {
    return withVersionVPrefix(buildVer);
  }

  const fromHealth = pickCleanVersion(health?.console?.version);
  if (fromHealth) return withVersionVPrefix(fromHealth);

  const fromWeb = pickCleanVersion(webUpdate?.current_tag);
  if (fromWeb) return withVersionVPrefix(fromWeb);

  return "—";
}

/** Brand chrome only: retain the release/development distinction without the long Git suffix. */
export function compactShellVersion(raw: string | undefined): string {
  if (!raw?.trim()) return "—";
  const version = withVersionVPrefix(shortenWebuiDevTag(raw.trim()));
  return version.replace(/^(v\d+\.\d+\.\d+)-dev(?:\+[0-9a-f]+)?$/i, "$1-dev")
    .replace(/^(v\d+\.\d+\.\d+)-\d+-g[0-9a-f]+(?:-dirty)?$/i, "$1-dev");
}

/** 统计与语料「在线版本分布」：统一 v 前缀并合并同版本套数 */
export function mergeCommunityVersionRows(
  rows: readonly CommunityVersionCountData[] | null | undefined,
): CommunityVersionCountData[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const merged = new Map<string, number>();
  for (const row of rows) {
    if (!Number.isFinite(row.count) || row.count <= 0) continue;
    const raw = (row.version ?? "").trim();
    const cleaned = raw ? displayVersionWithoutSha(raw) || raw : "";
    const version = withVersionVPrefix(cleaned);
    merged.set(version, (merged.get(version) ?? 0) + row.count);
  }
  return [...merged.entries()]
    .map(([version, count]) => ({ version, count }))
    .sort((a, b) => b.count - a.count);
}

/** 更新页「当前」展示：与检查接口 current_tag 对齐并统一清洗 */
export function updateCheckCurrentTagLabel(tag: string | null | undefined): string {
  const cleaned = pickCleanVersion(tag);
  return cleaned || "—";
}

/** 侧栏/首页统一的 Pallas-Bot 版本展示（优先 update check 的 current_tag） */
export function pallasBotVersionLabel(
  health: HealthResponse | null | undefined,
  botUpdate: BotUpdateCheckData | null | undefined,
): string {
  const tag = (botUpdate?.current_tag ?? "").trim();
  if (tag) {
    const cleaned = displayVersionWithoutSha(tag);
    return cleaned || tag;
  }
  const pb = (health?.pallas_bot ?? "").trim();
  const cleaned = displayVersionWithoutSha(pb);
  return cleaned || pb || "—";
}
