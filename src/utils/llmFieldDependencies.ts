import type { LlmUiDependency } from "@/api/console";

const TRUE_VALUES = new Set(["true", "1", "yes", "on"]);
const FALSE_VALUES = new Set(["false", "0", "no", "off", ""]);

function matchesDependencyValue(raw: string | undefined, expected: string): boolean {
  const actual = String(raw ?? "").trim().toLowerCase();
  const want = String(expected ?? "").trim().toLowerCase();
  if (TRUE_VALUES.has(want)) return TRUE_VALUES.has(actual);
  if (FALSE_VALUES.has(want)) return FALSE_VALUES.has(actual);
  return actual === want;
}

export function llmFieldState(
  fieldName: string,
  fieldValues: Record<string, string>,
  dependencies: readonly LlmUiDependency[] | undefined,
): { disabled: boolean; hidden: boolean } {
  const dep = dependencies?.find((item) => item.field === fieldName);
  if (!dep) return { disabled: false, hidden: false };
  const met = Object.entries(dep.depends_on ?? {}).every(([key, expected]) =>
    matchesDependencyValue(fieldValues[key], expected),
  );
  if (met) return { disabled: false, hidden: false };
  return dep.effect === "hide" ? { disabled: false, hidden: true } : { disabled: true, hidden: false };
}
