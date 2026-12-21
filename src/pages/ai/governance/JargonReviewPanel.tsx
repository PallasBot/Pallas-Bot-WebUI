import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, BookOpen, CircleCheck, Pencil, Plus, Trash2 } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import {
  createJargonEntry,
  deleteJargonEntry,
  fetchJargonEntries,
  updateJargonEntry,
} from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import type { JargonCreateBody, JargonEntry, JargonEvidence, JargonStatus, JargonUpdateBody } from "@/api/pallasTypes";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiSearchInput from "@/components/ai/AiSearchInput";
import SegTabs from "@/components/SegTabs";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";
import LearningTimestamp from "./LearningTimestamp";

const STATUS_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "", label: "全部" },
  { value: "pending", label: "待审核" },
  { value: "active", label: "已生效" },
  { value: "rejected", label: "已驳回" },
];

const STATUS_LABELS: Record<JargonStatus, string> = {
  pending: "待审核",
  active: "已生效",
  rejected: "已驳回",
};

function useDebouncedValue<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function parseConfidence(raw: string): number | null {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) return null;
  return value;
}

function StatusSelect({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: JargonStatus;
  disabled?: boolean;
  onChange: (value: JargonStatus) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as JargonStatus)} disabled={disabled}>
      <SelectTrigger id={id} aria-label="词条状态">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="pending">待审核</SelectItem>
        <SelectItem value="active">已生效</SelectItem>
        <SelectItem value="rejected">已驳回</SelectItem>
      </SelectContent>
    </Select>
  );
}

const JARGON_EVIDENCE_PREVIEW_COUNT = 5;

export function JargonEvidenceList({ evidence, entryGroup }: { evidence: readonly JargonEvidence[]; entryGroup: number }) {
  if (!evidence.length) return null;
  const visibleEvidence = evidence.slice(-JARGON_EVIDENCE_PREVIEW_COUNT);
  return (
    <details className="mt-3 min-w-0 border-t border-t-[var(--surface-divider)] pt-2 text-sm">
      <summary className="cursor-pointer select-none font-medium text-pallas-foreground/90">
        证据 {evidence.length} 条
      </summary>
      <div className="mt-2 space-y-2">
        {visibleEvidence.length < evidence.length ? (
          <p className="text-xs text-muted-foreground">显示最近载入的 {visibleEvidence.length} 条</p>
        ) : null}
        <ul className="divide-y divide-[var(--surface-divider)] overflow-hidden rounded-pallas-md border border-[var(--foundation-panel-edge)]" aria-label="聊天证据">
          {visibleEvidence.map((item, index) => (
            <li key={`${item.message_id}-${index}`} className="min-w-0 px-3 py-2.5">
              <blockquote className="min-w-0 whitespace-pre-wrap break-words border-l-2 border-primary/50 pl-2.5 leading-relaxed [overflow-wrap:anywhere]">
                {item.text || "（无文本）"}
              </blockquote>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 pl-3 text-xs text-muted-foreground">
                <span className="break-all">群 {item.group_id || entryGroup}</span>
                {item.message_id ? <span className="break-all">消息 {item.message_id}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

export default function JargonReviewPanel() {
  const qc = useQueryClient();
  const { scope } = useAiGovernanceScope();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const groupId = scope?.groupId ?? null;
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<JargonEntry | null>(null);
  const editTrigger = useRef<HTMLButtonElement | null>(null);
  const editTitle = useRef<HTMLHeadingElement | null>(null);
  const [formError, setFormError] = useState("");
  const [createForm, setCreateForm] = useState({
    groupId: "",
    term: "",
    meaning: "",
    status: "active" as JargonStatus,
    confidence: "1",
    allowUpdate: true,
  });
  const [editForm, setEditForm] = useState({
    meaning: "",
    status: "pending" as JargonStatus,
    confidence: "0.7",
    allowUpdate: true,
  });

  const entriesQuery = useQuery({
    queryKey: ["jargon-entries", groupId, status, debouncedSearch],
    queryFn: () =>
      fetchJargonEntries({
        groupId,
        status: status || undefined,
        query: debouncedSearch,
      }),
  });

  const invalidateEntries = async () => {
    await qc.invalidateQueries({ queryKey: ["jargon-entries"] });
  };

  const createMutation = useMutation({
    mutationFn: (body: JargonCreateBody) => createJargonEntry(body),
    onSuccess: async () => {
      pushConsoleToast("黑话词条已添加", "ok");
      setCreating(false);
      setFormError("");
      await invalidateEntries();
    },
    onError: (error) => {
      const message = axiosErrorDetail(error);
      setFormError(message);
      pushConsoleToast(message, "err");
    },
  });

  const updateMutation = useMutation({
    mutationFn: (variables: { entryId: string; body: JargonUpdateBody }) =>
      updateJargonEntry(variables.entryId, variables.body),
    onSuccess: async () => {
      pushConsoleToast("黑话词条已更新", "ok");
      setEditing(null);
      setFormError("");
      await invalidateEntries();
    },
    onError: (error) => {
      const message = axiosErrorDetail(error);
      setFormError(message);
      pushConsoleToast(message, "err");
    },
  });

  const quickUpdateMutation = useMutation({
    mutationFn: (variables: { entryId: string; body: JargonUpdateBody }) =>
      updateJargonEntry(variables.entryId, variables.body),
    onSuccess: async () => {
      pushConsoleToast("词条状态已更新", "ok");
      await invalidateEntries();
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error), "err"),
  });

  const deleteMutation = useMutation({
    mutationFn: (variables: { entryId: string; revision: number }) =>
      deleteJargonEntry(variables.entryId, variables.revision),
    onSuccess: async () => {
      pushConsoleToast("黑话词条已删除", "ok");
      await invalidateEntries();
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error), "err"),
  });

  const openCreate = () => {
    setCreateForm({
      groupId: groupId ? String(groupId) : "",
      term: "",
      meaning: "",
      status: "active",
      confidence: "1",
      allowUpdate: true,
    });
    setFormError("");
    setCreating(true);
  };

  const openEdit = (entry: JargonEntry, trigger: HTMLButtonElement) => {
    editTrigger.current = trigger;
    setEditForm({
      meaning: entry.meaning || "",
      status: entry.status,
      confidence: String(entry.confidence ?? 0),
      allowUpdate: entry.allow_update,
    });
    setFormError("");
    setEditing(entry);
  };

  const submitCreate = () => {
    const gid = Number(createForm.groupId);
    const term = createForm.term.trim();
    const meaning = createForm.meaning.trim();
    const confidence = parseConfidence(createForm.confidence);
    if (!Number.isInteger(gid) || gid <= 0) {
      setFormError("群号必须为正整数");
      return;
    }
    if (!term || !meaning) {
      setFormError("词条和释义不能为空");
      return;
    }
    if (confidence === null) {
      setFormError("置信度必须在 0 到 1 之间");
      return;
    }
    createMutation.mutate({
      group_id: gid,
      term,
      meaning,
      status: createForm.status,
      confidence,
      allow_update: createForm.allowUpdate,
    });
  };

  const submitEdit = () => {
    if (!editing) return;
    const meaning = editForm.meaning.trim();
    const confidence = parseConfidence(editForm.confidence);
    if (!meaning) {
      setFormError("释义不能为空");
      return;
    }
    if (confidence === null) {
      setFormError("置信度必须在 0 到 1 之间");
      return;
    }
    updateMutation.mutate({
      entryId: editing.entry_id,
      body: {
        revision: editing.revision,
        meaning,
        status: editForm.status,
        confidence,
        allow_update: editForm.allowUpdate,
      },
    });
  };

  const quickStatus = (entry: JargonEntry, nextStatus: JargonStatus) => {
    quickUpdateMutation.mutate({
      entryId: entry.entry_id,
      body: { revision: entry.revision, status: nextStatus },
    });
  };

  const removeEntry = async (entry: JargonEntry) => {
    const ok = await confirm({
      title: "删除黑话词条",
      subtitle: `将删除「${entry.term}」及其证据记录，后续不再作为群黑话参考；此操作不能恢复`,
      confirmLabel: "删除词条",
    });
    if (!ok) return;
    deleteMutation.mutate({ entryId: entry.entry_id, revision: entry.revision });
  };

  const entries = entriesQuery.data?.items ?? [];
  const pager = useConsoleLocalPager(entries.length, JSON.stringify([groupId, status, debouncedSearch]));

  return (
    <div className="space-y-3">
      <Card className="shadow-none">
        <CardHeader className="p-3 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-1.5 text-base"><PanelTitleIcon icon={BookOpen} />群黑话词条</CardTitle>
            <Button size="sm" icon={Plus} onClick={openCreate}>
              新增词条
            </Button>
          </div>
          <CardDescription className="leading-relaxed">
            {groupId ? `群 ${groupId}` : "全部群"}仅生效词条参与对话
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 px-3 pb-3 sm:px-5 sm:pb-5">
          <div className="flex flex-col-reverse gap-2 sm:flex-row-reverse sm:items-center sm:justify-end">
            <SegTabs
              ariaLabel="黑话状态筛选"
              value={status}
              onValueChange={setStatus}
              options={STATUS_OPTIONS}
              size="toolbar"
              tone="inset"
              fullOnNarrow
              className="min-w-0"
            />
            <AiSearchInput
              className="min-w-0 flex-1 sm:max-w-sm"
              value={search}
              onValueChange={setSearch}
              placeholder="搜索词条或释义"
              aria-label="搜索黑话词条"
            />
          </div>
          {entriesQuery.data ? <p className="text-xs text-muted-foreground" role="status">
            {entriesQuery.isFetching ? "正在刷新词条…" : `显示 ${entries.length} 条`}
          </p> : null}
          <StateBlock
            loading={entriesQuery.isLoading}
            error={entriesQuery.error}
            empty={!entries.length}
            emptyText="暂无黑话词条"
          >
            <div className="divide-y divide-[var(--surface-divider)] rounded-pallas-lg border border-[var(--foundation-panel-edge)]" role="list" aria-label="黑话词条">
              {slicePage(entries, pager.page, pager.pageSize).map((entry) => (
                <article role="listitem" key={entry.entry_id} className="min-w-0 px-3 py-3 sm:px-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="min-w-0 break-words text-sm font-semibold">{entry.term}</h4>
                    <LearningTimestamp value={entry.updated_at} label="更新时间" />
                    <span className="ai-learning-jargon-status" data-status={entry.status}>
                      {entry.status !== "rejected" ? <span className="ai-growth-status-dot"
                        data-tone={entry.status === "active" ? "positive" : "attention"} aria-hidden /> : null}
                      {STATUS_LABELS[entry.status]}
                    </span>
                    {groupId !== entry.group_id ? <span className="text-xs text-muted-foreground">群 {entry.group_id}</span> : null}
                    {!entry.allow_update ? <span className="text-xs text-muted-foreground">暂停自动更新</span> : null}
                  </div>
                  <p className="ai-growth-primary-text mt-2 break-words text-sm leading-6">
                    {entry.meaning || "（暂无释义）"}
                  </p>
                  <dl className="ai-learning-facts" aria-label="词条依据">
                    <div><dt>置信度</dt><dd>{Math.round(Number(entry.confidence || 0) * 100)}%</dd></div>
                    <div><dt>出现</dt><dd>{entry.count} 次</dd></div>
                  </dl>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {entry.status !== "active" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={CircleCheck}
                        iconMotion="scale"
                        disabled={quickUpdateMutation.isPending}
                        onClick={() => quickStatus(entry, "active")}
                      >
                        通过
                      </Button>
                    ) : null}
                    {entry.status !== "rejected" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={Ban}
                        disabled={quickUpdateMutation.isPending}
                        onClick={() => quickStatus(entry, "rejected")}
                      >
                        驳回
                      </Button>
                    ) : null}
                    <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label="词条编辑与删除">
                      <Button size="sm" variant="outline" icon={Pencil} onClick={(event) => openEdit(entry, event.currentTarget)}>
                        编辑
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        icon={Trash2}
                        disabled={deleteMutation.isPending}
                        onClick={() => void removeEntry(entry)}
                      >
                        删除
                      </Button>
                    </div>
                  </div>
                  <JargonEvidenceList evidence={entry.evidence ?? []} entryGroup={entry.group_id} />
                </article>
              ))}
            </div>
            {entries.length > 20 && <ConsolePagerBar {...pager} />}
          </StateBlock>
        </CardContent>
      </Card>

      <Dialog
        open={creating}
        onOpenChange={(open) => {
          if (!open && !createMutation.isPending) {
            setCreating(false);
            setFormError("");
          }
        }}
      >
        <DialogContent className="ai-growth-dialog bg-card">
          <DialogHeader>
            <DialogTitle>新增黑话词条</DialogTitle>
            <DialogDescription>手动补充群内术语；设为已生效后会参与命中注入</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="jargon-create-group">群号</Label>
                <Input
                  id="jargon-create-group"
                  inputMode="numeric"
                  value={createForm.groupId}
                  onChange={(event) => setCreateForm((prev) => ({ ...prev, groupId: event.target.value }))}
                  disabled={createMutation.isPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="jargon-create-status">状态</Label>
                <StatusSelect
                  id="jargon-create-status"
                  value={createForm.status}
                  disabled={createMutation.isPending}
                  onChange={(next) => setCreateForm((prev) => ({ ...prev, status: next }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="jargon-create-term">词条</Label>
              <Input
                id="jargon-create-term"
                value={createForm.term}
                maxLength={40}
                onChange={(event) => setCreateForm((prev) => ({ ...prev, term: event.target.value }))}
                disabled={createMutation.isPending}
                placeholder="例如：开黑"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="jargon-create-meaning">释义</Label>
              <Textarea
                id="jargon-create-meaning"
                rows={3}
                maxLength={240}
                value={createForm.meaning}
                onChange={(event) => setCreateForm((prev) => ({ ...prev, meaning: event.target.value }))}
                disabled={createMutation.isPending}
                placeholder="在群里通常指……"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="jargon-create-confidence">置信度（0-1）</Label>
                <Input
                  id="jargon-create-confidence"
                  inputMode="decimal"
                  value={createForm.confidence}
                  onChange={(event) => setCreateForm((prev) => ({ ...prev, confidence: event.target.value }))}
                  disabled={createMutation.isPending}
                />
              </div>
              <div className="flex items-center gap-2 pb-2">
                <Switch
                  id="jargon-create-allow-update"
                  checked={createForm.allowUpdate}
                  onCheckedChange={(checked) => setCreateForm((prev) => ({ ...prev, allowUpdate: checked }))}
                  disabled={createMutation.isPending}
                />
                <Label htmlFor="jargon-create-allow-update">允许自动更新</Label>
              </div>
            </div>
            {formError ? (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={createMutation.isPending} onClick={() => setCreating(false)}>
              取消
            </Button>
            <Button disabled={createMutation.isPending} onClick={submitCreate}>
              {createMutation.isPending ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editing != null}
        onOpenChange={(open) => {
          if (!open && !updateMutation.isPending) {
            setEditing(null);
            setFormError("");
          }
        }}
      >
        <DialogContent
          className="ai-growth-dialog ai-learning-jargon-editor bg-card"
          onOpenAutoFocus={(event) => {
            if (editTitle.current && window.matchMedia?.("(max-width: 560px)").matches) {
              event.preventDefault();
              editTitle.current.focus({ preventScroll: true });
            }
          }}
          onCloseAutoFocus={(event) => {
            if (editTrigger.current?.isConnected) {
              event.preventDefault();
              editTrigger.current.focus({ preventScroll: true });
            }
            editTrigger.current = null;
          }}
        >
          <DialogHeader className="ai-learning-jargon-editor__header">
            <DialogTitle asChild><h2 ref={editTitle} tabIndex={-1} className="outline-none">编辑黑话词条</h2></DialogTitle>
            <DialogDescription>词条「{editing?.term}」· 群 {editing?.group_id}</DialogDescription>
          </DialogHeader>
          <div className="ai-learning-jargon-editor__body min-h-0 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="jargon-edit-meaning">释义</Label>
              <Textarea
                id="jargon-edit-meaning"
                rows={3}
                maxLength={240}
                value={editForm.meaning}
                onChange={(event) => setEditForm((prev) => ({ ...prev, meaning: event.target.value }))}
                disabled={updateMutation.isPending}
              />
            </div>
            <div className="ai-learning-jargon-editor__fields grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="jargon-edit-status">状态</Label>
                <StatusSelect
                  id="jargon-edit-status"
                  value={editForm.status}
                  disabled={updateMutation.isPending}
                  onChange={(next) => setEditForm((prev) => ({ ...prev, status: next }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="jargon-edit-confidence">置信度（0-1）</Label>
                <Input
                  id="jargon-edit-confidence"
                  inputMode="decimal"
                  value={editForm.confidence}
                  onChange={(event) => setEditForm((prev) => ({ ...prev, confidence: event.target.value }))}
                  disabled={updateMutation.isPending}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="jargon-edit-allow-update"
                checked={editForm.allowUpdate}
                onCheckedChange={(checked) => setEditForm((prev) => ({ ...prev, allowUpdate: checked }))}
                disabled={updateMutation.isPending}
              />
              <Label htmlFor="jargon-edit-allow-update">允许自动更新</Label>
            </div>
            {formError ? (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            ) : null}
          </div>
          <DialogFooter className="ai-learning-jargon-editor__footer">
            <Button variant="outline" disabled={updateMutation.isPending} onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button disabled={updateMutation.isPending} onClick={submitEdit}>
              {updateMutation.isPending ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {confirmDialog}
    </div>
  );
}
