import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PluginConfigField } from "@/api/console";
import { putPluginConfig } from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import { pushConsoleToast } from "@/utils/consoleToast";
import { configApplicationMessage } from "./configApplicationFeedback";
import { Button } from "./ui/button";

type Estimate = { label: string; threshold: number; weights: number[]; percent: number };
type Patch = Record<string, unknown>;
type Change = { revision: string; values: Patch; restore?: Patch };
type Props = {
  group: string;
  revision?: string | null;
  fields: PluginConfigField[];
  sample: { messages: number; hits: number; replay: number[]; limited?: boolean };
  online?: { answers: number; branches: number };
  estimates: Estimate[];
  current: number;
  enabled: boolean;
};

function recommend(options: Estimate[], current: number, target: number) {
  const distance = (item: Estimate) => Math.abs(item.percent - target);
  const best = options.filter(p => Number.isFinite(p.percent)).sort((a, b) => distance(a) - distance(b))[0];
  if (best && Math.abs(current - target) - distance(best) >= 1) return best;
}

function groupChange(group: string, field: PluginConfigField, revision: string, preset: Estimate): Change {
  const groups = field.current as Record<string, Patch>;
  const next = { ...groups[group], answer_threshold: preset.threshold, answer_threshold_weights: preset.weights };
  return {
    revision,
    values: { [field.name]: { ...groups, [group]: next } },
    restore: field.can_inherit ? { [field.name]: groups } : { __inherit__: [field.name] },
  };
}

function useCalibrationSave() {
  const client = useQueryClient();
  const [confirm, setConfirm] = useState<string>();
  const [undo, setUndo] = useState<Change>();
  const save = useMutation({
    mutationFn: (change: Change) => putPluginConfig("repeater", change.values, change.revision),
    onSuccess: async (response, change) => {
      const feedback = configApplicationMessage(response, change.restore ? "本群接话档位已保存" : "已撤销本次调整");
      pushConsoleToast(feedback.message, feedback.failed ? "err" : "ok");
      const status = response.application;
      const saved = status && typeof status === "object" && "saved" in status && status.saved === true;
      setUndo(change.restore && response.revision && saved
        ? { revision: response.revision, values: change.restore } : undefined);
      const configKey = ["plugin-config", "repeater"];
      await client.cancelQueries({ queryKey: configKey });
      client.setQueryData(configKey, response);
      await Promise.all(["plugin-config-raw", "config-history"].map(key =>
        client.invalidateQueries({ queryKey: [key, "repeater"] })));
    },
    onError: () => client.invalidateQueries({ queryKey: ["plugin-config", "repeater"] }),
    onSettled: () => setConfirm(undefined),
  });
  return { save, confirm, setConfirm, undo, setUndo };
}

export default function GroupCalibration({ group, revision, fields, sample, online, estimates, enabled, current }: Props) {
  const [target, setTarget] = useState(5);
  const { save, confirm, setConfirm, undo, setUndo } = useCalibrationSave();
  const field = fields.find(f => f.name === "repeater_group_overrides");
  const best = recommend(estimates, current, target);
  const onlineRate = online && online.branches >= 100 ? (100 * online.answers) / online.branches : NaN;
  const conflictHigher = Boolean(best && Number.isFinite(onlineRate) && best.percent > current && onlineRate >= target);
  const conflictLower = Boolean(best && Number.isFinite(onlineRate) && best.percent < current && onlineRate <= target * 0.5);
  const ready = enabled && sample.messages >= 100 && sample.hits >= 20 && Number.isFinite(current)
    && estimates.some(p => Number.isFinite(p.percent));
  const writable = field && !field.readonly && typeof field.can_inherit === "boolean"
    && field.current !== null && typeof field.current === "object" && !Array.isArray(field.current);
  const token = JSON.stringify([group, revision, target, sample, best, undo?.revision]);
  const confirming = confirm === token;
  const stale = undo && revision && undo.revision !== revision;
  const action = undo ?? (ready && best && revision && writable && field ? groupChange(group, field, revision, best) : null);
  return <div className="space-y-2 border-t pt-2">
    {undo ? <p>{stale ? "配置已更新，前往变更历史核对后恢复" : `撤销将恢复群 ${group} 调整前的接话配置；离开后可从变更历史恢复`}</p>
      : !ready ? <p>暂不推荐档位：需开启接话、至少 100 条消息和 20 次命中，且当前门槛可估算</p>
      : <>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="目标过门槛比例">
          <span>目标过门槛比例</span>
          {[2, 5, 10, 15].map(n => <Button key={n} size="sm" aria-pressed={target === n}
            variant={target === n ? "secondary" : "outline"} disabled={save.isPending}
            onClick={() => { setTarget(n); setConfirm(undefined); }}>{n}%</Button>)}
        </div>
        <p aria-live="polite">{best
          ? `建议${best.label} · 本群回放 ${current.toFixed(1)}% → ${best.percent.toFixed(1)}%`
          : "建议保留当前档位，其他档位与目标的差距未缩小 1 个百分点"}
          {Number.isFinite(onlineRate) && ` · 在线实际接话率 ${onlineRate.toFixed(1)}%`}</p>
        {conflictHigher && <p className="text-xs text-amber-600 dark:text-amber-400">
          注意：在线实际接话率已达 {onlineRate.toFixed(1)}%（高于或接近目标 {target}%），离线回放{sample.limited ? "已达 256 条上限且" : ""}不含历史与跨群语料，调高档位可能导致偏吵，请结合群内体感谨慎应用
        </p>}
        {conflictLower && <p className="text-xs text-amber-600 dark:text-amber-400">
          注意：在线实际接话率仅 {onlineRate.toFixed(1)}%（低于目标 {target}%），离线回放可能因短窗局部重复偏高，请结合群内体感核对后再调低
        </p>}
        <p className="text-xs text-muted-foreground">按本群消息命中并通过次数门槛的比例选最接近目标的档位；不代表实际发送率</p>
        {best && !action && <p>仅供参考，需可写的群配置和有效版本</p>}
      </>}
    {action && <div className="flex flex-wrap items-center gap-2">
      {confirming && !undo && best && <p className="w-full">群 {group} 全部 Bot 将使用接话门槛 {best.threshold}、权重 {best.weights.join(" / ")}，这两项不再跟随全局</p>}
      <Button size="sm" disabled={!revision || Boolean(stale) || save.isPending}
        onClick={() => confirming ? save.mutate(action) : setConfirm(token)}>
        {save.isPending ? "保存中…" : undo ? confirming ? "确认撤销" : "撤销本次调整"
          : confirming ? `确认应用到群 ${group}` : "应用建议"}
      </Button>
      {confirming && <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => setConfirm(undefined)}>取消</Button>}
      {undo && !confirming && <Button size="sm" variant="outline" disabled={save.isPending}
        onClick={() => { setUndo(undefined); save.reset(); }}>返回建议</Button>}
    </div>}
    {save.isError && <p role="alert">{axiosErrorDetail(save.error) || "保存失败，刷新配置后核对"}</p>}
  </div>;
}
