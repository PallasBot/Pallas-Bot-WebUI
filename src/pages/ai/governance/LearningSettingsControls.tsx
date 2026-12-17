import { Ban, CircleCheck, Ellipsis, Gauge, RefreshCw, Trash2, X } from "lucide-react";
import type { GroupStyleGovernanceData, SemanticStyleQualityData, SemanticStyleStatusData } from "@/api/pallasTypes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { semanticStyleQualityView } from "@/utils/groupExpressionModel";
import { Kv, num } from "./LearningPanelValues";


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
          hint="关闭后不再从本群收集新的对话样本"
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

export function SemanticStyleControls({
  data,
  qualityData,
  busy,
  onAction,
  onClear,
  onCloseQuality,
}: {
  data: SemanticStyleStatusData | undefined;
  qualityData: SemanticStyleQualityData | null;
  busy: boolean;
  onAction: (request: { action: SemanticStyleAction; directEnabled?: boolean; collectionEnabled?: boolean; injectionEnabled?: boolean }) => void;
  onClear: () => void;
  onCloseQuality: () => void;
}) {
  const governanceUnknown = typeof data?.collection_enabled !== "boolean" || typeof data?.injection_enabled !== "boolean";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">样例 {num(data?.example_count)}</span>
        <span className="text-xs text-muted-foreground">画像 {num(data?.profile_count)}</span>
        <span className="text-xs text-muted-foreground">管线 {data?.active_pipeline ?? "v3"}</span>
        {data?.v2_backup ? <span className="text-xs text-muted-foreground">备份 {data.v2_backup}</span> : null}
        {data?.experiment_governance?.circuit_disabled ? (
          <Badge variant="destructive">实验已熔断</Badge>
        ) : null}
      </div>
      <div className="grid gap-x-5 gap-y-1 sm:grid-cols-2">
        <ToggleRow
          id="gov-sem-tab-collection"
          label="继续学习"
          hint="关闭后不再收集新的语义样例"
          checked={data?.collection_enabled}
          disabled={busy || governanceUnknown}
          onChange={(collectionEnabled) => onAction({ action: "set_governance", collectionEnabled })}
        />
        <ToggleRow
          id="gov-sem-tab-injection"
          label="参与注入"
          hint="关闭后语义参考不进入回复提示词"
          checked={data?.injection_enabled}
          disabled={busy || governanceUnknown}
          onChange={(injectionEnabled) => onAction({ action: "set_governance", injectionEnabled })}
        />
        <ToggleRow
          id="gov-sem-tab-direct"
          label="直给倾向"
          hint="开启后回复更倾向直接给出结论"
          checked={data?.direct_enabled ?? undefined}
          disabled={busy}
          onChange={(directEnabled) => onAction({ action: "direct_enabled", directEnabled })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" icon={RefreshCw} iconMotion="spin" disabled={busy} onClick={() => onAction({ action: "rebuild" })}>重建</Button>
        <Button size="sm" variant="destructive" icon={Trash2} disabled={busy} onClick={onClear}>清空数据…</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" icon={Ellipsis} disabled={busy}>更多操作</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem
              id="semantic-rollback-v2"
              textValue="回滚 v2 读管线"
              disabled={busy}
              onSelect={() => onAction({ action: "rollback_v2" })}
            >
              <RefreshCw className="size-4" /> 回滚 v2 读管线
            </DropdownMenuItem>
            <DropdownMenuItem id="semantic-quality" textValue="质量评价" disabled={busy} onSelect={() => onAction({ action: "quality" })}>
              <Gauge className="size-4" /> 质量评价
            </DropdownMenuItem>
            <DropdownMenuItem id="semantic-enable-all" textValue="全部启用" disabled={busy} onSelect={() => onAction({ action: "enable" })}>
              <CircleCheck className="size-4" /> 全部启用
            </DropdownMenuItem>
            <DropdownMenuItem id="semantic-disable-all" textValue="全部停用" disabled={busy} className="text-destructive focus:text-destructive" onSelect={() => onAction({ action: "disable" })}>
              <Ban className="size-4" /> 全部停用
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {qualityData ? (
        <div className="space-y-2 rounded-pallas-md border p-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-medium">质量评价结果</h4>
            <Button size="icon" variant="ghost" aria-label="关闭质量评价结果" onClick={onCloseQuality}>
              <X className="size-4" />
            </Button>
          </div>
          <div className="grid gap-1 sm:grid-cols-2">
            {semanticStyleQualityView(qualityData).map(([label, value]) => (
              <Kv key={label} label={label}>{value}</Kv>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}


export type GroupStyleAction = "collection" | "injection" | "clear" | "rebuild";
export type SemanticStyleAction = "direct_enabled" | "rebuild" | "quality" | "disable" | "enable" | "set_governance" | "clear" | "rollback_v2";
