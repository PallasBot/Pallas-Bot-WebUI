import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { LlmProviderPricingRule } from "@/api/console";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COST_CURRENCIES } from "@/components/ai/CostCurrencySelect";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { decimalInputDraft, formatDecimalInput } from "@/utils/decimalInput";
import { normalizeDrawCostCurrency } from "@/utils/drawGateways";

export function parseModelPrice(raw: string): number {
  const text = String(raw ?? "").trim();
  if (!text || text === ".") return 0;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function DecimalPriceInput({ value, onValueChange, ...props }: Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: number | undefined;
  onValueChange: (value: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState(() => formatDecimalInput(value));

  useEffect(() => {
    if (document.activeElement !== inputRef.current) setRaw(formatDecimalInput(value));
  }, [value]);

  return <Input
    {...props}
    ref={inputRef}
    type="text"
    inputMode="decimal"
    value={raw}
    onChange={(event) => {
      const next = decimalInputDraft(event.target.value);
      if (next === null) return;
      setRaw(next.raw);
      onValueChange(next.value);
    }}
    onBlur={() => setRaw(formatDecimalInput(value))}
  />;
}

export function ModelPriceField({
  label,
  currency,
  explicitCurrency,
  defaultCurrency,
  onCurrencyChange,
  basisId,
  value,
  onValueChange,
}: {
  label: string;
  currency: string;
  explicitCurrency: string;
  defaultCurrency: string;
  onCurrencyChange?: (value: string) => void;
  basisId: string;
  value: number | undefined;
  onValueChange: (value: number) => void;
}) {
  const inputId = useId();
  const currencyId = inputId + "-currency";
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={inputId} className="text-xs text-muted-foreground">{label}</Label>
      <div className="llm-model-price-control">
        <DecimalPriceInput
          id={inputId}
          aria-describedby={currency ? `${currencyId} ${basisId}` : basisId}
          className="h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] font-mono text-xs"
          value={value}
          placeholder="0"
          onValueChange={onValueChange}
        />
        {currency ? <span id={currencyId} className="sr-only">{currency}</span> : null}
        {onCurrencyChange ? <Select value={explicitCurrency || "_inherit"} onValueChange={(next) => onCurrencyChange(next === "_inherit" ? "" : next)}>
          <SelectTrigger aria-label={`${label}币种（整个模型）`} title="修改此模型全部价格的币种，不换算数值" className="llm-model-price-control__currency-select">
            <SelectValue>{currency || "币种"}</SelectValue>
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="_inherit">继承默认{defaultCurrency ? `（${defaultCurrency}）` : "（未设置）"}</SelectItem>
            {COST_CURRENCIES.map(({ value, name }) => <SelectItem key={value} value={value}>{value} · {name}</SelectItem>)}
            {explicitCurrency && !COST_CURRENCIES.some(({ value }) => value === explicitCurrency) ? <SelectItem value={explicitCurrency}>{explicitCurrency}</SelectItem> : null}
          </SelectContent>
        </Select> : currency ? <span className="llm-model-price-control__currency">{currency}</span> : null}
      </div>
    </div>
  );
}

export function ProviderConnectionSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section className="llm-provider-form-group" aria-labelledby={headingId}>
      <ConfigSectionHeading as="h4" id={headingId} title={title} />
      {children}
    </section>
  );
}

function fmtPrice(v: number | undefined): string {
  if (v == null || !Number.isFinite(v)) return "0";
  return String(parseFloat(v.toFixed(6)));
}

/** 兼容读取：优先 daily_ranges，缺失时回退旧的 daily_start/daily_end 单段 */
export function rangesOf(rule: LlmProviderPricingRule): [string, string][] {
  if (rule.daily_ranges?.length) return rule.daily_ranges;
  if (rule.daily_start || rule.daily_end) {
    return [[rule.daily_start || "00:00", rule.daily_end || "24:00"]];
  }
  return [];
}

export function formatPricingRuleSummary(rule: LlmProviderPricingRule, currency: string): string {
  const unit = normalizeDrawCostCurrency(currency);
  const prefix = unit ? `${unit} ` : "";
  const parts: string[] = [];
  if (rule.kind === "per_request") {
    parts.push(
      rule.price_per_request != null && rule.price_per_request > 0
        ? `按次 ${prefix}${fmtPrice(rule.price_per_request)}`
        : "按次",
    );
  } else {
    const hasTokenPrice = (rule.price_in ?? 0) > 0 || (rule.price_out ?? 0) > 0;
    if (hasTokenPrice) {
      parts.push(`输入 ${prefix}${fmtPrice(rule.price_in)} · 输出 ${prefix}${fmtPrice(rule.price_out)}（每百万 Token）`);
    }
    const hasCachePrice = (rule.cache_price_in ?? 0) > 0 || (rule.cache_price_out ?? 0) > 0;
    if (hasCachePrice) {
      const cacheParts = [
        (rule.cache_price_in ?? 0) > 0 ? `读 ${prefix}${fmtPrice(rule.cache_price_in)}` : "",
        (rule.cache_price_out ?? 0) > 0 ? `写 ${prefix}${fmtPrice(rule.cache_price_out)}` : "",
      ].filter(Boolean);
      parts.push(`缓存${cacheParts.join(" · ")}（每百万 Token）`);
    }
    if (!hasTokenPrice && !hasCachePrice) {
      parts.push("按 Token");
    }
  }
  if (rule.input_tokens_min != null || rule.input_tokens_max != null) {
    parts.push(`[${rule.input_tokens_min ?? ""}-${rule.input_tokens_max ?? ""}]`);
  }
  const ranges = rangesOf(rule);
  if (ranges.length) parts.push(`时段 ${ranges.map(([s, e]) => `${s}~${e}`).join("、")}`);
  return parts.join(" · ");
}

function DailyTimeSelect({ value, onValueChange, label }: { value?: string; onValueChange: (value: string) => void; label: string }) {
  const hours = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);
  return <Popover>
    <PopoverTrigger asChild>
      <Button type="button" variant="outline" size="sm" className="justify-between text-xs"><span>{value || label}</span></Button>
    </PopoverTrigger>
    <PopoverContent className="w-56 p-2" align="start">
      <Button type="button" variant="ghost" size="sm" className="w-full justify-start text-xs" onClick={() => onValueChange("")}>全天</Button>
      <div className="grid grid-cols-4 gap-1">
        {hours.map((time) => <Button key={time} type="button" size="sm" variant={value === time ? "secondary" : "ghost"} className="px-1 font-mono text-xs" onClick={() => onValueChange(time)}>{time}</Button>)}
      </div>
    </PopoverContent>
  </Popover>;
}

export function DailyRangesEditor({ ranges, onChange }: { ranges: [string, string][]; onChange: (ranges: [string, string][]) => void }) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [open, setOpen] = useState(false);
  const add = () => {
    const next = [...ranges, [start || "00:00", end || "24:00"] as [string, string]];
    next.sort((a, b) => a[0].localeCompare(b[0]));
    onChange(next);
    setStart("");
    setEnd("");
    setOpen(false);
  };
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] text-muted-foreground">每日时段（不选 = 全天默认，其余时间用此价）</Label>
      <div className="flex flex-wrap items-center gap-1">
        {ranges.map(([s, e], i) => (
          <span key={`${s}-${e}-${i}`} className="inline-flex items-center gap-1 rounded border px-1.5 font-mono text-[11px]">
            {s}~{e}
            <button
              type="button"
              className="text-muted-foreground hover:text-pallas-foreground"
              aria-label={`删除时段 ${s}~${e}`}
              onClick={() => onChange(ranges.filter((_, idx) => idx !== i))}
            >
              ×
            </button>
          </span>
        ))}
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" size="sm" variant="outline" className="px-1.5 text-[11px]">
              {ranges.length ? "添加时段" : "选择时段"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 space-y-2 p-2" align="start">
            <div className="grid grid-cols-2 gap-2">
              <DailyTimeSelect label="开始" value={start} onValueChange={setStart} />
              <DailyTimeSelect label="结束" value={end} onValueChange={setEnd} />
            </div>
            <Button type="button" size="sm" className="w-full text-xs" onClick={add}>添加时段</Button>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
