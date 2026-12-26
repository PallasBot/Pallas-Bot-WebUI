import { forwardRef, useCallback, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import "@/styles/search-input.css";

type Props = Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange" | "className"> & {
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  inputClassName?: string;
  clearLabel?: string;
  /** 仅供已自行绘制搜索图标的容器使用。 */
  showSearchIcon?: boolean;
};

export function SearchClearButton({ onClear, label = "清除搜索", className }: {
  onClear: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn("console-search-clear", className)}
      onMouseDown={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
      }}
      onClick={onClear}
    >
      <X className="size-4" strokeWidth={1.75} aria-hidden />
    </button>
  );
}

/** 控制台搜索输入：共享图标、清除按钮与焦点恢复，不改变页面现有筛选/提交逻辑。 */
const SearchInput = forwardRef<HTMLInputElement, Props>(function SearchInput({
  value, onValueChange, className, inputClassName, clearLabel, showSearchIcon = true, ...props
}, ref) {
  // URL-backed filters may update through a router transition. Keep the
  // confirmed string visible until the external query catches up.
  const [displayValue, setDisplayValue] = useState(value);
  useLayoutEffect(() => setDisplayValue(value), [value]);
  const update = (next: string) => {
    setDisplayValue(next);
    onValueChange(next);
  };
  const localRef = useRef<HTMLInputElement>(null);
  const setRef = useCallback((node: HTMLInputElement | null) => {
    localRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }, [ref]);
  return (
    <div className={cn("console-search-input relative min-w-0", className)}>
      {showSearchIcon ? (
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden
        />
      ) : null}
      <Input
        {...props}
        ref={setRef}
        type="search"
        autoComplete="off"
        name={props.name ?? props.id ?? (props["aria-label"] ? `search-${props["aria-label"]}` : "console-search")}
        value={displayValue}
        className={cn(showSearchIcon && "pl-8", inputClassName, "console-search-input__field")}
        onChange={(event) => update(event.target.value)}
      />
      {displayValue && !props.disabled && !props.readOnly ? (
        <SearchClearButton
          label={clearLabel}
          className="console-search-input__clear"
          onClear={() => {
            update("");
            localRef.current?.focus({ preventScroll: true });
          }}
        />
      ) : null}
    </div>
  );
});

export default SearchInput;
