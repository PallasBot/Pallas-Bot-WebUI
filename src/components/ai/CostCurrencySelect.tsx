import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { cn } from "@/lib/utils";

const EMPTY = "__cost_currency_empty__";
export const COST_CURRENCIES = [
  { value: "CNY", symbol: "¥", name: "人民币" },
  { value: "USD", symbol: "$", name: "美元" },
  { value: "EUR", symbol: "€", name: "欧元" },
  { value: "JPY", symbol: "¥", name: "日元" },
] as const;

const options: ComboboxOption[] = [
  { value: EMPTY, label: "未设置", keywords: "未设置" },
  ...COST_CURRENCIES.map(({ value, symbol, name }) => ({
    value,
    label: (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium">
        <span className="font-bold" style={{ color: "var(--accent)" }} aria-hidden="true">{symbol}</span>
        <span>{value}</span>
      </span>
    ),
    keywords: `${value} ${name} ${symbol}`,
  })),
];

/** 仅变更计费币种的显示，不转换价格或覆盖未识别的已有币种。 */
export default function CostCurrencySelect({
  value, onValueChange, disabled, className, availableCurrencies, defaultForModels = false,
}: {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  defaultForModels?: boolean;
  /** 统计只展示本区间中实际有记录的币种，不提供未设置项。 */
  availableCurrencies?: readonly string[];
}) {
  const current = availableCurrencies ? value : value.trim().toUpperCase();
  const currency = COST_CURRENCIES.find((item) => item.value === current);
  const choices = availableCurrencies
    ? availableCurrencies.map(code => options.find(option => option.value === code) ?? { value: code, label: code })
    : current && !currency ? [...options, { value: current, label: current }] : options;
  return (
    <Combobox value={current || EMPTY}
      onValueChange={(next) => onValueChange(next === EMPTY ? "" : next)}
      options={choices} ariaLabel={defaultForModels ? "默认计费币种" : "费用币种"} title={defaultForModels ? "默认计费币种，仅用于未独立指定币种的模型" : currency ? `${currency.name}（${currency.value}）` : current || "未设置币种"}
      placeholder="币种" disabled={disabled}
      triggerClassName={cn("h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] w-[6rem] shrink-0", className)} />
  );
}
