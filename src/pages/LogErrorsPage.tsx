import { queryKeys } from "@/api/queryKeys";
import "@/styles/console/log-errors-route.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { readTaskLogReturn } from "@/utils/taskLogNavigation";
import { ArrowLeft, ChevronRight, ClipboardCopy, Copy, FileText, Files, Radio, Trash2 } from "lucide-react";
import { fetchLogErrors, postLogErrorsCleanup } from "@/api/fullConsole";
import type { MatcherErrorLogEntry } from "@/api/pallasTypes";
import { axiosErrorDetail } from "@/api/http";
import { copyTextToClipboard } from "@/utils/clipboard";
import {
  formatLogErrorExcType,
  formatLogErrorFull,
  formatLogErrorSummary,
  isTracebackTruncated,
  parseLogErrorPlugin,
} from "@/utils/logErrorDisplay";
import { formatLogDisplayDateTime } from "@/utils/logDisplay";
import { pushConsoleToast } from "@/utils/consoleToast";
import PageMasthead from "@/components/PageMasthead";
import BtnIco from "@/components/BtnIco";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import ChromeTools, { CHROME_SEARCH_INPUT, CHROME_SELECT_TRIGGER, CHROME_TOOLS_TRAILING } from "@/components/ChromeTools";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { cn } from "@/lib/utils";
import PageFill from "@/components/layout/PageFill";
import PagePinned from "@/components/layout/PagePinned";
import RefreshIconButton from "@/components/RefreshIconButton";
import "@/styles/event-timeline.css";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/SearchInput";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";

const SOURCE_LABELS: Record<string, string> = {
  all: "全部来源", hub: "Bot 主进程", work: "工作辅进程", embed: "Embedding 辅进程", task: "任务失败",
};

type ErrorRow = MatcherErrorLogEntry & {
  meta: ReturnType<typeof parseLogErrorPlugin>;
  displayExcType: string;
};

function cardKey(it: MatcherErrorLogEntry, idx: number): string {
  return `logerr-${it.at}-${idx}-${it.plugin}-${it.exc_type}`;
}

export default function LogErrorsPage() {
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const returnToTask = readTaskLogReturn(location.state);
  const queryClient = useQueryClient();
  const initialQuery = (searchParams.get("q") || "").slice(0, 200);
  const [q, setQ] = useState(initialQuery);
  const [queryText, setQueryText] = useState(initialQuery);
  const [clearing, setClearing] = useState(false);
  const [err, setErr] = useState("");
  const [logSource, setLogSource] = useState("all");
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  const autoExpanded = useRef("");
  const searchField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setQ(initialQuery);
    setQueryText(initialQuery);
    autoExpanded.current = "";
  }, [initialQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQueryText(q.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [q]);

  function updateSearch(value: string) {
    setQ(value);
    setExpandedKeys(new Set());
    if (!value) {
      setQueryText("");
      if (searchParams.has("q")) {
        const next = new URLSearchParams(searchParams);
        next.delete("q");
        setSearchParams(next, { replace: true, state: location.state });
      }
    }
  }

  const query = useQuery({
    queryKey: queryKeys.logs.errors(logSource, queryText),
    queryFn: () => fetchLogErrors(logSource, { tbLimit: 0, bypassCache: true, q: queryText }),
    placeholderData: keepPreviousData,
    gcTime: 60_000,
  });

  const entries = query.data?.log_error_log ?? [];
  const shardedLogErrors = Boolean(query.data?.sharded_log_errors);
  const logSources = query.data?.log_error_sources ?? [];

  const sourceOptions = useMemo(() => {
    const opts = logSources.length ? logSources : ["hub"];
    return ["all", ...opts.filter((s) => s !== "all")];
  }, [logSources]);

  const displayEntries = useMemo((): ErrorRow[] => {
    const needle = q.trim().toLowerCase();
    const rows: ErrorRow[] = [...entries].reverse().map((it) => ({
      ...it,
      meta: parseLogErrorPlugin(it.plugin),
      displayExcType: formatLogErrorExcType(it.exc_type, it.traceback),
    }));
    if (!needle) return rows;
    return rows.filter((it) => {
      const hay = [it.message, it.exc_type, it.plugin, it.meta.source, it.meta.module, it.traceback]
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [entries, q]);

  const hasFilters = Boolean(q.trim()) || logSource !== "all";

  useEffect(() => {
    const needle = initialQuery.trim();
    if (query.isPlaceholderData || !needle || autoExpanded.current === needle || q.trim() !== needle || !displayEntries.length) return;
    autoExpanded.current = needle;
    setExpandedKeys((prev) => new Set(prev).add(cardKey(displayEntries[0], 0)));
  }, [initialQuery, q, displayEntries, query.isPlaceholderData]);

  async function runCopy(label: string, text: string) {
    if (!(await copyTextToClipboard(text))) {
      pushConsoleToast("复制失败", "err");
      return;
    }
    pushConsoleToast(`已复制${label}`, "ok");
  }

  async function copySummary(it: ErrorRow) {
    const timeLabel = formatLogDisplayDateTime(it.at);
    await runCopy("摘要", formatLogErrorSummary(it, timeLabel));
  }

  async function copyTraceback(it: ErrorRow) {
    const tb = (it.traceback ?? "").trim();
    if (!tb) {
      pushConsoleToast("无堆栈内容", "warn");
      return;
    }
    await runCopy("堆栈", tb);
  }

  async function copyFull(it: ErrorRow) {
    const timeLabel = formatLogDisplayDateTime(it.at);
    await runCopy("全部", formatLogErrorFull(it, timeLabel));
  }

  function toggleExpanded(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function clearLogErrors() {
    if (clearing || query.isFetching || !entries.length) return;
    if (!(await confirm({
      title: "删除全部报错",
      subtitle: "将清空全部报错记录，而不只是当前筛选结果",
      warnings: ["Bot、辅进程及任务报错归档都将删除，无法恢复"],
      confirmLabel: "删除全部报错",
    }))) {
      return;
    }
    setClearing(true);
    setErr("");
    try {
      await postLogErrorsCleanup();
      pushConsoleToast("已清理日志报错记录", "ok");
      queryClient.removeQueries({ queryKey: queryKeys.logs.allErrors, type: "inactive" });
      await queryClient.invalidateQueries({ queryKey: queryKeys.logs.allErrors });
    } catch (e) {
      setErr(axiosErrorDetail(e));
      pushConsoleToast("清理失败", "err");
    } finally {
      setClearing(false);
    }
  }

  return (
    <PageFill className="log-errors-page">
      {err ? <div className="alert alert--err">{err}</div> : null}

      <PagePinned>
        <PageMasthead
          title="日志报错"
          responsiveActions
          actions={
            <>
              <Button asChild size="sm" variant="outline" className="group">
                <Link to={returnToTask ?? "/logs"} replace={Boolean(returnToTask)}>
                  <BtnIco icon={ArrowLeft} motion="back" />
                  {returnToTask ? "返回任务" : "运行日志"}
                </Link>
              </Button>
              <RefreshIconButton
                busy={query.isFetching}
                label="刷新"
                showLabel
                onClick={() => void query.refetch()}
              />
            </>
          }
        />

        <ChromeTools wrapOnNarrow>
          {shardedLogErrors || sourceOptions.length > 2 ? (
            <ChromeField label="来源" icon={Radio} className="shrink-0">
              <Select value={logSource} onValueChange={setLogSource}>
                <SelectTrigger
                  className={cn(CHROME_SELECT_TRIGGER, "min-w-[9rem] whitespace-nowrap")}
                  aria-label="报错来源"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" className="min-w-[10rem]">
                  {sourceOptions.map((s) => (
                    <SelectItem key={`err-src-${s}`} value={s}>
                      <ChromeOptionLabel icon={s === "all" ? Radio : FileText}>
                        {SOURCE_LABELS[s] ?? s}
                      </ChromeOptionLabel>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ChromeField>
          ) : null}
          <SearchInput
            ref={searchField}
            className="min-w-[10rem] flex-1"
            inputClassName={CHROME_SEARCH_INPUT}
            placeholder="搜索异常类型、模块、摘要或堆栈"
            aria-label="搜索报错"
            maxLength={200}
            value={q}
            onValueChange={updateSearch}
          />
          <div className={CHROME_TOOLS_TRAILING}>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="shrink-0"
              icon={Trash2}
              disabled={clearing || query.isFetching || !entries.length}
              title={entries.length ? "删除全部报错归档，而非清除搜索" : "暂无记录可删除"}
              onClick={() => void clearLogErrors()}
            >
              {clearing ? "删除中…" : "删除全部报错"}
            </Button>
          </div>
        </ChromeTools>
        {entries.length > 0 && (
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
            <span>{q.trim() ? `匹配 ${displayEntries.length} 条 · ` : ""}本次显示 {entries.length} 条（最多 120 条）</span>
            {displayEntries.length > 0 && (
              <span>{q.trim() ? "最近匹配" : "最近报错"} {formatLogDisplayDateTime(displayEntries[0].at)}</span>
            )}
          </div>
        )}
      </PagePinned>

      <div className="log-errors-page__list-wrap">
        {(queryText !== q.trim() || query.isFetching) && !displayEntries.length ? (
          <ConsoleBlockSkeleton lines={5} label="报错记录加载中" className="log-errors-page__empty" />
        ) : !displayEntries.length ? (
          <div className="log-errors-page__empty space-y-2">
            <p className="muted">
              {query.isError && !entries.length
                ? `无法加载报错记录：${axiosErrorDetail(query.error)}`
                : q.trim() && returnToTask ? "未找到保留的任务报错；可能未归档或已清理，可返回任务查看失败原因"
                : hasFilters ? "没有符合当前筛选条件的报错" : "暂无报错记录"}
            </p>
            {hasFilters && !query.isError ? (
              <Button type="button" size="sm" variant="outline" onClick={() => {
                updateSearch("");
                setLogSource("all");
                searchField.current?.focus();
              }}>清除筛选</Button>
            ) : null}
          </div>
        ) : (
          <div className="log-errors-page__list event-timeline">
            {displayEntries.map((it, idx) => {
              const key = cardKey(it, idx);
              const tb = (it.traceback ?? "").trim();
              const isOpen = expandedKeys.has(key);
              return (
                <article key={key} data-tone="error" className={cn("log-error-card", isOpen && "log-error-card--expanded")}>
                  <button
                    type="button"
                    className="log-error-card__hd"
                    aria-expanded={isOpen}
                    onClick={() => toggleExpanded(key)}
                  >
                    <span
                      className="event-tag"
                      title={it.exc_type !== it.displayExcType ? it.exc_type : undefined}
                    >
                      {it.displayExcType}
                    </span>
                    <span className="log-error-card__source">
                      <span className="event-tag" data-tone="neutral">{it.meta.source}</span>
                      {it.meta.module && it.meta.module !== "log" ? (
                        <span className="log-error-card__module">{it.meta.module}</span>
                      ) : null}
                    </span>
                    {tb && isTracebackTruncated(it.traceback) ? (
                      <span className="text-xs text-muted-foreground">堆栈已截断</span>
                    ) : null}
                    <time className="log-error-card__time">{formatLogDisplayDateTime(it.at)}</time>
                    <ChevronRight
                      className={cn("log-error-card__chevron", isOpen && "log-error-card__chevron--open")}
                      strokeWidth={1.75}
                      aria-hidden
                    />
                  </button>
                  <p className={cn("log-error-card__summary", !isOpen && "log-error-card__summary--clamp")} title={it.message || undefined}>
                    {it.message || "（无摘要）"}
                  </p>
                  {isOpen ? (
                    <>
                      {tb ? (
                        <pre className="log-error-card__tb">{it.traceback}</pre>
                      ) : null}
                      <div className="log-error-card__actions">
                        <Button
                          variant="outline"
                          size="sm"
                          icon={ClipboardCopy}
                          title="复制时间与摘要"
                          onClick={() => void copySummary(it)}
                        >
                          复制摘要
                        </Button>
                        {tb ? (
                          <Button
                            variant="outline"
                            size="sm"
                            icon={Copy}
                            title="复制堆栈文本"
                            onClick={() => void copyTraceback(it)}
                          >
                            复制堆栈
                          </Button>
                        ) : null}
                        <Button
                          variant="outline"
                          size="sm"
                          icon={Files}
                          title="复制时间与完整堆栈"
                          onClick={() => void copyFull(it)}
                        >
                          复制全部
                        </Button>
                      </div>
                    </>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>
      {confirmDialog}
    </PageFill>
  );
}
