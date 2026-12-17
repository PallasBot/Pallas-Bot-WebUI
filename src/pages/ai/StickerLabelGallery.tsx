import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageOff, Smile } from "lucide-react";
import { isAxiosError } from "axios";
import { postLlmStickerLabelManage } from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import { pushConsoleToast } from "@/utils/consoleToast";
import { fetchStickerLabelItems, fetchStickerLabelPreview, type StickerLabelFilter, type StickerLabelItem } from "@/api/stickerLabels";
import StateBlock from "@/components/StateBlock";
import SegTabs from "@/components/SegTabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import AiSearchInput from "@/components/ai/AiSearchInput";

export const stickerGalleryQueryKey = ["sticker-label-items"] as const;
const LIMIT = 12;
const FILTERS: Array<{ value: StickerLabelFilter; label: string }> = [
  { value: "all", label: "全部" },
  { value: "review", label: "待复核" },
  { value: "sticker", label: "表情" },
  { value: "not_sticker", label: "非表情" },
];

function StickerPreview({ item, eager = false }: { item: StickerLabelItem; eager?: boolean }) {
  const target = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(eager);
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (visible || !item.has_preview) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const node = target.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "160px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, item.has_preview]);

  useEffect(() => {
    if (!visible || !item.has_preview) return;
    const abort = new AbortController();
    let localUrl = "";
    void fetchStickerLabelPreview(item.content_hash, abort.signal).then((file) => {
      if (abort.signal.aborted) return;
      localUrl = URL.createObjectURL(file);
      setSrc(localUrl);
    }, () => { if (!abort.signal.aborted) setFailed(true); });
    return () => {
      abort.abort();
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [visible, item.content_hash, item.has_preview]);

  const missing = failed || !item.has_preview;
  return (
    <div ref={target} className="grid aspect-square min-w-0 place-items-center overflow-hidden rounded-pallas-md border border-pallas-border bg-pallas-muted/40">
      {src && !failed ? (
        <img className="size-full object-contain p-2" src={src} alt="" onError={() => setFailed(true)} />
      ) : (
        <span className="flex min-w-0 flex-col items-center gap-1.5 px-1 text-center text-xs text-muted-foreground">
          {missing ? <ImageOff aria-hidden className="size-5" /> : <Smile aria-hidden className="size-5 opacity-50" />}
          {missing ? "无可用预览" : "等待预览"}
        </span>
      )}
    </div>
  );
}

function Confidence({ item }: { item: StickerLabelItem }) {
  const percent = typeof item.confidence === "number" && Number.isFinite(item.confidence)
    ? Math.round(Math.max(0, Math.min(1, item.confidence)) * 100) : null;
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs text-muted-foreground">
        <span>{item.needs_review ? "待复核" : item.kind === "sticker" ? "表情" : "非表情"}</span>
        <span className="tabular-nums">{percent == null ? "无置信度" : `${percent}%`}</span>
      </div>
      {percent == null ? null : (
        <div aria-hidden className="h-1 rounded-full bg-pallas-muted">
          <div className={`h-full rounded-full ${item.needs_review ? "bg-amber-600" : "bg-primary"}`} style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
}

function StickerTile({ item }: { item: StickerLabelItem }) {
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const qc = useQueryClient();
  const clearLabel = useMutation({
    mutationFn: async () => {
      const result = await postLlmStickerLabelManage({ action: "clear", contentHash: item.content_hash });
      if (!("cleared" in result)) throw new Error("Bot 未确认清除结果");
      return result.cleared;
    },
    onSuccess: async (cleared) => {
      setOpen(false);
      setChecking(false);
      pushConsoleToast(cleared ? "已清除这张图的标注" : "这条标注已不存在", "ok");
      await Promise.all([
        qc.invalidateQueries({ queryKey: stickerGalleryQueryKey }),
        qc.invalidateQueries({ queryKey: ["llm-sticker-label-overview"] }),
      ]);
    },
  });
  const title = item.description?.trim() || (item.kind === "sticker" ? "未描述的表情" : "未描述的非表情");
  const tags = [...new Set([...(item.emotions || []), ...(item.actions || []), ...(item.tones || [])])];
  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (clearLabel.isPending) return;
      setOpen(next);
      if (!next) { setChecking(false); clearLabel.reset(); }
    }}>
      <DialogTrigger asChild>
        <button type="button" aria-label={`查看标签：${title}`}
          className="group flex min-w-0 flex-col gap-2 rounded-pallas-md border border-pallas-border bg-card p-2 text-left transition-colors hover:border-foreground/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
          <StickerPreview item={item} />
          <span className="truncate text-sm font-semibold" title={title}>{title}</span>
          <Confidence item={item} />
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>表情标签详情</DialogTitle>
          <DialogDescription>查看牛牛为这张图片记录的含义和使用场景</DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 gap-3 overflow-y-auto sm:grid-cols-[10rem_minmax(0,1fr)]">
          <div className="mx-auto w-full max-w-40"><StickerPreview item={item} eager /></div>
          <div className="space-y-2 break-words">
            <h3 className="font-semibold">{title}</h3>
            <Confidence item={item} />
            {tags.length ? <p className="text-sm text-muted-foreground">{tags.join(" · ")}</p> : null}
            {item.usage?.length ? <p className="text-sm"><strong>适用：</strong>{item.usage.join("、")}</p> : null}
            {item.avoid?.length ? <p className="text-sm"><strong>避免：</strong>{item.avoid.join("、")}</p> : null}
          </div>
        </div>
        <div className="space-y-2 border-t border-pallas-border pt-3">
          {checking ? (
            <>
              <p className="text-sm text-muted-foreground">
                仅清除识别结果，不删除原图，之后仍可重新标注
              </p>
              <p className="text-sm text-muted-foreground">此标签全局共用，清除将影响所有 Bot 和群</p>
              {clearLabel.isError ? <p role="alert" className="text-sm text-destructive">{axiosErrorDetail(clearLabel.error)}</p> : null}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" size="sm" variant="outline" disabled={clearLabel.isPending}
                  onClick={() => { setChecking(false); clearLabel.reset(); }}>取消</Button>
                <Button type="button" size="sm" variant="destructive" disabled={clearLabel.isPending}
                  onClick={() => clearLabel.mutate()}>{clearLabel.isPending ? "清除中…" : "确认清除"}</Button>
              </div>
            </>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => setChecking(true)}>清除错误标注</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function StickerLabelGallery() {
  const [filter, setFilter] = useState<StickerLabelFilter>("sticker");
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  const [composing, setComposing] = useState(false);
  const [page, setPage] = useState(0);
  const list = useQuery({
    queryKey: [...stickerGalleryQueryKey, filter, term, page],
    queryFn: ({ signal }) => fetchStickerLabelItems({ status: filter, q: term, limit: LIMIT, offset: page * LIMIT }, signal),
    retry: false,
  });
  const oldBot = isAxiosError(list.error) && [404, 405].includes(list.error.response?.status ?? 0);

  useEffect(() => {
    if (composing || input.trim() === term) return;
    const timer = setTimeout(() => {
      setTerm(input.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [input, term, composing]);

  useEffect(() => {
    if (page > 0 && list.isSuccess && list.data.items.length === 0) setPage(n => Math.max(0, n - 1));
  }, [page, list.isSuccess, list.data]);

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-base">识别结果</CardTitle>
        <CardDescription>未缓存原图的记录仅显示标签</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!oldBot ? (
          <div className="console-control-row console-control-row--compact flex flex-wrap items-center justify-between gap-2">
            <SegTabs ariaLabel="表情标签筛选" tone="inset" size="toolbar" value={filter}
              className="max-w-full"
              fullOnNarrow
              options={FILTERS}
              onValueChange={(value) => { setFilter(value as StickerLabelFilter); setPage(0); }}
            />
            <AiSearchInput aria-label="搜索表情标签" placeholder="搜描述或标签" maxLength={80}
              className="w-full sm:w-64" value={input} onValueChange={(value) => {
                setInput(value);
                if (!value.trim()) { setTerm(""); setPage(0); }
              }}
              onCompositionStart={() => setComposing(true)}
              onCompositionEnd={() => setComposing(false)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  setTerm(input.trim()); setPage(0);
                }
              }} />
          </div>
        ) : null}
        {oldBot ? (
          <p className="rounded-pallas-md border border-pallas-border p-3 text-sm text-muted-foreground">
            当前 Bot 尚不支持图片预览；下方标注队列仍可使用；更新 Bot 后可查看单张表情
          </p>
        ) : (
          <>
          {list.isRefetchError && list.data ? <p role="alert" className="text-sm text-destructive">刷新失败，仍显示上次识别记录</p> : null}
          <StateBlock loading={list.isLoading} error={list.data ? undefined : list.error} empty={!list.data?.items.length}
            emptyText={filter === "sticker" && !term ? "暂无识别记录" : "没有匹配的记录"}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {list.data?.items.map((item) => <StickerTile key={item.content_hash} item={item} />)}
            </div>
          </StateBlock>
          </>
        )}
        {page > 0 || list.data?.has_more ? (
          <div className="flex items-center justify-between gap-2">
            <Button size="sm" variant="outline" disabled={page === 0 || list.isFetching} onClick={() => setPage((n) => Math.max(0, n - 1))}>上一页</Button>
            <span className="text-xs text-muted-foreground">第 {page + 1} 页</span>
            <Button size="sm" variant="outline" disabled={!list.data?.has_more || list.isFetching} onClick={() => setPage((n) => n + 1)}>下一页</Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
