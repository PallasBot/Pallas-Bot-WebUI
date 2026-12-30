import { useRef, useState } from "react";
import { FolderOpen, FolderSearch, Settings2, ShieldCheck, Unlink } from "lucide-react";
import { browseAiDirectory, registerAiDirectory, setAiManagement, type AiInstallStatus } from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import BackupDirPicker from "@/components/BackupDirPicker";
import AiOptionSelect from "@/components/ai/AiOptionSelect";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";
import "./media-page.css";

export default function MediaDirectory({ status, busy, running = false, refresh, onPendingChange }: {
  status: AiInstallStatus;
  busy: boolean;
  running?: boolean;
  refresh: () => Promise<unknown>;
  onPendingChange?: (pending: boolean) => void;
}) {
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [path, setPath] = useState("");
  const [expected, setExpected] = useState("");
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const browseButtonRef = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState("");
  const external = status.in_docker || ["docker", "remote"].includes(status.layout || "");
  const current = status.ai_root || (!external ? status.clone_target : "") || "";
  const options = status.management_options || [];
  const managed = Boolean(status.ai_root && status.is_managed);
  const canChoose = !external && status.can_select_root === true;
  const canManage = !external && Boolean(status.ai_root && options.some((row) => row.path === current));
  const disabled = busy || pending;
  const targetChanged = !!path.trim() && path.trim() !== expected;
  const stale = editing && current !== expected;
  if (!current) return null;

  function openEditor(open: boolean) {
    if (pendingRef.current) return;
    if (open) {
      setPath(current);
      setExpected(current);
      setError("");
    }
    if (!open) setPicker(false);
    setEditing(open);
  }

  async function apply(target: string, manage: boolean, expectedRoot: string) {
    if (pendingRef.current || busy || current !== expectedRoot || (running && target !== expectedRoot)) return;
    pendingRef.current = true;
    setPending(true);
    onPendingChange?.(true);
    setError("");
    try {
      const directory = options.find((row) => row.path === target) || await registerAiDirectory(target);
      const title = !manage ? "解除托管" : directory.installed ? "托管已有仓库" : "设置安装目录";
      if (!await confirm({
        title: `${title}？`,
        subtitle: directory.path,
        warnings: !manage ? ["保留源码、配置与运行进程，后续需自行更新"] : [
          directory.installed ? "仅选择可信源码，托管后可执行仓库脚本、更新依赖和修改配置" : "保存后还需执行下载并安装",
          ...(expectedRoot !== directory.path ? ["切换前需停止媒体服务，原目录和配置不会迁移"] : []),
        ],
        confirmLabel: title,
        confirmVariant: "default",
      })) return;
      await setAiManagement(directory, expectedRoot, manage);
      await refresh();
      setEditing(false);
      pushConsoleToast(manage ? (directory.installed ? "已托管媒体服务" : "已设置安装目录") : "已解除托管", "ok");
    } catch (e) {
      setError(axiosErrorDetail(e));
    } finally {
      pendingRef.current = false;
      setPending(false);
      onPendingChange?.(false);
    }
  }

  return (
    <section className="media-directory" aria-label="安装目录">
      <div className="media-directory__head">
        <div className="media-directory__title-group">
          <span className="text-sm font-semibold">安装目录</span>
          <Badge variant={managed ? "success" : "outline"} size="compact">
            {external ? "外部管理" : managed ? "已托管" : status.ai_root ? "独立管理" : "未安装"}
          </Badge>
          {status.layout === "env" ? <Badge variant="neutral" size="compact">环境变量固定</Badge> : null}
        </div>
        <div className="media-directory__actions">
          <Dialog open={editing} onOpenChange={openEditor}>
            {canChoose ? (
              <DialogTrigger asChild>
                <Button type="button" size="sm" variant="outline" icon={Settings2} disabled={disabled}>选择目录</Button>
              </DialogTrigger>
            ) : null}
            {editing ? (
              <DialogContent
                className="media-directory-dialog w-[min(34rem,calc(100vw-32px))] gap-0 p-0"
                hideClose={pending}
                onEscapeKeyDown={(event) => { if (pendingRef.current) event.preventDefault(); }}
                onPointerDownOutside={(event) => { if (pendingRef.current) event.preventDefault(); }}
              >
                <DialogHeader className="shrink-0 border-b border-[var(--surface-divider)] px-4 py-3">
                  <DialogTitle>选择媒体服务目录</DialogTitle>
                  <DialogDescription>托管已有源码，或指定新的安装目录</DialogDescription>
                </DialogHeader>
                <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
                  <div className="media-directory__path-bar text-sm">
                    <FolderOpen className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span className="shrink-0 text-xs text-muted-foreground">当前目录</span>
                    <span className="media-directory__path-value">{expected}</span>
                  </div>
                  {options.length > 0 ? (
                    <div className="space-y-1.5">
                      <span className="text-sm font-medium">已登记目录</span>
                      <AiOptionSelect
                        ariaLabel="已登记目录"
                        allowEmpty={false}
                        options={options.map((row) => ({
                          value: row.path,
                          label: row.path === expected
                            ? "当前目录"
                            : `${row.path.split(/[/\\]/).filter(Boolean).at(-1) || row.path} · ${row.installed ? "已有源码" : "待安装"}`,
                          description: row.path,
                        }))}
                        value={options.some((row) => row.path === path) ? path : ""}
                        placeholder="选择已有目录"
                        disabled={disabled || stale}
                        onValueChange={setPath}
                      />
                    </div>
                  ) : null}
                  <div className="space-y-1.5">
                    <label htmlFor="media-directory-path" className="text-sm font-medium">服务器绝对路径</label>
                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                      <Input
                        id="media-directory-path"
                        className="min-w-0"
                        value={path}
                        disabled={disabled || stale}
                        placeholder="/srv/Pallas-Bot-AI"
                        onChange={(e) => { setPath(e.target.value); setError(""); }}
                      />
                      <Button
                        ref={browseButtonRef}
                        type="button"
                        variant="outline"
                        icon={FolderSearch}
                        disabled={disabled || stale}
                        onClick={() => setPicker(true)}
                      >
                        浏览服务器
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">新安装：浏览父目录后补上新文件夹名；核对时登记候选，确认后生效</p>
                  </div>
                  {running && targetChanged ? (
                    <p role="alert" className="media-directory__notice media-directory__notice--warn">
                      媒体服务仍在运行，请先停止后再切换目录
                    </p>
                  ) : null}
                  {stale ? (
                    <p role="alert" className="media-directory__notice media-directory__notice--danger">
                      当前目录已变化，请关闭后重新选择
                    </p>
                  ) : null}
                  {error ? (
                    <p role="alert" className="media-directory__notice media-directory__notice--danger break-all">
                      {error}
                    </p>
                  ) : null}
                </div>
                <DialogFooter className="shrink-0 flex-row justify-end border-t border-[var(--surface-divider)] px-4 py-3">
                  <Button type="button" variant="outline" disabled={pending} onClick={() => openEditor(false)}>取消</Button>
                  <Button
                    type="button"
                    icon={ShieldCheck}
                    disabled={disabled || stale || !path.trim() || (path.trim() === expected && managed) || (running && targetChanged)}
                    onClick={() => void apply(path.trim(), true, expected)}
                  >
                    {pending ? "正在核对…" : "核对目录"}
                  </Button>
                </DialogFooter>
                {picker ? (
                  <BackupDirPicker
                    open
                    title="选择服务器目录"
                    description="已有仓库选根目录，新安装选父目录"
                    browseDirectory={browseAiDirectory}
                    initialPath={options.find((row) => row.path === path && row.installed)?.path || status.ai_root || undefined}
                    onClose={() => setPicker(false)}
                    onSelect={(value) => { setPath(value); setError(""); }}
                    onCloseAutoFocus={(event) => { event.preventDefault(); browseButtonRef.current?.focus({ preventScroll: true }); }}
                  />
                ) : null}
              </DialogContent>
            ) : null}
          </Dialog>
          {canManage ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={managed ? Unlink : ShieldCheck}
              disabled={disabled}
              onClick={() => void apply(current, !managed, current)}
            >
              {managed ? "解除托管" : "托管此仓库"}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="media-directory__path-bar">
        <FolderOpen className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="media-directory__path-value">{current}</span>
      </div>
      {!editing && error ? (
        <p role="alert" className="media-directory__notice media-directory__notice--danger break-all">{error}</p>
      ) : null}
      {confirmDialog}
    </section>
  );
}
