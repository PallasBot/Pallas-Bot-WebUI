import { useEffect, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { totalPages } from "@/utils/paginate";
import "@/styles/console-pager.css";

export default function ConsolePagerBar({
  page,
  pageSize,
  total,
  hasNext,
  shownCount,
  busy = false,
  unit = "条",
  embedded,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  /** Leave unset for cursor-like endpoints that only expose has_more. */
  total?: number;
  hasNext?: boolean;
  shownCount?: number;
  busy?: boolean;
  unit?: string;
  embedded?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}) {
  const maxPage = total == null ? null : totalPages(total, pageSize);
  const canGoNext = maxPage == null ? hasNext === true : page < maxPage && hasNext !== false;
  const showNavigation = (maxPage ?? 1) > 1 || page > 1 || canGoNext;
  const [jumpStr, setJumpStr] = useState(String(page));

  useEffect(() => {
    setJumpStr(String(page));
  }, [page]);

  if ((total === 0 || total == null) && !showNavigation) return null;

  function emitPage(next: number) {
    if (busy || next === page) return;
    const last = maxPage ?? page + Number(canGoNext);
    if (next > page && !canGoNext) return;
    const clamped = Math.min(last, Math.max(1, next));
    if (clamped !== page) onPageChange(clamped);
  }

  function goJump() {
    const n = parseInt(jumpStr.trim(), 10);
    if (!Number.isFinite(n)) return;
    emitPage(n);
  }

  const sizeOptions = [...new Set([4, 8, 12, 16, 24, 36, 48, pageSize])].sort((a, b) => a - b);

  return (
    <div className={`console-pager${embedded ? " console-pager--embedded" : ""}`}>
      <div className="console-pager__bar">
        {(total != null || onPageSizeChange) && <div className="console-pager__meta">
          {total != null && <span className="muted console-pager__total">
            {shownCount == null ? "" : shownCount > 0
              ? `第 ${(page - 1) * pageSize + 1}–${(page - 1) * pageSize + shownCount} ${unit}，`
              : "暂无记录，"}共 {total} {unit}
          </span>}
          {onPageSizeChange && <label className="muted console-pager__size">
            每页
            <Select
              value={String(pageSize)}
              disabled={busy}
              onValueChange={(v) => {
                const n = parseInt(v, 10);
                if (Number.isFinite(n)) onPageSizeChange(n);
              }}
            >
              <SelectTrigger className="console-pager__size-trigger h-8 w-auto min-w-[4.5rem]" aria-label="每页条数">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start">
                {sizeOptions.map((s) => (
                  <SelectItem key={s} value={String(s)}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>}
        </div>}
        {showNavigation && <div className="console-pager__nav">
          <button
            type="button"
            className="btn console-pager__btn-prev"
            disabled={busy || page <= 1}
            onClick={() => emitPage(page - 1)}
          >
            上一页
          </button>
          {maxPage == null ? <span className="muted console-pager__jump">第 {page} 页</span> : <span className="muted console-pager__jump">
            第
            <input
              className="inp console-pager__jump-inp"
              aria-label="跳转到页码"
              type="number"
              min={1}
              max={maxPage}
              disabled={busy}
              value={jumpStr}
              onChange={(e) => setJumpStr(e.target.value)}
              onBlur={goJump}
              onKeyDown={(e) => {
                if (e.key === "Enter") goJump();
              }}
            />
            / {maxPage} 页
          </span>}
          <button
            type="button"
            className="btn console-pager__btn-next"
            disabled={busy || !canGoNext}
            onClick={() => emitPage(page + 1)}
          >
            下一页
          </button>
        </div>}
      </div>
    </div>
  );
}
