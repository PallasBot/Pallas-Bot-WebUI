// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  buildCapsuleRefractionMap,
  readLiquidRefraction,
  subscribeLiquidRefraction,
  syncLiquidRefractionFilter,
  writeLiquidRefraction,
} from "./liquidRefraction";

beforeEach(() => {
  localStorage.clear();
  syncLiquidRefractionFilter(false);
});

afterEach(() => {
  syncLiquidRefractionFilter(false);
});

it("keeps capsule interior neutral and bends displacement vectors along edges", () => {
  const map = buildCapsuleRefractionMap(200, 60, 24, 12, 0.5);
  expect(map.width).toBe(100);
  expect(map.height).toBe(30);
  const centerIdx = (Math.floor(map.height / 2) * map.width + Math.floor(map.width / 2)) * 4;
  expect(map.data[centerIdx]).toBe(128);
  expect(map.data[centerIdx + 1]).toBe(128);
  expect(map.data[centerIdx + 3]).toBe(255);
  const topEdgeIdx = Math.floor(map.width / 2) * 4;
  expect(map.data[topEdgeIdx + 1]).toBeGreaterThan(128);
});

it("persists local refraction toggle and notifies subscribers", () => {
  let calls = 0;
  const unsubscribe = subscribeLiquidRefraction(() => {
    calls += 1;
  });
  expect(readLiquidRefraction()).toBe(false);
  writeLiquidRefraction(true);
  expect(readLiquidRefraction()).toBe(true);
  writeLiquidRefraction(false);
  expect(readLiquidRefraction()).toBe(false);
  expect(calls).toBe(2);
  unsubscribe();
});
