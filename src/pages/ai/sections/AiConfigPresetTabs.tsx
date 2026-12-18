import type { LlmUiPreset } from "@/api/console";
import SegTabs from "@/components/SegTabs";

/** A preset represents a combination of draft fields, not an independently saved mode. */
export function matchedPresetId(presets: readonly LlmUiPreset[], draft: Record<string, string>): string {
  const matches = presets.filter((preset) => {
    const values = Object.entries(preset.values ?? {});
    return values.length > 0 && values.every(([name, value]) => draft[name] === value);
  });
  return matches.length === 1 ? matches[0].id : "";
}

export default function AiConfigPresetTabs({
  title, presets, fieldValues, onApply,
}: {
  title: string;
  presets: readonly LlmUiPreset[];
  fieldValues: Record<string, string>;
  onApply: (values: Record<string, string>) => void;
}) {
  const value = matchedPresetId(presets, fieldValues);
  if (!presets.length) return null;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs" role="group" aria-label={`${title}预设`}>
      <span className="shrink-0 text-muted-foreground">快速预设</span>
      <SegTabs
        ariaLabel={`${title}快速预设`}
        tone="inset"
        size="toolbar"
        fullOnNarrow
        activationMode="manual"
        value={value}
        options={presets.map((preset) => ({
          value: preset.id,
          label: preset.label,
          title: preset.description,
        }))}
        onValueChange={(id) => {
          const preset = presets.find((item) => item.id === id);
          if (preset?.values) onApply(preset.values);
        }}
      />
      {!value ? <span className="text-muted-foreground">自定义</span> : null}
    </div>
  );
}
