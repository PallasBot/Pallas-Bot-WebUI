const segmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("zh", { granularity: "grapheme" })
  : undefined;

export default function PromptCharacterCount({ id, value }: { id: string; value: string }) {
  let count = 0;
  if (segmenter) {
    for (const { segment } of segmenter.segment(value)) {
      if (/\S/u.test(segment)) count++;
    }
  } else {
    for (const char of value) if (/\S/u.test(char)) count++;
  }
  return <span id={id} className="block text-right text-xs tabular-nums text-muted-foreground" title="不含空格和换行">
    {count.toLocaleString("zh-CN")} 字
  </span>;
}
