import { Loader2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** 按钮内 Lucide 图标的悬停动效预设（需父级带 `group`） */
export type BtnIcoMotion =
  | "scale"
  | "spin"
  | "up"
  | "down"
  | "external"
  | "undo"
  | "settings"
  | "close"
  | "forward"
  | "back";

const MOTION: Partial<Record<BtnIcoMotion, string>> = {
  scale: "motion-safe:group-hover:scale-110",
  up: "motion-safe:group-hover:-translate-y-0.5",
  down: "motion-safe:group-hover:translate-y-0.5",
  external: "motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5",
  undo: "motion-safe:group-hover:-rotate-12",
  settings: "motion-safe:group-hover:rotate-45",
  close: "motion-safe:group-hover:rotate-90",
  forward: "motion-safe:group-hover:translate-x-0.5",
  back: "motion-safe:group-hover:-translate-x-0.5",
};

type Props = {
  icon: LucideIcon;
  motion?: BtnIcoMotion;
  /** 忙碌态：刷新类（spin）原图标转圈；其余换 Loader2，避免下载/保存图标鬼畜旋转 */
  busy?: boolean;
  className?: string;
};

/** 操作按钮左侧图标；与 `Button` 的 `icon` 属性或手动插入配合使用 */
export default function BtnIco({ icon: Icon, motion, busy = false, className }: Props) {
  // 忙碌时勿叠 transition-transform，否则会与 animate-spin 抢插值、看起来发癫
  if (busy) {
    const BusyIcon = motion === "spin" ? Icon : Loader2;
    return <BusyIcon className={cn("ui-btn__ico size-3.5 shrink-0 motion-safe:animate-spin", className)} aria-hidden />;
  }

  return (
    <Icon
      className={cn(
        "ui-btn__ico size-3.5 shrink-0 motion-safe:transition-transform duration-150 ease-out",
        motion ? MOTION[motion] : undefined,
        className,
      )}
      data-icon-motion={motion ?? "auto"}
      aria-hidden
    />
  );
}
