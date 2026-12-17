import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type FontStatus = "检测中" | "WebUI 已加载" | "本机可用" | "未检测到" | "无法检测";

async function detectMiSans(): Promise<FontStatus> {
  try {
    const faces = await document.fonts?.load('500 14px "Pallas MiSans"', "界面字体");
    if (faces?.length) return "WebUI 已加载";
  } catch {
    // Web 字体加载失败时，继续检查本机字体。
  }
  if (typeof FontFace === "undefined") return "无法检测";
  try {
    await new FontFace("MiSansProbe", 'local("MiSans VF"), local("MiSansVF"), local("MiSans"), local("MiSans Regular"), local("MiSans-Regular")').load();
    return "本机可用";
  } catch {
    return "未检测到";
  }
}

export default function PrefsFontStatus() {
  const [status, setStatus] = useState<FontStatus>("检测中");
  const available = status === "WebUI 已加载" || status === "本机可用";
  const checking = status === "检测中";

  useEffect(() => {
    if (!checking) return;
    let active = true;
    void detectMiSans().then((result) => {
      if (active) setStatus(result);
    });
    return () => { active = false; };
  }, [checking]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0" role="status">
        <div className="flex flex-wrap items-center gap-2">
          <span className="prefs-appearance__label">
            当前字体：{available ? "MiSans" : status === "未检测到" ? "系统默认字体" : status}
          </span>
          {available && <Badge size="compact" variant="success">{status}</Badge>}
        </div>
        {status === "未检测到" && (
          <p className="muted prefs-appearance__hint">未检测到 MiSans，安装后可重新检测。</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline">
          <a href="https://hyperos.mi.com/font/zh/download/" target="_blank" rel="noopener noreferrer">前往官网下载</a>
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={checking} onClick={() => setStatus("检测中")}>
          重新检测
        </Button>
      </div>
    </div>
  );
}
