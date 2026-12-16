import type { ReactNode } from "react";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import { cn } from "@/lib/utils";
import "@/styles/form-section-divider.css";

/** 弹窗表单章节和可换行的操作区；操作不挤占分隔线。 */
export default function FormSectionDivider({
  title,
  action,
  className,
}: {
  title: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("form-section-divider", className)}>
      <ConfigSectionHeading title={title} />
      {action ? <div className="form-section-divider__toolbar">{action}</div> : null}
    </div>
  );
}
