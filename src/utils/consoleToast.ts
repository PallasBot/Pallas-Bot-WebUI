export type ConsoleToastLevel = "ok" | "warn" | "err";

export type ConsoleToastItem = {
  id: number;
  message: string;
  level: ConsoleToastLevel;
  action?: { label: string; onClick: () => void | Promise<void> };
};

type Listener = () => void;

let seq = 0;
const timers = new Map<number, { timer?: ReturnType<typeof setTimeout>; remaining: number; startedAt: number; paused: Set<"pointer" | "focus"> }>();
let items: ConsoleToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeConsoleToast(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getConsoleToastItems(): readonly ConsoleToastItem[] {
  return items;
}

export function dismissConsoleToast(id: number): void {
  const t = timers.get(id);
  if (t != null) {
    clearTimeout(t.timer);
    timers.delete(id);
  }
  items = items.filter((x) => x.id !== id);
  emit();
}

function startTimer(id: number) {
  const t = timers.get(id);
  if (!t || t.paused.size) return;
  t.startedAt = Date.now();
  t.timer = setTimeout(() => dismissConsoleToast(id), Math.max(0, t.remaining));
}

export function pauseConsoleToast(id: number, reason: "pointer" | "focus") {
  const t = timers.get(id);
  if (!t || t.paused.has(reason)) return;
  if (!t.paused.size) {
    clearTimeout(t.timer);
    t.remaining -= Date.now() - t.startedAt;
  }
  t.paused.add(reason);
}

export function resumeConsoleToast(id: number, reason: "pointer" | "focus") {
  const t = timers.get(id);
  if (!t || !t.paused.delete(reason)) return;
  if (!t.paused.size) startTimer(id);
}

/** 页面轻提示，与内嵌控制台 notify 行为相近 */
export function pushConsoleToast(
  message: string,
  level: ConsoleToastLevel = "ok",
  durationMs = level === "ok" ? 4200 : 7500,
  action?: ConsoleToastItem["action"],
): void {
  const text = String(message ?? "").trim();
  const id = ++seq;
  items = [...items, { id, message: text || (level === "err" ? "操作失败，请重试" : level === "warn" ? "操作未完成，请检查后重试" : "操作完成"), level, action }];
  timers.set(id, { remaining: durationMs, startedAt: Date.now(), paused: new Set() });
  startTimer(id);
  emit();
}
