import {
  AudioLines,
  Cloud,
  HardDrive,
  Images,
  Music2,
  Palette,
  Server,
  type LucideIcon,
} from "lucide-react";

export type MediaPanelId = "service" | "assets" | "sing" | "tts" | "draw" | "ncm" | "draw-archive";

export type MediaPanelDef = {
  id: MediaPanelId;
  label: string;
  icon: LucideIcon;
  lead: string;
};

export const MEDIA_PANEL_ITEMS: readonly MediaPanelDef[] = [
  { id: "service", label: "媒体服务", icon: Server, lead: "安装、启停与连接" },
  { id: "assets", label: "媒体资产", icon: HardDrive, lead: "下载和管理模型、音色及素材" },
  { id: "sing", label: "唱歌", icon: Music2, lead: "默认音色与音频映射" },
  { id: "tts", label: "牛牛说", icon: AudioLines, lead: "音色、合成语种与翻译" },
  { id: "draw", label: "画画", icon: Palette, lead: "画画网关与插件设置" },
  { id: "draw-archive", label: "绘图归档", icon: Images, lead: "本地生成图片" },
  { id: "ncm", label: "点歌", icon: Cloud, lead: "网易云账号与登录" },
];

export const MEDIA_PANEL_BY_ID = new Map(MEDIA_PANEL_ITEMS.map((item) => [item.id, item]));

/** URL / 内部 panel；connection、runtime 为旧深链别名，归一到 service；draw-raw → draw。 */
export function normalizeMediaPanel(raw: string): MediaPanelId {
  if (raw === "connection" || raw === "runtime") return "service";
  if (raw === "draw-raw") return "draw";
  return MEDIA_PANEL_BY_ID.has(raw as MediaPanelId) ? (raw as MediaPanelId) : "service";
}
