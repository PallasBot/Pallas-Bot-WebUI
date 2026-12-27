import { ChevronDown, Clock, CalendarClock } from "lucide-react";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import { Button } from "@/components/ui/button";
import type { DistSlice, GroupExpressionView } from "@/utils/groupExpressionModel";
import { sceneLabel } from "@/utils/sceneOptions";

function EvidenceRows({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="ai-profile-evidence__rows">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function EvidenceDistribution({ title, slices }: { title: string; slices: DistSlice[] }) {
  return (
    <figure aria-label={title} className="ai-profile-evidence__distribution">
      <figcaption className="text-xs font-medium">{title}</figcaption>
      <div className="ai-profile-evidence__segments" aria-hidden="true">
        {slices.map((slice, index) => (
          <span key={slice.label} style={{ flexGrow: slice.ratio }} data-series={index % 4} />
        ))}
      </div>
      <ul className="ai-profile-evidence__legend">
        {slices.map((slice, index) => (
          <li key={slice.label}>
            <span aria-hidden="true" className="ai-reply-profile__dot" data-series={index % 4} />
            <span>{slice.label}</span>
            <strong className="tabular-nums">{slice.value} 次</strong>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** The graphics are decorative; visible text exposes every value without relying on color. */
function ReplyRhythmChart({ slices }: { slices: DistSlice[] }) {
  const strongest = slices[0];
  let offset = 0;
  return (
    <figure className="ai-reply-profile__figure" aria-label="回复节奏分布">
      <figcaption className="space-y-1">
        <h4 className="text-sm font-semibold">回复节奏</h4>
        <p className="text-xs text-muted-foreground">样本里单条、多条等回复形态的占比</p>
      </figcaption>
      {strongest ? (
        <div className="ai-reply-profile__rhythm">
          <div className="ai-reply-profile__ring">
            <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
              <circle cx="50" cy="50" r="42" fill="none" strokeWidth="9" className="ai-reply-profile__track" />
              {slices.map((slice, i) => {
                const start = offset;
                offset += slice.ratio * 100;
                return <circle key={slice.label} cx="50" cy="50" r="42" fill="none" strokeWidth="9" pathLength="100"
                  strokeDasharray={`${slice.ratio * 100} 100`} strokeDashoffset={-start}
                  transform="rotate(-90 50 50)" data-series={i % 4} className="ai-reply-profile__arc" />;
              })}
            </svg>
            <span className="absolute inset-0 grid place-items-center text-lg font-semibold tabular-nums" aria-hidden="true">{strongest.value}</span>
          </div>
          <ul className="grid min-w-0 gap-2 text-sm" aria-label="各节奏占比">
            {slices.map((slice, i) => (
              <li key={slice.label} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                <span data-series={i % 4} className="ai-reply-profile__dot" aria-hidden="true" />
                <span className="break-words">{slice.label}</span>
                <strong className="tabular-nums">{slice.value}</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="ai-reply-profile__empty">还没有足够的节奏数据</p>}
    </figure>
  );
}

function ReplyLengthChart({ median, long, preference }: { median: number; long: number; preference: string }) {
  const rows = [
    { id: "p50", label: "片段长度中位数", value: median, series: 0 },
    { id: "p90", label: "片段长度 P90", value: long, series: 1 },
  ].filter(({ value }) => Number.isFinite(value) && value > 0);
  const max = Math.max(1, ...rows.map(({ value }) => value));
  return (
    <figure className="ai-reply-profile__figure" aria-label="回复片段字数">
      <figcaption className="space-y-1">
        <h4 className="text-sm font-semibold">回复长度</h4>
        <p className="text-xs text-muted-foreground">字符数 · {preference} · P90 表示 90% 的片段不超过此长度</p>
      </figcaption>
      {rows.length ? (
        <dl className="grid gap-3 py-1">
          {rows.map(({ id, label, value, series }) => (
            <div key={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold tabular-nums">{value.toLocaleString()} 字符</dd>
              <div className="ai-reply-profile__bar col-span-2" aria-hidden="true">
                <span data-series={series} style={{ width: `${(value / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </dl>
      ) : <p className="ai-reply-profile__empty">还没有可展示的片段字数</p>}
    </figure>
  );
}

export default function GroupExpressionViewCard({
  data,
  length,
  onOpenSamples,
}: {
  data: GroupExpressionView;
  length: { median: number; long: number };
  onOpenSamples: () => void;
}) {
  const exampleSceneLabel = data.exampleScene ? sceneLabel(data.exampleScene) : "";
  return (
    <div className="space-y-3">
      <section aria-label="习惯概览" className="ai-reply-profile__overview space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <div className="space-y-1">

            <ConsoleMetaRow>
              <ConsoleMetaItem icon={Clock} label="统计窗口" showLabel>{data.meta.windowHours}</ConsoleMetaItem>
              <ConsoleMetaItem icon={CalendarClock} label="更新于" showLabel>{data.meta.updatedAt}</ConsoleMetaItem>
            </ConsoleMetaRow>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={onOpenSamples}>浏览本群表达样本</Button>
        </div>
        <div className="ai-reply-profile__charts">
          <ReplyRhythmChart slices={data.rhythm} />
          <ReplyLengthChart {...length} preference={data.summary.length} />
          {data.intensity.length ? <EvidenceDistribution title="语气强度" slices={data.intensity} /> : null}
          {data.forms.length ? <EvidenceDistribution title="表达形式" slices={data.forms} /> : null}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {data.lowSample ? "样本较少，暂不宜把这些倾向当作稳定结论" : "画像只提供措辞和节奏参考，不会覆盖 Bot 人设和本轮回复策略"}
        </p>
      </section>
      <details className="ai-profile-evidence">
        <summary>
          <span>查看整理依据</span>
          <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" />
        </summary>
        <div className="ai-profile-evidence__body">
          {data.evidenceHighlights.length ? (
            <dl className="ai-profile-evidence__highlights" aria-label="样本概况">
              {data.evidenceHighlights.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="ai-profile-evidence__groups">
            <section aria-label="采样范围">
              <h4>采样范围</h4>
              <EvidenceRows rows={data.evidenceSampling} />
            </section>
            <section aria-label="回复形态">
              <h4>回复形态</h4>
              <EvidenceRows rows={data.replyShape} />
            </section>
            <section aria-label="质量与过滤">
              <h4>质量与过滤</h4>
              <EvidenceRows rows={data.qualityGroup} />
            </section>
            <section aria-label="语义样例">
              <h4>语义样例</h4>
              <EvidenceRows rows={exampleSceneLabel ? [["场景", exampleSceneLabel], ...data.exampleGroup] : data.exampleGroup} />
            </section>
          </div>

        </div>
      </details>
    </div>
  );
}
