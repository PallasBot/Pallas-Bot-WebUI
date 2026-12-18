import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type Option = { value: string; label: string; icon?: ReactNode };

export default function SplitSelectionButton({
  value, options, label, onPrimary, onValueChange, primaryLabel, primaryIcon, primaryHref, current, compact = false, align = "end", navigation = false,
}: {
  value: string;
  options: readonly Option[];
  label: string;
  onPrimary: () => void;
  primaryLabel?: string;
  primaryIcon?: ReactNode;
  primaryHref?: string;
  current?: boolean;
  compact?: boolean;
  navigation?: boolean;
  align?: "start" | "end";
  onValueChange: (value: string) => void;
}) {
  const selected = options.find(option => option.value === value) ?? options[0];
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const pointerInteraction = useRef(false);
  const [pointerFocus, setPointerFocus] = useState(false);
  const [menuWidth, setMenuWidth] = useState<number>();
  if (!selected) return null;
  const content = <>{primaryIcon ?? selected.icon}{primaryLabel ?? selected.label}</>;
  const variant = current == null ? "outline" : current ? "default" : "ghost";
  const size = compact ? "sm" : "default";
  const primaryClass = `rounded-r-none shadow-none${compact ? " text-sm" : ""}${current ? " font-semibold" : ""}`;
  return (
    <div ref={wrapperRef}
      className={`console-control-row console-split-selection inline-flex shrink-0 items-center${compact ? " console-control-row--compact console-split-selection--compact" : ""}`}
      data-current={current == null ? undefined : String(current)}
      data-pointer-focus={navigation && pointerFocus ? "" : undefined}
      onPointerDownCapture={navigation ? () => { pointerInteraction.current = true; setPointerFocus(true); } : undefined}
      onKeyDownCapture={navigation ? () => { pointerInteraction.current = false; setPointerFocus(false); } : undefined}
      onBlur={navigation ? event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPointerFocus(false);
      } : undefined}
      role="group" aria-label={label}>
      {primaryHref ? (
        <Button asChild variant={variant} size={size} className={primaryClass}>
          <Link to={primaryHref} aria-current={current ? "page" : undefined} title="进入默认分区">{content}</Link>
        </Button>
      ) : (
        <Button variant={variant} size={size} type="button" className={primaryClass} onClick={onPrimary}
          aria-current={current ? "page" : undefined} aria-label={`${primaryLabel ?? selected.label}，返回顶部`} title="返回当前分类顶部">{content}</Button>
      )}
      <DropdownMenu open={open} onOpenChange={next => {
        setOpen(next);
        if (next) setMenuWidth(wrapperRef.current?.getBoundingClientRect().width);
      }}>
        <DropdownMenuTrigger asChild>
          <Button variant={variant} type="button" size={compact ? "icon-sm" : "icon"} className="rounded-l-none border-l-0 shadow-none" aria-label={`切换${label}`}>
            <ChevronDown data-disclosure-icon="" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} className="w-max max-w-[calc(100vw-1rem)] min-w-0" style={{minWidth:menuWidth}} aria-label={label}
          onCloseAutoFocus={navigation ? () => setPointerFocus(pointerInteraction.current) : undefined}>
          <DropdownMenuRadioGroup value={selected.value} onValueChange={onValueChange}>
            {options.map(option => (
              <DropdownMenuRadioItem key={option.value} value={option.value} className="gap-2">
                {option.icon}{option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
