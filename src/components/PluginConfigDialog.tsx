import { useCallback, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import PluginConfigWorkspace, {
  type PluginConfigWorkspaceHandle,
  type PluginConfigWorkspaceStatus,
} from "@/components/PluginConfigWorkspace";
import type {
  CommunityPluginRow,
  OfficialExtensionRow,
  PluginRow,
} from "@/api/pallasTypes";
import { AI_ENTRY_PLUGIN_CONFIG_CHECK } from "@/config/aiEntrySemantics";
import { ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import PluginConfigSaveButton from "@/components/PluginConfigSaveButton";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { resolvePluginReadmeTarget } from "@/utils/pluginReadmeTarget";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import DiagnosticLogLink from "@/components/DiagnosticLogLink";
import { ConfigApplicationFeedback } from "@/components/configApplicationFeedback";
import PluginConfigPicker, { type PluginConfigChoice } from "@/components/PluginConfigPicker";
import "./plugin-config-picker.css";

type Props = {
  open: boolean;
  pluginName: string;
  pluginRow: PluginRow | null;
  officialExtensions: OfficialExtensionRow[];
  communityPlugins: CommunityPluginRow[];
  onClose: () => void;
  closeHandledByNavigation?: boolean;
  pluginChoices?: PluginConfigChoice[];
  onSwitchPlugin?: (id: string) => void;
};

/** 插件配置弹窗：shadcn Dialog（居中实心底）。 */
export default function PluginConfigDialog({
  open,
  pluginName,
  pluginRow,
  officialExtensions,
  communityPlugins,
  onClose,
  closeHandledByNavigation = false,
  pluginChoices,
  onSwitchPlugin,
}: Props) {
  const workspaceRef = useRef<PluginConfigWorkspaceHandle>(null);
  const [workspaceSlot, setWorkspaceSlot] = useState<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [status, setStatus] = useState<PluginConfigWorkspaceStatus>({
    dirty: false,
    saveDirty: false,
    saving: false,
    checking: false,
    loading: true,
    hasData: false,
    supportsConfigCheck: false,
  });

  const onStatusChange = useCallback((next: PluginConfigWorkspaceStatus) => {
    setStatus((prev) => {
      if (
        prev.dirty === next.dirty &&
        prev.saveDirty === next.saveDirty &&
        prev.saving === next.saving &&
        prev.saved === next.saved &&
        prev.checking === next.checking &&
        prev.loading === next.loading &&
        prev.hasData === next.hasData &&
        prev.supportsConfigCheck === next.supportsConfigCheck &&
        prev.inactiveDraft === next.inactiveDraft &&
        prev.governance === next.governance &&
        prev.feedback === next.feedback
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  const showPicker = closeHandledByNavigation && onSwitchPlugin && (pluginChoices?.length ?? 0) > 1;
  const displayTitle = pluginRow?.metadata?.name || pluginName;
  const pluginResolvedId = (pluginRow?.resolved_plugin_id || pluginName).trim();
  const showDrawAiConfigHint = pluginResolvedId === "draw";

  const readmeTarget = useMemo(() => {
    if (!pluginRow) return null;
    return resolvePluginReadmeTarget(
      pluginRow as Parameters<typeof resolvePluginReadmeTarget>[0],
      officialExtensions as Parameters<typeof resolvePluginReadmeTarget>[1],
      communityPlugins as Parameters<typeof resolvePluginReadmeTarget>[2],
    );
  }, [pluginRow, officialExtensions, communityPlugins]);

  const canCheck = status.hasData && !status.loading && !status.saving && !status.checking;
  const canSave = canCheck && status.saveDirty;
  const busy = status.saving || status.checking;

  async function requestClose() {
    if (busy) return;
    if (
      !closeHandledByNavigation &&
      status.dirty &&
      !(await confirm({
        title: "放弃插件配置草稿？",
        subtitle: "未保存的修改会丢失",
        confirmLabel: "放弃草稿",
        confirmVariant: "default",
      }))
    ) {
      return;
    }
    onClose();
  }

  const draftScope = status.inactiveDraft;
  const draftLabel = draftScope === "raw" ? "TOML" : "表单";
  const footer = (
    <DialogFooter className="plugin-config-dialog__foot plugin-config-dialog__savebar border-t border-[color-mix(in_srgb,var(--border)_70%,transparent)] px-3 py-2.5 sm:px-4">
      {!status.governance && status.feedback ? (
        <div className="plugin-config-dialog__save-feedback">
          <ConfigApplicationFeedback message={status.feedback.message} failed={status.feedback.failed} />
          {status.feedback.occurredAt ? (
            <DiagnosticLogLink topic="plugin" at={status.feedback.occurredAt} plugin={pluginResolvedId} newTab />
          ) : null}
        </div>
      ) : null}
      <div className="plugin-config-dialog__save-row">
        <div className="plugin-config-dialog__save-state" aria-live="polite">
          {status.saving ? "正在保存…" : status.checking ? "正在检测…" : draftScope ? (
            <button type="button" className="plugin-config-dialog__draft-link"
              onClick={() => workspaceRef.current?.openDraft(draftScope)}>
              查看{draftLabel}草稿
            </button>
          ) : status.saveDirty ? "有未保存的修改" : status.hasData && !status.feedback ? "没有未保存的修改" : null}
        </div>
        {!status.governance && <div className="plugin-config-dialog__save-actions console-control-row console-control-row--compact">
          {status.supportsConfigCheck ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={ShieldCheck}
              disabled={!canCheck}
              onClick={() => void workspaceRef.current?.runConfigCheck()}
            >
              {status.checking ? "检测中…" : AI_ENTRY_PLUGIN_CONFIG_CHECK.label}
            </Button>
          ) : null}
          <PluginConfigSaveButton
            label="保存"
            saving={status.saving}
            saved={status.saved}
            aria-keyshortcuts="Control+s Meta+s"
            disabled={!canSave}
            title="Ctrl / ⌘ + S"
            onClick={() => void workspaceRef.current?.save()}
          />
        </div>}
      </div>
    </DialogFooter>
  );

  return (
    <Dialog
      open={open && Boolean(pluginName)}
      onOpenChange={(next) => {
        if (!next) void requestClose();
      }}
    >
      <DialogContent
        ref={dialogRef}
        hideClose
        onOpenAutoFocus={(event) => {
          const title = dialogRef.current?.querySelector<HTMLElement>("[data-plugin-config-title]");
          if (title) {
            event.preventDefault();
            title.focus({ preventScroll: true });
          }
        }}
        onKeyDown={(event) => {
          if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey ||
              event.key.toLowerCase() !== "s" || event.nativeEvent.isComposing || event.keyCode === 229 ||
              !event.currentTarget.contains(event.target as Node)) return;
          event.preventDefault();
          if (!event.repeat && canSave) void workspaceRef.current?.save();
        }}
        className="plugin-config-dialog flex max-h-[min(960px,calc(100dvh-32px))] w-[min(960px,calc(100vw-32px))] max-w-[min(960px,calc(100vw-32px))] gap-0 overflow-hidden bg-card p-0"
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <DialogHeader className="plugin-config-dialog__head border-b border-[color-mix(in_srgb,var(--border)_70%,transparent)] px-3 py-2.5 sm:px-4 text-left sm:text-left">
          <div className="plugin-config-dialog__heading-row console-control-row">
            <div className="plugin-config-dialog__head-text min-w-0 space-y-0.5 text-left">
              <DialogTitle data-plugin-config-title tabIndex={-1} className="break-words text-left text-base leading-tight focus:outline-none">{displayTitle}</DialogTitle>
              <DialogDescription asChild>
                <p className="break-words font-mono text-xs text-muted-foreground">
                  <code>{pluginResolvedId}</code>
                </p>
              </DialogDescription>
            </div>
            <div ref={setWorkspaceSlot} className="plugin-config-dialog__workspace-slot" />
            <div className="plugin-config-dialog__heading-actions console-control-row">
              {showPicker && pluginChoices && onSwitchPlugin ? (
                <PluginConfigPicker
                  currentId={pluginName}
                  choices={pluginChoices}
                  disabled={busy || status.checking}
                  onSelect={(id) => {
                    if (workspaceRef.current?.saving || workspaceRef.current?.checking) return;
                    onSwitchPlugin(id);
                  }}
                />
              ) : null}
              <DialogClose asChild>
                <Button type="button" variant="ghost" size="icon" aria-label="关闭"
                  disabled={busy} className="plugin-config-dialog__close-button">
                  <X className="size-[18px]" aria-hidden />
                </Button>
              </DialogClose>
            </div>
          </div>
        </DialogHeader>

        <div className="plugin-config-dialog__bd min-h-0 flex-1 overflow-auto">
          {showDrawAiConfigHint ? (
            <p className="px-4 pt-3 text-sm text-muted-foreground">
              推荐在 <Link to="/media?panel=draw" className="text-primary underline-offset-2 hover:underline">媒体配置 · 画画</Link>
              管理网关，两处修改的是同一份配置
            </p>
          ) : null}
          {pluginName ? (
            <PluginConfigWorkspace
              key={pluginName}
              ref={workspaceRef}
              presentation="dialog"
              workspaceSlot={workspaceSlot}
              pluginName={pluginName}
              initialPluginRow={pluginRow}
              readmeTarget={readmeTarget}
              onStatusChange={onStatusChange}
            />
          ) : null}
        </div>

        {(!status.governance || draftScope) && footer}
      </DialogContent>
      {confirmDialog}
    </Dialog>
  );
}
