import type { GroupConfigPublic, UserConfigPublic } from "@/api/pallasTypes";

export type Scope = "user" | "group" | "group_user";
export const SCOPES: Record<Scope, string> = { user: "全局用户", group: "群封禁", group_user: "群内用户" };
export type ActiveBan = {
  scope: Scope;
  id: number;
  groupId?: number;
  operator?: string;
  time?: number;
};

export function activeBans(users: UserConfigPublic[], groups: GroupConfigPublic[]): ActiveBan[] {
  const entries: ActiveBan[] = [
    ...users.filter(row => row.banned).map(row => ({ scope: "user" as const, id: row.user_id, operator: row.banned_by, time: row.banned_at })),
    ...groups.filter(row => row.banned).map(row => ({ scope: "group" as const, id: row.group_id })),
    ...groups.flatMap(row => [...new Set(row.blocked_user_ids ?? [])].map(id => ({ scope: "group_user" as const, id, groupId: row.group_id }))),
  ];
  return entries.sort((a, b) => (b.time ?? 0) - (a.time ?? 0) || a.id - b.id);
}

export function operatorLabel(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "未记录";
  if (value === "webui") return "WebUI";
  if (value === "system:kick_me") return "系统 · 被踢";
  if (value === "system:rage") return "系统 · 脏话自动拉黑";
  return value.startsWith("u:") ? `QQ ${value.slice(2)}` : value;
}

export function timeLabel(value: unknown, compact = false): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return "未记录";
  const date = new Date(value * 1000);
  if (Number.isNaN(date.getTime())) return "未记录";
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return compact
    ? `${date.getFullYear() === new Date().getFullYear() ? "" : date.getFullYear() + "-"}${day} ${clock}`
    : `${date.getFullYear()}-${day} ${clock}:${pad(date.getSeconds())}`;
}

export function matchesBan(row: ActiveBan, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return [row.id, row.groupId, SCOPES[row.scope], row.operator, operatorLabel(row.operator)].some(
    value => String(value ?? "").toLowerCase().includes(needle),
  );
}

export function validAccountId(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const id = Number(value.trim());
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function banKey(row: ActiveBan) {
  return `${row.scope}:${row.groupId ?? ""}:${row.id}`;
}

export const LIMIT = 10_000;
