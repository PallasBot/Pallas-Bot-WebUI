import { formatLocalDateTime } from "@/utils/localDateTime";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import { Fragment, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Pencil, Plus, Trash2 } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import {
  createSharingGroup,
  deleteSharingGroup,
  fetchSharingGroups,
  updateSharingGroup,
} from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import type { SharingGroup, SharingGroupBody, SharingGroupCapability } from "@/api/pallasTypes";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";

const DEFAULT_CAPABILITIES: SharingGroupCapability[] = [
  { id: "corpus", label: "接话语料" },
  { id: "jargon", label: "黑话" },
  { id: "memory", label: "群记忆" },
];

const CAPABILITY_HINTS: Record<string, string> = {
  corpus: "接话时可参考组内其他群的语料",
  jargon: "匹配黑话时可读取组内其他群的词条",
  memory: "同一 Bot 可在组内其他群查找群记忆",
};

type GroupFormState = {
  name: string;
  color: string;
  note: string;
  enabled: boolean;
  members: string;
  capabilities: Record<string, boolean>;
};

function defaultCapabilities() {
  return Object.fromEntries(DEFAULT_CAPABILITIES.map((item) => [item.id, false]));
}

function fmtTime(unix: unknown): string {
  const n = Number(unix);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return formatLocalDateTime(new Date(n * 1000));
}

function parseMemberGroupIds(raw: string): { ids: number[]; error: string } {
  const tokens = raw
    .split(/[\s,，;；]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const ids = new Set<number>();
  for (const token of tokens) {
    if (!/^\d+$/.test(token)) {
      return { ids: [], error: `群号「${token}」不是正整数` };
    }
    const value = Number(token);
    if (!Number.isSafeInteger(value) || value <= 0) {
      return { ids: [], error: `群号「${token}」不是正整数` };
    }
    ids.add(value);
  }
  return { ids: [...ids].sort((a, b) => a - b), error: "" };
}

export default function SharingGroupsPanel() {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SharingGroup | null>(null);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState<GroupFormState>({
    name: "",
    color: "#39845A",
    note: "",
    enabled: true,
    members: "",
    capabilities: defaultCapabilities(),
  });

  const groupsQuery = useQuery({
    queryKey: ["sharing-groups"],
    queryFn: fetchSharingGroups,
  });
  const capabilities = groupsQuery.data?.capabilities?.length
    ? groupsQuery.data.capabilities
    : DEFAULT_CAPABILITIES;
  const groups = groupsQuery.data?.items ?? [];
  const pager = useConsoleLocalPager(groups.length, "sharing-groups");

  useEffect(() => {
    if (!creating && !editing) return;
    setForm((prev) => {
      const next = { ...defaultCapabilities() };
      for (const item of capabilities) {
        next[item.id] = prev.capabilities[item.id] ?? false;
      }
      return { ...prev, capabilities: next };
    });
  }, [capabilities, creating, editing]);

  const invalidateGroups = async () => {
    await qc.invalidateQueries({ queryKey: ["sharing-groups"] });
  };

  const createMutation = useMutation({
    mutationFn: (body: SharingGroupBody) => createSharingGroup(body),
    onSuccess: async () => {
      pushConsoleToast("互通组已创建", "ok");
      setCreating(false);
      setFormError("");
      await invalidateGroups();
    },
    onError: (error) => {
      const message = axiosErrorDetail(error);
      setFormError(message);
      pushConsoleToast(message, "err");
    },
  });

  const updateMutation = useMutation({
    mutationFn: (variables: { groupId: string; body: SharingGroupBody & { revision: number } }) =>
      updateSharingGroup(variables.groupId, variables.body),
    onSuccess: async () => {
      pushConsoleToast("互通组已更新", "ok");
      setEditing(null);
      setFormError("");
      await invalidateGroups();
    },
    onError: (error) => {
      const message = axiosErrorDetail(error);
      setFormError(message);
      pushConsoleToast(message, "err");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (variables: { groupId: string; revision: number }) =>
      deleteSharingGroup(variables.groupId, variables.revision),
    onSuccess: async () => {
      pushConsoleToast("互通组已删除", "ok");
      await invalidateGroups();
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error), "err"),
  });

  const openCreate = () => {
    setForm({
      name: "",
      color: "#39845A",
      note: "",
      enabled: true,
      members: "",
      capabilities: defaultCapabilities(),
    });
    setFormError("");
    setCreating(true);
  };

  const openEdit = (group: SharingGroup) => {
    const nextCaps = defaultCapabilities();
    for (const item of capabilities) {
      nextCaps[item.id] = Boolean(group.capabilities?.[item.id]);
    }
    setForm({
      name: group.name,
      color: group.color || "#39845A",
      note: group.note || "",
      enabled: group.enabled,
      members: group.member_group_ids.join(", "),
      capabilities: nextCaps,
    });
    setFormError("");
    setEditing(group);
  };

  const buildBody = (): SharingGroupBody | null => {
    const name = form.name.trim();
    if (!name) {
      setFormError("互通组名称不能为空");
      return null;
    }
    const parsed = parseMemberGroupIds(form.members);
    if (parsed.error) {
      setFormError(parsed.error);
      return null;
    }
    return {
      name,
      color: /^#[0-9a-fA-F]{6}$/.test(form.color) ? form.color : "#39845A",
      note: form.note.trim(),
      enabled: form.enabled,
      member_group_ids: parsed.ids,
      capabilities: Object.fromEntries(capabilities.map((item) => [item.id, Boolean(form.capabilities[item.id])])),
    };
  };

  const submit = () => {
    const body = buildBody();
    if (!body) return;
    if (editing) {
      updateMutation.mutate({ groupId: editing.group_id, body: { ...body, revision: editing.revision } });
    } else {
      createMutation.mutate(body);
    }
  };

  const removeGroup = async (group: SharingGroup) => {
    const ok = await confirm({
      title: "删除互通组",
      subtitle: `将删除互通组「${group.name}」；组内原有接话语料、黑话和记忆数据不会被删除，只会停止按该组共享`,
      confirmLabel: "删除互通组",
    });
    if (!ok) return;
    deleteMutation.mutate({ groupId: group.group_id, revision: group.revision });
  };

  const submitting = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-3">
      <Card className="shadow-none">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <CardTitle withIcon><PanelTitleIcon icon={Link2} />互通组管理</CardTitle>
              <CardDescription>
                选择组内可共享的内容；共享仅在组内生效
              </CardDescription>
            </div>
            <Button size="sm" icon={Plus} onClick={openCreate}>
              新建互通组
            </Button>
          </div>
        </CardHeader>
        <CardContent className="px-3 sm:px-5">
          {!groupsQuery.isError && groups.length > 0 ? (
            <p className="mb-2 text-xs text-muted-foreground" role="status">
              {groups.length} 个互通组 · {groups.filter((group) => group.enabled).length} 个已启用
            </p>
          ) : null}
          <StateBlock
            loading={groupsQuery.isLoading}
            error={groupsQuery.error}
            empty={!groups.length}
            emptyText="暂无互通组，新建后添加成员群并开启共享"
          >
            <div className="divide-y divide-[var(--surface-divider)] overflow-hidden rounded-pallas-md border border-[var(--foundation-panel-edge)]" role="list" aria-label="互通组列表">
              {slicePage(groups, pager.page, pager.pageSize).map((group) => {
                const enabledCapabilities = capabilities.filter((item) => group.capabilities?.[item.id]);
                return (
                  <article role="listitem" key={group.group_id} className="min-w-0 px-3 py-3 sm:px-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-block size-3 shrink-0 rounded-full border"
                        style={{ backgroundColor: group.color || "#39845A" }}
                        aria-hidden="true"
                      />
                      <h4 className="min-w-0 break-all text-sm font-semibold">{group.name}</h4>
                      <span className={group.enabled ? "text-xs font-medium text-emerald-700 dark:text-emerald-400" : "text-xs text-muted-foreground"}>{group.enabled ? "已启用" : "已停用"}</span>
                      <span className="ml-auto text-xs text-muted-foreground">更新 {fmtTime(group.updated_at)}</span>
                    </div>
                    {group.note ? (
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
                        {group.note}
                      </p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span>成员群 · {group.member_group_ids.length}</span>
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {group.member_group_ids.length ? group.member_group_ids.map((member, index) => (
                          <Fragment key={member}>{index > 0 && <span aria-hidden>、</span>}<span>群 {member}</span></Fragment>
                        )) : "未配置成员群"}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span>{group.enabled ? "共享内容" : "已配置，当前不共享"}</span>
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {enabledCapabilities.length ? enabledCapabilities.map((item, index) => (
                        <Fragment key={item.id}>{index > 0 && <span aria-hidden>、</span>}<span>{item.label}</span></Fragment>
                      )) : "未开启共享能力"}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={`${group.name}操作`}>
                      <Button size="sm" variant="outline" icon={Pencil} onClick={() => openEdit(group)}>
                        编辑
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        icon={Trash2}
                        disabled={deleteMutation.isPending}
                        onClick={() => void removeGroup(group)}
                      >
                        删除
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
            {pager.showPager && <ConsolePagerBar {...pager} unit="组" />}
          </StateBlock>
        </CardContent>
      </Card>

      <Dialog
        open={creating || editing != null}
        onOpenChange={(open) => {
          if (!open && !submitting) {
            setCreating(false);
            setEditing(null);
            setFormError("");
          }
        }}
      >
        <DialogContent className="ai-growth-dialog bg-card">
          <DialogHeader>
            <DialogTitle>{editing ? "编辑互通组" : "新建互通组"}</DialogTitle>
            <DialogDescription>
              停用后仅停止共享，不删除原有数据
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="sharing-group-name">名称</Label>
                <Input
                  id="sharing-group-name"
                  value={form.name}
                  maxLength={100}
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                  disabled={submitting}
                  placeholder="例如：联动学习群"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sharing-group-color">颜色</Label>
                <Input
                  id="sharing-group-color"
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(form.color) ? form.color : "#39845A"}
                  onChange={(event) => setForm((prev) => ({ ...prev, color: event.target.value }))}
                  disabled={submitting}
                  className="w-16 px-1"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sharing-group-note">备注</Label>
              <Textarea
                id="sharing-group-note"
                rows={2}
                maxLength={4000}
                value={form.note}
                onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
                disabled={submitting}
                placeholder="可选：说明这个互通组的用途"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sharing-group-members">成员群</Label>
              <Textarea
                id="sharing-group-members"
                rows={3}
                value={form.members}
                onChange={(event) => setForm((prev) => ({ ...prev, members: event.target.value }))}
                disabled={submitting}
                placeholder="10001, 10002"
                aria-describedby="sharing-group-members-hint"
              />
              <p id="sharing-group-members-hint" className="text-xs text-muted-foreground">QQ 群号，用逗号或换行分隔</p>
            </div>
            <div className="flex min-h-9 items-center justify-between gap-3 rounded-pallas-md border px-3 py-2">
              <div className="min-w-0">
                <Label htmlFor="sharing-group-enabled">启用互通组</Label>
                <p className="mt-0.5 text-xs text-muted-foreground">关闭后停止跨群读取</p>
              </div>
              <Switch
                id="sharing-group-enabled"
                checked={form.enabled}
                onCheckedChange={(checked) => setForm((prev) => ({ ...prev, enabled: checked }))}
                disabled={submitting}
              />
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">共享内容</legend>
              {capabilities.map((item) => (
                <div
                  key={item.id}
                  className="flex min-h-9 items-center justify-between gap-3 rounded-pallas-md border px-3 py-2"
                >
                  <div className="min-w-0">
                    <Label htmlFor={`sharing-cap-${item.id}`}>{item.label}</Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">{CAPABILITY_HINTS[item.id] ?? "允许该互通组共享对应内容"}</p>
                  </div>
                  <Switch
                    id={`sharing-cap-${item.id}`}
                    checked={Boolean(form.capabilities[item.id])}
                    onCheckedChange={(checked) =>
                      setForm((prev) => ({
                        ...prev,
                        capabilities: { ...prev.capabilities, [item.id]: checked },
                      }))
                    }
                    disabled={submitting}
                  />
                </div>
              ))}
            </fieldset>
            {formError ? (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={submitting}
              onClick={() => {
                setCreating(false);
                setEditing(null);
              }}
            >
              取消
            </Button>
            <Button disabled={submitting} onClick={submit}>
              {submitting ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {confirmDialog}
    </div>
  );
}
