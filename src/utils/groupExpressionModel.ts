import { formatLocalDateTime } from "@/utils/localDateTime";
import type {
  GroupExpressionProfile,
  LegacyGroupStyleProfile,
} from "@/api/pallasTypes";

type Pair = [label: string, value: string];

/** 分布条目：label 为展示名，ratio 为 0~1 占比（用于占比条），value 为数值文本。 */
export interface DistSlice {
  label: string;
  ratio: number;
  value: string;
}

export interface GroupExpressionView {
  meta: { windowHours: string; updatedAt: string };
  sampleGroup: Pair[];
  evidenceHighlights: Pair[];
  evidenceSampling: Pair[];
  qualityGroup: Pair[];
  replyShape: Pair[];
  rhythm: DistSlice[];
  /** 样本不足（后端 length_pref 为 any）。 */
  lowSample: boolean;
  summary: { length: string; rhythm: string };
}

function shown(value: number | undefined, digits = 1): string {
  return Number.isFinite(value) ? Number(value).toFixed(digits).replace(/\.0$/, "") : "—";
}

function percent(value: number | undefined): string {
  return Number.isFinite(value) ? `${(Number(value) * 100).toFixed(1)}%` : "—";
}

function fmtIsoTime(value: unknown): string {
  if (value == null || value === "") return "—";
  const date =
    typeof value === "number"
      ? new Date(value < 1e12 ? value * 1000 : value)
      : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "—" : formatLocalDateTime(date);
}

const RHYTHM_LABELS: Record<string, string> = { single: "单条", multi: "多条" };
const LENGTH_PREF_TEXT: Record<string, string> = { short: "偏短促", medium: "适中", long: "偏完整" };

function rhythmSlices(value: Record<string, number> | undefined): DistSlice[] {
  const entries = Object.entries(value ?? {}).filter(([, v]) => Number.isFinite(v) && Number(v) > 0);
  const total = entries.reduce((sum, [, v]) => sum + Number(v), 0);
  if (!entries.length || total <= 0) return [];
  return entries
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => {
      const ratio = count / total;
      return { label: RHYTHM_LABELS[key] ?? key, ratio, value: `${Math.round(ratio * 100)}%` };
    });
}

function legacyView(legacy: LegacyGroupStyleProfile): GroupExpressionView {
  const sample = legacy.sample ?? {};
  const raw = legacy.raw ?? {};
  return {
    meta: {
      windowHours: `${shown(sample.window_hours, 0)} 小时`,
      updatedAt: fmtIsoTime(legacy.updated_at),
    },
    sampleGroup: [
      ["观察窗口", `${shown(sample.window_hours, 0)} 小时`],
      ["消息 / 回答", `${shown(sample.message_count, 0)} / ${shown(sample.answer_count, 0)}`],
      ["回答率（回复 / 消息）", percent(raw.local_answer_ratio)],
      ["活跃时段每小时消息", shown(raw.msgs_per_hour_active)],
    ],
    evidenceHighlights: [],
    evidenceSampling: [
      ["观察窗口", `${shown(sample.window_hours, 0)} 小时`],
      ["消息 / 回答", `${shown(sample.message_count, 0)} / ${shown(sample.answer_count, 0)}`],
    ],
    qualityGroup: [["复读率", percent(raw.repeat_chain_rate)]],
    replyShape: [["平均 / P50 消息长度", `${shown(raw.avg_plain_len, 0)} / ${shown(raw.p50_plain_len, 0)}`]],
    rhythm: [],
    lowSample: false,
    summary: {
      length: "尚未形成稳定长度偏好",
      rhythm: "节奏尚未形成稳定偏好",
    },
  };
}

export function groupExpressionView(
  profile: GroupExpressionProfile | null,
  legacy: LegacyGroupStyleProfile = {},
): GroupExpressionView {
  if (!profile) return legacyView(legacy);
  const aggregate = profile.aggregate;
  const shape = profile.reply_shape;

  const lengthPref = LENGTH_PREF_TEXT[shape.length_pref];
  const contaminationTotal =
    Number(aggregate.contamination_skipped_messages ?? 0) + Number(aggregate.contamination_skipped_answers ?? 0);
  const rhythm = rhythmSlices(shape.rhythm_distribution);

  return {
    meta: {
      windowHours: `${shown(aggregate.window_hours, 0)} 小时`,
      updatedAt: fmtIsoTime(profile.updated_at),
    },
    sampleGroup: [
      ["样本数", shown(aggregate.sample_count, 0)],
      ["消息 / 回答", `${shown(aggregate.message_count, 0)} / ${shown(aggregate.answer_count, 0)}`],
      ["回答率（回复 / 消息）", percent(aggregate.answer_ratio)],
      ["活跃小时", shown(aggregate.active_hour_count, 0)],
      ["活跃时段每小时消息", shown(aggregate.messages_per_active_hour)],
    ],
    evidenceHighlights: [
      ["纳入样本", shown(aggregate.sample_count, 0)],
      ["回答率", percent(aggregate.answer_ratio)],
      ["活跃小时", shown(aggregate.active_hour_count, 0)],
    ],
    evidenceSampling: [
      ["消息 / 回答", `${shown(aggregate.message_count, 0)} / ${shown(aggregate.answer_count, 0)}`],
      ["每活跃小时消息", shown(aggregate.messages_per_active_hour)],
    ],
    qualityGroup: [
      ["复读率", percent(aggregate.repetition_rate)],
      [
        "疑似污染已排除",
        contaminationTotal > 0
          ? `消息 ${shown(aggregate.contamination_skipped_messages, 0)} · 回复 ${shown(aggregate.contamination_skipped_answers, 0)}`
          : "无",
      ],
    ],
    replyShape: [
      ["每条回复段数", `${shown(shape.bubble_count_p50, 0)} ~ ${shown(shape.bubble_count_p90, 0)} 段`],
      [
        "每段字数",
        shape.segment_char_length_p50 === shape.segment_char_length_p90
          ? `约 ${shown(shape.segment_char_length_p50, 0)} 字`
          : `约 ${shown(shape.segment_char_length_p50, 0)} 字，偶尔到 ${shown(shape.segment_char_length_p90, 0)}`,
      ],
      ["整条字数 P50 / P90", `${shown(aggregate.message_length?.p50, 0)} / ${shown(aggregate.message_length?.p90, 0)}`],
    ],
    rhythm,
    lowSample: shape.length_pref === "any",
    summary: {
      length: lengthPref ?? "尚未形成稳定长度偏好",
      rhythm: rhythmSummaryText(rhythm),
    },
  };
}

/** 供摘要使用：节奏以某形态为主。 */
export function rhythmSummaryText(slices: DistSlice[]): string {
  const top = slices[0];
  return top ? `节奏以${top.label}为主（${Math.round(top.ratio * 100)}%）` : "节奏尚未形成稳定偏好";
}
