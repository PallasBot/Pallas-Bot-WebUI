import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Users } from "lucide-react";
import { fetchBotConfigs, fetchGroupConfigs, fetchGroupList } from "@/api/fullConsole";
import { appendFilterTerm, filterTermError, type FilterTermScope } from "@/api/inboundFilterTerms";
import BotAccountCombobox from "@/components/BotAccountCombobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { pushConsoleToast } from "@/utils/consoleToast";

export type QuickFilterDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Only provide a preview while recording is explicitly permitted and its TTL remains valid. */
  sourceText: string | null;
  botId: string | number | null;
  groupId: string | number | null;
};

const MAX_WORD_LENGTH = 64;
const MAX_CANDIDATES = 32;

function targetId(value: string | number | null): number | null {
  const text = String(value ?? "").trim();
  const id = Number(text);
  return /^[1-9]\d*$/.test(text) && Number.isSafeInteger(id) ? id : null;
}

/** Browser-local word segmentation. Never sends the source message to another service. */
export function filterTermCandidates(text: string): string[] {
  const words = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter("zh-CN", { granularity: "word" }).segment(text))
        .filter(part => part.isWordLike).map(part => part.segment)
    : (text.match(/[\p{L}\p{N}\p{M}_]+/gu) ?? []);
  const seen = new Set<string>();
  return words.filter(word => {
    const key = word.toLowerCase();
    if (seen.has(key) || [...word].length > MAX_WORD_LENGTH) return false;
    seen.add(key);
    return true;
  }).slice(0, MAX_CANDIDATES);
}

function FilterTermEditor({ sourceText, botId, groupId, onOpenChange }: Omit<QuickFilterDialogProps, "open" | "sourceText"> & { sourceText: string }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(sourceText.trim());
  const [botSelection, setBotSelection] = useState("");
  const [groupSelection, setGroupSelection] = useState("");
  const inputId = useId();
  const inputHintId = useId();
  const fixedBot = targetId(botId);
  const fixedGroup = targetId(groupId);
  const botTargets = useQuery({
    queryKey: ["inbound-targets", "bot"], queryFn: async () => (await fetchBotConfigs()).map(row => row.account),
    enabled: fixedBot === null, retry: false,
  });
  const botOptions = (botTargets.data ?? []).map(id => ({ id: String(id) }));
  const selectedBot = fixedBot ?? (botOptions.some(option => option.id === botSelection) ? targetId(botSelection) : null);
  const groupTargets = useQuery({
    queryKey: ["inbound-targets", "group"], queryFn: async () => (await fetchGroupConfigs(1000)).map(row => row.group_id),
    enabled: fixedGroup === null, retry: false,
  });
  const joinedGroups = useQuery({
    queryKey: ["group-list", String(selectedBot)], queryFn: () => fetchGroupList(selectedBot!),
    enabled: fixedGroup === null && selectedBot !== null, retry: false,
  });
  const groupOptions = useMemo(() => {
    const groups = new Map<string, string>();
    for (const id of groupTargets.data ?? []) groups.set(String(id), String(id));
    for (const group of joinedGroups.data?.groups ?? []) {
      const id = String(group.group_id);
      const name = group.group_name?.trim();
      groups.set(id, name ? `${name}（${id}）` : id);
    }
    return [...groups].map(([value, label]) => ({ value, label, keywords: `${value} ${label}` }));
  }, [groupTargets.data, joinedGroups.data]);
  const selectedGroup = fixedGroup ?? (groupOptions.some(option => option.value === groupSelection) ? targetId(groupSelection) : null);
  const candidates = useMemo(() => filterTermCandidates(sourceText), [sourceText]);
  const word = draft.trim();
  const length = [...word].length;
  const valid = length > 0 && length <= MAX_WORD_LENGTH;
  const save = useMutation({
    mutationFn: ({ scope, id, word }: { scope: FilterTermScope; id: number; word: string }) => appendFilterTerm(scope, id, word),
    onSuccess: ({ added, count }, { scope, id }) => {
      void client.invalidateQueries({ queryKey: ["inbound-terms", scope, id] });
      if (scope === "group") void client.invalidateQueries({ queryKey: ["group-configs"] });
      void client.invalidateQueries({ queryKey: ["inbound-targets", scope] });
      pushConsoleToast(`${scope === "bot" ? "Bot" : "群"} ${id}${added ? " 已添加屏蔽词" : " 已存在此词"} · 共 ${count} 条`, "ok");
    },
  });

  function changeWord(value: string) {
    setDraft(value);
    if (save.error) save.reset();
  }

  function add(scope: FilterTermScope) {
    const id = scope === "bot" ? selectedBot : selectedGroup;
    if (valid && id !== null && !save.isPending) save.mutate({ scope, id, word });
  }

  // Controlled Dialog without DialogTrigger: return focus to the detail action after dismissal.
  const returnFocus = useRef(document.activeElement);
  return <DialogContent
    className="w-[min(32rem,calc(100vw-32px))] gap-3"
    onEscapeKeyDown={event => { if (save.isPending) event.preventDefault(); }}
    onInteractOutside={event => { if (save.isPending) event.preventDefault(); }}
    onCloseAutoFocus={event => {
      const trigger = returnFocus.current;
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        event.preventDefault();
        trigger.focus();
      }
    }}
    hideClose={save.isPending}
  >
    <DialogHeader>
      <DialogTitle>添加过滤词</DialogTitle>
      <DialogDescription>选词或编辑后添加到指定 Bot 或群词表，不会封禁用户</DialogDescription>
    </DialogHeader>
    <div className="min-h-0 space-y-4 overflow-y-auto p-1">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={inputId}>屏蔽词</Label>
          <span id={inputHintId} className={`text-xs tabular-nums ${length > MAX_WORD_LENGTH ? "text-destructive" : "text-muted-foreground"}`}>{length}/64 字符</span>
        </div>
        <Textarea id={inputId} value={draft} rows={2} onChange={event => changeWord(event.target.value)}
          aria-describedby={inputHintId} aria-invalid={length > MAX_WORD_LENGTH} disabled={save.isPending}
          placeholder="输入要添加的屏蔽词" className="min-w-0 max-h-40" />
        {length > MAX_WORD_LENGTH && <p className="text-xs text-destructive">最长 64 字符，可选取下方候选词或编辑正文</p>}
        {candidates.length > 0 && <div className="space-y-2">
          <p className="text-xs text-muted-foreground">分词候选</p>
          <div className="console-control-row console-control-row--compact flex flex-wrap gap-1.5">
            {candidates.map(candidate => <Button key={candidate} type="button" size="sm"
              variant={candidate === word ? "secondary" : "outline"} aria-pressed={candidate === word}
              className="max-w-full !whitespace-normal break-all"
              disabled={save.isPending} onClick={() => changeWord(candidate)}>{candidate}</Button>)}
          </div>
        </div>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium"><Bot className="size-4 shrink-0" aria-hidden />Bot 词表
            {selectedBot !== null && <Badge variant="outline" size="compact">{selectedBot}</Badge>}
          </div>
          <p className="text-xs text-muted-foreground">所选 Bot 的群聊和私聊</p>
          {fixedBot === null && <BotAccountCombobox ariaLabel="选择目标 Bot" bots={botOptions} value={botSelection} onValueChange={setBotSelection}
            placeholder="选择目标 Bot" loading={botTargets.isLoading} disabled={save.isPending} searchThreshold={0} triggerClassName="w-full min-w-0" />}
          {fixedBot === null && botTargets.isError && <Button type="button" size="sm" variant="ghost" onClick={() => void botTargets.refetch()}>重试 Bot 列表</Button>}
          <Button type="button" icon={Bot} className="w-full" variant="outline"
            disabled={!valid || selectedBot === null || save.isPending} onClick={() => add("bot")}>添加到 Bot</Button>
        </div>
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium"><Users className="size-4 shrink-0" aria-hidden />群词表
            {selectedGroup !== null && <Badge variant="outline" size="compact">{selectedGroup}</Badge>}
          </div>
          <p className="text-xs text-muted-foreground">所选群的所有 Bot</p>
          {fixedGroup === null && <Combobox ariaLabel="选择目标群" value={groupSelection} options={groupOptions} onValueChange={setGroupSelection}
            placeholder="选择目标群" searchPlaceholder="搜索群号或群名" leadingIcon={Users} loading={groupTargets.isLoading || joinedGroups.isLoading}
            disabled={save.isPending} searchThreshold={0} triggerClassName="w-full min-w-0" />}
          {fixedGroup === null && groupTargets.isError && <Button type="button" size="sm" variant="ghost" onClick={() => void groupTargets.refetch()}>重试群列表</Button>}
          <Button type="button" icon={Users} className="w-full" variant="outline"
            disabled={!valid || selectedGroup === null || save.isPending} onClick={() => add("group")}>添加到群</Button>
        </div>
      </div>
      {save.isPending && <p role="status" className="text-sm text-muted-foreground">正在添加屏蔽词…</p>}
      {save.error && <p role="alert" className="text-sm text-destructive">{filterTermError(save.error)}；输入已保留</p>}
    </div>
    <div className="flex justify-end border-t border-[var(--surface-divider)] pt-3">
      <Button type="button" variant="ghost" disabled={save.isPending} onClick={() => onOpenChange(false)}>关闭</Button>
    </div>
  </DialogContent>;
}

export function QuickFilterDialog({ open, onOpenChange, sourceText, botId, groupId }: QuickFilterDialogProps) {
  // Drop the editor, candidate words and draft when the originating preview expires or recording is switched off.
  useEffect(() => {
    if (open && sourceText === null) onOpenChange(false);
  }, [open, sourceText, onOpenChange]);
  const visible = open && sourceText !== null;
  return <Dialog open={visible} onOpenChange={onOpenChange}>
    {visible && <FilterTermEditor key={JSON.stringify([botId, groupId])} sourceText={sourceText}
      botId={botId} groupId={groupId} onOpenChange={onOpenChange} />}
  </Dialog>;
}

export default QuickFilterDialog;
