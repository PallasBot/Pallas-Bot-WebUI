import { describe, expect, it } from "vitest";
import {
  idTagsFromJsonText,
  idTagsToJsonText,
  isIdListField,
  isCompactMobileConfigField,
  isStringListField,
  parsePluginConfigField,
} from "@/utils/pluginConfigFieldModel";
import type { PluginConfigField } from "@/api/console";

function field(partial: Partial<PluginConfigField> & Pick<PluginConfigField, "name" | "kind">): PluginConfigField {
  return {
    description: "",
    default: null,
    current: null,
    ...partial,
  } as PluginConfigField;
}

describe("chip list field helpers", () => {
  it("preserves repeated and zero weights instead of processing them as account IDs", () => {
    const weights = field({ name: "answer_threshold_weights", kind: "json", current: [0, 5, 5] });
    expect(isIdListField(weights)).toBe(false);
    expect(parsePluginConfigField(weights, "[0,5,5]")).toEqual([0, 5, 5]);
    expect(() => parsePluginConfigField(weights, "[0,0,0]")).toThrow();
  });
  it("detects number id lists", () => {
    expect(
      isIdListField(
        field({
          name: "pallas_image_draw_unlimited_group_ids",
          kind: "json",
          current: [123, 456],
          default: [],
        }),
      ),
    ).toBe(true);
    expect(
      isStringListField(
        field({
          name: "pallas_image_draw_unlimited_group_ids",
          kind: "json",
          current: [123, 456],
          default: [],
        }),
      ),
    ).toBe(false);
  });

  it("round-trips id tags json", () => {
    expect(idTagsFromJsonText("[1, 2, 2, 3]")).toEqual(["1", "2", "3"]);
    expect(idTagsToJsonText(["3", "1", "1", "x"])).toBe("[3,1]");
  });
});


describe("mobile config field density", () => {
  it("accepts short binary enums and legacy options but rejects complex controls", () => {
    expect(isCompactMobileConfigField(field({ name: "switch", kind: "enum", options: ["true", "false"] }))).toBe(true);
    expect(isCompactMobileConfigField(field({ name: "switch", kind: "enum", choices: ["true", "false"], choice_labels: { true: "使用一项较长的启用方案" } }))).toBe(false);
    expect(isCompactMobileConfigField(field({ name: "mode", kind: "enum", options: ["1", "2", "3", "4", "5"] }))).toBe(true);
    expect(isCompactMobileConfigField(field({ name: "missing_options", kind: "enum" }))).toBe(false);
    expect(isCompactMobileConfigField(field({ name: "account", kind: "number", ui_widget: "bot_id" }))).toBe(false);
    expect(isCompactMobileConfigField(field({ name: "text", kind: "string" }))).toBe(false);
  });
});
