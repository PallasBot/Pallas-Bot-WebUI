import type { ReactNode } from "react";
import ConfigHelpTrigger from "@/components/config/ConfigHelpTrigger";

/** 字段/段头标题旁「?」：桌面 hover/点击浮层，窄屏 Dialog */
export default function ConfigFieldHelp({
  title,
  description,
}: {
  title: string;
  description: ReactNode;
}) {
  const empty =
    description == null
    || description === false
    || (typeof description === "string" && !description.trim());
  if (empty) return null;

  return (
    <ConfigHelpTrigger title={title}>
      <div className="plugin-config-field-popover__section">
        <div className="plugin-config-field-popover__eyebrow">配置说明</div>
        <h4 className="plugin-config-field-popover__title">{title}</h4>
        <div className="plugin-config-field-popover__desc">{description}</div>
      </div>
    </ConfigHelpTrigger>
  );
}
