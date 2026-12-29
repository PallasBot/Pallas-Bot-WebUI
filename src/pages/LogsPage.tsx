import "@/styles/console/logs-route.css";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { configTarget, useConfigTargetReveal } from "@/hooks/useConfigTargetReveal";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { readTaskLogReturn } from "@/utils/taskLogNavigation";
import { Activity, ArrowDown, ArrowLeft, ScrollText, Eye, LayoutList, FileText, FolderOpen, Globe, Monitor, MessageSquare, Ellipsis, Radio, Hash, Copy, Download, Layers, Filter } from "lucide-react";
import { fetchLogs, openLogsEventSource } from "@/api/fullConsole";
import { fetchCommonConfig, putCommonConfig } from "@/api/consoleApi";
import { axiosErrorDetail } from "@/api/http";
import type { LogEntry, LogEntryLevel, LogScope, LogsData } from "@/api/pallasTypes";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import ChromeTools, {
  CHROME_SEARCH_INPUT,
  CHROME_SELECT_TRIGGER,
} from "@/components/ChromeTools";
import PageMasthead from "@/components/PageMasthead";
import BtnIco from "@/components/BtnIco";
import ConsolePageSkeleton from "@/components/ConsolePageSkeleton";
import {
  ConfigApplicationFeedback,
  configApplicationMessage,
} from "@/components/configApplicationFeedback";
import { cn } from "@/lib/utils";
import LogVirtualFeed, { type LogVirtualFeedHandle } from "@/components/LogVirtualFeed";
import PageFill from "@/components/layout/PageFill";
import PagePinned from "@/components/layout/PagePinned";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import SearchInput from "@/components/SearchInput";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  LOG_ENTRY_LEVELS,
  formatLogDisplayDateTime,
  formatLogEntryLine,
  loadLogsEnabledLevels,
  logEntryMatchesSource,
  mergeLogEntryContinuations,
  normalizeLogEntryDisplay,
  parseLogLineLevel,
  persistLogsEnabledLevels,
  stripYearFromLogLine,
} from "@/utils/logDisplay";
import {
  loadLogsLastEventId,
  persistLogsLastEventId,
} from "@/utils/logStreamResume";
import { pushConsoleToast } from "@/utils/consoleToast";
import { copyTextToClipboard } from "@/utils/clipboard";
import { probeConsoleStreamUnauthorized } from "@/utils/consoleStreamAuth";
import { matchesLogDiagnostic, readLogDiagnostic } from "@/utils/logDiagnostics";

type LogsSnapshot = {
  scope: LogScope;
  logSource: string;
  n: number;
  payload: LogsData;
};

let logsSnapshotCache: LogsSnapshot | null = null;
const LOG_POLL_MS = 8000;
const MAX_SEEN_STREAM_EVENTS = 1200;

function onNInput(raw: string, setN: (n: number) => void) {
  const next = Number(raw);
  if (!Number.isFinite(next)) {
    setN(20);
    return;
  }
  setN(Math.min(2000, Math.max(20, Math.trunc(next))));
}

function logsExportFilename(scope: string, source: string): string {
  const now = new Date();
  const pad = (v: number) => String(v).padStart(2, "0");
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
    + `-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `pallas-logs_${scope || "all"}_${source || "all"}_${stamp}.txt`;
}

function downloadTextFile(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function formatLogSource(source: string): string {
  if (source === "all") return "全部来源";
  if (source === "hub") return "主进程";
  if (source === "work") return "work aux";
  if (source === "embed") return "embed aux";
  return source;
}

export default function LogsPage() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const initialQuery = (params.get("q") || "").slice(0, 128);
  params.delete("q");
  const diagnosticSearch = params.toString();
  const diagnostic = useMemo(() => readLogDiagnostic(diagnosticSearch), [diagnosticSearch]);
  return <LogsWorkspace key={diagnostic ? diagnosticSearch : "all"} diagnostic={diagnostic} initialQuery={initialQuery} />;
}

function LogsWorkspace({ diagnostic, initialQuery }: { diagnostic: ReturnType<typeof readLogDiagnostic>; initialQuery: string }) {
  const [err, setErr] = useState("");
  const [snapshot] = useState(() => diagnostic || initialQuery ? null : logsSnapshotCache);
  const [pageReady, setPageReady] = useState(Boolean(snapshot));
  const [loading, setLoading] = useState(false);
  const [scope, setScope] = useState<LogScope>(snapshot?.scope ?? "all");
  const [logSource, setLogSource] = useState(snapshot?.logSource ?? (diagnostic || initialQuery ? "all" : "hub"));
  const [logSources, setLogSources] = useState<string[]>(snapshot?.payload.log_sources ?? []);
  const [n, setN] = useState(snapshot?.n ?? 200);
  const [payload, setPayload] = useState<LogsData | null>(snapshot?.payload ?? null);
  const [view, setView] = useState<"feed" | "raw">("feed");
  const [q, setQ] = useState(initialQuery);
  const location = useLocation();
  const [urlParams, setUrlParams] = useSearchParams();
  const returnToTask = readTaskLogReturn(location.state);
  const taskErrorArchivePath = returnToTask && q.trim() ? `/log-errors?q=${encodeURIComponent(q.trim())}` : null;
  const taskLogEmptyHelp = taskErrorArchivePath ? <>
    <p className="max-w-sm">运行日志仅搜索最近记录；重启或高频日志可能使历史记录不可见</p>
    <Button asChild size="sm" variant="outline"><Link to={taskErrorArchivePath} state={location.state}>查找报错归档</Link></Button>
  </> : null;
  const searchField = useRef<HTMLInputElement>(null);
  const logLevelTarget = useRef<HTMLButtonElement>(null);
  function updateLogSearch(value: string) {
    setQ(value);
    if (!value && urlParams.has("q")) {
      const next = new URLSearchParams(urlParams);
      next.delete("q");
      setUrlParams(next, { replace: true, state: { ...location.state, focusLogSearch: true } });
    }
  }
  useEffect(() => {
    if (pageReady && location.state?.focusLogSearch === true) searchField.current?.focus({ preventScroll: true });
  }, [pageReady, location.state]);
  const [enabledLevels, setEnabledLevels] = useState<Set<LogEntryLevel>>(() => initialQuery ? new Set(LOG_ENTRY_LEVELS) : loadLogsEnabledLevels());
  const [liveEntries, setLiveEntries] = useState<LogEntry[]>([]);
  const [streamReconnectCount, setStreamReconnectCount] = useState(0);
  const [streamReconnecting, setStreamReconnecting] = useState(false);
  const [followLogTail, setFollowLogTail] = useState(true);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [streamLive, setStreamLive] = useState(false);
  const [liveTick, setLiveTick] = useState(0);
  const [runLevel, setRunLevel] = useState("INFO");
  const [runLevelOptions, setRunLevelOptions] = useState<string[]>([
    "TRACE",
    "DEBUG",
    "INFO",
    "SUCCESS",
    "WARNING",
    "ERROR",
    "CRITICAL",
  ]);
  const [runLevelSaving, setRunLevelSaving] = useState(false);
  const [runLevelFeedback, setRunLevelFeedback] = useState<{ message: string; failed: boolean } | null>(null);
  const [runLevelError, setRunLevelError] = useState("");

  useEffect(() => {
    setQ(initialQuery);
    if (!initialQuery) return;
    setScope("all");
    setLogSource("all");
    setN(200);
    setEnabledLevels(new Set(LOG_ENTRY_LEVELS));
    setView("feed");
  }, [initialQuery]);

  function clearLogFilters() {
    updateLogSearch("");
    setScope("all");
    setLogSource("all");
    setN(200);
    const levels = new Set(LOG_ENTRY_LEVELS);
    setEnabledLevels(levels);
    persistLogsEnabledLevels(levels);
    searchField.current?.focus();
  }

  const logEsRef = useRef<EventSource | null>(null);
  const streamReconnectTimerRef = useRef<number | null>(null);
  const streamGenerationRef = useRef(0);
  const loadGenerationRef = useRef(0);
  const mountedRef = useRef(true);
  const selectionRef = useRef({ scope, logSource, n });
  selectionRef.current = { scope, logSource, n };
  /** resume id 只放 ref，避免每条 SSE setState 拖垮整页并重建 EventSource */
  const lastStreamEventIdRef = useRef(0);
  const seenStreamEventsRef = useRef(new Set<string>());
  const rawScrollElRef = useRef<HTMLPreElement | null>(null);
  const logFeedRef = useRef<LogVirtualFeedHandle | null>(null);
  const suppressRawFollowUpdateRef = useRef(0);
  const logScrollBottomRafRef = useRef(0);
  const logScrollBottomForceRef = useRef(false);
  const logScrollBottomRetryTimersRef = useRef<number[]>([]);
  const livePendingRef = useRef<LogEntry[]>([]);
  const liveFlushTimerRef = useRef<number | null>(null);
  const viewRef = useRef(view);
  const followLogTailRef = useRef(followLogTail);
  viewRef.current = view;
  followLogTailRef.current = followLogTail;

  const bumpLiveTick = useCallback(() => setLiveTick((v) => v + 1), []);

  const isRawNearBottom = useCallback((el: HTMLElement) => {
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    return gap <= 80;
  }, []);

  const cancelScrollActiveLogRetries = useCallback(() => {
    for (const id of logScrollBottomRetryTimersRef.current) window.clearTimeout(id);
    logScrollBottomRetryTimersRef.current = [];
  }, []);

  const scrollActiveLogToBottom = useCallback(
    async (force = false) => {
      await Promise.resolve();
      if (viewRef.current === "feed") {
        if (force || followLogTailRef.current) {
          // 强制进页滚底时先锁跟尾，避免 scrollTop=0 的残留 scroll 事件把 follow 打回 false
          if (force) setFollowLogTail(true);
          await logFeedRef.current?.scrollToBottom(true);
        }
        return;
      }
      const el = rawScrollElRef.current;
      if (!el || (!force && !followLogTailRef.current)) return;
      if (force) setFollowLogTail(true);
      suppressRawFollowUpdateRef.current += 1;
      const apply = () => {
        el.scrollTop = el.scrollHeight;
      };
      apply();
      window.requestAnimationFrame(() => {
        apply();
        window.requestAnimationFrame(() => {
          apply();
          suppressRawFollowUpdateRef.current = Math.max(0, suppressRawFollowUpdateRef.current - 1);
          setFollowLogTail(isRawNearBottom(el));
        });
      });
    },
    [isRawNearBottom],
  );

  const scheduleScrollActiveLogToBottom = useCallback(
    (force = false) => {
      if (force) logScrollBottomForceRef.current = true;
      if (logScrollBottomRafRef.current) window.cancelAnimationFrame(logScrollBottomRafRef.current);
      logScrollBottomRafRef.current = window.requestAnimationFrame(() => {
        logScrollBottomRafRef.current = 0;
        const useForce = logScrollBottomForceRef.current;
        logScrollBottomForceRef.current = false;
        void scrollActiveLogToBottom(useForce);
      });
    },
    [scrollActiveLogToBottom],
  );

  /** 进页/激活：布局未完成时多拍几次强制滚底 */
  const scheduleEnterLogScroll = useCallback(() => {
    setFollowLogTail(true);
    scheduleScrollActiveLogToBottom(true);
    cancelScrollActiveLogRetries();
    for (const ms of [50, 120, 320]) {
      logScrollBottomRetryTimersRef.current.push(
        window.setTimeout(() => {
          setFollowLogTail(true);
          scheduleScrollActiveLogToBottom(true);
        }, ms),
      );
    }
  }, [cancelScrollActiveLogRetries, scheduleScrollActiveLogToBottom]);

  const flushLivePending = useCallback(() => {
    liveFlushTimerRef.current = null;
    const pending = livePendingRef.current;
    if (!pending.length) return;
    livePendingRef.current = [];
    setLiveEntries((buf) => {
      let next = [...buf];
      for (const row of pending) {
        const key = `${row.scope}|${row.time}`;
        const msg = String(row.message ?? "");
        const looksLikeCont =
          msg.startsWith("  File ") ||
          msg.startsWith("    ") ||
          msg.startsWith("\t") ||
          msg.startsWith("Traceback") ||
          (msg.includes("\n") && !/OneBot V11/i.test(msg));
        if (looksLikeCont) {
          const prev = next[next.length - 1];
          if (prev && `${prev.scope}|${prev.time}` === key) {
            prev.message = prev.message ? `${prev.message}\n${msg}` : msg;
            continue;
          }
        }
        next.push(row);
      }
      if (next.length > 1200) next = next.slice(-1200);
      return next;
    });
    bumpLiveTick();
  }, [bumpLiveTick]);

  const pushLiveEntry = useCallback(
    (raw: LogEntry) => {
      const row = normalizeLogEntryDisplay({
        ...raw,
        id: raw.id ?? Date.now() + Math.floor(Math.random() * 1000),
      });
      livePendingRef.current.push(row);
      if (liveFlushTimerRef.current != null) return;
      liveFlushTimerRef.current = window.setTimeout(flushLivePending, 90);
    },
    [flushLivePending],
  );
  const pushLiveEntryRef = useRef(pushLiveEntry);
  pushLiveEntryRef.current = pushLiveEntry;

  const load = useCallback(
    async (opts?: { silent?: boolean; bypassCache?: boolean }) => {
      const silent = Boolean(opts?.silent);
      const generation = ++loadGenerationRef.current;
      const isCurrent = () =>
        mountedRef.current
        && generation === loadGenerationRef.current
        && selectionRef.current.scope === scope
        && selectionRef.current.logSource === logSource
        && selectionRef.current.n === n;
      if (!silent) setLoading(true);
      setErr("");
      try {
        const src = logSource === "all" ? undefined : logSource;
        const data = await fetchLogs(n, scope, src, { bypassCache: opts?.bypassCache === true });
        if (!isCurrent()) return;
        setPayload(data);
        if (data.log_sources?.length) setLogSources(data.log_sources);
        if (!diagnostic && !initialQuery) logsSnapshotCache = { scope, logSource, n, payload: data };
      } catch (e) {
        if (isCurrent()) setErr(e instanceof Error ? e.message : String(e));
      } finally {
        if (isCurrent()) {
          if (!silent) setLoading(false);
          setPageReady(true);
          if (!silent) {
            setFollowLogTail(true);
            scheduleEnterLogScroll();
          }
        }
      }
    },
    [diagnostic, initialQuery, logSource, n, scheduleEnterLogScroll, scope],
  );

  useEffect(() => {
    if (!pageReady || streamLive) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") void load({ silent: true });
    }, LOG_POLL_MS);
    return () => window.clearInterval(timer);
  }, [load, pageReady, streamLive]);

  const stopLogStreamConnection = useCallback((expected?: EventSource) => {
    if (expected && logEsRef.current !== expected) return;
    logEsRef.current?.close();
    logEsRef.current = null;
    if (streamReconnectTimerRef.current != null) {
      window.clearTimeout(streamReconnectTimerRef.current);
      streamReconnectTimerRef.current = null;
    }
  }, []);

  const closeLogStream = useCallback(() => {
    streamGenerationRef.current += 1;
    stopLogStreamConnection();
    if (liveFlushTimerRef.current != null) {
      window.clearTimeout(liveFlushTimerRef.current);
      liveFlushTimerRef.current = null;
    }
    livePendingRef.current = [];
    setStreamLive(false);
    setLiveEntries([]);
    bumpLiveTick();
  }, [bumpLiveTick, stopLogStreamConnection]);

  const startLogStream = useCallback(() => {
    stopLogStreamConnection();
    const generation = ++streamGenerationRef.current;
    const isCurrent = () => mountedRef.current && generation === streamGenerationRef.current;
    // 故意重连时保持「实时」外观，仅在 onerror 时降为重连中，避免徽章闪烁
    setStreamReconnecting(false);
    try {
      const resumeId = lastStreamEventIdRef.current > 0 ? lastStreamEventIdRef.current : undefined;
      const es = openLogsEventSource(scope, logSource, resumeId);
      logEsRef.current = es;
      es.onopen = () => {
        if (!isCurrent() || logEsRef.current !== es) return;
        setStreamLive(true);
        setStreamReconnecting(false);
      };
      es.onmessage = (ev) => {
        if (!isCurrent() || logEsRef.current !== es || !ev.data) return;
        try {
          const row = JSON.parse(ev.data) as LogEntry & { type?: string };
          if (row?.type === "ready") return;
          if (row.message != null) {
            const lastEventId = Number(ev.lastEventId);
            const rowId = Number(row.id);
            const eventId = Number.isFinite(lastEventId) && lastEventId > 0 ? lastEventId : rowId;
            if (Number.isFinite(eventId) && eventId > 0) {
              const eventKey = JSON.stringify([scope, logSource, eventId, ev.data]);
              const seen = seenStreamEventsRef.current;
              if (seen.has(eventKey)) return;
              seen.add(eventKey);
              // ponytail: retain one live-buffer's worth of identities; enlarge if replay tests exceed this bound.
              if (seen.size > MAX_SEEN_STREAM_EVENTS) {
                const oldest = seen.values().next().value;
                if (oldest !== undefined) seen.delete(oldest);
              }
              lastStreamEventIdRef.current = eventId;
              persistLogsLastEventId(scope, logSource, eventId);
            }
            pushLiveEntryRef.current(row);
          }
        } catch {
          /* ignore malformed */
        }
      };
      es.onerror = () => {
        if (!isCurrent() || logEsRef.current !== es) return;
        setStreamLive(false);
        stopLogStreamConnection(es);
        if (streamReconnectTimerRef.current != null) return;
        setStreamReconnecting(true);
        void probeConsoleStreamUnauthorized().then((unauthorized) => {
          if (!isCurrent() || unauthorized || streamReconnectTimerRef.current != null) return;
          streamReconnectTimerRef.current = window.setTimeout(() => {
            streamReconnectTimerRef.current = null;
            setStreamReconnectCount((v) => v + 1);
          }, 3000);
        });
      };
    } catch {
      setStreamLive(false);
      stopLogStreamConnection();
    }
  }, [logSource, scope, stopLogStreamConnection]);

  useEffect(() => {
    mountedRef.current = true;
    // 进页：先锁跟尾并滚底，再拉历史
    scheduleEnterLogScroll();
    return () => {
      mountedRef.current = false;
      loadGenerationRef.current += 1;
      streamGenerationRef.current += 1;
      cancelScrollActiveLogRetries();
      if (logScrollBottomRafRef.current) {
        window.cancelAnimationFrame(logScrollBottomRafRef.current);
        logScrollBottomRafRef.current = 0;
      }
      logScrollBottomForceRef.current = false;
      closeLogStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- page boot once
  }, []);

  useEffect(() => {
    // StrictMode 会立即清理并重跑挂载 effect，只发出仍有效的请求
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => { cancelled = true; };
  }, [load]);

  useEffect(() => {
    lastStreamEventIdRef.current = loadLogsLastEventId(scope, logSource);
  }, [scope, logSource]);

  // 切换范围/来源时丢掉上一通道的实时缓冲，避免「选了 worker-N 仍混着全部实时行」
  useEffect(() => {
    if (liveFlushTimerRef.current != null) {
      window.clearTimeout(liveFlushTimerRef.current);
      liveFlushTimerRef.current = null;
    }
    livePendingRef.current = [];
    setLiveEntries([]);
    bumpLiveTick();
  }, [bumpLiveTick, logSource, scope]);

  useEffect(() => {
    startLogStream();
  }, [scope, logSource, streamReconnectCount, startLogStream]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const cfg = await fetchCommonConfig("log_level");
        const field = cfg.fields?.find((f) => f.name === "log_level");
        if (!alive) return;
        if (field) {
          if (Array.isArray(field.choices) && field.choices.length) {
            setRunLevelOptions(field.choices as string[]);
          }
          if (typeof field.current === "string") {
            setRunLevel(field.current);
          }
        }
      } catch {
        // 忽略加载失败，保留默认 INFO 与内置选项
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const changeRunLevel = useCallback(
    async (next: string) => {
      const prev = runLevel;
      setRunLevel(next);
      setRunLevelSaving(true);
      setRunLevelFeedback(null);
      setRunLevelError("");
      try {
        const response = await putCommonConfig("log_level", { log_level: next });
        const feedback = configApplicationMessage(response, `运行级别设置已保存为 ${next}`);
        setRunLevelFeedback(feedback.persistent ? feedback : null);
        pushConsoleToast(feedback.message, feedback.failed ? "err" : "ok");
      } catch (err) {
        setRunLevel(prev);
        const detail = axiosErrorDetail(err) || "修改日志级别失败";
        setRunLevelError(`${detail}；已恢复原设置`);
        pushConsoleToast(`修改日志级别失败：${detail}`, "warn");
      } finally {
        setRunLevelSaving(false);
      }
    },
    [runLevel],
  );

  const base = useMemo(
    () => (payload?.entries ?? []).filter((e) => logEntryMatchesSource(e, logSource)),
    [payload, logSource],
  );
  const entries = useMemo(() => {
    void liveTick;
    if (!liveEntries.length) return base;
    const seen = new Set(base.map((e) => `${e.time}|${e.scope}|${e.message}`));
    const extra = liveEntries.filter(
      (e) => logEntryMatchesSource(e, logSource) && !seen.has(`${e.time}|${e.scope}|${e.message}`),
    );
    return [...base, ...extra];
  }, [base, liveEntries, liveTick, logSource]);

  const lines = payload?.lines ?? [];
  const displayLines = useMemo(() => {
    const stripped = lines.map(stripYearFromLogLine);
    if (!logSource || logSource === "all") return stripped;
    // 原始行以 ``[worker-N]`` / ``[hub]`` 前缀区分来源
    const needle = logSource === "hub" ? ["[hub]", "[hub-file]"] : [`[${logSource}]`];
    return stripped.filter((ln) => needle.some((p) => ln.includes(p)));
  }, [lines, logSource]);

  const sourceOptions = useMemo(() => {
    const opts = logSources.length ? logSources : ["hub"];
    if (!opts.includes("all")) return ["all", ...opts];
    return ["all", ...opts.filter((s) => s !== "all")];
  }, [logSources]);

  const displayEntries = useMemo(
    () => mergeLogEntryContinuations(entries.map((e) => normalizeLogEntryDisplay(e))),
    [entries],
  );

  const contextualEntries = useMemo(
    () => diagnostic ? displayEntries.filter((entry) => matchesLogDiagnostic(entry, diagnostic)) : displayEntries,
    [diagnostic, displayEntries],
  );
  const levelFilteredEntries = useMemo(
    () => contextualEntries.filter((e) => enabledLevels.has(e.level)),
    [contextualEntries, enabledLevels],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const base = levelFilteredEntries;
    if (!needle) return base;
    return base.filter(
      (e) =>
        e.message.toLowerCase().includes(needle)
        || e.scope.toLowerCase().includes(needle)
        || e.level.toLowerCase().includes(needle)
        || e.time.toLowerCase().includes(needle),
    );
  }, [levelFilteredEntries, q]);

  const filteredRawLines = useMemo(() => {
    let rows = displayLines;
    if (enabledLevels.size < LOG_ENTRY_LEVELS.length) {
      rows = rows.filter((line) => enabledLevels.has(parseLogLineLevel(line)));
    }
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((line) => line.toLowerCase().includes(needle));
  }, [displayLines, enabledLevels, q]);

  const historyEntryCount = base.length;
  const liveExtraCount = entries.length - historyEntryCount;

  const visibleCount = view === "feed" ? filtered.length : filteredRawLines.length;

  function currentViewText() {
    return view === "feed"
      ? filtered.map(formatLogEntryLine).join("\n")
      : filteredRawLines.join("\n");
  }

  async function copyCurrentView() {
    const text = currentViewText();
    if (!text.trim()) return;
    const ok = await copyTextToClipboard(text);
    pushConsoleToast(ok ? `已复制 ${visibleCount} ${view === "feed" ? "条" : "行"}日志` : "复制日志失败，可使用导出", ok ? "ok" : "err");
  }

  function exportCurrentView() {
    const text = currentViewText();
    if (!text.trim()) {
      pushConsoleToast("当前视图无可导出日志", "warn");
      return;
    }
    const filename = logsExportFilename(scope, logSource);
    downloadTextFile(filename, `${text}\n`);
    pushConsoleToast(`已导出 ${view === "feed" ? filtered.length : filteredRawLines.length} 行`, "ok");
  }

  useEffect(() => {
    scheduleScrollActiveLogToBottom();
  }, [view, filtered.length, filteredRawLines.length, payload?.entries?.length, scheduleScrollActiveLogToBottom]);

  useEffect(() => {
    scheduleScrollActiveLogToBottom(followLogTail);
  }, [liveTick, followLogTail, scheduleScrollActiveLogToBottom]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (q.trim()) count += 1;
    if (scope !== "all") count += 1;
    if (logSource !== "all") count += 1;
    if (n !== 200) count += 1;
    if (enabledLevels.size < LOG_ENTRY_LEVELS.length) count += 1;
    return count;
  }, [enabledLevels.size, logSource, n, q, scope]);
  const sourceFilterActive = logSource !== "all" && (payload?.sharded_logs || logSources.length > 1 || (view === "raw" && lines.length > 0));
  const emptyIsFiltered = Boolean(q.trim()) || enabledLevels.size < LOG_ENTRY_LEVELS.length
    || scope !== "all" || n !== 200 || sourceFilterActive;

  const streamBadgeLabel = streamLive ? "实时" : streamReconnecting ? "重连中" : "连接中";
  const streamBadgeVariant = streamLive
    ? "success"
    : streamReconnecting
      ? "warn"
      : "secondary";

  const levelCounts = useMemo(() => {
    void liveTick;
    const counts: Record<LogEntryLevel, number> = {
      debug: 0,
      info: 0,
      success: 0,
      warn: 0,
      error: 0,
    };
    for (const entry of contextualEntries) counts[entry.level] += 1;
    return counts;
  }, [contextualEntries, liveTick]);

  function toggleLogLevel(lv: LogEntryLevel) {
    setEnabledLevels((prev) => {
      const next = new Set(prev);
      if (next.has(lv)) next.delete(lv);
      else next.add(lv);
      persistLogsEnabledLevels(next);
      return next;
    });
  }

  function onRawScroll(ev: React.UIEvent<HTMLPreElement>) {
    if (suppressRawFollowUpdateRef.current > 0) return;
    const el = ev.currentTarget;
    setFollowLogTail(isRawNearBottom(el));
  }

  useConfigTargetReveal(logLevelTarget, configTarget(location.search, location.hash, location.key), pageReady);

  if (!pageReady) {
    return (
      <PageFill className="logs-page">
        <ConsolePageSkeleton panels={2} />
      </PageFill>
    );
  }

  return (
    <PageFill className="logs-page">
      {err ? <div className="alert alert--err">{err}</div> : null}

      <PagePinned>
        <PageMasthead
          title="运行日志"
          actions={returnToTask ? (
            <Button asChild size="sm" variant="outline">
              <Link to={returnToTask} replace><BtnIco icon={ArrowLeft} motion="back" />返回任务</Link>
            </Button>
          ) : undefined}
        />

        {diagnostic ? (
          <div className="alert alert--info flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="min-w-0 break-words">
              <p className="font-semibold">{diagnostic.label}相关日志</p>
              <p className="text-xs">操作反馈时间：{formatLogDisplayDateTime(diagnostic.at / 1000)}；按操作筛选最近日志；无时区的旧日志仅按内容匹配</p>
            </div>
            <Button asChild size="sm" variant="outline"><Link to="/logs" replace>退出诊断筛选</Link></Button>
          </div>
        ) : null}

        <ChromeTools
          advanced={
            advancedOpen ? (
              <>
                <ChromeField label="范围" icon={FolderOpen}>
                  <Select value={scope} onValueChange={(v) => setScope(v as LogScope)}>
                    <SelectTrigger className={CHROME_SELECT_TRIGGER} aria-label="日志范围">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        <ChromeOptionLabel icon={Globe}>全部日志</ChromeOptionLabel>
                      </SelectItem>
                      <SelectItem value="message">
                        <ChromeOptionLabel icon={MessageSquare}>消息</ChromeOptionLabel>
                      </SelectItem>
                      <SelectItem value="console">
                        <ChromeOptionLabel icon={Monitor}>控制台</ChromeOptionLabel>
                      </SelectItem>
                      <SelectItem value="other">
                        <ChromeOptionLabel icon={Ellipsis}>其它</ChromeOptionLabel>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </ChromeField>
                {payload?.sharded_logs || logSources.length > 1 ? (
                  <ChromeField label="来源" icon={Radio}>
                    <Select value={logSource} onValueChange={setLogSource}>
                      <SelectTrigger className={CHROME_SELECT_TRIGGER} aria-label="日志来源">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {sourceOptions.map((s) => (
                          <SelectItem key={`src-${s}`} value={s}>
                            <ChromeOptionLabel icon={s === "all" ? Radio : FileText}>
                              {s === "all" ? "全部来源" : formatLogSource(s)}
                            </ChromeOptionLabel>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </ChromeField>
                ) : null}
                <ChromeField showLabel label="条数" icon={Hash}>
                  <Input
                    className="w-[4.5rem]"
                    type="number"
                    min={20}
                    max={2000}
                    aria-label="拉取条数"
                    value={String(n)}
                    onChange={(e) => onNInput(e.target.value, setN)}
                  />
                </ChromeField>
                <ChromeField label="级别" icon={Layers} className="logs-page__level-field">
                  <div className="logs-page__level-stats logs-page__level-stats--chrome" role="group" aria-label="日志级别筛选">
                    {LOG_ENTRY_LEVELS.map((lv) => (
                      <button
                        key={`stat-${lv}`}
                        type="button"
                        className={cn(
                          "logs-page__level-stat",
                          `logs-page__level-stat--${lv}`,
                          enabledLevels.has(lv) ? "logs-page__level-stat--on" : "logs-page__level-stat--off",
                        )}
                        aria-pressed={enabledLevels.has(lv)}
                        onClick={() => toggleLogLevel(lv)}
                      >
                        <span className="logs-page__level-stat__badge">
                          {levelCounts[lv] > 0 ? levelCounts[lv] : "–"}
                        </span>
                        <span className="logs-page__level-stat__label">{lv}</span>
                      </button>
                    ))}
                  </div>
                </ChromeField>
              </>
            ) : undefined
          }
        >
          <SearchInput
            ref={searchField}
            className="min-w-[8rem] flex-1"
            inputClassName={CHROME_SEARCH_INPUT}
            placeholder={view === "feed" ? "搜索内容、来源、级别或时间" : "搜索原始日志"}
            aria-label="搜索日志"
            value={q}
            onValueChange={updateLogSearch}
          />
          <ChromeField label="视图" icon={Eye}>
            <Select value={view} disabled={Boolean(diagnostic)} onValueChange={(v) => setView(v === "raw" ? "raw" : "feed")}>
              <SelectTrigger
                className={cn(CHROME_SELECT_TRIGGER, "min-w-[6.5rem] max-w-[9rem]")}
                aria-label="日志视图"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" className="min-w-[10rem]">
                <SelectItem value="feed">
                  <ChromeOptionLabel icon={LayoutList}>结构化</ChromeOptionLabel>
                </SelectItem>
                <SelectItem value="raw">
                  <ChromeOptionLabel icon={FileText}>原始行</ChromeOptionLabel>
                </SelectItem>
              </SelectContent>
            </Select>
          </ChromeField>
          <ChromeField label="运行级别" icon={Layers}>
            <Select
              value={runLevel}
              disabled={runLevelSaving}
              onValueChange={(v) => void changeRunLevel(v)}
            >
              <SelectTrigger
                className={cn(CHROME_SELECT_TRIGGER, "min-w-[6.5rem] max-w-[9rem]")}
                ref={logLevelTarget}
                data-config-field="log_level"
                aria-label="运行级别"
                title="修改日志输出级别，保存后即时生效"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" className="min-w-[10rem]">
                {runLevelOptions.map((lv) => (
                  <SelectItem key={`rlevel-${lv}`} value={lv}>
                    <ChromeOptionLabel icon={Layers}>{lv}</ChromeOptionLabel>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ChromeField>
          <div className="flex shrink-0 items-center gap-2 max-[560px]:col-span-2 max-[560px]:grid max-[560px]:grid-cols-4 max-[360px]:[&_svg]:hidden">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 min-w-0 max-[560px]:px-1"
              icon={Copy}
              title="复制当前筛选日志"
              aria-label="复制当前筛选日志"
              disabled={!visibleCount}
              onClick={() => void copyCurrentView()}
            >
              复制
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 min-w-0 max-[560px]:px-1"
              icon={Download}
              iconMotion="down"
              onClick={exportCurrentView}
            >
              导出
            </Button>
            <Button asChild size="sm" variant="outline" className="group min-w-0 max-[560px]:px-1">
              <Link to={taskErrorArchivePath ?? "/log-errors"} state={returnToTask ? location.state : undefined}>
                <BtnIco icon={Activity} />
                日志报错
              </Link>
            </Button>
            <Button
              type="button"
              variant={advancedOpen || activeFilterCount > 0 ? "default" : "outline"}
              size="sm"
              className="shrink-0 min-w-0 max-[560px]:px-1"
              icon={Filter}
              iconMotion="scale"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
            >
              筛选{activeFilterCount ? ` (${activeFilterCount})` : ""}
            </Button>
          </div>
        </ChromeTools>
      </PagePinned>

      {runLevelFeedback ? (
        <ConfigApplicationFeedback message={runLevelFeedback.message} failed={runLevelFeedback.failed} />
      ) : null}
      {runLevelError ? <ConfigApplicationFeedback message={runLevelError} failed /> : null}

      <Card className="logs-page__panel flex min-h-0 flex-1 flex-col overflow-hidden shadow-none">
        <CardContent className="logs-page__panel-bd flex min-h-0 flex-1 flex-col gap-2 px-4 pb-4 pt-3">
          {payload?.max != null ? (
            <div className="logs-page__status">
              <div className="logs-page__status-meta">
                {view === "feed" && <Badge variant={streamBadgeVariant}>{streamBadgeLabel}</Badge>}
                <span className="text-xs text-muted-foreground tabular-nums">
                  {view === "feed"
                    ? `历史 ${historyEntryCount} 条${liveExtraCount ? ` · 实时新增 ${liveExtraCount}` : ""} · 显示 ${visibleCount} 条`
                    : `原始日志 ${displayLines.length} 行 · 显示 ${visibleCount} 行`}
                </span>
              </div>
              {!followLogTail && visibleCount > 0 ? (
                <Button size="sm" variant="outline" icon={ArrowDown} iconMotion="down"
                  onClick={() => scheduleScrollActiveLogToBottom(true)}>
                  回到最新
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="logs-page__scroll">
            {!visibleCount && !loading ? (
              <div className="logs-page__empty">
                <ScrollText aria-hidden="true" />
                <p>{diagnostic ? "最近日志里未找到匹配记录" : view === "feed"
                  ? emptyIsFiltered ? "没有符合当前筛选条件的日志" : "暂无运行日志"
                  : emptyIsFiltered ? "没有符合当前筛选条件的原始日志" : "未收到原始日志，可切换到结构化视图查看"}</p>
                {diagnostic ? (
                  <Button asChild size="sm" variant="outline"><Link to="/logs" replace>清除筛选</Link></Button>
                ) : emptyIsFiltered && !err ? (
                  <Button type="button" size="sm" variant="outline" onClick={clearLogFilters}>清除筛选</Button>
                ) : null}
                {taskLogEmptyHelp}
              </div>
            ) : view === "feed" ? (
                <LogVirtualFeed
                  ref={logFeedRef}
                  rows={filtered}
                  followTail={followLogTail}
                  onScrollState={setFollowLogTail}
                />
            ) : (
              <pre
                ref={rawScrollElRef}
                className="pre-block pre-block--logs-tall"
                onScroll={onRawScroll}
              >
                {filteredRawLines.join("\n")}
              </pre>
            )}
          </div>
        </CardContent>
      </Card>
    </PageFill>
  );
}
