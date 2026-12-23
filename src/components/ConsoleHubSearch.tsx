import SearchInput from "@/components/SearchInput";
import { cn } from "@/lib/utils";

/** 兼容旧 hub 搜索：保留外层布局，输入/清除采用统一控件。 */
export default function ConsoleHubSearch({
  value,
  onValueChange,
  placeholder = "搜索…",
  ariaLabel,
  className,
  disabled,
}: {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <SearchInput
      className={cn("console-hub-page__search-wrap", className)}
      inputClassName="h-8 min-h-8 focus-visible:ring-0 focus-visible:ring-offset-0"
      placeholder={placeholder}
      aria-label={ariaLabel || placeholder}
      disabled={disabled}
      value={value}
      onValueChange={onValueChange}
    />
  );
}
