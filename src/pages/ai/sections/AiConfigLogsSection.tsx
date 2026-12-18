import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AudioLines, Copy, Layers, ScrollText, Search, WrapText, X, Zap, type LucideIcon } from "lucide-react";
import { copyTextToClipboard } from "@/utils/clipboard";
import { pushConsoleToast } from "@/utils/consoleToast";
import { fetchAiExtensionLogs, openAiExtensionLogsEventSource } from "@/api/console";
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
import { Link } from "react-router-dom";
import { probeConsoleStreamUnauthorized } from "@/utils/consoleStreamAuth";

const LOG_KIND_ICONS: Record<AiExtensionLogKind, LucideIcon> = {
  uvicorn: ScrollText,
  "celery-media": AudioLines,
  "celery-fast": Zap,
};

const LOG_KIND_OPTIONS = AI_EXTENSION_LOG_KINDS.map((k) => ({
  value: k.id,
  label: k.shortLabel,
  icon: LOG_KIND_ICONS[k.id],
  lead: { uvicorn: "API 请求与服务启动", "celery-media": "唱歌、语音合成与模型加载", "celery-fast": "点歌与随机播放" }[k.id],
}));

function logLevel(line: string) {
  const level = line.match(/\b(ERROR|CRITICAL|FATAL|WARNING|WARN|INFO|DEBUG|TRACE|SUCCESS)\b/i)?.[0].toUpperCase();
  if (level === "ERROR" || level === "CRITICAL" || level === "FATAL") return "error";
  if (level === "WARNING" || level === "WARN") return "warning";
  return "other";
}

type ChromeHost = "config" | "observation" | "none";

export default function AiConfigLogsSection({
  chrome = "observation",
}: {
  chrome?: ChromeHost;
}) {
  const configSearch = useAiConfigChromeSearch();
  const [localSearch, setLocalSearch] = useState("");
  const search = chrome === "config" ? configSearch.search : localSearch;

  const [kind, setKind] = useState<AiExtensionLogKind>("uvicorn");
  const [lines, setLines] = useState<number>(AI_LOG_DEFAULTS.lines);
  const [live, setLive] = useState(false);
  const [level, setLevel] = useState("all");
  const [wrap, setWrap] = useState(true);
  const [retry, setRetry] = useState(0);
  const [liveLines, setLiveLines] = useState<string[]>([]);
  const [streamError, setStreamError] = useState("");
  const [streamOpen, setStreamOpen] = useState(false);
  const [nearEnd, setNearEnd] = useState(true);
  const outputRef = useRef<HTMLPreElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const esRef = useRef<EventSource | null>(null);

  const logsQ = useQuery({
    queryKey: ["ai-extension-logs", kind, lines],
    queryFn: () => fetchAiExtensionLogs(kind, lines),
    enabled: !live,
  });

  useEffect(() => {
    if (!live) {
      esRef.current?.close();
      esRef.current = null;
      setStreamError("");
      return;
    }
    setLiveLines([]);
    setStreamError("");
    setStreamOpen(false);
    setNearEnd(true);
    const es = openAiExtensionLogsEventSource(kind);
    esRef.current = es;
    const isCurrent = () => esRef.current === es;
    es.onopen = () => {
      if (isCurrent()) {
        setStreamOpen(true);
        setStreamError("");
      }
    };
    es.onmessage = (ev) => {
      if (!isCurrent() || !ev.data) return;
      try {
        const payload = JSON.parse(ev.data) as {
          type?: string;
          line?: string;
          message?: string;
          error?: string;
        };
        if (payload.type === "error") {
          es.close();
          esRef.current = null;
          setStreamOpen(false);
          setStreamError(payload.error || "暂时无法实时读取日志");
          return;
        }
        const line = payload.line || payload.message;
        if (line) setLiveLines((prev) => [...prev.slice(-1999), line]);
      } catch {
        setLiveLines((prev) => [...prev.slice(-1999), ev.data]);
      }
    };
    es.onerror = () => {
      if (!isCurrent()) return;
      setStreamOpen(false);
      setStreamError((prev) => prev || "日志的实时连接已中断");
      void probeConsoleStreamUnauthorized().then((unauthorized) => {
        if (!unauthorized || !isCurrent()) return;
        es.close();
        esRef.current = null;
      });
    };
    return () => {
      if (isCurrent()) esRef.current = null;
      es.close();
    };
  }, [live, kind, retry]);

  const payloadError = !live ? (logsQ.data?.error || "").trim() : streamError.trim();
  const rawLines = live ? liveLines : logsQ.data?.lines;
  const keyword = search.trim();
  const match = useMemo(() => keyword ? new RegExp(`(${keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i") : null, [keyword]);
  const displayLines = useMemo(() => (rawLines ?? [])
    .map((text, index) => ({ text, index, severity: logLevel(text) }))
    .filter(({ text, severity }) => (level === "all" || level === severity) && (!match || match.test(text))),
  [rawLines, level, match]);
  useEffect(() => {
    const el = outputRef.current;
    if (el && live && nearEnd) el.scrollTop = el.scrollHeight;
  }, [displayLines, live, nearEnd, wrap]);

  const kindMeta = LOG_KIND_OPTIONS.find((k) => k.value === kind) || LOG_KIND_OPTIONS[0];
  const dockerHintVisible =
    Boolean(payloadError)
    && (payloadError.includes("不存在")
      || payloadError.includes("越界")
      || payloadError.includes("未找到")
      || payloadError.includes("远端")
      || payloadError.includes("路径"));

  const chromeMiddle = useMemo(
    () => (
      <ChromeField label="日志种类" icon={Layers}>
        <Select value={kind} onValueChange={(v) => {
          if (kind === v) return;
          setLiveLines([]);
          setStreamError("");
          setKind(v as AiExtensionLogKind);
        }}>
          <SelectTrigger aria-label="日志种类" className={CHROME_SELECT_TRIGGER}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start">
            {LOG_KIND_OPTIONS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <ChromeOptionLabel icon={item.icon}>{item.label}</ChromeOptionLabel>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </ChromeField>
    ),
    [kind],
  );

  const chromeRefresh = useCallback(() => {
    if (live) setRetry((value) => value + 1);
    else return logsQ.refetch();
  }, [live, logsQ]);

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

  const queryError = !live ? logsQ.error : undefined;
  const empty = !displayLines.length && !payloadError && !queryError;
  const sourceLabel = logsQ.data?.source === "remote" ? "远端服务" : logsQ.data?.source === "local" ? "本机文件" : "历史快照";
  const modeLabel = live ? (streamError ? "连接异常" : streamOpen ? "实时接收" : "正在连接") : sourceLabel;
  const emptyText = (keyword || level !== "all") && rawLines?.length
    ? "没有匹配的日志，试试切换级别或清空搜索"
    : live ? (streamOpen ? "已连接，正在等待新日志" : "正在连接，准备接收实时日志…") : "当前日志没有记录";

  return (
    <AiConfigSectionCard contentClassName="space-y-3">
      <AiSectionHeader icon={kindMeta.icon} title={kindMeta.label} lead={kindMeta.lead}
        action={<Button type="button" size="sm" variant={live ? "default" : "outline"}
          onClick={() => setLive((v) => !v)}>
          {live ? "停止跟随" : "实时跟随"}
        </Button>}
      />
      <div className="flex flex-wrap items-center gap-2">
        {chrome !== "config" ? (
          <div className="relative min-w-[8rem] flex-1 basis-full sm:basis-48">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} aria-hidden />
            <Input
              ref={searchInputRef}
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              aria-label="搜索日志"
              placeholder="搜索任务 ID 或关键词"
              className="h-9 pl-8 pr-9"
            />
            {localSearch && (
              <Button type="button" variant="ghost" size="icon" aria-label="清空搜索"
                className="absolute right-0.5 top-1/2 size-8 min-h-8 min-w-8 -translate-y-1/2"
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
          <SelectTrigger aria-label="日志级别" className="h-9 w-auto min-w-[7rem]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部级别</SelectItem>
            <SelectItem value="warning">仅警告</SelectItem>
            <SelectItem value="error">仅错误</SelectItem>
          </SelectContent>
        </Select>
        {!live && <Select value={String(lines)} onValueChange={(v) => setLines(Number(v))}>
          <SelectTrigger aria-label="历史日志行数" className="h-9 w-auto min-w-[6.5rem] shrink-0">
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
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-pallas-border/60 py-2 text-xs text-muted-foreground">
        <p role="status" className="inline-flex items-center gap-2">
          <span aria-hidden="true" className={`size-1.5 rounded-full ${live && streamOpen && !streamError ? "bg-emerald-500" : "bg-muted-foreground/55"}`} />
          {modeLabel}
          <span>{keyword || level !== "all" ? `匹配 ${displayLines.length} / ` : ""}{rawLines?.length ?? 0} 行</span>
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" variant={wrap ? "secondary" : "ghost"} size="sm" aria-pressed={wrap}
            onClick={() => setWrap((v) => !v)}><WrapText aria-hidden />自动换行</Button>
          <Button type="button" variant="ghost" size="sm" disabled={!displayLines.length}
            onClick={async () => {
              const ok = await copyTextToClipboard(displayLines.map(({ text }) => text).join("\n"));
              pushConsoleToast(ok ? `已复制 ${displayLines.length} 行` : "复制失败，请手动选择日志", ok ? "ok" : "err");
            }}><Copy aria-hidden />复制结果</Button>
          {live && streamError && <Button type="button" variant="outline" size="sm" onClick={chromeRefresh}>重新连接</Button>}
        {live && !nearEnd && displayLines.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setNearEnd(true)}>跳到最新</Button>
        )}
        </div>
      </div>
      {payloadError ? (
        <p className="text-sm text-destructive">{payloadError}</p>
      ) : null}
      {dockerHintVisible ? (
        <p className="text-xs text-muted-foreground">
          Docker 部署请确认 AI 日志目录已挂到 Bot 的{" "}
          <code className="font-mono">{AI_EXTENSION_DOCKER_LOG_MOUNT}</code>
          ，并确认对应 Worker 已启动
        </p>
      ) : null}
      {logsQ.isRefetchError && !live && rawLines ? <p role="alert" className="text-sm text-destructive">刷新失败，仍显示上次读取的日志</p> : null}
      <StateBlock
        loading={!live && logsQ.isLoading}
        error={rawLines ? undefined : queryError}
        empty={empty}
        emptyText={emptyText}
      >
        <pre ref={outputRef} tabIndex={0} aria-label="日志正文"
          onScroll={(event) => {
            if (!live) return;
            const el = event.currentTarget;
            setNearEnd(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
          }}
          className={`max-h-[55dvh] w-full max-w-full min-w-0 overflow-auto rounded-[var(--radius-control,8px)] border bg-pallas-muted/25 py-2 font-mono text-xs leading-5 ${wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre"}`}>
          {displayLines.map(({ text, index, severity }) => (
            <span key={index} className={`block min-w-full px-3 hover:bg-pallas-muted/60 ${wrap ? "" : "w-max"} ${
              severity === "error" ? "bg-destructive/10 text-destructive" : severity === "warning" ? "bg-amber-500/10 text-amber-900 dark:text-amber-200" : ""
            }`}>
              {match ? text.split(match).map((part, i) => i % 2 ? <mark key={i} className="rounded-sm bg-yellow-200 text-zinc-950">{part}</mark> : part) : text || "\u00a0"}
            </span>
          ))}
        </pre>
      </StateBlock>
      {!live && logsQ.data?.path && <p className="break-all text-xs text-muted-foreground">来源：{logsQ.data.path}</p>}
      <p className="text-xs text-muted-foreground">
        <Link to="/media?panel=service" className="text-primary underline-offset-2 hover:underline">检查媒体服务连接</Link>
        {" · "}分享日志前请隐去密钥和个人信息
      </p>
    </AiConfigSectionCard>
  );
}
