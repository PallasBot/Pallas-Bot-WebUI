import { RefreshCw, Trash2 } from "lucide-react";
import type { GroupStyleGovernanceData } from "@/api/pallasTypes";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";


/** 行式开关：左标签+说明，右切换。 */
function ToggleRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean | undefined;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3 py-0.5 text-sm">
      <div className="min-w-0">
        <label htmlFor={id} className="cursor-pointer select-none font-medium">
          {label}
        </label>
        {hint ? <p className="text-xs leading-4 text-muted-foreground">{hint}</p> : null}
      </div>
      {typeof checked === "boolean" ? (
        <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      ) : <span className="shrink-0 text-xs text-muted-foreground" role="status">未确认</span>}
    </div>
  );
}

export function GroupStyleControls({
  data,
  busy,
  onAction,
  onClear,
}: {
  data: GroupStyleGovernanceData | undefined;
  busy: boolean;
  onAction: (action: GroupStyleAction, value?: boolean) => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-x-5 gap-y-1 sm:grid-cols-2">
        <ToggleRow
          id="gov-style-tab-collection"
          label="继续采集"
          hint="关闭后暂停更新本群共享的回复习惯"
          checked={data?.collection_enabled}
          disabled={busy || typeof data?.collection_enabled !== "boolean"}
          onChange={(value) => onAction("collection", value)}
        />
        <ToggleRow
          id="gov-style-tab-injection"
          label="参与注入"
          hint="关闭后群风格画像不进入回复提示词"
          checked={data?.injection_enabled}
          disabled={busy || typeof data?.injection_enabled !== "boolean"}
          onChange={(value) => onAction("injection", value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" icon={RefreshCw} iconMotion="spin" disabled={busy} onClick={() => onAction("rebuild")}>重建</Button>
        <Button size="sm" variant="destructive" icon={Trash2} disabled={busy} onClick={onClear}>清空数据…</Button>
      </div>
    </div>
  );
}

export type GroupStyleAction = "collection" | "injection" | "clear" | "rebuild";
