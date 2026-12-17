import { expect, it } from "vitest";
import { formatPricingRuleSummary } from "./ProviderModelPricing";

it("labels token input and output prices with their unit and omits the all-day default", () => {
  expect(formatPricingRuleSummary({ id: "base", kind: "token", price_in: 1, price_out: 2 }, "CNY"))
    .toBe("输入 CNY 1 · 输出 CNY 2（每百万 Token）");
});

it("keeps cache prices, input limits, per-request pricing and daily ranges explicit", () => {
  expect(formatPricingRuleSummary({
    id: "special", kind: "token", price_in: 0.5, price_out: 1.5,
    cache_price_in: 0.1, input_tokens_min: 1000, input_tokens_max: 8000,
    daily_ranges: [["08:00", "10:00"]],
  }, "USD")).toBe("输入 USD 0.5 · 输出 USD 1.5（每百万 Token） · 缓存读 USD 0.1（每百万 Token） · [1000-8000] · 时段 08:00~10:00");
  expect(formatPricingRuleSummary({ id: "request", kind: "per_request", price_per_request: 0.08 }, "CNY"))
    .toBe("按次 CNY 0.08");
});
