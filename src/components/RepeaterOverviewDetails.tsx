import { BarChart3, Clock, Database, Layers, ListFilter, Send, XCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { components } from "@/api/generated/pallasConsoleOpenapi";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import StatsSectionLabel from "@/components/StatsSectionLabel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Metrics = components["schemas"]["RepeaterMetricsData"];
type Value = number | string | null | undefined;

const laneNames: Record<string, string> = { chat: "聊天", storage: "存储", remote: "远程服务", command: "命令", tool: "工具" };
const known = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
const display = (n: Value) => typeof n === "string" ? n || "—" : known(n) ? n.toLocaleString("zh-CN") : "—";
const duration = (n: unknown, unit: "ms" | "s") => known(n) ? `${(unit === "s" ? n / 1000 : n).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} ${unit}` : "—";
const ratio = (n: unknown, total: unknown) => known(n) && known(total) && total > 0 ? `${(100 * n / total).toFixed(1)}%` : "—";

function DetailCard({ title, icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <Card className="min-w-0">
      <CardHeader className="px-4 py-3">
        <CardTitle withIcon><PanelTitleIcon icon={icon} />{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 px-4 pb-4 pt-0">{children}</CardContent>
    </Card>
  );
}

function MetricGrid({ values }: { values: Record<string, Value> }) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      {Object.entries(values).map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-pallas-md bg-muted/45 px-2.5 py-2 [overflow-wrap:anywhere]">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums">{display(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function MoreMetrics({ title, values }: { title: string; values: Record<string, Value> }) {
  return (
    <details className="border-t border-[var(--surface-divider)] pt-2">
      <summary className="cursor-pointer text-xs font-medium text-muted-foreground">{title}</summary>
      <div className="pt-2"><MetricGrid values={values} /></div>
    </details>
  );
}

function ReasonRanking({ reasons }: { reasons: Record<string, number | undefined> }) {
  const entries = Object.entries(reasons);
  const ranked = entries.filter((entry): entry is [string, number] => known(entry[1]) && entry[1] > 0)
    .sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, 4);
  const rest = Object.fromEntries(entries.filter(([key]) => !top.some(([topKey]) => topKey === key)));
  const peak = ranked[0]?.[1] ?? 1;

  return (
    <>
      {top.length ? (
        <ol className="space-y-2.5">
          {top.map(([reason, count]) => (
            <li key={reason}>
              <div className="mb-1 flex min-w-0 items-baseline justify-between gap-2 text-xs">
                <span>{reason}</span><span className="shrink-0 font-medium tabular-nums">{display(count)}</span>
              </div>
              <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-[var(--accent)]/60" style={{ width: `${100 * count / peak}%` }} />
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="text-xs text-muted-foreground">{entries.some(([, value]) => known(value)) ? "未记录到原因" : "暂无原因数据"}</p>}
      {Object.keys(rest).length > 0 && <MoreMetrics title="全部其余原因" values={rest} />}
    </>
  );
}

export default function RepeaterOverviewDetails({ data }: { data: Metrics }) {
  const { counters: c, group_messages: total, timings, lanes } = data;
  const claims = [
    ["普通复读", c.reply_claim_repeater, c.reply_yield_repeater],
    ["多牛联动", c.reply_claim_fanout, c.reply_yield_fanout],
    ["Agent", c.reply_claim_agent, c.reply_yield_agent],
  ] as const;

  return (
    <>
      <section aria-labelledby="repeater-today-title" className="space-y-3">
        <StatsSectionLabel id="repeater-today-title">今日统计</StatsSectionLabel>
        {([
          ["bundle_reject_count", "候选次数不足", "answer_threshold", "核对接话门槛与权重"],
          ["bundle_reject_scope", "语料范围不符", "corpus_share_mode", "确认允许使用的语料范围"],
          ["bundle_reject_sources", "跨群来源不足", "cross_group_threshold", "核对跨群来源门槛"],
          ["learn_skipped_disabled", "学习已关闭", "repeater_group_overrides", "核对群级和全局学习开关"],
        ] as const).map(([key, reason, field, action]) => {
          const count = c[key];
          return known(count) && count > 0 && <p key={key} className="text-sm">
            {reason} {display(count)} 次 · <Link className="text-primary underline" to={`/repeater?tab=config&field=${field}`}>{action}</Link>
          </p>;
        })}
        <p className="text-xs text-muted-foreground">
          {data.day_key && `${data.day_key} · `}进程重启后重新计数；— 表示无数据或样本
        </p>
        <div className="grid min-w-0 items-start gap-3 min-[768px]:grid-cols-2 xl:grid-cols-3">
          <DetailCard title="复读学习" icon={BarChart3}>
            <MetricGrid values={{ 群消息: total, 学习入队: c.learn_enqueued, 入队占比: ratio(c.learn_enqueued, total), 排队降级期间入队: c.learn_enqueued_under_lane }} />
            <MoreMetrics title="压力与跳过明细" values={{
              过载跳过: c.learn_skipped_shed, 数据库压力跳过: c.learn_skipped_pg, 队列压力跳过: c.learn_skipped_queue, 入队时已满: c.learn_skipped_full,
            }} />
          </DetailCard>

          <DetailCard title="入口过滤" icon={ListFilter}>
            <p className="text-xs text-muted-foreground">复读入口 <strong className="font-semibold text-foreground tabular-nums">{display(c.events)}</strong></p>
            <ReasonRanking reasons={{
              命令: c.early_plugin_command, 点名: c.early_addressed, 记忆教学: c.early_teaching, 停止与禁用: c.early_control,
              敏感内容: c.early_sensitive, 消息审查: c.early_message_scrub, 重复消息: c.early_message_id_dup,
            }} />
          </DetailCard>

          <DetailCard title="接话候选" icon={Database}>
            <MetricGrid values={{
              候选查询: c.bundle_lookup_calls, 查到候选: c.bundle_found, 连续复读单独判定: c.bundle_repeat_bypass,
              跨群候选占比: ratio(c.reply_source_cross_group, c.reply_total),
            }} />
            <MoreMetrics title="缓存与超时明细" values={{
              缓存命中: c.bundle_cache_hit, 空结果缓存命中: c.bundle_cache_negative_hit, 合并等待: c.bundle_coalesced, 查询超时: c.bundle_timeout,
            }} />
          </DetailCard>

          <DetailCard title="首段发送权" icon={Send}>
            <table className="w-full table-fixed text-left text-xs tabular-nums">
              <thead className="text-muted-foreground"><tr><th className="pb-2 font-normal">来源</th><th className="pb-2 text-right font-normal">认领</th><th className="pb-2 text-right font-normal">让出</th></tr></thead>
              <tbody className="divide-y divide-[var(--surface-divider)]">
                {claims.map(([label, claimed, yielded]) => (
                  <tr key={label}><th scope="row" className="py-2 font-medium">{label}</th><td className="break-all text-right">{display(claimed)}</td><td className="break-all text-right">{display(yielded)}</td></tr>
                ))}
              </tbody>
            </table>
            <MoreMetrics title="其他认领记录" values={{ 重复认领: c.reply_claim_duplicate, 缺少标识: c.reply_claim_untracked }} />
          </DetailCard>

          <DetailCard title="查询耗时" icon={Clock}>
            <table className="w-full table-fixed text-left text-xs tabular-nums">
              <thead className="text-muted-foreground"><tr><th className="pb-2 font-normal">环节</th><th className="pb-2 text-right font-normal">P50</th><th className="pb-2 text-right font-normal">P95</th></tr></thead>
              <tbody className="divide-y divide-[var(--surface-divider)]">
                {Object.entries({ 候选查询: "bundle", 查找语料: "db_find", SQL: "sql_total", 筛选: "select" }).map(([label, key]) => (
                  <tr key={key}>
                    <th scope="row" className="py-2 font-medium">{label}</th>
                    <td className="text-right [overflow-wrap:anywhere]">{duration(timings[`${key}_ms_p50`], "ms")}</td>
                    <td className="text-right font-medium [overflow-wrap:anywhere]">{duration(timings[`${key}_ms_p95`], "ms")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DetailCard>

          <DetailCard title="未接话原因" icon={XCircle}>
            <ReasonRanking reasons={{
              接话文本筛选: c.reply_skip_text, 账号不可用或冷却: c.reply_skip_unavailable, 联动未获选: c.reply_skip_fanout,
              未找到语料: c.bundle_stage_db_miss, 筛选后无候选: c.bundle_stage_no_candidates, 近期重复: c.reply_skip_recent,
              互通范围变化: c.reply_skip_scope, 无可发送内容: c.reply_skip_unplayable,
            }} />
          </DetailCard>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          入口可能包含多账号副本；发送权按账号统计，实际投递以回执为准；耗时取各阶段最近最多 512 个样本
        </p>
      </section>

      <section aria-labelledby="repeater-lanes-title" className="space-y-3">
        <StatsSectionLabel id="repeater-lanes-title">派发通道</StatsSectionLabel>
        {!Object.keys(lanes).length ? <p className="text-sm text-muted-foreground">暂无通道活动</p> : (
          <div className="grid min-w-0 items-start gap-3 min-[768px]:grid-cols-2 xl:grid-cols-3">
            {Object.entries(lanes).map(([name, lane]) => {
              const occupancy = known(lane.in_use) && known(lane.limit) && lane.limit > 0 ? 100 * lane.in_use / lane.limit : null;
              return (
                <DetailCard key={name} title={laneNames[name] ?? name} icon={Layers}>
                  <div className="space-y-1.5">
                    <p className="flex justify-between gap-2 text-xs text-muted-foreground">
                      <span>使用中 / 上限</span>
                      <strong className="text-foreground tabular-nums">{display(lane.in_use)} / {display(lane.limit)}</strong>
                    </p>
                    {occupancy != null && (
                      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-[var(--accent)]/65" style={{ width: `${Math.min(100, occupancy)}%` }} />
                      </div>
                    )}
                  </div>
                  <MetricGrid values={{ 申请次数: lane.attempts, 超时: lane.timeouts }} />
                  <MoreMetrics title="等待与占用明细" values={{
                    慢等待: lane.slow, 累计等待: duration(lane.wait_ms, "s"), 累计占用: duration(lane.held_ms, "s"),
                    等待最久的插件: lane.top_waiter, 占用最久的插件: lane.top_holder,
                  }} />
                </DetailCard>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
