import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type ConfigSectionNavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  path: string;
};

export default function ConfigSectionSidebar({
  items,
  activeId,
  onSelect,
  ariaLabel = "配置分区",
}: {
  items: readonly ConfigSectionNavItem[];
  activeId: string;
  onSelect: (item: ConfigSectionNavItem) => void;
  ariaLabel?: string;
}) {
  return (
    <aside className="w-12 shrink-0 border-r border-pallas-border/60 bg-muted/15 sm:w-56">
      <nav aria-label={ariaLabel} className="flex flex-col gap-0.5 p-1.5 sm:p-2">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? "page" : undefined}
              aria-label={item.label}
              title={item.label}
              onClick={() => onSelect(item)}
              className={cn(
                "flex min-h-9 w-full items-center justify-center gap-2 rounded-pallas-md px-2 py-2 text-left text-sm transition-colors sm:justify-start sm:px-2.5",
                active
                  ? "bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] font-medium text-[var(--accent)]"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className="hidden min-w-0 truncate sm:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
