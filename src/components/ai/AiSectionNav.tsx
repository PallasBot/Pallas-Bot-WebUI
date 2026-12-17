import type { LucideIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import "./AiSectionNav.css";

export interface AiSectionNavItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  to: string;
}

/** Real route links on wide containers; an explicit selection on narrow ones. */
export default function AiSectionNav({ ariaLabel, activeId, items, className, compact, onPrefetch, onSelect }: {
  ariaLabel: string;
  activeId: string;
  items: readonly AiSectionNavItem[];
  className?: string;
  compact?: boolean;
  onPrefetch?: (to: string) => void;
  /** 可选同页切换逻辑（例如保留滚动位置与 replace 历史语义）。 */
  onSelect?: (id: string) => void;
}) {
  const navigate = useNavigate();
  return (
    <div className={cn("ai-section-nav", compact && "ai-section-nav--compact", className)}>
      <nav aria-label={ariaLabel} className="seg-tabs--routes inline-flex w-fit ai-section-nav__links">
        {items.map(({ id, label, icon: Icon, to }) => (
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
      <div className="ai-section-nav__select">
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
      </div>
    </div>
  );
}
