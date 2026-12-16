import { describe, expect, it } from "vitest";
import { nextPluginOptionIndex } from "./PluginConfigPicker";

describe("plugin picker grid keyboard movement", () => {
  it("travels four directions in a three-column grid", () => {
    expect(nextPluginOptionIndex(4, "ArrowLeft", 9, 3)).toBe(3);
    expect(nextPluginOptionIndex(4, "ArrowRight", 9, 3)).toBe(5);
    expect(nextPluginOptionIndex(4, "ArrowUp", 9, 3)).toBe(1);
    expect(nextPluginOptionIndex(4, "ArrowDown", 9, 3)).toBe(7);
  });

  it("handles incomplete rows and single-column wrapping", () => {
    expect(nextPluginOptionIndex(5, "ArrowDown", 8, 3)).toBe(7);
    expect(nextPluginOptionIndex(2, "ArrowUp", 8, 3)).toBe(5);
    expect(nextPluginOptionIndex(0, "ArrowUp", 4, 1)).toBe(3);
    expect(nextPluginOptionIndex(3, "ArrowDown", 4, 1)).toBe(0);
    expect(nextPluginOptionIndex(1, "ArrowDown", 2, 3)).toBe(0);
  });
});
