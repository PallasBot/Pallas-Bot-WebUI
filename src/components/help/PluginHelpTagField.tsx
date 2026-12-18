/**
 * 单个插件的帮助图分组：写入 help 插件的 help_tag_overrides[pluginId]。
 * 保存即生效（与画图网关面板同为立即落盘）。
 */
import { useId, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Tags } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { fetchPluginConfig, putPluginConfig } from "@/api/console";
import { pushConsoleToast } from "@/utils/consoleToast";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";
import HelpTagSelect from "@/components/help/HelpTagSelect";
import { cn } from "@/lib/utils";
import {
  defaultHelpTagFromExtra,
  helpTagLabel,
  overridesFromHelpConfigFields,
  serializeHelpTagOverrides,
} from "@/components/help/helpTagOverrides";

type Props = {
  pluginId: string;
  /** 可能出现在覆盖表中的别名（nb 名等） */
  aliasIds?: string[];
  /** metadata.extra；用于展示插件默认分组 */
  metadataExtra?: Record<string, unknown> | null;
  /** help 插件配置页同步表单里的 JSON 字段，避免整页保存覆盖 */
  onOverridesSynced?: (serialized: string) => void;
  className?: string;
  selectClassName?: string;
};

function pickOverride(overrides: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const hit = overrides[key];
    if (hit) return hit;
  }
  return "";
}

export default function PluginHelpTagField({
  pluginId,
  aliasIds,
  metadataExtra,
  onOverridesSynced,
  className,
  selectClassName,
}: Props) {
  const qc = useQueryClient();
  const selectId = useId();
  const id = pluginId.trim();
  const lookupKeys = useMemo(() => {
    const keys = [id, ...(aliasIds || []).map((x) => String(x || "").trim())].filter(Boolean);
    return [...new Set(keys)];
  }, [id, aliasIds]);
  const defaultTag = defaultHelpTagFromExtra(metadataExtra ?? undefined);

  const helpCfgQ = useQuery({
    queryKey: ["plugin-config", "help"],
    queryFn: () => fetchPluginConfig("help"),
    enabled: Boolean(id),
  });

  const overrides = useMemo(
    () => overridesFromHelpConfigFields(helpCfgQ.data?.fields),
    [helpCfgQ.data?.fields],
  );
  const currentOverride = pickOverride(overrides, lookupKeys);
  const extraTags = useMemo(() => Object.values(overrides), [overrides]);

  const saveMut = useMutation({
    mutationFn: async (nextTag: string) => {
      if (!id) throw new Error("缺少插件 id");
      const cfg = helpCfgQ.data ?? (await fetchPluginConfig("help"));
      const base = overridesFromHelpConfigFields(cfg.fields);
      const next = { ...base };
      for (const key of lookupKeys) {
        delete next[key];
      }
      const normalized = nextTag.trim().toLowerCase();
      if (normalized && normalized !== defaultTag) {
        next[id] = normalized;
      }
      const saved = await putPluginConfig("help", { help_tag_overrides: next });
      return { saved, serialized: serializeHelpTagOverrides(next) };
    },
    onSuccess: async ({ serialized }) => {
      onOverridesSynced?.(serialized);
      pushConsoleToast("帮助图分组已保存", "ok");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["plugin-config", "help"] }),
        invalidatePluginCatalogQueries(qc),
      ]);
    },
    onError: (e) => {
      pushConsoleToast(axiosErrorDetail(e) || "帮助图分组保存失败", "err");
    },
  });

  if (!id) return null;

  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <label htmlFor={selectId} className="flex shrink-0 items-center gap-2 text-sm font-semibold">
        <Tags className="size-4" aria-hidden />
        帮助图分组
      </label>
      <div className="min-w-0 max-w-[160px] flex-1">
        <HelpTagSelect
          id={selectId}
          className={selectClassName}
          value={currentOverride}
          extraTags={extraTags}
          allowEmpty
          emptyLabel={`默认：${helpTagLabel(defaultTag)}`}
          disabled={saveMut.isPending || helpCfgQ.isLoading}
          onValueChange={(v) => {
            const next = v.trim().toLowerCase();
            if (next === (currentOverride || "").toLowerCase()) return;
            if (!next && !currentOverride) return;
            void saveMut.mutateAsync(next);
          }}
        />
      </div>
      <span className="shrink-0 text-xs text-muted-foreground max-[560px]:sr-only">修改后立即生效</span>
    </div>
  );
}
