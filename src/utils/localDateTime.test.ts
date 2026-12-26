import { describe, expect, it } from "vitest";
import { formatLocalDateTime } from "./localDateTime";

describe("local timestamp presentation", () => {
  it("uses padded hyphen-separated dates and 24-hour local time", () => {
    const date = new Date(2025, 0, 2, 3, 4, 5);
    expect(formatLocalDateTime(date)).toBe("2025-01-02 03:04:05");
    expect(formatLocalDateTime(date, "minutes")).toBe("2025-01-02 03:04");
    expect(formatLocalDateTime(date, "date")).toBe("2025-01-02");
    expect(formatLocalDateTime(date, "month-day")).toBe("01-02");
  });
  it("keeps historical years in compact timestamps and handles invalid dates", () => {
    const year = new Date().getFullYear();
    expect(formatLocalDateTime(new Date(year, 0, 2, 3, 4), "compact")).toBe("01-02 03:04");
    expect(formatLocalDateTime(new Date(year - 1, 0, 2, 3, 4), "compact")).toBe(`${year - 1}-01-02 03:04`);
    expect(formatLocalDateTime(new Date(NaN))).toBe("—");
  });
});
