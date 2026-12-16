import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import type { UsageValue } from "@/utils/aiUsageDistribution";

const COLORS = ["#6687c3", "#469b9c", "#8a7fbd", "#65a5ce", "#6e9b83", "#8995a9"];
const FEATURED_COUNT = 5;

function formatShare(value: number, total: number): string {
  const share = (value / total) * 100;
  if (share > 0 && share < 0.1) return "<0.1%";
  if (share < 100 && share > 99.9) return ">99.9%";
  return `${Number(share.toFixed(1))}%`;
}

function ExpandableShareRow({ children, summary, summaryClass }: {
  children: () => ReactNode;
  summary: ReactNode;
  summaryClass: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details className="group/group-row" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className={summaryClass}>{summary}</summary>
      {open && <div className="mb-2 rounded-md border border-pallas-border/60 p-2.5 sm:p-3">{children()}</div>}
    </details>
  );
}

export default function UsageShareBar({
  rows,
  labelFor,
  groupLabel,
  totalLabel,
  formatValue,
  formatFullValue = formatValue,
  emptyText,
  renderRowDetails,
}: {
  rows: UsageValue[];
  labelFor: (key: string) => string;
  groupLabel: string;
  totalLabel: string;
  formatValue: (value: number) => string;
  formatFullValue?: (value: number) => string;
  emptyText: string;
  renderRowDetails?: (key: string) => ReactNode;
}) {
  const ranked = rows
    .filter(({ value }) => Number.isFinite(value) && value > 0)
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key, "zh-CN"));
  const total = ranked.reduce((sum, row) => sum + row.value, 0);
  if (!total) return <p className="text-sm text-muted-foreground">{emptyText}</p>;

  const featured = ranked.slice(0, FEATURED_COUNT).map(({ key, value }, i) => ({
    key,
    label: labelFor(key),
    count: value,
    color: COLORS[i],
  }));
  const remaining = ranked.slice(FEATURED_COUNT);
  const otherTotal = remaining.reduce((sum, row) => sum + row.value, 0);
  const slices = otherTotal
    ? [...featured, { key: null, label: `其余${groupLabel}`, count: otherTotal, color: COLORS[5] }]
    : featured;

  const rowContent = (label: string, count: number, color?: string, collapsible?: "remainder" | "row") => (
    <>
      <span className="flex min-w-0 items-start gap-2 [overflow-wrap:anywhere]">
        {color ? <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden /> : null}
        {label}
        {collapsible ? <ChevronDown className={`size-3 shrink-0 self-center text-muted-foreground transition-transform ${collapsible === "remainder" ? "group-open/remaining:rotate-180" : "group-open/group-row:rotate-180"} motion-reduce:transition-none`} aria-hidden /> : null}
      </span>
      <span className="text-right tabular-nums text-muted-foreground" title={formatFullValue(count)}>
        <span aria-hidden>{formatValue(count)}</span>
        <span className="sr-only">{formatFullValue(count)}</span>
      </span>
      <span className="w-[4.5em] text-right font-medium tabular-nums">{formatShare(count, total)}</span>
    </>
  );

  const rowClass = "grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-2 py-1.5 text-xs sm:gap-4";
  const summaryClass = `${rowClass} cursor-pointer rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2`;
  const renderRow = (key: string, label: string, count: number, color?: string) => renderRowDetails ? (
    <li key={key}>
      <ExpandableShareRow summaryClass={summaryClass} summary={rowContent(label, count, color, "row")}>
        {() => renderRowDetails(key)}
      </ExpandableShareRow>
    </li>
  ) : <li key={key} className={rowClass}>{rowContent(label, count, color)}</li>;

  return (
    <figure className="min-w-0 space-y-2">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>{totalLabel}</span>
        <span className="font-semibold tabular-nums text-foreground">{formatFullValue(total)}</span>
      </figcaption>
      <div aria-hidden className="flex h-2.5 overflow-hidden rounded-[var(--radius-control,8px)] bg-muted">
        {slices.map(({ key, label, count, color }) => (
          <div
            key={key === null ? "other" : `slice:${key}`}
            className="min-w-0"
            title={`${label} · ${formatFullValue(count)} · ${formatShare(count, total)}`}
            style={{
              flexBasis: `${(count / total) * 100}%`,
              backgroundColor: color,
            }}
          />
        ))}
      </div>
      <ul className="m-0 list-none p-0" aria-label={`按${groupLabel}分布`}>
        {featured.map(({ key, label, count, color }) => renderRow(key, label, count, color))}
      </ul>
      {remaining.length > 0 ? (
        <details className="group/remaining border-t border-pallas-border/60">
          <summary className={summaryClass}>
            {rowContent(`其余${groupLabel}（${remaining.length} 项）`, otherTotal, COLORS[5], "remainder")}
          </summary>
          <ul className="m-0 list-none py-1 pl-4" aria-label={`其余${groupLabel}明细`}>
            {remaining.map(({ key, value }) => renderRow(key, labelFor(key), value))}
          </ul>
        </details>
      ) : null}
    </figure>
  );
}
