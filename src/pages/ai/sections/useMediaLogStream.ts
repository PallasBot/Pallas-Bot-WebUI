import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAiExtensionLogs, openAiExtensionLogsEventSource } from "@/api/console";
import type { AiExtensionLogKind } from "@/config/aiConstants";
import { probeConsoleStreamUnauthorized } from "@/utils/consoleStreamAuth";
import { checkLogHistory, mediaLogHttpIssue, mediaLogIssue, mediaLogRecord, type MediaLogIssue, type MediaLogRecord } from "./mediaRuntimeLogs";

export const MEDIA_LOG_LIMIT = 2000;
export const MEDIA_LOG_BATCH_MS = 90;
const RETRY_MS = 3000;
export type LiveLogRow = MediaLogRecord & { id: number };
type Source = "local" | "remote";
type StreamSnapshot = {
  kind: AiExtensionLogKind;
  rows: LiveLogRow[];
  open: boolean;
  issue?: MediaLogIssue;
  notice?: string;
  source?: Source;
  path?: string;
};
type StreamControl = { stop: () => void; reconnect: () => void };

function initial(kind: AiExtensionLogKind): StreamSnapshot {
  return { kind, rows: [], open: false };
}

/** One connection owner per kind, with bounded buffers and guarded reconnects. */
export function useMediaLogStream(kind: AiExtensionLogKind, enabled: boolean, beforeRowsChange: () => void) {
  const [snapshot, setSnapshot] = useState<StreamSnapshot>(() => initial(kind));
  const control = useRef<StreamControl | null>(null);
  const sequence = useRef(0);
  const beforeChange = useRef(beforeRowsChange);
  beforeChange.current = beforeRowsChange;
  const stop = useCallback(() => control.current?.stop(), []);
  const reconnect = useCallback(() => control.current?.reconnect(), []);

  useEffect(() => {
    if (!enabled) return;
    setSnapshot(initial(kind));
    let disposed = false;
    let es: EventSource | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    let pending: LiveLogRow[] = [];
    let cursor: number | undefined;
    let source: Source | undefined;
    let path: string | undefined;
    let hadConnection = false;
    let attempt = 0;

    const cancelRetry = () => {
      if (retryTimer != null) clearTimeout(retryTimer);
      retryTimer = undefined;
    };
    const cancelFlush = () => {
      if (flushTimer != null) clearTimeout(flushTimer);
      flushTimer = undefined;
    };
    const close = () => {
      const old = es;
      es = undefined;
      old?.close();
    };
    const flush = () => {
      cancelFlush();
      if (disposed || !pending.length) return;
      const batch = pending;
      pending = [];
      beforeChange.current();
      setSnapshot(prev => ({ ...prev, rows: [...prev.rows, ...batch].slice(-MEDIA_LOG_LIMIT) }));
    };
    const clearWindow = () => {
      cancelFlush();
      pending = [];
      cursor = undefined;
      beforeChange.current();
      setSnapshot(prev => ({ ...prev, rows: [] }));
    };
    const enqueue = (record: MediaLogRecord) => {
      pending.push({ ...record, id: ++sequence.current });
      // Even when background-tab timers are throttled, memory is bounded.
      if (pending.length > MEDIA_LOG_LIMIT * 2) pending = pending.slice(-MEDIA_LOG_LIMIT);
      if (flushTimer == null) flushTimer = setTimeout(flush, MEDIA_LOG_BATCH_MS);
    };
    const schedule = () => {
      cancelRetry();
      retryTimer = setTimeout(() => { retryTimer = undefined; connect(); }, RETRY_MS);
    };
    const terminate = (issue: MediaLogIssue) => {
      flush();
      close();
      setSnapshot(prev => ({ ...prev, open: false, issue }));
      if (issue.retryable) schedule();
    };

    function connect() {
      if (disposed) return;
      cancelRetry();
      close();
      const thisAttempt = ++attempt;
      const resume = source === "local" ? cursor : undefined;
      const isCurrent = () => !disposed && thisAttempt === attempt && es === current;
      let current: EventSource;
      try {
        current = openAiExtensionLogsEventSource(kind, resume);
      } catch {
        setSnapshot(prev => ({ ...prev, open: false, issue: mediaLogIssue({ code: "connection" }) }));
        schedule();
        return;
      }
      es = current;
      let ready = false;
      current.onopen = () => {
        if (!isCurrent()) return;
        // The server's ready event, not a bare HTTP connection, identifies the source.
        setSnapshot(prev => ({ ...prev, open: false }));
      };
      current.onmessage = ev => {
        if (!isCurrent() || !ev.data) return;
        let payload: Record<string, unknown>;
        try {
          const parsed: unknown = JSON.parse(ev.data);
          if (typeof parsed === "string") { enqueue(mediaLogRecord(parsed)); return; }
          if (!parsed || typeof parsed !== "object") return;
          payload = parsed as Record<string, unknown>;
        } catch {
          enqueue(mediaLogRecord(ev.data));
          return;
        }
        if (typeof payload.kind === "string" && payload.kind !== kind) return;
        if (payload.type === "ready") {
          if (ready) return;
          ready = true;
          const nextSource: Source = payload.source === "remote" ? "remote" : "local";
          const nextPath = typeof payload.path === "string" ? payload.path : undefined;
          const changed = hadConnection && (source !== nextSource || path !== nextPath);
          const restartWindow = hadConnection && (changed || nextSource === "remote" || !resume);
          if (restartWindow) clearWindow();
          source = nextSource;
          path = nextPath;
          hadConnection = true;
          // A byte cursor is only meaningful for the same local source; restart
          // without a cursor if a new local file was selected during reconnect.
          if (resume && changed && nextSource === "local") {
            connect();
            return;
          }
          setSnapshot(prev => ({
            ...prev, source, path, open: true, issue: undefined,
            notice: restartWindow ? "已重新读取日志窗口，重连期间可能遗漏日志" : prev.notice,
          }));
          return;
        }
        if (payload.type === "error") {
          terminate(mediaLogIssue(payload));
          return;
        }
        if ((payload.type === "warning" && payload.code === "window_gap") ||
            (payload.type === "gap" && payload.reason === "window_disjoint")) {
          setSnapshot(prev => ({ ...prev, notice: payload.source === "local" || source === "local"
            ? "本机日志窗口有缺口，期间可能遗漏日志" : "远端日志窗口未重合，期间可能遗漏日志" }));
          return;
        }
        if (payload.type === "line" || payload.type == null) {
          const line = payload.line ?? payload.message;
          if (typeof line !== "string") return;
          const eventId = Number(ev.lastEventId);
          if (Number.isSafeInteger(eventId) && eventId > 0) cursor = eventId;
          if (!ready) {
            // Old streams without a ready event can still carry real lines.
            ready = true;
            hadConnection = true;
            source = payload.source === "remote" ? "remote" : "local";
            path = typeof payload.path === "string" ? payload.path : undefined;
            setSnapshot(prev => ({ ...prev, source, path, open: true, issue: undefined }));
          }
          enqueue(mediaLogRecord(line, payload.level));
        }
      };
      current.onerror = () => {
        if (!isCurrent()) return;
        close(); // do not allow EventSource's implicit reconnect alongside ours
        flush();
        setSnapshot(prev => ({ ...prev, open: false, issue: mediaLogIssue({ code: "connection" }) }));
        const active = () => !disposed && thisAttempt === attempt;
        void (async () => {
          const unauthorized = await probeConsoleStreamUnauthorized().catch(() => false);
          if (!active()) return;
          if (unauthorized) {
            setSnapshot(prev => ({ ...prev, issue: mediaLogIssue({ code: "console_auth" }) }));
            return;
          }
          // EventSource hides HTTP 422 from older Bot versions. Classify via the
          // paired history endpoint only if the stream never identified itself.
          if (!ready) {
            try {
              checkLogHistory(await fetchAiExtensionLogs(kind, 100));
            } catch (error) {
              if (!active()) return;
              const issue = mediaLogHttpIssue(error, kind);
              setSnapshot(prev => ({ ...prev, issue }));
              if (!issue.retryable) return;
            }
          }
          if (active()) schedule();
        })();
      };
    }
    const owner: StreamControl = {
      stop: () => {
        disposed = true;
        ++attempt;
        cancelRetry(); cancelFlush(); close();
        pending = [];
      },
      reconnect: () => {
        if (disposed) return;
        flush();
        setSnapshot(prev => ({ ...prev, open: false }));
        connect();
      },
    };
    control.current = owner;
    connect();
    return () => {
      owner.stop();
      if (control.current === owner) control.current = null;
    };
  }, [kind, enabled]);

  return { ...(snapshot.kind === kind && enabled ? snapshot : initial(kind)), stop, reconnect };
}
