import { Boxes, Database } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import AiProgressBar from "@/components/ai/AiProgressBar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactNumber, type DimensionRow, type ImageRow, type TokenBucket, type TokenRow } from "@/utils/aiTaskStats";
import { fixedChartPalette } from "@/utils/chartTheme";
import { AI_TOKEN_METRIC_LABELS } from "@/config/aiConstants";

export function RangeMetricCard({
  label,
  data,
  loading,
}: {
  label: string;
  data: TokenBucket;
  loading: boolean;
}) {
  return (
    <Card>
      <CardContent className="space-y-2 p-3 sm:p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-xl font-semibold tabular-nums sm:text-2xl">
          {loading ? "…" : formatCompactNumber(data.totalTokens)}
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            {AI_TOKEN_METRIC_LABELS.prompt}{" "}
            {loading ? "…" : formatCompactNumber(data.promptTokens)}
          </span>
          <span>
            {AI_TOKEN_METRIC_LABELS.completion}{" "}
            {loading ? "…" : formatCompactNumber(data.completionTokens)}
          </span>
          <span>
            {AI_TOKEN_METRIC_LABELS.cacheRead}{" "}
            {loading ? "…" : formatCompactNumber(data.cacheReadTokens)}
          </span>
          {loading || data.cacheWriteTokens > 0 ? (
            <span>
              {AI_TOKEN_METRIC_LABELS.cacheWrite}{" "}
              {loading ? "…" : formatCompactNumber(data.cacheWriteTokens)}
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function cacheHitRateFromBucket(bucket: TokenBucket): number {
  const denom = bucket.promptTokens + bucket.cacheReadTokens;
  if (denom <= 0) return 0;
  return Math.round((1000 * bucket.cacheReadTokens) / denom) / 10;
}

export function formatCostAmount(value: number): string {
  if (value >= 0.0001) return value.toFixed(4);
  if (value > 0) return "<0.0001";
  return "—";
}

function formatTokenUnitCost(row: TokenRow): string {
  if (row.totalTokens <= 0 || row.costTotal <= 0) return "—";
  const costPerMillion = (row.costTotal * 1_000_000) / row.totalTokens;
  return costPerMillion >= 1 ? costPerMillion.toFixed(2) : formatCostAmount(costPerMillion);
}

export function CostDetailTable({
  title,
  rows,
  kind,
  currency,
  showUnitCost = false,
  className,
}: {
  title: string;
  rows: Array<TokenRow | ImageRow>;
  kind: "token" | "image";
  currency: string;
  showUnitCost?: boolean;
  className?: string;
}) {

  const totalVolume = rows.reduce(
    (total, row) =>
      total +
      (kind === "token"
        ? (row as TokenRow).totalTokens
        : (row as ImageRow).imageCount),
    0,
  );
  const palette = fixedChartPalette(Math.max(rows.length, 8));
  return (
    <Card className={className}>
      <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
        <CardTitle>{title}</CardTitle>
        <CardDescription>只显示金额大于 0 的记录{currency ? ` · ${currency}` : ""}</CardDescription>
      </CardHeader>
      <CardContent className="p-3 sm:p-6">
        {rows.length ? <>
          <ul className="divide-y divide-[var(--surface-divider)] sm:hidden">
            {rows.map((row, i) => {
              const volume = kind === "token" ? (row as TokenRow).totalTokens : (row as ImageRow).imageCount;
              const share = totalVolume > 0 ? 100 * volume / totalVolume : 0;
              return (
                <li key={`${row.key}-${i}`} className="space-y-1.5 py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 break-all text-sm font-medium">{row.key}</span>
                    <span className="shrink-0 text-right text-sm font-medium tabular-nums">{formatCostAmount(row.costTotal)}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
                    <span>{formatCompactNumber(volume)} {kind === "token" ? "Token" : "张"}</span>
                    {kind === "token" && showUnitCost ? <span>每百万 Token 平均 {formatTokenUnitCost(row as TokenRow)}</span> : null}
                  </div>
                  <AiProgressBar value={share} color={palette[i % palette.length]} ariaLabel={`${row.key} 用量占比`} />
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
          <table
            className={`w-full ${showUnitCost ? "min-w-[31rem]" : "min-w-[22rem]"} text-left text-sm`}
          >
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 pr-3 font-medium">名称</th>
                {kind === "token" ? (
                  <th className="pb-2 pr-3 font-medium">Token</th>
                ) : (
                  <th className="pb-2 pr-3 font-medium">张数</th>
                )}
                <th className="pb-2 font-medium">
                  费用{currency ? ` (${currency})` : ""}
                </th>
                {kind === "token" && showUnitCost ? (
                  <th className="pb-2 pl-3 font-medium">
                    每百万 Token 平均费用{currency ? ` (${currency})` : ""}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const volume =
                  kind === "token"
                    ? (row as TokenRow).totalTokens
                    : (row as ImageRow).imageCount;
                const share =
                  totalVolume > 0
                    ? Math.round((volume / totalVolume) * 1000) / 10
                    : 0;
                return (
                  <tr key={`${row.key}-${i}`} className="border-t border-pallas-border/60">
                    <td className="py-2 pr-3">
                      <div
                        className="truncate font-mono text-xs"
                        title={row.key}
                      >
                        {row.key}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <AiProgressBar
                          className="min-w-0 flex-1"
                          value={share}
                          color={palette[i % palette.length]}
                          ariaLabel={`${row.key} 用量占比`}
                        />
                        <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                          {share.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pr-3 tabular-nums">
                      {formatCompactNumber(volume)}
                    </td>
                    <td className="py-2 tabular-nums">
                      {formatCostAmount(row.costTotal)}
                    </td>
                    {kind === "token" && showUnitCost ? (
                      <td className="py-2 pl-3 tabular-nums">
                        {formatTokenUnitCost(row as TokenRow)}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div></> : <p className="text-sm text-muted-foreground">这个分组没有费用记录</p>}
      </CardContent>
    </Card>
  );
}

function drawSuccessRate(row: ImageRow) {
  const attempts = row.okCount + row.failCount;
  return attempts > 0 ? Math.round((1000 * row.okCount) / attempts) / 10 : null;
}

export function DrawBreakdownTable({
  title,
  rows,
  emptyText,
  className,
}: {
  title: string;
  rows: ImageRow[];
  emptyText: string;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
        <CardTitle withIcon>
          <PanelTitleIcon icon={Boxes} />
          {title}
        </CardTitle>
        <CardDescription>按维度查看出图结果</CardDescription>
      </CardHeader>
      <CardContent className="p-3 sm:p-6">
        {rows.length ? (
          <>
          <ul className="divide-y divide-[var(--surface-divider)] sm:hidden">
            {rows.map(row => {
              const rate = drawSuccessRate(row);
              return (
                <li key={row.key} className="space-y-1.5 py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-all font-medium">{row.key}</span>
                    <span className="shrink-0 tabular-nums">{row.imageCount} 张</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
                    <span>成功 {row.okCount} · 失败 {row.failCount}</span>
                    {rate != null && <span>成功率 {rate.toFixed(1)}%</span>}
                  </div>
                  {rate != null && <AiProgressBar value={rate} fillClassName={okRateBarClass(rate)} ariaLabel={`${row.key} 成功率`} />}
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[16rem] table-fixed text-sm">
              <colgroup>
                <col className="w-[40%]" />
                <col className="w-[20%]" />
                <col className="w-[20%]" />
                <col className="w-[20%]" />
              </colgroup>
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 pr-2 text-left font-medium">名称</th>
                  <th className="pb-2 pr-2 text-right font-medium">成功</th>
                  <th className="pb-2 pr-2 text-right font-medium">失败</th>
                  <th className="pb-2 text-right font-medium">张数</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const okRate = drawSuccessRate(row);
                  return (
                    <tr key={row.key} className="border-t border-pallas-border/60">
                      <td className="max-w-0 py-2 pr-2">
                        <div
                          className="truncate font-mono text-xs"
                          title={row.key}
                        >
                          {row.key}
                        </div>
                        {okRate != null ? (
                          <div className="mt-1 flex items-center gap-2">
                            <AiProgressBar
                              className="min-w-0 flex-1"
                              value={okRate}
                              fillClassName={okRateBarClass(okRate)}
                              ariaLabel={`${row.key} 成功率`}
                            />
                            <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                              {okRate.toFixed(1)}%
                            </span>
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {row.okCount}
                      </td>
                      <td
                        className={`py-2 pr-2 text-right tabular-nums ${
                          row.failCount > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : ""
                        }`}
                      >
                        {row.failCount}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {row.imageCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        )}
      </CardContent>
    </Card>
  );
}

function okRateBarClass(okRate: number): string {
  if (okRate >= 80) return "bg-emerald-500/80";
  if (okRate >= 60) return "bg-amber-500/80";
  return "bg-rose-500/80";
}

export function formatCallLatency(ms: number | null): string {
  if (ms == null || !Number.isFinite(ms)) return "—";
  if (ms >= 10_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms)}ms`;
}

function callLatencyClass(ms: number | null): string | undefined {
  if (ms == null || !Number.isFinite(ms)) return undefined;
  if (ms >= 10_000) return "text-rose-600 dark:text-rose-400";
  if (ms >= 3_000) return "text-amber-600 dark:text-amber-400";
  return "text-muted-foreground";
}

export function CallBreakdownTable({
  title,
  nameHeader,
  rows,
  emptyText,
  limit = 12,
  icon: Icon = Database,
}: {
  title: string;
  nameHeader: string;
  rows: DimensionRow[];
  emptyText: string;
  limit?: number;
  icon?: typeof Database;
}) {
  const shown = rows.slice(0, limit);
  return (
    <Card>
      <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
        <CardTitle withIcon>
          <PanelTitleIcon icon={Icon} />
          {title}
        </CardTitle>
        <CardDescription>按请求次数排序，耗时为均值</CardDescription>
      </CardHeader>
      <CardContent className="p-3 sm:p-6">
        {shown.length ? (
          <>
          <ul className="divide-y divide-[var(--surface-divider)] sm:hidden">
            {shown.map((row) => (
              <li key={row.key} className="space-y-1.5 py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-all text-sm font-medium">{row.key}</span>
                  <span className="shrink-0 text-sm tabular-nums">{formatCompactNumber(row.requests)} 次</span>
                </div>
                <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
                  <span>成功 {row.succeeded} · 失败 {row.failed}</span>
                  <span>平均耗时 {formatCallLatency(row.avgLatencyMs)}</span>
                </div>
                {row.requests > 0 ? <AiProgressBar value={100 * row.succeeded / row.requests}
                  fillClassName={okRateBarClass(100 * row.succeeded / row.requests)} ariaLabel={`${row.key} 成功率`} /> : null}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[20rem] table-fixed text-sm">
              <colgroup>
                <col className="w-[36%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[22%]" />
              </colgroup>
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 pr-2 text-left font-medium">
                    {nameHeader}
                  </th>
                  <th className="pb-2 pr-2 text-right font-medium">次数</th>
                  <th className="pb-2 pr-2 text-right font-medium">成功</th>
                  <th className="pb-2 pr-2 text-right font-medium">失败</th>
                  <th className="pb-2 text-right font-medium">平均耗时</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => {
                  const okRate =
                    row.requests > 0
                      ? Math.round((1000 * row.succeeded) / row.requests) / 10
                      : null;
                  return (
                    <tr key={row.key} className="border-t border-pallas-border/60">
                      <td className="max-w-0 py-2 pr-2">
                        <div
                          className="truncate font-mono text-xs"
                          title={row.key}
                        >
                          {row.key}
                        </div>
                        {okRate != null ? (
                          <div className="mt-1 flex items-center gap-2">
                            <AiProgressBar
                              className="min-w-0 flex-1"
                              value={okRate}
                              fillClassName={okRateBarClass(okRate)}
                              ariaLabel={`${row.key} 成功率`}
                            />
                            <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                              {okRate.toFixed(1)}%
                            </span>
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {row.requests}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {row.succeeded}
                      </td>
                      <td
                        className={`py-2 pr-2 text-right tabular-nums ${
                          row.failed > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : ""
                        }`}
                      >
                        {row.failed}
                      </td>
                      <td
                        className={`py-2 text-right tabular-nums ${callLatencyClass(row.avgLatencyMs) ?? ""}`}
                      >
                        {formatCallLatency(row.avgLatencyMs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        )}
      </CardContent>
    </Card>
  );
}
