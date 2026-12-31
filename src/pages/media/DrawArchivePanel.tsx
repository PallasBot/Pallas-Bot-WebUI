import { useEffect, useRef, useState, type FormEvent } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Download, Filter, Images, Trash2 } from "lucide-react";
import { addDays, format, parseISO } from "date-fns";
import { fetchDrawArchive, deleteDrawArchive, drawArchiveImageUrl, drawArchiveQueryKey, restoreDrawArchive, type DrawArchiveFilter } from "@/api/drawArchiveApi";
import { axiosErrorDetail } from "@/api/http";
import { probeRestoreSupport } from "@/api/restoreCapability";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { DateRangePicker } from "@/components/DatePicker";
import DrawImagePreview from "@/components/DrawImagePreview";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import RefreshIconButton from "@/components/RefreshIconButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";
import "./media-page.css";

const empty = { bot_id: "", group_id: "", user_id: "", start: "", end: "" };
const fields = [["bot_id", "Bot ID"], ["group_id", "群号"], ["user_id", "用户 ID"]] as const;

function formatSize(bytes: number) {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB`
    : bytes >= 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
      : `${Math.ceil(bytes / 1024)} KB`;
}

export default function DrawArchivePanel() {
  const [draft, setDraft] = useState(empty);
  const [filter, setFilter] = useState<DrawArchiveFilter>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterToggle = useRef<HTMLButtonElement>(null);
  const filterCount = fields.filter(([key]) => Boolean(filter[key])).length + Number(filter.created_from != null || filter.created_to != null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [entering, setEntering] = useState<Set<string>>(new Set());
  const [removing, setRemoving] = useState<Set<string>>(new Set());
  const seenIds = useRef(new Set<string>());
  const [deleting, setDeleting] = useState(false);
  const { confirm, confirmDialog } = useConsoleConfirm();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [...drawArchiveQueryKey, filter, page, pageSize],
    queryFn: () => fetchDrawArchive(filter, (page - 1) * pageSize, pageSize),
    placeholderData: keepPreviousData,
    retry: false,
  });
  const rows = query.data?.items || [];
  const busy = query.isFetching || deleting;

  useEffect(() => {
    if (query.data && !query.isPlaceholderData) {
      let timer: number | undefined;
      const nextEntering = query.data.items
        .map(row => row.id)
        .filter(id => !seenIds.current.has(id));
      query.data.items.forEach(row => seenIds.current.add(row.id));
      if (nextEntering.length) {
        setEntering(new Set(nextEntering));
        timer = window.setTimeout(() => setEntering(new Set()), 420);
      } else {
        setEntering(new Set());
      }
      const maxPage = Math.max(1, Math.ceil(query.data.total / pageSize));
      if (page > maxPage) setPage(maxPage);
      if (page < maxPage) {
        const nextPage = page + 1;
        void client.prefetchQuery({
          queryKey: [...drawArchiveQueryKey, filter, nextPage, pageSize],
          queryFn: () => fetchDrawArchive(filter, page * pageSize, pageSize),
          staleTime: 15_000,
        });
      }
      return () => { if (timer !== undefined) window.clearTimeout(timer); };
    }
  }, [client, filter, page, pageSize, query.data, query.isPlaceholderData]);

  function apply(event: FormEvent) {
    event.preventDefault();
    const next: DrawArchiveFilter = {};
    for (const [key] of fields) {
      if (draft[key].trim()) next[key] = draft[key].trim();
    }
    if (draft.start) next.created_from = parseISO(draft.start).getTime() / 1000;
    if (draft.end) next.created_to = addDays(parseISO(draft.end), 1).getTime() / 1000;
    setFilter(next);
    setFiltersOpen(false);
    if (window.matchMedia?.("(max-width: 560px)").matches) filterToggle.current?.focus({ preventScroll: true });
    setPage(1);
    setSelected(new Set());
  }

  function reset() {
    setDraft(empty);
    setFilter({});
    setPage(1);
    setSelected(new Set());
  }

  function toggle(id: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function remove(ids: string[]) {
    if (!ids.length || deleting) return;
    setDeleting(true);
    try {
      const recoverable = await probeRestoreSupport("/draw-archive/restore");
      if (!await confirm({
        title: recoverable ? "移入回收区" : "清理绘图归档",
        subtitle: recoverable ? `移入回收区 ${ids.length} 张本地图片；可在通知中撤销` : `删除选中的 ${ids.length} 张本地图片；当前 Bot 未确认支持撤销`,
        warnings: recoverable ? ["不影响已投递的群聊消息"] : ["旧版 Bot 会永久删除；对应任务将无法预览原图"],
        confirmLabel: recoverable ? "移入回收区" : "删除图片",
      })) return;
      const count = await deleteDrawArchive(ids);
      setSelected(new Set());
      setRemoving(new Set(ids));
      await new Promise(resolve => window.setTimeout(resolve, 180));
      await Promise.all([
        client.invalidateQueries({ queryKey: drawArchiveQueryKey }),
        client.invalidateQueries({ queryKey: ["media-tasks", "detail"] }),
      ]);
      setRemoving(new Set());
      if (count === 0) {
        pushConsoleToast("没有图片被删除", "warn");
      } else {
        pushConsoleToast(recoverable ? `已移入回收区 ${count} 张图片` : `已删除 ${count} 张图片`, "ok", recoverable ? 9000 : 4200, recoverable ? {
          label: "撤销",
          onClick: async () => {
            try {
              const restored = await restoreDrawArchive(ids);
              ids.forEach(id => seenIds.current.delete(id));
              await Promise.all([
                client.invalidateQueries({ queryKey: drawArchiveQueryKey }),
                client.invalidateQueries({ queryKey: ["media-tasks", "detail"] }),
              ]);
              pushConsoleToast(restored === count ? `已恢复 ${restored} 张图片` : `已恢复 ${restored}/${count} 张图片`, restored === count ? "ok" : "warn");
            } catch (error) {
              pushConsoleToast(axiosErrorDetail(error) || "恢复失败，请刷新后重试", "err");
            }
          },
        } : undefined);
      }
    } catch (error) {
      pushConsoleToast(axiosErrorDetail(error) || "清理失败", "err");
      await Promise.all([
        client.invalidateQueries({ queryKey: drawArchiveQueryKey }),
        client.invalidateQueries({ queryKey: ["media-tasks", "detail"] }),
      ]);
    } finally {
      setDeleting(false);
      setRemoving(new Set());
    }
  }

  const unsupported = isAxiosError(query.error) && [404, 405].includes(query.error.response?.status ?? 0);
  const selectedOnPage = rows.filter((row) => selected.has(row.id));
  const allSelected = rows.length > 0 && selectedOnPage.length === rows.length;

  return (
    <div className="media-archive">
      <Card>
        <CardContent className="media-archive__panel-body">
          <div className="media-archive__head">
            <CardTitle withIcon><PanelTitleIcon icon={Images} />绘图归档</CardTitle>
            <div className="media-archive__head-actions">
              <Button ref={filterToggle} type="button" size="sm" variant={filtersOpen || filterCount ? "secondary" : "outline"}
                icon={Filter} className="media-archive__filter-toggle" aria-label={filtersOpen ? "收起筛选条件" : `展开筛选条件${filterCount ? ` (${filterCount})` : ""}`} aria-expanded={filtersOpen} aria-controls="media-archive-filters"
                onClick={() => setFiltersOpen(open => !open)}>
                筛选{filterCount ? ` (${filterCount})` : ""}
              </Button>
              <RefreshIconButton busy={query.isFetching} disabled={deleting} onClick={() => query.refetch()} />
            </div>
          </div>
          <p className="media-archive__retention text-xs text-muted-foreground">新增归档时清理超过 30 天或累计 2 GB 的旧记录</p>

          <form id="media-archive-filters" onSubmit={apply} className="media-archive__filter-form" data-expanded={filtersOpen}>
            {fields.map(([key, label]) => (
              <div className="min-w-0 space-y-1" key={key}>
                <Label htmlFor={`draw-filter-${key}`} className="text-xs">{label}</Label>
                <Input
                  id={`draw-filter-${key}`}
                  value={draft[key]}
                  inputMode="numeric"
                  pattern="[0-9]{1,20}"
                  maxLength={20}
                  onChange={(event) => setDraft((old) => ({ ...old, [key]: event.target.value }))}
                  placeholder="全部"
                />
              </div>
            ))}
            <div className="media-archive__date min-w-0 space-y-1">
              <Label className="text-xs">生成日期</Label>
              <DateRangePicker
                start={draft.start}
                end={draft.end}
                onRangeChange={(start, end) => setDraft((old) => ({ ...old, start, end }))}
                className="w-full"
              />
            </div>
            <div className="media-archive__filter-actions">
              <Button type="submit" className="flex-1 sm:flex-initial" disabled={busy}>筛选</Button>
              <Button type="button" variant="outline" className="flex-1 sm:flex-initial" onClick={reset}>清除筛选</Button>
            </div>
          </form>

          {query.data ? (
            <div className="media-archive__summary">
              <span className="tabular-nums">共 {query.data.total} 张 · {formatSize(query.data.total_bytes)}</span>
              <div className="flex flex-wrap items-center gap-2">
                <Label className="flex items-center gap-2">
                  <Checkbox
                    checked={allSelected ? true : selectedOnPage.length ? "indeterminate" : false}
                    disabled={busy || rows.length === 0}
                    onCheckedChange={(checked) => setSelected(checked ? new Set(rows.map((row) => row.id)) : new Set())}
                  />
                  全选本页
                </Label>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Trash2}
                  disabled={busy || !selectedOnPage.length}
                  onClick={() => void remove(selectedOnPage.map((row) => row.id))}
                >
                  清理选中 ({selectedOnPage.length})
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {query.isLoading ? <ConsoleBlockSkeleton label="读取绘图归档" /> : null}
      {query.isError ? (
        <p role="alert" className="media-directory__notice media-directory__notice--warn">
          {unsupported ? "当前 Bot 不支持绘图归档；更新 Bot 后重试，也可从文件管理预览旧图片" : axiosErrorDetail(query.error)}
        </p>
      ) : null}

      {query.data ? (
        <>
          {!rows.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {Object.keys(filter).length ? "无匹配图片" : "尚无绘图归档"}
            </p>
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-3 min-[370px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {rows.map((row) => {
                const isSelected = selected.has(row.id);
                return (
                  <article key={row.id} className="media-archive__item" data-selected={isSelected ? "true" : undefined} data-entering={entering.has(row.id) ? "true" : undefined} data-removing={removing.has(row.id) ? "true" : undefined}>
                    <DrawImagePreview
                      thumbnail={drawArchiveImageUrl(row.id, { thumbnail: true })}
                      original={drawArchiveImageUrl(row.id)}
                      download={drawArchiveImageUrl(row.id, { download: true })}
                      label={`归档图片 ${format(new Date(row.created_at * 1000), "MM-dd HH:mm:ss")}`}
                    />
                    <div className="space-y-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      <p className="font-medium tabular-nums text-foreground">{format(new Date(row.created_at * 1000), "yyyy-MM-dd HH:mm:ss")}</p>
                      <p>{row.bot_id ? `Bot ${row.bot_id}` : "Bot 未记录"}</p>
                      <p>{row.group_id === "0" ? "私聊" : `群 ${row.group_id}`} · 用户 {row.user_id}</p>
                      <p className="tabular-nums">{formatSize(row.size)}</p>
                    </div>
                    <div className="media-archive__item-foot">
                      <Checkbox
                        aria-label={`选择图片 ${row.id.slice(0, 8)}`}
                        checked={isSelected}
                        disabled={busy}
                        onCheckedChange={(checked) => toggle(row.id, checked === true)}
                      />
                      <div className="flex min-w-0 items-center gap-1">
                        <Button asChild variant="ghost" size="icon">
                          <a href={drawArchiveImageUrl(row.id, { download: true })} download aria-label="下载原图">
                            <Download className="size-4" />
                          </a>
                        </Button>
                        <Button variant="ghost" size="icon" aria-label="删除图片" disabled={busy} onClick={() => void remove([row.id])}>
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <ConsolePagerBar
            page={page}
            pageSize={pageSize}
            total={query.data.total}
            shownCount={rows.length}
            busy={busy}
            unit="张"
            onPageChange={(value) => { setPage(value); setSelected(new Set()); }}
            onPageSizeChange={(value) => { setPageSize(value); setPage(1); setSelected(new Set()); }}
          />
        </>
      ) : null}
      {confirmDialog}
    </div>
  );
}
