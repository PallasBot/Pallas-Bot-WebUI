import type { ComboboxOption } from "@/components/ui/combobox";

export const sceneOptions: ComboboxOption[] = [
  { value: "banter", label: "接梗玩笑", triggerLabel: "banter · 接梗玩笑", keywords: "接梗 玩笑 梗" },
  { value: "smalltalk", label: "日常闲聊", triggerLabel: "smalltalk · 日常闲聊", keywords: "日常 闲聊 接话" },
  { value: "venting", label: "吐槽安抚", triggerLabel: "venting · 吐槽安抚", keywords: "吐槽 加班 抽卡 安抚" },
  { value: "provocation", label: "挑衅抬杠", triggerLabel: "provocation · 挑衅抬杠", keywords: "挑衅 抬杠 顶嘴" },
  { value: "group_threading", label: "群聊接续", triggerLabel: "group_threading · 群聊接续", keywords: "群聊 接续 上下文" },
  { value: "light_help", label: "轻量帮助", triggerLabel: "light_help · 轻量帮助", keywords: "帮助 问题 说明" },
  { value: "greeting", label: "问候", triggerLabel: "greeting · 问候", keywords: "问候 早安 晚安" },
  { value: "warm_reply", label: "友好回应", triggerLabel: "warm_reply · 友好回应", keywords: "感谢 安慰 友好" },
  { value: "agreement", label: "附和认同", triggerLabel: "agreement · 附和认同", keywords: "附和 认同 同意" },
];

export function sceneLabel(scene: string | undefined): string {
  const value = String(scene || "group_chat");
  if (value === "group_chat") return "群聊";
  return String(sceneOptions.find((option) => option.value === value)?.label ?? value);
}
