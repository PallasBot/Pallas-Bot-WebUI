import { expect, it, vi } from "vitest";
import { fetchObservations } from "./agentPlatformApi";
import { fetchSystem } from "./console";
import { consoleOpenapiGet } from "./consoleOpenapiClient";
import { fetchMemoryGraphStats } from "./memoryGraphApi";
import { envelopeData, unwrapConsoleData } from "./envelope";

it.each([{ detail: "拒绝访问" }, { error: "拒绝访问" }, { message: "拒绝访问" }])("rejects failed envelopes with %o", (reason) => {
  const body = { ok: false, data: {}, ...reason };
  expect(() => envelopeData(body)).toThrow("拒绝访问");
  expect(() => unwrapConsoleData(body, "/test")).toThrow("/test: 响应异常：拒绝访问");
});

it("keeps legacy raw payloads and nullable data while strict endpoints require success", () => {
  expect(envelopeData({ items: [] })).toEqual({ items: [] });
  expect(envelopeData({ data: false })).toBe(false);
  expect(unwrapConsoleData({ ok: true, data: null }, "/test")).toBeNull();
  expect(() => envelopeData({ ok: false })).toThrow("request failed");
  expect(() => unwrapConsoleData(undefined, "/test")).toThrow("/test: 响应异常");
});

vi.mock("./http", () => ({
  http: { get: async () => ({ data: { ok: false, error: "读取失败", data: {} } }) },
}));

it("propagates HTTP 200 failures through all four API clients", async () => {
  await expect(fetchSystem()).rejects.toThrow("读取失败");
  await expect(consoleOpenapiGet("/test")).rejects.toThrow("/test: 响应异常：读取失败");
  await expect(fetchMemoryGraphStats({ botId: 1 })).rejects.toThrow("/graph/stats: 响应异常：读取失败");
  await expect(fetchObservations(1, 2)).rejects.toThrow("读取失败");
});
