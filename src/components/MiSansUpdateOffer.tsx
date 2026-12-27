import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, ExternalLink, Type } from "lucide-react";
import { fetchMiSansStatus, installMiSans, miSansDownloadSize } from "@/api/uiPreferences";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { applyFontPreference, readFontState, subscribeFontState } from "@/theme/fontPreferences";
import { isNavigationNoticeUnseen, markNavigationNoticeSeen } from "@/utils/navigationNotice";
import { pushConsoleToast } from "@/utils/consoleToast";

const notice = "update/misans";
const revision = 1;
const installKey = ["preferences", "misans"] as const;

/** Optional first-time font setup. It is never part of the WebUI update job. */
export default function MiSansUpdateOffer({ enabled }: { enabled: boolean }) {
  const client = useQueryClient();
  const font = useSyncExternalStore(subscribeFontState, readFontState, readFontState);
  const [seen, setSeen] = useState(() => !isNavigationNoticeUnseen(notice, revision));
  const query = useQuery({
    queryKey: installKey,
    queryFn: fetchMiSansStatus,
    enabled: font.mode === "misans" && (enabled || seen),
    retry: false,
    refetchInterval: ({ state }) => state.data?.status === "running" ? 1500 : false,
  });
  const status = query.data?.status;
  const readyChecked = useRef(false);
  useEffect(() => {
    if (status !== "ready") {
      readyChecked.current = false;
      return;
    }
    if (!readyChecked.current && font.mode === "misans" && ["local", "missing", "unknown"].includes(font.status)) {
      readyChecked.current = true;
      applyFontPreference("misans", font.family, true);
    }
  }, [status, font.mode, font.family, font.status]);

  const open = enabled && font.mode === "misans" && !seen && query.isSuccess &&
    (status === "idle" || status === "failed");

  function dismiss() {
    setSeen(true);
    markNavigationNoticeSeen(notice, revision);
  }

  async function accept() {
    dismiss();
    try {
      await client.cancelQueries({ queryKey: installKey });
      const job = await installMiSans();
      client.setQueryData(installKey, job);
      pushConsoleToast(job.status === "ready" ? "MiSans 已安装" : "字体将在后台下载，可继续更新控制台", "ok");
    } catch {
      pushConsoleToast("未能启动字体下载，可在偏好页重试", "err");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) dismiss(); }}>
      <DialogContent className="max-w-md bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Type className="size-5" aria-hidden />安装 MiSans 字体</DialogTitle>
          <DialogDescription>让所有设备使用一致的界面字体</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 divide-x divide-[var(--surface-divider)] rounded-md border border-border py-3 text-center">
            <div className="px-2"><div className="text-xs text-muted-foreground">首次下载</div><strong className="text-lg font-semibold">{miSansDownloadSize(query.data?.download_bytes_estimate)}</strong></div>
            <div className="px-2"><div className="text-xs text-muted-foreground">持久化占用</div><strong className="text-lg font-semibold">约 20 MB</strong></div>
          </div>
          <p className="text-muted-foreground">Bot 在后台从小米官网下载原版字体，仅需一次，不影响控制台的正常更新</p>
          <a className="inline-flex items-center gap-1.5 underline underline-offset-4" href="https://hyperos.mi.com/font/zh/download/" target="_blank" rel="noopener noreferrer">
            MiSans 字体许可协议 <ExternalLink className="size-3.5" aria-hidden />
          </a>
          <p className="text-xs text-muted-foreground">暂不下载也可以继续更新，之后在「偏好 → 外观 → 界面字体」安装</p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={dismiss}>暂不下载</Button>
          <Button type="button" icon={Download} onClick={() => void accept()}>同意并后台下载</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
