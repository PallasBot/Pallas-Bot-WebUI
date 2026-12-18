import { forwardRef, useRef, type ComponentProps } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange" | "className"> & {
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  inputClassName?: string;
  clearLabel?: string;
};

const AiSearchInput = forwardRef<HTMLInputElement, Props>(function AiSearchInput({
  value, onValueChange, className, inputClassName, clearLabel, ...props
}, ref) {
  const localRef = useRef<HTMLInputElement>(null);
  const setRef = (node: HTMLInputElement | null) => {
    localRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) (ref as { current: HTMLInputElement | null }).current = node;
  };
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-muted-foreground"
        strokeWidth={1.75}
        aria-hidden
      />
      <Input
        {...props}
        ref={setRef}
        type="search"
        autoComplete="off"
        name={props.name ?? props.id ?? (props["aria-label"] ? `search-${props["aria-label"]}` : "console-search")}
        value={value}
        className={cn("pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden", inputClassName)}
        onChange={(event) => onValueChange(event.target.value)}
      />
      {value && !props.disabled && !props.readOnly ? (
        <button
          type="button"
          aria-label={clearLabel ?? "清除搜索"}
          className="absolute right-1.5 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-[color-mix(in_srgb,var(--text)_7%,transparent)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          onClick={() => {
            onValueChange("");
            localRef.current?.focus();
          }}
        >
          <X className="size-3.5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
});

export default AiSearchInput;
