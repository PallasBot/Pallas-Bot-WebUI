import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { averageRuntimeLatency, runtimeCount, type RuntimeBucket } from "@/utils/aiOverviewRuntime";
import { formatCompactNumber } from "@/utils/aiTaskStats";

const W = 480;
const H = 176;
const LEFT = 47;
const RIGHT = W - 36;
const TOP = 12;
const BASE = 148;
const SUCCESS = "fill-sky-600/75 dark:fill-sky-400/80";
const FAILED = "fill-rose-500/80 dark:fill-rose-400/90";
const LATENCY = "fill-teal-700 dark:fill-teal-300";
const LATENCY_STROKE = "stroke-teal-700 dark:stroke-teal-300";

function niceMax(raw: number, floor = 1) {
  const value = Math.max(raw, floor);
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 2.5, 5, 10].find((step) => step * power >= value) ?? 10) * power;
}

export function formatRuntimeLatency(ms: number) {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2).replace(/\.?0+$/, "")} 秒` : `${Math.round(ms)} 毫秒`;
}

export default function AiRuntimeTrend({
  buckets,
  metric,
}: {
  buckets: RuntimeBucket[];
  metric: "results" | "latency";
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [keyboard, setKeyboard] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const hintId = useId();
  useEffect(() => {
    if (pinned === null) return;
    const dismiss = (event: PointerEvent) => {
      if (!plot.current?.contains(event.target as Node)) setPinned(null);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [pinned]);
  const latency = metric === "latency";
  const activeBuckets = buckets.flatMap((row, i) => runtimeCount(row) > 0 ? [i] : []);
  if (!activeBuckets.length) {
    return <p className="grid min-h-40 place-items-center px-2 text-center text-sm text-muted-foreground">
      当前时段没有请求采样；旧版数据不会回填到这张图
    </p>;
  }
  const values = buckets.map((b) => latency ? averageRuntimeLatency(b) : runtimeCount(b));
  const rawMax = Math.max(...values.map((v) => v ?? 0));
  const max = latency ? niceMax(rawMax, 20) : 2 * niceMax(rawMax / 2);
  const y = (v: number) => BASE - v / max * (BASE - TOP);
  const step = (RIGHT - LEFT) / buckets.length;
  const x = (i: number) => LEFT + (i + 0.5) * step;
  const width = Math.min(step * 0.62, 58);
  const tickCount = Math.min(4, buckets.length);
  const ticks = new Set(Array.from({length: tickCount}, (_, i) => Math.round(i * (buckets.length - 1) / Math.max(1, tickCount - 1))));
  const cursor = pinned ?? keyboard ?? hover;
  const highlighted = cursor !== null && !!buckets[cursor];
  const selectedIndex = highlighted ? cursor : activeBuckets.at(-1)!;
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && highlighted) {
      event.preventDefault();
      event.stopPropagation();
      setHover(null);
      setPinned(null);
      setKeyboard(null);
      return;
    }
    const next = {
      ArrowRight: selectedIndex + 1, ArrowUp: selectedIndex + 1,
      ArrowLeft: selectedIndex - 1, ArrowDown: selectedIndex - 1,
      Home: 0, End: buckets.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPinned(null);
    setKeyboard(Math.max(0, Math.min(buckets.length - 1, next)));
  }
  const selected = buckets[selectedIndex]!;
  const selectedLatency = averageRuntimeLatency(selected);
  const readout = !runtimeCount(selected) ? "无采样"
    : latency && selectedLatency !== null ? `${formatRuntimeLatency(selectedLatency)} · ${runtimeCount(selected)} 次采样`
    : `成功 ${selected.succeeded} · 失败 ${selected.failed}`;
  let path = "";
  values.forEach((value, i) => {
    if (latency && value !== null) path += `${i === 0 || values[i - 1] === null ? "M" : "L"} ${x(i)} ${y(value)} `;
  });

  return (
    <figure className="space-y-2">
      <span id={hintId} className="sr-only">用左右方向键逐段查看，Home 或 End 跳到首尾，Escape 收起读数</span>
      <div ref={plot} role="slider" tabIndex={0}
        aria-label={latency ? "平均请求耗时趋势" : "模型请求结果趋势"}
        aria-describedby={hintId}
        aria-valuemin={1} aria-valuemax={buckets.length} aria-valuenow={selectedIndex + 1}
        aria-valuetext={`${selected.label}，${readout}`}
        className="relative touch-pan-y rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) setKeyboard(selectedIndex);
        }}
        onBlur={() => setKeyboard(null)}
        onPointerLeave={() => setHover(null)}
      >
        <svg className="block w-full" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <text x={0} y={TOP + 4} fontSize={13} className="fill-muted-foreground">{latency ? (max >= 1000 ? "秒" : "毫秒") : "次"}</text>
          {[1, .5, 0].map((part) => (
            <g key={part}>
              <line x1={LEFT} x2={RIGHT} y1={y(max * part)} y2={y(max * part)} className="stroke-pallas-border" />
              <text x={LEFT - 7} y={y(max * part) + 4} textAnchor="end" className="fill-muted-foreground" fontSize={12}>
                {latency && max >= 1000 ? Number((max * part / 1000).toFixed(2)) : formatCompactNumber(max * part)}
              </text>
            </g>
          ))}
          {highlighted && (latency
            ? <line x1={x(selectedIndex)} x2={x(selectedIndex)} y1={TOP} y2={BASE} strokeDasharray="4 4" className="stroke-muted-foreground/50" />
            : <rect x={LEFT + step * selectedIndex} y={TOP} width={step} height={BASE - TOP} className="fill-pallas-border/35" />)}
          <g className={latency ? "chart-enter--trend" : "chart-enter--bars"}>
            {latency && <path d={path} fill="none" className={LATENCY_STROKE} strokeWidth={2} />}
            {buckets.map((row, i) => {
              const value = values[i];
              return (
                <g key={row.label}>
                  {!latency && <>
                    {row.succeeded > 0 && <rect x={x(i) - width / 2} y={y(row.succeeded)} width={width} height={BASE - y(row.succeeded)} className={SUCCESS} />}
                    {row.failed > 0 && <rect x={x(i) - width / 2} y={y(runtimeCount(row))} width={width} height={y(row.succeeded) - y(runtimeCount(row))} rx={1} className={FAILED} />}
                  </>}
                  {latency && value != null && <circle cx={x(i)} cy={y(value)} r={highlighted && i === selectedIndex ? 4 : 2.6} className={LATENCY} />}
                </g>
              );
            })}
          </g>
          {buckets.map((row, i) => (
            <g key={row.label}>
                {ticks.has(i) && <text x={x(i)} y={H - 7} textAnchor="middle" className="fill-muted-foreground" fontSize={12}>{row.label.split("–")[0]}</text>}
                <rect x={LEFT + step * i} y={TOP} width={step} height={BASE - TOP} fill="transparent"
                  data-runtime-bucket={i}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse" || event.pointerType === "pen") {
                      setKeyboard(null);
                      setHover(i);
                    }
                  }}
                  onClick={() => {
                    setKeyboard(null);
                    setHover(null);
                    setPinned((previous) => previous === i ? null : i);
                  }}
                />
            </g>
          ))}
        </svg>
        {highlighted && (
          <div aria-hidden="true" data-runtime-readout
            className="pointer-events-none absolute top-2 z-10 w-32 rounded-md border border-pallas-border bg-popover px-2.5 py-2 text-xs text-popover-foreground shadow-md"
            style={x(selectedIndex) < W / 2
              ? { left: `calc(${x(selectedIndex) / W * 100}% + 9px)` }
              : { right: `calc(${(1 - x(selectedIndex) / W) * 100}% + 9px)` }}
          >
            <div className="mb-1 font-semibold tabular-nums">{selected.label}</div>
            {runtimeCount(selected) === 0 ? <div className="text-muted-foreground">无采样</div>
              : latency && selectedLatency !== null ? <>
                <div className="font-medium tabular-nums">{formatRuntimeLatency(selectedLatency)}</div>
                <div className="text-muted-foreground">{runtimeCount(selected).toLocaleString()} 次采样</div>
              </> : <>
                <div className="flex justify-between gap-2"><span>成功</span><span className="tabular-nums">{selected.succeeded.toLocaleString()}</span></div>
                <div className="flex justify-between gap-2"><span>失败</span><span className="tabular-nums">{selected.failed.toLocaleString()}</span></div>
              </>}
          </div>
        )}
      </div>
      <figcaption className="flex min-h-4 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {latency
          ? <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-sm bg-teal-700 dark:bg-teal-300" />平均耗时</span>
          : <>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-sky-600/75 dark:bg-sky-400" />成功</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-rose-500/80 dark:bg-rose-400/90" />失败</span>
          </>}
      </figcaption>
    </figure>
  );
}
