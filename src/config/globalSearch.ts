import type { PluginRow } from "@/api/console";
import { pluginDisplayTitle, pluginResolvedId } from "@/utils/pluginDisplayMeta";
import { isInboundFilterField } from "@/config/inboundFilterFields";
import { MAIN_NAV_ITEMS } from "@/config/mainNav";
import { AI_WORKSPACE_ITEMS, isAiWorkspace } from "@/config/aiWorkspaceNav";
import { AI_CONFIG_ROUTE_ITEMS } from "@/config/aiConfigSections";
import { AI_OBSERVATION_DEFAULT_PATH } from "@/config/aiObservationSections";
import type { MainNavItem } from "@/config/mainNav";

export type ConfigSearchField = {
  scope: string; source: string; source_label: string; name: string; label: string;
  description: string; env_key: string; group: string; surface: string; anchor?: string;
};
export type ConfigSearchIndex = { fields: ConfigSearchField[]; complete: boolean };
export type ConfigHit = ConfigSearchField & { to: string; location: string };

const PAGE_ALIASES: Record<string, string[]> = {
  [AI_OBSERVATION_DEFAULT_PATH]: ["AI 观测", "AI 工作区"],
  "/ai/config/provider": ["AI 配置", "大模型配置"],
  "/logs": ["日志报错", "报错"],
  "/settings": ["核心配置", "基础设置"],
  "/repeater": ["复读配置", "接话配置"],
  "/plugins": ["插件管理"],
  "/blacklist": ["封禁", "拉黑", "解禁", "审计", "黑名单"],
  "/inbound-filter": ["屏蔽词", "敏感词", "消息审查", "词库", "违禁词"],
  "/ai/config/tools?panel=search": ["联网搜索", "网络搜索", "web search", "搜索服务"],
};
const KEY_ALIASES: Record<string, string[]> = {
  repeater_group_overrides: ["按群设置", "分群", "群级覆盖", "继承全局"],
  repeater_answer_enabled: ["不接话", "不说话", "只学习", "太吵了"],
  answer_threshold: ["接话频率", "太吵了", "话太多", "不接话", "不说话"],
  repeater_repeat_enabled: ["跟读", "刷屏", "只复读"],
  repeater_speak_enabled: ["主动发言频率", "太吵了", "话太多", "不说话"],
  repeater_learn_enabled: ["不要学习", "停止学习", "只学习", "隐私"],
  speak_poke_probability: ["戳人", "拍一拍"],
  speak_continuously_probability: ["连发", "刷屏"],
  split_probability: ["连发", "刷屏"],
  sticker_followup_rate: ["乱发表情包"],
  corpus_share_mode: ["串群", "跨群", "隐私", "仅本群"],
  community_contribute: ["隐私", "上传聊天", "社区贡献", "只读"],
  corpus_backfill_enabled: ["隐私", "上传历史", "历史同步"],
  enable_kick_ban: ["被踢", "踢群", "踢出群", "移出群", "拉黑", "封禁", "自动拉黑", "黑名单"],
  web_search_provider: ["联网搜索", "网络搜索", "搜索服务", "web search"],
  web_search_strategy: ["联网搜索", "网络搜索", "搜索策略", "搜索服务"],
  llm_chat_enabled: ["AI 服务", "智能对话", "AI 开关"],
};
export const QUICK_NAV_ITEMS: MainNavItem[] = [
  ...MAIN_NAV_ITEMS.filter((item) => !isAiWorkspace(item.to)),
  ...AI_WORKSPACE_ITEMS,
  ...AI_CONFIG_ROUTE_ITEMS.filter((item) => item.id !== "models").map((item) => ({
    to: item.path, label: item.label, section: "AI 配置", icon: item.icon,
  })),
  { to: "/ai/config/tools?panel=search", label: "联网搜索", section: "AI 配置", icon: AI_CONFIG_ROUTE_ITEMS.find(item => item.id === "tools")!.icon },
].filter((item, index, items) => items.findIndex((candidate) => candidate.to === item.to) === index);

function normalized(text: string) {
  return text.normalize("NFKC").toLocaleLowerCase().replace(/[_-]/g, " ");
}
function score(q: string, name: string, ...keywords: string[]): number {
  const tokens = normalized(q).trim().split(/\s+/).filter(Boolean);
  const title = normalized(name);
  const all = [title, ...keywords.map(normalized)];
  if (!tokens.every(token => all.some(text => text.includes(token)))) return -1;
  const needle = tokens.join(" ");
  return title === needle ? 100 : title.startsWith(needle) ? 85 : title.includes(needle) ? 70 :
    all.slice(1).some(text => text === needle) ? 65 : all.slice(1).some(text => text.includes(needle)) ? 40 : 20;
}
export function configFieldScore(query: string, name: string, label: string, ...metadata: string[]) {
  return score(query, label, name, ...(KEY_ALIASES[name] ?? []), ...metadata);
}

export const CONFIG_RESULT_LIMIT = 80;

export function searchQuickActions(query: string, dark: boolean) {
  const actions = [
    { label: "打开实时日志", to: "/logs" },
    { label: "打开插件管理", to: "/plugins" },
    { label: "打开系统更新", to: "/update" },
    { label: dark ? "切换到浅色主题" : "切换到深色主题", theme: dark ? "light" : "dark" },
  ] as const;
  return actions.filter(action => !query.trim() || score(query, action.label) >= 0);
}

export function searchInstalledPlugins(plugins: PluginRow[] | undefined, query: string) {
  if (!query.trim() || !plugins) return [];
  return plugins.flatMap(plugin => {
    const label = pluginDisplayTitle(plugin);
    const rank = score(query, label, plugin.name, pluginResolvedId(plugin), plugin.module ?? "");
    if (!plugin.name || rank < 0) return [];
    return [{ label, name: plugin.name, to: `/plugins/${encodeURIComponent(plugin.name)}`, rank }];
  }).sort((a, b) => b.rank - a.rank);
}

export function searchPages(query: string) {
  if (!query.trim()) return QUICK_NAV_ITEMS;
  return QUICK_NAV_ITEMS.map(item => ({ item, rank: score(query, item.label, item.to, item.section, ...(PAGE_ALIASES[item.to] ?? [])) }))
    .filter(({ rank }) => rank >= 0).sort((a, b) => b.rank - a.rank).map(({ item }) => item);
}

const aiSurfaces: Record<string, string> = {
  strategy: "/ai/config/dialogue",
  session: "/ai/config/session",
  memory: "/ai/config/memory",
  budget: "/ai/config/budget",
  search: "/ai/config/tools?panel=search",
  tools: "/ai/config/tools?panel=policy",
  sticker: "/ai/config/sticker",
  advanced: "/ai/config/advanced",
  media: "/ai/config/advanced",
};
function withField(path: string, field: string, anchor?: string): string {
  const [pathname, search] = path.split("?");
  const params = new URLSearchParams(search);
  params.set("field", field);
  return `${pathname}?${params}${anchor ? "#" + encodeURIComponent(anchor) : ""}`;
}
export function configDestination(item: ConfigSearchField): string | null {
  if (item.scope === "core") return withField(item.group === "消息审查" || isInboundFilterField(item.name) ? "/inbound-filter" : "/settings", item.name);
  if (item.scope === "log_level") return withField("/logs", item.name);
  if (item.scope === "arknights_kb") return withField("/ai/config/knowledge", item.name);
  if (item.scope === "llm") {
    if (item.name === "llm_chat_enabled") return withField("/ai/config/provider", item.name);
    if (!aiSurfaces[item.surface]) return null;
    return withField(aiSurfaces[item.surface], item.name, item.surface === "strategy" ? item.anchor : undefined);
  }
  if (item.scope !== "plugin" || !item.source) return null;
  if (item.source === "greeting" && item.name === "enable_kick_ban") return withField("/blacklist?tab=rules", item.name);
  if (item.source === "repeater") return withField("/repeater?tab=config", item.name);
  return withField(`/plugins/${encodeURIComponent(item.source)}`, item.name);
}
function locationLabel(item: ConfigSearchField) {
  if (item.scope === "core" && (item.group === "消息审查" || isInboundFilterField(item.name))) return "入站过滤 › 全局配置";
  if (item.source === "greeting" && item.name === "enable_kick_ban") return "黑名单 › 自动规则";
  if (item.scope === "llm") {
    const labels: Record<string, string> = {strategy:"对话", session:"会话", memory:"记忆", budget:"限额", search:"联网搜索", tools:"工具", sticker:"表情", advanced:"高级", media:"媒体"};
    return [item.source_label, labels[item.surface], item.group].filter(Boolean).join(" › ");
  }
  return [item.source_label, item.group].filter(Boolean).join(" › ");
}
export function searchConfigFields(index: ConfigSearchIndex | undefined, query: string, excludeSource?: string): ConfigHit[] {
  if (!query.trim() || !index) return [];
  return index.fields.flatMap(item => {
    if (item.source === excludeSource && !(item.scope === "core" && (item.group === "消息审查" || isInboundFilterField(item.name)))) return [];
    const to = configDestination(item);
    if (!to) return [];
    const rank = configFieldScore(query, item.name, item.label, item.env_key, item.group, item.source_label, item.source,
      item.surface === "search" ? "联网搜索 网络搜索 搜索服务" : "", item.description);
    return rank < 0 ? [] : [{ ...item, to, location: locationLabel(item), rank }];
  }).sort((a, b) => b.rank - a.rank || a.label.localeCompare(b.label, "zh-CN")).map(({ rank: _, ...item }) => item);
}
