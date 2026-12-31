import { Check, Save } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

type Props = Omit<ButtonProps, "children" | "icon" | "iconBusy"> & {
  label: string;
  saving: boolean;
  saved?: boolean;
};

/** 保留最长状态文字的宽度，所有配置入口统一保存反馈。 */
export default function PluginConfigSaveButton({ label, saving, saved, ...props }: Props) {
  const state = saving ? "saving" : saved ? "success" : "idle";
  const text = saving ? "保存中…" : saved ? "已保存" : label;
  return (
    <Button {...props} type="button" size="sm" className="shrink-0" icon={state === "success" ? Check : Save}
      iconBusy={saving} data-save-state={state} aria-label={text} aria-busy={saving}>
      <span className="grid">
        {Array.from(new Set([label, "保存中…", "已保存"])).map(value => (
          <span key={value} className="invisible col-start-1 row-start-1" aria-hidden="true">{value}</span>
        ))}
        <span className="col-start-1 row-start-1">{text}</span>
      </span>
    </Button>
  );
}
