import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AudioLines, Layers, ScrollText, Search, X, type LucideIcon } from "lucide-react";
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
};

const LOG_KIND_OPTIONS = AI_EXTENSION_LOG_KINDS.map((k) => ({
  value: k.id,
  label: k.shortLabel,
  icon: LOG_KIND_ICONS[k.id],
  lead: k.id === "uvicorn" ? "查看扩展服务 API 与启动日志" : "查看媒体生成、下载与队列日志",
}));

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
  }, [live, kind]);

  const payloadError = !live ? (logsQ.data?.error || "").trim() : streamError.trim();
  const rawLines = live ? liveLines : logsQ.data?.lines;
  const displayLines = useMemo(() => {
    const q = search.trim().toLowerCase();
    const raw = rawLines ?? [];
    return q ? raw.filter((line) => line.toLowerCase().includes(q)) : raw;
  }, [rawLines, search]);
  useEffect(() => {
    const el = outputRef.current;
    if (el && live && nearEnd) el.scrollTop = el.scrollHeight;
  }, [displayLines, live, nearEnd]);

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
        <Select value={kind} onValueChange={(v) => setKind(v as AiExtensionLogKind)}>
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
    if (!live) return logsQ.refetch();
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
  const emptyText = search.trim() && rawLines?.length
    ? "没有匹配的日志；试试缩短关键词，或清空搜索"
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
          <div className="relative min-w-[8rem] flex-1 sm:max-w-[18rem]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} aria-hidden />
            <Input
              ref={searchInputRef}
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              aria-label="搜索日志"
              placeholder="搜索当前日志"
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
        <Select value={String(lines)} onValueChange={(v) => setLines(Number(v))} disabled={live}>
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
        </Select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-pallas-border/60 py-2 text-xs text-muted-foreground">
        <p role="status" className="inline-flex items-center gap-2">
          <span aria-hidden="true" className={`size-1.5 rounded-full ${live && streamOpen && !streamError ? "bg-emerald-500" : "bg-muted-foreground/55"}`} />
          {modeLabel}
          {!search.trim() ? null : <span>匹配 {displayLines.length} / {rawLines?.length ?? 0} 行</span>}
        </p>
        {live && !nearEnd && displayLines.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setNearEnd(true)}>跳到最新</Button>
        )}
      </div>
      {payloadError ? (
        <p className="text-sm text-destructive">{payloadError}</p>
      ) : null}
      {dockerHintVisible ? (
        <p className="text-xs text-muted-foreground">
          Docker 部署请确认 AI 日志目录已挂到 Bot 的{" "}
          <code className="font-mono">{AI_EXTENSION_DOCKER_LOG_MOUNT}</code>
          ，或在媒体服务填写 Bot 可读路径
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
          className="max-h-[28rem] w-full max-w-full min-w-0 overflow-auto rounded-[var(--radius-control,8px)] border bg-pallas-muted/25 p-3 font-mono text-xs leading-relaxed">
          {displayLines.join("\n") || "（空）"}
        </pre>
      </StateBlock>
      {!live && logsQ.data?.path && <p className="break-all text-xs text-muted-foreground">来源：{logsQ.data.path}</p>}
      <p className="text-xs text-muted-foreground">日志路径可在{" "}
        <Link to="/media?panel=service" className="text-primary underline-offset-2 hover:underline">媒体服务</Link>{" "}中配置
      </p>
    </AiConfigSectionCard>
  );
}
