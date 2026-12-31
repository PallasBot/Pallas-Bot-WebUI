import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { LogEntry, LogEntryLevel } from "@/api/pallasTypes";
import {
  formatLogDisplayTime,
  formatLogEntryLine,
  formatLogScopeBadge,
  splitLogMessagePrefix,
} from "@/utils/logDisplay";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { copyTextToClipboard } from "@/utils/clipboard";
import CopyIconButton from "@/components/CopyIconButton";
import { pushConsoleToast } from "@/utils/consoleToast";
import "@/styles/log-virtual-feed.css";

export type LogVirtualFeedHandle = {
  scrollToBottom: (force?: boolean) => Promise<void>;
};

type Props = {
  rows: LogEntry[];
  followTail?: boolean;
  /** @deprecated 文档流列表不再虚拟化，保留以兼容调用方 */
  overscan?: number;
  onScrollState?: (nearBottom: boolean) => void;
};

function logLevelBadgeVariant(level: LogEntryLevel): NonNullable<BadgeProps["variant"]> {
  if (level === "success") return "success";
  if (level === "warn") return "warn";
  if (level === "error") return "danger";
  if (level === "info") return "info";
  return "neutral";
}

function stableRowKey(row: LogEntry): string {
  const id = row.id;
  const msg = String(row.message ?? "");
  const identity = JSON.stringify([row.time, row.scope, row.level, msg]);
  return typeof id === "number" && Number.isFinite(id) && id > 0
    ? `id:${id}:${identity}`
    : `c:${identity}`;
}

function continuesPinnedRow(snapshot: LogEntry, row: LogEntry): boolean {
  if (row.id !== snapshot.id || row.time !== snapshot.time || row.scope !== snapshot.scope) return false;
  const before = String(snapshot.message ?? "");
  const after = String(row.message ?? "");
  return before ? after.startsWith(`${before}\n`) : Boolean(after);
}

function LogScopeLabel({ scope }: { scope: string }) {
  const { label, title } = formatLogScopeBadge(scope);
  return (
    <span className="log-line__scope-group" title={title || undefined}>
      {label ? <span className="log-line__scope block truncate">{label}</span> : null}
    </span>
  );
}

/** 裁掉首尾噪声换行，保留正文原有内容 */
function normalizeLogMessage(content: unknown): string {
  const text = typeof content === "string" ? content : String(content ?? "");
  return text.replace(/^[\r\n]+|[\r\n]+$/g, "");
}

/** 消息正文：行首业务前缀 `[Label]` 用低强调字重区分，正文保持原样 */
function LogMessageText({ text }: { text: string }) {
  const msg = normalizeLogMessage(text);
  const { prefix, body } = splitLogMessagePrefix(msg);
  if (!prefix) {
    return <span className="log-line__msg log-line__msg--wrap">{msg}</span>;
  }
  return (
    <span className="log-line__msg log-line__msg--wrap">
      <span className="log-line__prefix">
        [{prefix}]
      </span>
      {body}
    </span>
  );
}

async function copyLogRow(row: LogEntry): Promise<boolean> {
  const ok = await copyTextToClipboard(formatLogEntryLine(row));
  pushConsoleToast(ok ? "日志已复制" : "复制日志失败，可使用导出", ok ? "ok" : "err");
  return ok;
}

const LogRow = memo(function LogRow({
  row,
  rowKey,
  pinned,
  onPin,
}: {
  row: LogEntry;
  rowKey: string;
  pinned: boolean;
  onPin: (key: string, row: LogEntry) => void;
}) {
  return (
    <div className="log-line-row">
      <div
        role="button"
        tabIndex={0}
        className={cn(
          "log-line log-line--virtual",
          `log-line--virtual-${row.level}`,
          pinned && "log-line--virtual-pinned",
        )}
        title="点击固定到下方查看"
        aria-pressed={pinned}
        onClick={() => onPin(rowKey, row)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onPin(rowKey, row);
          }
        }}
      >
        <span className="log-line__time" title={row.time}>{formatLogDisplayTime(row.time)}</span>
        <Badge
          variant={logLevelBadgeVariant(row.level)}
          size="compact"
          className="log-line__level-badge"
          title={row.level}
          aria-label={row.level}
        >
          {row.level}
        </Badge>
        <LogScopeLabel scope={row.scope} />
        <LogMessageText text={row.message} />
      </div>
      <CopyIconButton
        className="log-line-row__copy"
        label="复制此条日志"
        onClick={() => copyLogRow(row)}
      />
    </div>
  );
}, (previous, next) => (
  previous.rowKey === next.rowKey
  && previous.pinned === next.pinned
  && previous.onPin === next.onPin
  && previous.row.id === next.row.id
  && previous.row.time === next.row.time
  && previous.row.scope === next.row.scope
  && previous.row.level === next.row.level
  && previous.row.message === next.row.message
));

const LogVirtualFeed = forwardRef<LogVirtualFeedHandle, Props>(function LogVirtualFeed(
  { rows, followTail = true, onScrollState },
  ref,
) {
  const scrollElRef = useRef<HTMLDivElement | null>(null);
  const [pin, setPin] = useState<{ key: string; snapshot: LogEntry } | null>(null);
  const pinnedKey = pin?.key;
  const pinnedSnapshot = pin?.snapshot;
  const suppressScrollStateRef = useRef(0);
  const scrollBottomTokenRef = useRef(0);
  const rowKeys = useMemo(
    () => {
      const occurrences = new Map<string, number>();
      return rows.map((row) => {
        const key = stableRowKey(row);
        const occurrence = occurrences.get(key) ?? 0;
        occurrences.set(key, occurrence + 1);
        return occurrence ? `${key}:${occurrence}` : key;
      });
    },
    [rows],
  );

  const pinnedIndex = useMemo(() => {
    if (!pinnedKey) return -1;
    const exactIndex = rowKeys.indexOf(pinnedKey);
    if (exactIndex >= 0) return exactIndex;
    if (!pinnedSnapshot) return -1;
    return rows.findIndex((row) => continuesPinnedRow(pinnedSnapshot, row));
  }, [rows, rowKeys, pinnedKey, pinnedSnapshot]);
  const pinnedRow = pinnedKey
    ? pinnedIndex >= 0 ? rows[pinnedIndex] : pinnedSnapshot
    : null;

  const isNearBottom = useCallback((el: HTMLElement) => {
    if (el.clientHeight < 8) return false;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    return gap <= Math.min(80, Math.max(24, Math.floor(el.clientHeight * 0.08)));
  }, []);

  const scrollToBottom = useCallback(
    async (force = false) => {
      if (!force && !followTail) return;
      await Promise.resolve();
      const el = scrollElRef.current;
      if (!el || rows.length === 0) return;
      const token = ++scrollBottomTokenRef.current;
      suppressScrollStateRef.current += 1;
      const apply = () => {
        if (token !== scrollBottomTokenRef.current) return;
        el.scrollTop = el.scrollHeight;
      };
      apply();
      let frames = 0;
      const tick = () => {
        if (token !== scrollBottomTokenRef.current) {
          suppressScrollStateRef.current = Math.max(0, suppressScrollStateRef.current - 1);
          return;
        }
        apply();
        frames += 1;
        const laidOut = el.clientHeight >= 8;
        const needRetry = !laidOut || !isNearBottom(el);
        if (frames < (laidOut ? 6 : 12) && needRetry) {
          window.requestAnimationFrame(tick);
          return;
        }
        suppressScrollStateRef.current = Math.max(0, suppressScrollStateRef.current - 1);
        if (laidOut) onScrollState?.(true);
      };
      window.requestAnimationFrame(tick);
    },
    [followTail, isNearBottom, onScrollState, rows.length],
  );

  useImperativeHandle(ref, () => ({ scrollToBottom }), [scrollToBottom]);

  useEffect(() => {
    void scrollToBottom(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- enter once
  }, []);

  useEffect(() => {
    if (followTail) void scrollToBottom(true);
  }, [rows.length, followTail, scrollToBottom]);

  function onScroll() {
    const el = scrollElRef.current;
    if (!el) return;
    if (suppressScrollStateRef.current > 0) return;
    onScrollState?.(isNearBottom(el));
  }

  const pinRow = useCallback((key: string, row: LogEntry) => {
    const snapshot = { ...row };
    setPin((previous) => previous?.key === key ? null : { key, snapshot });
  }, []);

  return (
    <div className="log-virtual-feed-wrap">
      <div ref={scrollElRef} className="log-feed log-virtual-feed" onScroll={onScroll}>
        {rows.length ? (
          <div className="log-virtual-feed__head" aria-hidden="true">
            <span>时间</span>
            <span>级别</span>
            <span>来源</span>
            <span>消息</span>
          </div>
        ) : null}
        <div className="log-virtual-feed__list">
          {rows.map((row, index) => {
            const stableKey = rowKeys[index] ?? String(index);
            return (
              <LogRow
                key={stableKey}
                row={row}
                rowKey={stableKey}
                pinned={pinnedIndex === index}
                onPin={pinRow}
              />
            );
          })}
        </div>
      </div>
      {pinnedRow ? (
        <div className={cn("log-virtual-feed__detail", `log-virtual-feed__detail--${pinnedRow.level}`)}>
          <div className="log-virtual-feed__detail-meta">
            <span className="log-virtual-feed__detail-pin" title="已固定">
              固定
            </span>
            <span className="log-line__time">{formatLogDisplayTime(pinnedRow.time)}</span>
            <Badge
              variant={logLevelBadgeVariant(pinnedRow.level)}
              size="compact"
              className="log-virtual-feed__detail-level"
            >
              {pinnedRow.level}
            </Badge>
            <LogScopeLabel scope={pinnedRow.scope} />
            <button
              type="button"
              className="ui-btn ui-btn--ghost ui-btn--sm log-virtual-feed__detail-close"
              onClick={() => setPin(null)}
            >
              取消固定
            </button>
            <CopyIconButton
              className="log-virtual-feed__detail-copy"
              label="复制整行日志"
              onClick={() => copyLogRow(pinnedRow)}
            />
          </div>
          <pre className="log-virtual-feed__detail-body">{normalizeLogMessage(pinnedRow.message)}</pre>
        </div>
      ) : null}
    </div>
  );
});

export default LogVirtualFeed;
