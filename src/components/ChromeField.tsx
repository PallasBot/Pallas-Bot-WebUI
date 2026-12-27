import { createContext, useContext, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const FIELD_LABEL =
  "inline-flex shrink-0 items-center gap-1 text-sm font-medium leading-none text-muted-foreground";
const FIELD_ICO = "size-3.5 shrink-0 opacity-80";

const ChromeFieldLabelContext = createContext<{ label: string; icon?: LucideIcon } | undefined>(undefined);
export function useChromeFieldLabel() {
  return useContext(ChromeFieldLabelContext)?.label;
}

/** 只在控件内部补类型图标；选中项自带图标时由 CSS 隐去此后备图标。 */
export function ChromeFieldLeadingIcon({ icon }: { icon?: LucideIcon } = {}) {
  const field = useContext(ChromeFieldLabelContext);
  const Icon = icon ?? field?.icon;
  return Icon ? <Icon className={FIELD_ICO} aria-hidden="true" data-chrome-prefix-icon="" /> : null;
}

/** 工具条选择器默认只显示控件；表单等确需标签时显式开启。 */
export default function ChromeField({
  label,
  icon: Icon,
  children,
  className,
  showLabel = false,
}: {
  label: string;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
  showLabel?: boolean;
}) {
  return (
    <ChromeFieldLabelContext.Provider value={{ label, icon: showLabel ? undefined : Icon }}>
      <div className={cn("chrome-tools__field flex shrink-0 items-center", className)} role="group" aria-label={label}>
        {showLabel ? <Label className={FIELD_LABEL}>
          {Icon ? <Icon className={FIELD_ICO} strokeWidth={2} aria-hidden /> : null}
          {label}
        </Label> : null}
        {children}
      </div>
    </ChromeFieldLabelContext.Provider>
  );
}

/** SelectItem / 触发器内选项文案：单色 Lucide + 文字（须 flex 对齐，勿靠文字基线） */
export function ChromeOptionLabel({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 leading-[1.25]">
      <Icon className={cn(FIELD_ICO, "block")} strokeWidth={2} data-motion-icon="" aria-hidden />
      {/* 勿用 leading-none + truncate：CJK 字形易被纵向裁切 */}
      <span className="min-w-0 overflow-x-hidden text-ellipsis whitespace-nowrap leading-[1.25]">
        {children}
      </span>
    </span>
  );
}
