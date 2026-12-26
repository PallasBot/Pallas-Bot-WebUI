import { Link } from "react-router-dom";

export default function RepeaterChecks({ values: v, first }: { values: Record<string, string>; first: boolean }) {
  const hints: [string, string][] = [];
  if (v.fanout_enabled === "true" && Number(v.fanout_max_bots) === 1)
    hints.push(["fanout_max_bots", "多账号接话上限为 1，无法同时接话"]);
  if (Number(v.save_reserved_size) >= Number(v.save_count_threshold))
    hints.push(["save_reserved_size", "保留消息数须小于触发保存的消息数"]);
  if (v.repeater_answer_enabled === "true" && Number(v.duplicate_reply) === 0)
    hints.push(["duplicate_reply", "去重窗口为 0，可能反复发送相同回复"]);
  if (v.repeater_speak_enabled === "true" && Number(v.speak_threshold) === 1)
    hints.push(["speak_threshold", "等待系数为 1，主动发言可能过于频繁"]);
  if (v.repeater_learn_enabled === "false" && v.corpus_share_mode === "group_only" && v.repeater_answer_enabled === "true")
    hints.push(["repeater_learn_enabled", "仅本群且关闭学习，接话只能使用已有本群语料"]);
  if (!first && !hints.length) return null;
  return <div className="mb-3 space-y-1 text-sm">
    {first && <p>首次设置先确认语料共享范围，再选接话频率；特定群可在「按群设置」单独调整</p>}
    {hints.map(([field, text]) => <p key={field}><Link className="underline" to={`/repeater?tab=config&field=${field}`}>{text}</Link></p>)}
  </div>;
}
