import { useId, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { SlidersHorizontal } from "lucide-react";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import PanelHdCollapseCaret from "@/components/PanelHdCollapseCaret";
import { cn } from "@/lib/utils";

type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { className?: string }>;

/** 插件参数配置分区：图标标题 + 副文案 + 折叠 */
export default function PluginConfigFormSection({
  title = "插件设置",
  subtitle,
  defaultOpen = true,
  children,
  className,
  bodyClassName,
  icon: Icon = SlidersHorizontal,
  sectionHeading = false,
}: {
  title?: string;
  subtitle?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
  /** 默认插件字段三列网格；媒体等自由布局可覆盖 */
  bodyClassName?: string;
  icon?: IconComponent;
  sectionHeading?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const headingId = useId();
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
      <section aria-labelledby={headingId} className={cn("min-w-0 space-y-2.5", className)}>
        <ConfigSectionHeading as="h4" id={headingId} title={title} description={subtitle} trailing={toggle} />
        {open ? <div className={cn("plugin-config-form-grid", bodyClassName)}>{children}</div> : null}
      </section>
    );
  }

  return (
    <section className={cn("plugin-config-group-card", className)}>
      <header className="plugin-config-group-card__hero">
        <div className="plugin-config-group-card__hero-main">
          <span className="plugin-config-group-card__hero-icon" aria-hidden="true">
            <Icon className="plugin-config-group-card__hero-icon-svg" />
          </span>
          <div className="plugin-config-group-card__hero-text">
            <div className="plugin-config-group-card__title-row">
              <h4 className="plugin-config-group-card__title">{title}</h4>
            </div>
            {subtitle ? <div className="plugin-config-group-card__desc">{subtitle}</div> : null}
          </div>
        </div>
        <div className="plugin-config-group-card__hero-side">
          {toggle}
        </div>
      </header>
      {open ? <div className={cn("plugin-config-form-grid", bodyClassName)}>{children}</div> : null}
    </section>
  );
}
