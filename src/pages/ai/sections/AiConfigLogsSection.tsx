import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AudioLines, Copy, Layers, ScrollText, Search, WrapText, X, Zap, type LucideIcon } from "lucide-react";
import { copyTextToClipboard } from "@/utils/clipboard";
import { pushConsoleToast } from "@/utils/consoleToast";
import { fetchAiExtensionLogs } from "@/api/console";
import {
  useAiConfigChromeSearch,
  useRegisterAiConfigChrome,
} from "@/components/ai/AiConfigChromeContext";
import { useRegisterAiObservationChrome } from "@/components/ai/AiObservationChromeContext";
import AiConfigSectionCard from "@/components/ai/AiConfigSectionCard";
import AiSectionHeader from "@/components/ai/AiSectionHeader";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import { CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AI_EXTENSION_DOCKER_LOG_MOUNT, AI_EXTENSION_LOG_KINDS, AI_LOG_DEFAULTS, type AiExtensionLogKind } from "@/config/aiConstants";
import { Link, useSearchParams } from "react-router-dom";
import { checkLogHistory, historyLogRecord, mediaLogHttpIssue, type MediaLogRecord } from "./mediaRuntimeLogs";
import { useMediaLogStream } from "./useMediaLogStream";

const LOG_KIND_ICONS: Record<AiExtensionLogKind, LucideIcon> = {
  uvicorn: ScrollText,
  celery: Layers,
  "celery-media": AudioLines,
  "celery-fast": Zap,
};

const LOG_KIND_OPTIONS = AI_EXTENSION_LOG_KINDS.map((k) => ({
  value: k.id,
  label: k.shortLabel,
  icon: LOG_KIND_ICONS[k.id],
  lead: { uvicorn: "API 请求与服务启动", celery: "旧版 Celery 日志来源", "celery-media": "唱歌、语音合成与模型加载", "celery-fast": "点歌与随机播放" }[k.id],
}));

const LEGACY_LOG_KIND_OPTION = { value: "celery" as const, label: "旧队列", icon: Layers, lead: "旧版 Celery 日志来源" };

const COMPACT_CONTROL = "h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)]";

type ReadingAnchor = { id: string; offset: number };
function readAnchor(el: HTMLElement): ReadingAnchor | null {
  const children = el.children;
  let left = 0;
  let right = children.length;
  // Stable row IDs rather than array indexes keep the same line visible after trimming.
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    const row = children[middle] as HTMLElement;
    if (row.offsetTop + row.offsetHeight <= el.scrollTop) left = middle + 1;
    else right = middle;
  }
  const row = children[left] as HTMLElement | undefined;
  return row?.dataset.logRow ? { id: row.dataset.logRow, offset: el.scrollTop - row.offsetTop } : null;
}

const LogRow = memo(function LogRow({ row, wrap, match }: { row: MediaLogRecord & { id: number }; wrap: boolean; match: RegExp | null }) {
  const { text, id, severity } = row;
  return (
    <span data-log-row={id} className={`block min-w-full px-3 hover:bg-pallas-muted/60 ${wrap ? "" : "w-max"} ${
      severity === "error" ? "bg-destructive/10 text-destructive" : severity === "warning" ? "bg-amber-500/10 text-amber-900 dark:text-amber-200" : ""
    }`}>
      {match ? text.split(match).map((part, i) => i % 2 ? <mark key={i} className="rounded-sm bg-yellow-200 text-zinc-950">{part}</mark> : part) : text || "\u00a0"}
    </span>
  );
});

type ChromeHost = "config" | "observation" | "none";

export default function AiConfigLogsSection({
  chrome = "observation",
}: {
  chrome?: ChromeHost;
}) {
  const configSearch = useAiConfigChromeSearch();
  const [localSearch, setLocalSearch] = useState("");
  const search = chrome === "config" ? configSearch.search : localSearch;

  const [params, setParams] = useSearchParams();
  const requestedKind = params.get("kind");
  const kind: AiExtensionLogKind = requestedKind === "celery" || requestedKind === "celery-media" || requestedKind === "celery-fast" ? requestedKind : "uvicorn";
  const [lines, setLines] = useState<number>(AI_LOG_DEFAULTS.lines);
  const [live, setLive] = useState(false);
  const [level, setLevel] = useState("all");
  const [wrap, setWrap] = useState(true);
  const [nearEnd, setNearEnd] = useState(true);
  const [readingClipped, setReadingClipped] = useState(false);
  const followRef = useRef(true);
  const anchorRef = useRef<ReadingAnchor | null>(null);
  const outputRef = useRef<HTMLPreElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const setFollow = useCallback((value: boolean) => {
    followRef.current = value;
    setNearEnd(value);
    if (value) setReadingClipped(false);
  }, []);
  const captureReadingPosition = useCallback(() => {
    if (!followRef.current && outputRef.current && !anchorRef.current) {
      anchorRef.current = readAnchor(outputRef.current);
    }
  }, []);
  const stream = useMediaLogStream(kind, live, captureReadingPosition);

  const logsQ = useQuery({
    queryKey: ["ai-extension-logs", kind, lines],
    queryFn: async () => checkLogHistory(await fetchAiExtensionLogs(kind, lines)),
    enabled: !live,
    retry: false,
  });

  const historyRows = useMemo(() => (logsQ.data?.lines ?? []).flatMap((line, id) => {
    const row = historyLogRecord(line);
    return row ? [{ ...row, id }] : [];
  }), [logsQ.data?.lines]);
  const rawLines = live ? stream.rows : historyRows;
  const keyword = search.trim();
  const match = useMemo(() => keyword ? new RegExp(`(${keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i") : null, [keyword]);
  const displayLines = useMemo(() => rawLines
    .filter(({ text, severity }) => (level === "all" || level === severity) && (!match || match.test(text))), [rawLines, level, match]);
  useLayoutEffect(() => {
    anchorRef.current = null;
    setFollow(true);
  }, [kind, live, setFollow]);
  useLayoutEffect(() => {
    const el = outputRef.current;
    if (!el || !live) {
      anchorRef.current = null;
      return;
    }
    if (followRef.current) el.scrollTop = el.scrollHeight;
    else if (anchorRef.current) {
      const anchor = anchorRef.current;
      const row = el.querySelector<HTMLElement>(`[data-log-row="${anchor.id}"]`);
      el.scrollTop = row ? Math.max(0, row.offsetTop + anchor.offset) : 0;
      if (!row) setReadingClipped(true);
    }
    anchorRef.current = null;
  }, [displayLines, live, nearEnd, wrap]);

  const kindMeta = kind === "celery" ? LEGACY_LOG_KIND_OPTION : LOG_KIND_OPTIONS.find((k) => k.value === kind) || LOG_KIND_OPTIONS[0];
  const queryIssue = !live && logsQ.error ? mediaLogHttpIssue(logsQ.error, kind) : undefined;
  const issue = live ? stream.issue : queryIssue;
  const dockerHintVisible = issue?.showMount === true;

  const chromeMiddle = useMemo(
    () => (
      <ChromeField label="日志种类" icon={Layers}>
        <Select value={kind} onValueChange={(v) => {
          if (kind === v) return;
          stream.stop();
          setParams((prev) => {
            const next = new URLSearchParams(prev);
            next.set("kind", v);
            return next;
          }, { replace: true });
        }}>
          <SelectTrigger aria-label="日志种类" className={CHROME_SELECT_TRIGGER}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start">
            {(kind === "celery" ? [...LOG_KIND_OPTIONS, LEGACY_LOG_KIND_OPTION] : LOG_KIND_OPTIONS).map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <ChromeOptionLabel icon={item.icon}>{item.label}</ChromeOptionLabel>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </ChromeField>
    ),
    [kind, setParams, stream.stop],
  );

  const chromeRefresh = useCallback(() => {
    if (live) stream.reconnect();
    else return logsQ.refetch();
  }, [live, logsQ, stream.reconnect]);

  useRegisterAiConfigChrome(
    chrome === "config"
      ? { middle: chromeMiddle, onRefresh: chromeRefresh }
      : {},
  );
  useRegisterAiObservationChrome(
    chrome === "observation"
      ? { middle: chromeMiddle, onRefresh: chromeRefresh }
      : {},
  );

  const empty = !displayLines.length;
  const source = live ? stream.source : logsQ.data?.source;
  const sourceLabel = source === "remote" ? "远端服务" : source === "local" ? "本机文件" : "历史快照";
  const modeLabel = live
    ? (issue ? (issue.retryable ? "连接中断" : "连接失败") : stream.open ? "实时接收" : "正在连接")
    : sourceLabel;
  const emptyText = (keyword || level !== "all") && rawLines.length
    ? "没有匹配的日志，试试切换级别或清空搜索"
    : live ? (issue ? "暂无可显示的实时日志" : stream.open ? "已连接，正在等待新日志" : "正在连接，准备接收实时日志…")
      : issue ? "暂无可显示的历史日志" : "当前日志没有记录";
  const sourcePath = live ? stream.path : logsQ.data?.path;

  return (
    <AiConfigSectionCard className="min-w-0" contentClassName="min-w-0 space-y-3">
      <AiSectionHeader icon={kindMeta.icon} title={kindMeta.label} lead={kindMeta.lead} />
      <div className="flex flex-wrap items-center gap-2">
        {chrome !== "config" ? (
          <div className="relative min-w-0 flex-1 basis-full min-[561px]:basis-48">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} aria-hidden />
            <Input
              ref={searchInputRef}
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              aria-label="搜索日志"
              placeholder="搜索任务 ID 或关键词"
              className={`${COMPACT_CONTROL} pl-8 pr-9`}
            />
            {localSearch && (
              <Button type="button" variant="ghost" size="icon-sm" aria-label="清空搜索"
                className="absolute right-0 top-1/2 -translate-y-1/2"
                onClick={() => {
                  setLocalSearch("");
                  searchInputRef.current?.focus();
                }}>
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        ) : null}
        <Select value={level} onValueChange={setLevel}>
          <SelectTrigger aria-label="日志级别" className={`${COMPACT_CONTROL} w-auto min-w-[7rem]`}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部级别</SelectItem>
            <SelectItem value="warning">仅警告</SelectItem>
            <SelectItem value="error">仅错误</SelectItem>
          </SelectContent>
        </Select>
        {!live && <Select value={String(lines)} onValueChange={(v) => setLines(Number(v))}>
          <SelectTrigger aria-label="历史日志行数" className={`${COMPACT_CONTROL} w-auto min-w-[6.5rem] shrink-0`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AI_LOG_DEFAULTS.lineOptions.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n} 行
              </SelectItem>
            ))}
          </SelectContent>
        </Select>}
        <Button type="button" size="sm" variant={live ? "default" : "outline"} aria-pressed={live}
          onClick={() => {
            if (live) stream.stop();
            setLive(v => !v);
          }}>
          {live ? "停止跟随" : "实时跟随"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-pallas-border/60 py-2 text-xs text-muted-foreground">
        <p role="status" className="inline-flex items-center gap-2">
          <span aria-hidden="true" className={`size-1.5 rounded-full ${live && stream.open && !issue ? "bg-emerald-500" : "bg-muted-foreground/55"}`} />
          {modeLabel}
          {live && source && <span>{sourceLabel}</span>}
          <span>{keyword || level !== "all" ? `匹配 ${displayLines.length} / ` : ""}{rawLines.length} 行</span>
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" variant={wrap ? "secondary" : "ghost"} size="sm" aria-pressed={wrap}
            onClick={() => setWrap((v) => !v)}><WrapText aria-hidden />自动换行</Button>
          <Button type="button" variant="ghost" size="sm" disabled={!displayLines.length}
            onClick={async () => {
              const ok = await copyTextToClipboard(displayLines.map(({ text }) => text).join("\n"));
              pushConsoleToast(ok ? `已复制 ${displayLines.length} 行` : "复制失败，请手动选择日志", ok ? "ok" : "err");
            }}><Copy aria-hidden />复制结果</Button>
          {live && issue && <Button type="button" variant="outline" size="sm" onClick={chromeRefresh}>重新连接</Button>}
          {live && !nearEnd && displayLines.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setFollow(true)}>跳到最新</Button>
          )}
        </div>
      </div>
      {issue ? <p role="alert" className="text-sm text-destructive">{issue.text}</p> : null}
      {live && stream.notice ? <p role="status" className="text-xs text-muted-foreground">{stream.notice}</p> : null}
      {live && readingClipped && !nearEnd ? <p role="status" className="text-xs text-muted-foreground">原阅读位置已不在当前日志窗口，已定位到最早保留行</p> : null}
      {dockerHintVisible ? (
        <p className="text-xs text-muted-foreground">
          Docker 部署请确认 AI 日志目录已挂到 Bot 的{" "}
          <code className="font-mono">{AI_EXTENSION_DOCKER_LOG_MOUNT}</code>
          ，并确认对应 Worker 已启动
        </p>
      ) : null}
      {logsQ.isRefetchError && !live && logsQ.data ? <p role="alert" className="text-sm text-destructive">刷新失败，仍显示上次读取的日志</p> : null}
      <StateBlock
        loading={!live && logsQ.isLoading}
        empty={empty}
        emptyText={emptyText}
      >
        <pre ref={outputRef} tabIndex={0} aria-label="日志正文"
          onScroll={(event) => {
            if (!live) return;
            const el = event.currentTarget;
            setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
          }}
          className={`relative [overflow-anchor:none] max-h-[55dvh] w-full max-w-full min-w-0 overflow-auto rounded-[var(--radius-control,8px)] border bg-pallas-muted/25 py-2 font-mono text-xs leading-5 ${wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre"}`}>
          {displayLines.map(row => <LogRow key={row.id} row={row} wrap={wrap} match={match} />)}
        </pre>
      </StateBlock>
      {sourcePath && <p className="break-all text-xs text-muted-foreground">来源：{sourcePath}</p>}
      <p className="text-xs text-muted-foreground">
        <Link to="/media?panel=service" className="text-primary underline-offset-2 hover:underline">检查媒体服务连接</Link>
        {" · "}分享日志前请隐去密钥和个人信息
      </p>
    </AiConfigSectionCard>
  );
}
