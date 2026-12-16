import { Check, LayoutDashboard, Plug, Save } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function PrefsAppearancePreview({ glass }: { glass: boolean }) {
  return (
    <figure className="prefs-appearance-preview">
      <figcaption>即时预览</figcaption>
      <div className={cn("prefs-appearance-preview__stage", glass && "prefs-appearance-preview__stage--glass")} aria-hidden>
        <div className="prefs-appearance-preview__app">
          <div className="prefs-appearance-preview__nav">
            <span><LayoutDashboard size={14} /> 概览</span>
            <span className="prefs-appearance-preview__nav-current"><Plug size={14} /> 插件</span>
          </div>
          <div className="prefs-appearance-preview__body">
            <div className="prefs-appearance-preview__title">插件设置</div>
            <span className="prefs-appearance-preview__status"><Check size={12} /> 已启用</span>
            <div className="prefs-appearance-preview__actions">
              <span className={buttonVariants({ size: "sm", variant: "outline" })}>取消</span>
              <span className={buttonVariants({ size: "sm" })}><Save size={14} /> 保存</span>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
