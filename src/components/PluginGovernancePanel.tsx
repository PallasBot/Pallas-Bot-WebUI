import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Power, Search, Terminal, Users } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchPluginGovernance,
  fetchPluginsGroupFleetWhitelist,
  putPluginGovernance,
  putPluginsGroupFleetWhitelist,
} from "@/api/fullConsole";
import type {
  GroupFleetWhitelistEntry,
  PluginGovernanceBody,
} from "@/api/pallasTypes";
import IdChipsInput from "@/components/config/IdChipsInput";
import PluginRuntimeSwitchRow from "@/components/config/PluginRuntimeSwitchRow";
import PluginGovernanceGroup from "@/components/config/PluginGovernanceGroup";
import {
  buildPluginGovernancePatch,
  type PluginGovernanceAction,
} from "@/components/config/pluginGovernancePatch";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { reloadPolicyLabel } from "@/utils/reloadPolicyLabel";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";

type Props = {
  pluginName: string;
  presentation?: "page" | "dialog";
};

function notifyOk(message: string) {
  pushConsoleToast(message, "ok");
}

function notifyErr(message: string) {
  pushConsoleToast(message || "操作失败", "err");
}

function activationPolicyShortLabel(policy?: string | null): string {
  const p = (policy || "").trim().toLowerCase();
  if (!p) return "—";
  if (p === "immediate" || p === "hot") return "立即生效";
  if (p === "reload" || p === "restart") return "需重载";
  return policy || "—";
}

export default function PluginGovernancePanel({ pluginName, presentation = "page" }: Props) {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const isDialog = presentation === "dialog";
  const [search, setSearch] = useState("");
  const [permSelections, setPermSelections] = useState<Record<string, string>>({});
  const [limitSelections, setLimitSelections] = useState<Record<string, string>>({});
  const [blockedUserIds, setBlockedUserIds] = useState<number[]>([]);

  const govQ = useQuery({
    queryKey: ["plugin-governance", pluginName],
    queryFn: () => fetchPluginGovernance(pluginName),
  });

  const fleetQ = useQuery({
    queryKey: ["plugin-fleet-whitelist"],
    queryFn: fetchPluginsGroupFleetWhitelist,
  });

  useEffect(() => {
    const g = govQ.data;
    if (!g) return;
    const permNext: Record<string, string> = {};
    for (const pg of g.perm_ui_filtered?.plugins || []) {
      for (const c of pg.commands) permNext[c.command_id] = c.effective_level;
    }
    setPermSelections(permNext);
    const limitNext: Record<string, string> = {};
    for (const pg of g.limits_ui_filtered?.plugins || []) {
      for (const c of pg.commands) limitNext[c.command_id] = String(c.effective_cd_sec);
    }
    setLimitSelections(limitNext);
    setBlockedUserIds([...(g.blocked_user_ids ?? [])]);
  }, [govQ.data]);

  const whitelistedGroupIds = useMemo(() => {
    const entries = fleetQ.data?.entries || [];
    return entries
      .filter((e) => e.plugins.includes(pluginName))
      .map((e) => e.group_id)
      .sort((a, b) => a - b);
  }, [fleetQ.data, pluginName]);

  const saveGov = useMutation({
    mutationFn: async ({
      action,
      permSelectionsOverride,
    }: {
      action: PluginGovernanceAction;
      permSelectionsOverride?: Record<string, string>;
    }) => {
      const g = govQ.data;
      if (!g) throw new Error("治理数据未加载");
      const effectivePerm = permSelectionsOverride ?? permSelections;
      const permOverrides: Record<string, string> = {};
      for (const pg of g.perm_ui_filtered?.plugins || []) {
        for (const c of pg.commands) {
          const sel = effectivePerm[c.command_id] ?? c.effective_level;
          if (sel !== c.default_level) permOverrides[c.command_id] = sel;
        }
      }
      const limitOverrides: Record<string, number> = {};
      for (const pg of g.limits_ui_filtered?.plugins || []) {
        for (const c of pg.commands) {
          const raw = (limitSelections[c.command_id] ?? String(c.effective_cd_sec)).trim();
          const parsed = raw === "" ? c.default_cd_sec : Number(raw);
          const safe = Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : c.effective_cd_sec;
          if (safe !== c.default_cd_sec) limitOverrides[c.command_id] = safe;
        }
      }
      const body: PluginGovernanceBody = buildPluginGovernancePatch({
        action,
        permissionOverrides: permOverrides,
        limitOverrides,
      });
      return putPluginGovernance(pluginName, body);
    },
    onSuccess: async () => {
      notifyOk("治理配置已保存");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["plugin-governance", pluginName] }),
        invalidatePluginCatalogQueries(qc),
        qc.invalidateQueries({ queryKey: ["plugins-global-disable"] }),
        qc.invalidateQueries({ queryKey: ["plugins-help-menu-visibility"] }),
      ]);
    },
    onError: (e) => {
      setPermSelections({});
      setLimitSelections({});
      setBlockedUserIds(govQ.data?.blocked_user_ids ?? []);
      notifyErr(axiosErrorDetail(e));
    },
  });

  const saveFleet = useMutation({
    mutationFn: (entries: GroupFleetWhitelistEntry[]) => putPluginsGroupFleetWhitelist(entries),
    onSuccess: async () => {
      notifyOk("群白名单已更新");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["plugin-fleet-whitelist"] }),
        invalidatePluginCatalogQueries(qc),
      ]);
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  const g = govQ.data;
  const globalDisableProtected = Boolean(g?.runtime?.global_disable_protected);
  const helpIgnored = Boolean(g?.runtime?.help_ignored);
  const showInFlowHelpMenu = g ? !g.runtime.help_hidden : true;

  async function toggleRuntime(kind: "global_disable" | "help_hidden", next: boolean) {
    if (!g) return;
    if (kind === "global_disable" && globalDisableProtected) return;
    if (kind === "help_hidden" && helpIgnored) return;
    if (
      kind === "global_disable" &&
      next &&
      !(await confirm({
        title: "禁用此插件",
        subtitle: `确定全局禁用插件「${pluginName}」？`,
        warnings: ["所有实例、所有群都不会再运行此插件；白名单群除外。"],
        confirmLabel: "禁用",
      }))
    )
      return;
    saveGov.mutate({
      action: {
        kind,
        value: next,
        ...(kind === "global_disable" ? { revision: g.runtime.global_disable_revision } : {}),
      },
    });
  }

  function persistBlocked(next: number[]) {
    setBlockedUserIds(next);
    saveGov.mutate({ action: { kind: "blocked_user_ids", value: next } });
  }

  function cloneFleetEntries(): GroupFleetWhitelistEntry[] {
    return (fleetQ.data?.entries || []).map((e) => ({
      group_id: e.group_id,
      plugins: [...e.plugins],
    }));
  }

  function syncFleetGroups(nextIds: number[]) {
    const nextSet = new Set(nextIds.filter((n) => Number.isFinite(n) && n >= 1));
    const prev = whitelistedGroupIds;
    if (prev.length === nextSet.size && prev.every((id) => nextSet.has(id))) return;

    let entries = cloneFleetEntries()
      .map((entry) => {
        if (!entry.plugins.includes(pluginName)) return entry;
        if (nextSet.has(entry.group_id)) return entry;
        return {
          group_id: entry.group_id,
          plugins: entry.plugins.filter((p: string) => p !== pluginName),
        };
      })
      .filter((entry) => entry.plugins.length > 0);

    for (const groupId of nextSet) {
      const idx = entries.findIndex((e) => e.group_id === groupId);
      if (idx >= 0) {
        if (!entries[idx].plugins.includes(pluginName)) {
          entries[idx] = {
            group_id: groupId,
            plugins: [...entries[idx].plugins, pluginName].sort((a, b) => a.localeCompare(b)),
          };
        }
      } else {
        entries.push({ group_id: groupId, plugins: [pluginName] });
      }
    }
    entries.sort((a, b) => a.group_id - b.group_id);
    saveFleet.mutate(entries);
  }

  const permissions = new Map(g?.perm_ui_filtered?.plugins.flatMap((plugin) =>
    plugin.commands.map((cmd) => [cmd.command_id, cmd] as const)));
  const limits = new Map(g?.limits_ui_filtered?.plugins.flatMap((plugin) =>
    plugin.commands.map((cmd) => [cmd.command_id, cmd] as const)));
  const commandIds = new Set([...permissions.keys(), ...limits.keys()]);
  const query = search.trim().toLowerCase();
  const rows = Array.from(commandIds, (id) => {
    const permission = permissions.get(id);
    const limit = limits.get(id);
    const label = permission?.label || limit?.label || id;
    const trigger = permission?.trigger_condition || limit?.trigger_condition || id;
    return { id, label, trigger, permission, limit };
  }).filter(({ id, label, trigger }) => [id, label, trigger].some((text) => text.toLowerCase().includes(query)));

  function changePermission(id: string, value: string) {
    const next = { ...permSelections, [id]: value };
    setPermSelections(next);
    saveGov.mutate({ action: { kind: "permissions" }, permSelectionsOverride: next });
  }

  function saveCooldown(id: string, input: HTMLInputElement, current: number) {
    if (!input.validity.valid || (input.value && !Number.isSafeInteger(input.valueAsNumber))) {
      setLimitSelections((prev) => ({ ...prev, [id]: String(current) }));
      notifyErr("冷却时间请填写非负整数，或留空恢复默认值");
      return;
    }
    if (input.value !== String(current)) saveGov.mutate({ action: { kind: "limits" } });
  }

  return (
    <StateBlock loading={govQ.isLoading} error={govQ.error} empty={!g} emptyText="该插件暂无治理配置">
      {g ? (
        <section className={cn("plugin-governance-panel", isDialog && "plugin-governance-panel--dialog")}>
          {!isDialog ? (
            <header className="plugin-governance-panel__head">
              <div>
                <h3 className="plugin-governance-panel__title">治理面板</h3>
                <p className="muted plugin-governance-panel__desc">
                  修改后自动保存。
                </p>
              </div>
              <div className="plugin-governance-panel__badges">
                {g.reload_policy ? (
                  <Badge variant="info" size="compact" className="plugin-governance-panel__badge">
                    热更新：{reloadPolicyLabel(g.reload_policy)}
                  </Badge>
                ) : null}
                {g.activation_policy ? (
                  <Badge variant="info" size="compact" className="plugin-governance-panel__badge">
                    生效方式：{activationPolicyShortLabel(g.activation_policy)}
                  </Badge>
                ) : null}
              </div>
            </header>
          ) : (
            <div className="plugin-governance-panel__dialog-meta">
              <span className="text-xs text-muted-foreground">修改后自动保存</span>
              {g.reload_policy ? (
                <Badge variant="info" size="compact" className="plugin-governance-panel__badge">
                  热更新：{reloadPolicyLabel(g.reload_policy)}
                </Badge>
              ) : null}
              {g.activation_policy ? (
                <Badge variant="info" size="compact" className="plugin-governance-panel__badge">
                  生效方式：{activationPolicyShortLabel(g.activation_policy)}
                </Badge>
              ) : null}
            </div>
          )}

          <PluginGovernanceGroup title="运行控制" icon={Power}>
            <div className="plugin-governance-panel__switches">
              <PluginRuntimeSwitchRow
                title="启用插件"
                checked={!g.runtime.global_disable}
                variant="plain"
                disabled={saveGov.isPending || globalDisableProtected}
                onCheckedChange={(enabled) => void toggleRuntime("global_disable", !enabled)}
              >
                {globalDisableProtected ? "基础设施插件，不能禁用。" : g.runtime.global_disable ? "已全局禁用，白名单群除外。" : null}
              </PluginRuntimeSwitchRow>
              <PluginRuntimeSwitchRow
                title="帮助菜单中显示"
                checked={showInFlowHelpMenu}
                variant="plain"
                disabled={saveGov.isPending || helpIgnored}
                onCheckedChange={(visible) => void toggleRuntime("help_hidden", !visible)}
              >
                {helpIgnored ? "帮助系统忽略了此插件。" : !showInFlowHelpMenu ? "已隐藏帮助条目，不影响命令使用。" : null}
              </PluginRuntimeSwitchRow>
            </div>
          </PluginGovernanceGroup>

          <PluginGovernanceGroup title="使用范围" icon={Users}>
            <div className="grid min-w-0 gap-4 min-[561px]:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <h5 className="text-sm font-medium">群白名单</h5>
                <p className="text-xs text-muted-foreground">全局禁用后，这些群仍可使用插件。</p>
                <IdChipsInput value={whitelistedGroupIds} onChange={syncFleetGroups}
                  placeholder="输入群号" disabled={saveFleet.isPending || !fleetQ.data}
                  errorText={fleetQ.isError ? "群白名单加载失败" : undefined} />
              </div>
              <div className="min-w-0 space-y-2">
                <h5 className="text-sm font-medium">用户黑名单</h5>
                <p className="text-xs text-muted-foreground">这些用户无法使用插件，号主除外。</p>
                <IdChipsInput value={blockedUserIds} onChange={persistBlocked}
                  placeholder="输入 QQ 号" disabled={saveGov.isPending} />
              </div>
            </div>
          </PluginGovernanceGroup>

          <PluginGovernanceGroup title="命令管理" icon={Terminal}>
            {commandIds.size > 0 ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative w-full min-[561px]:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input className="pl-9" type="search" aria-label="搜索命令" placeholder="搜索命令、触发方式或 ID"
                      value={search} onChange={(event) => setSearch(event.target.value)} />
                  </div>
                  <span className="text-xs text-muted-foreground">冷却留空恢复默认值</span>
                </div>
                {rows.length ? (
                  <div>
                    <div className="plugin-governance-panel__columns text-xs text-muted-foreground" aria-hidden>
                      <span>命令</span><span>使用权限</span><span>冷却时间</span>
                    </div>
                    {rows.map(({ id, label, trigger, permission, limit }) => (
                      <div key={id} className="plugin-governance-panel__cmd-row">
                        <div className="plugin-governance-panel__cmd-text">
                          <div className="plugin-governance-panel__cmd-title">{label}</div>
                          {trigger !== label && <div className="plugin-governance-panel__cmd-meta">{trigger}</div>}
                        </div>
                        {permission ? (
                          <Select value={permSelections[id] ?? permission.effective_level} disabled={saveGov.isPending}
                            onValueChange={(value) => changePermission(id, value)}>
                            <SelectTrigger className="plugin-governance-panel__cmd-control" aria-label={`${label} 权限`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent align="end">
                              {g.perm_ui_filtered.levels.map((level) => (
                                <SelectItem key={level.id} value={level.id}>{level.label || level.id}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : <span className="text-muted-foreground" aria-label="未声明权限">—</span>}
                        {limit ? (
                          <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                            <Input type="number" min={0} step={1} aria-label={`${label} 冷却秒数`}
                              placeholder={String(limit.default_cd_sec)} disabled={saveGov.isPending}
                              value={limitSelections[id] ?? String(limit.effective_cd_sec)}
                              onChange={(event) => setLimitSelections((prev) => ({ ...prev, [id]: event.target.value }))}
                              onBlur={(event) => saveCooldown(id, event.currentTarget, limit.effective_cd_sec)} />
                            秒
                          </div>
                        ) : <span className="text-muted-foreground" aria-label="未声明冷却">—</span>}
                      </div>
                    ))}
                  </div>
                ) : <p role="status" className="plugin-governance-panel__empty">没有匹配的命令</p>}
              </>
            ) : <p className="plugin-governance-panel__empty">此插件未声明命令权限或冷却时间。</p>}
          </PluginGovernanceGroup>

          {(saveGov.isPending || saveFleet.isPending) && <p role="status" className="plugin-governance-panel__saving">保存中…</p>}
        </section>
      ) : null}
      {confirmDialog}
    </StateBlock>
  );
}
