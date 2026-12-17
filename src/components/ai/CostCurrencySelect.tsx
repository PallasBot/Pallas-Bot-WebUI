import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { cn } from "@/lib/utils";

const EMPTY = "__cost_currency_empty__";
const currencies = [
  { value: "CNY", symbol: "¥", name: "人民币" },
  { value: "USD", symbol: "$", name: "美元" },
  { value: "EUR", symbol: "€", name: "欧元" },
  { value: "JPY", symbol: "¥", name: "日元" },
] as const;

const options: ComboboxOption[] = [
  { value: EMPTY, label: "未设置", keywords: "未设置" },
  ...currencies.map(({ value, symbol, name }) => ({
    value,
    label: (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium">
        <span className="font-bold text-emerald-600 dark:text-emerald-400" aria-hidden="true">{symbol}</span>
        <span>{value}</span>
      </span>
    ),
    keywords: `${value} ${name} ${symbol}`,
  })),
];

/** 仅变更计费币种的显示，不转换价格或覆盖未识别的已有币种。 */
export default function CostCurrencySelect({
  value, onValueChange, disabled, className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const current = value.trim().toUpperCase();
  const currency = currencies.find((item) => item.value === current);
  const choices = current && !currency ? [...options, { value: current, label: current }] : options;
  return (
    <Combobox value={current || EMPTY}
      onValueChange={(next) => onValueChange(next === EMPTY ? "" : next)}
      options={choices} ariaLabel="费用币种" title={currency ? `${currency.name}（${currency.value}）` : current || "未设置币种"}
      placeholder="币种" disabled={disabled}
      triggerClassName={cn("h-9 min-h-9 w-[6rem] shrink-0", className)} />
  );
}
