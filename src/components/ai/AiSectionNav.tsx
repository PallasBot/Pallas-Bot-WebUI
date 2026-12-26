import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SplitSelectionButton from "@/components/SplitSelectionButton";
import { writeShellMainScrollTop } from "@/utils/preserveShellScroll";
import { cn } from "@/lib/utils";
import "./AiSectionNav.css";

export interface AiSectionNavItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  to: string;
}

/** Real route links on wide containers; an explicit selection on narrow ones. */
export default function AiSectionNav({ ariaLabel, activeId, items, className, compact, onPrefetch, onSelect, splitItem }: {
  ariaLabel: string;
  activeId: string;
  items: readonly AiSectionNavItem[];
  className?: string;
  compact?: boolean;
  onPrefetch?: (to: string) => void;
  /** 可选同页切换逻辑（例如保留滚动位置与 replace 历史语义）。 */
  onSelect?: (id: string) => void;
  splitItem?: { id: string; label: string; value: string; options: readonly { value: string; label: string; icon?: ReactNode }[]; onValueChange: (value: string) => void; primaryHref: string };

}) {
  const navigate = useNavigate();
  const splitNavItem = splitItem && items.find(item => item.id === splitItem.id);
  const showSplitSelect = Boolean(splitItem && splitNavItem && activeId === splitItem.id);
  return (
    <div className={cn("ai-section-nav", compact && "ai-section-nav--compact", splitItem && "ai-section-nav--has-split", className)}>
      <nav aria-label={ariaLabel} className="seg-tabs--routes inline-flex w-fit ai-section-nav__links">
        {items.map(({ id, label, icon: Icon, to }) => splitItem && id === splitItem.id ? (
          <SplitSelectionButton key={id} label={splitItem.label} value={splitItem.value} options={splitItem.options}
            primaryLabel={activeId === id ? undefined : label}
            primaryIcon={activeId !== id && Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : undefined}
            primaryHref={activeId === id ? undefined : splitItem.primaryHref} current={activeId === id} compact navigation align="end"
            onPrimary={() => writeShellMainScrollTop(0)} onValueChange={splitItem.onValueChange} />
        ) : (
          <Link key={id} to={to} aria-current={activeId === id ? "page" : undefined}
            className="console-route-link inline-flex items-center gap-1.5 px-2.5 text-sm font-medium"
            onMouseEnter={() => onPrefetch?.(to)} onFocus={() => onPrefetch?.(to)}
            onClick={onSelect ? (event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (id !== activeId) onSelect(id);
            } : undefined}>
            {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
            {label}
          </Link>
        ))}
      </nav>
      <div className={cn("ai-section-nav__select", showSplitSelect && "ai-section-nav__select--with-split")}>
        <Select value={activeId} onValueChange={(id) => {
          const item = items.find((candidate) => id === candidate.id);
          if (item && item.id !== activeId) {
            if (onSelect) onSelect(item.id);
            else navigate(item.to);
          }
        }}>
          <SelectTrigger aria-label={ariaLabel} className="w-full max-w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map(({ id, label }) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
        {splitItem && splitNavItem && activeId === splitItem.id ? (
          <div className="ai-section-nav__subselect flex justify-end">
            <SplitSelectionButton label={splitItem.label} value={splitItem.value} options={splitItem.options} navigation
              onPrimary={() => writeShellMainScrollTop(0)} onValueChange={splitItem.onValueChange} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
