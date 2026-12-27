import { useId, useLayoutEffect, useState, type ComponentType, type MouseEvent, type ReactNode, type SVGProps } from "react";
import { SlidersHorizontal } from "lucide-react";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import PanelHdCollapseCaret from "@/components/PanelHdCollapseCaret";
import { cn } from "@/lib/utils";

type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { className?: string }>;

/** 插件参数配置分区：图标标题 + 副文案 + 折叠 */
export default function PluginConfigFormSection({
  id,
  title = "插件设置",
  subtitle,
  defaultOpen = true,
  revealKey,
  configFields,
  children,
  footer,
  className,
  bodyClassName,
  grid = true,
  icon: Icon = SlidersHorizontal,
  sectionHeading = false,
}: {
  id?: string;
  title?: string;
  subtitle?: ReactNode;
  defaultOpen?: boolean;
  /** Route-driven anchor visits can reopen a collapsed section without remounting the form. */
  revealKey?: string;
  configFields?: readonly string[];
  children: ReactNode;
  /** 折叠设置表单时仍保留必要的状态与操作 */
  footer?: ReactNode;
  className?: string;
  /** 默认插件字段三列网格；媒体等自由布局可覆盖 */
  bodyClassName?: string;
  /** false 时子内容不套默认字段网格（例如开关行列表） */
  grid?: boolean;
  icon?: IconComponent;
  sectionHeading?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const headingId = useId();
  useLayoutEffect(() => {
    if (revealKey !== undefined) setOpen(true);
  }, [revealKey]);
  useLayoutEffect(() => {
    if (!id) return;
    const sync = () => {
      const hash = window.location.hash ? decodeURIComponent(window.location.hash.slice(1)) : "";
      if (hash === id || hash === id.replace(/^llm-group-/, "")) setOpen(true);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [id]);
  const toggle = (
    <PanelHdCollapseCaret
      className="plugin-config-group-card__collapse"
      expanded={open}
      label={title}
      onToggle={() => setOpen((v) => !v)}
    />
  );
  if (sectionHeading) {
    return (
      <section id={id} data-config-search-fields={configFields?.join(" ")} aria-labelledby={headingId} className={cn("min-w-0 space-y-2.5", className)}>
        <ConfigSectionHeading
          as="h4"
          id={headingId}
          title={title}
          description={subtitle}
          trailing={toggle}
          onHeaderClick={() => setOpen((v) => !v)}
        />
        {open ? <div className={cn(grid && "plugin-config-form-grid", bodyClassName)}>{children}</div> : null}
        {footer}
      </section>
    );
  }

  function onHeroClick(event: MouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select, [role='switch'], [role='combobox']")) return;
    setOpen((v) => !v);
  }

  return (
    <section id={id} data-config-search-fields={configFields?.join(" ")} className={cn("plugin-config-group-card", className)}>
      <header
        className="plugin-config-group-card__hero cursor-pointer select-none"
        onClick={onHeroClick}
      >
        <div className="plugin-config-group-card__hero-main">
          <div className="plugin-config-group-card__hero-text">
            <div className="plugin-config-group-card__title-row">
              <span className="plugin-config-group-card__hero-icon" aria-hidden="true">
                <Icon className="plugin-config-group-card__hero-icon-svg" />
              </span>
              <h4 className="plugin-config-group-card__title">{title}</h4>
            </div>
            {subtitle ? <div className="plugin-config-group-card__desc">{subtitle}</div> : null}
          </div>
        </div>
        <div className="plugin-config-group-card__hero-side">
          {toggle}
        </div>
      </header>
      {open ? <div className={cn(grid && "plugin-config-form-grid", bodyClassName)}>{children}</div> : null}
      {footer}
    </section>
  );
}
