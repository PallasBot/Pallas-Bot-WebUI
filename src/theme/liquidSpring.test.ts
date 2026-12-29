import { expect, it } from "vitest";
import {
  MAX_JELLY_STRETCH,
  OVERDRAG_LIMIT,
  POSITION_SPRING,
  jellyStretchFromVelocity,
  rubberBand,
  stepSpring,
} from "./liquidSpring";

it("converges spring cleanly to target without diverging", () => {
  const state = { value: 0, velocity: 0 };
  let settled = false;
  for (let i = 0; i < 120; i++) {
    settled = stepSpring(state, 3, POSITION_SPRING, 1 / 60);
    if (settled) break;
  }
  expect(settled).toBe(true);
  expect(state.value).toBe(3);
  expect(state.velocity).toBe(0);
});

it("applies bounded symmetric rubber-band damping past edges", () => {
  expect(rubberBand(0)).toBe(0);
  const pos = rubberBand(1.5, OVERDRAG_LIMIT);
  const neg = rubberBand(-1.5, OVERDRAG_LIMIT);
  expect(pos).toBeGreaterThan(0);
  expect(pos).toBeLessThan(OVERDRAG_LIMIT);
  expect(neg).toBeCloseTo(-pos, 6);
});

it("clamps velocity-driven jelly stretch to safe maximum", () => {
  expect(jellyStretchFromVelocity(0)).toBe(0);
  expect(jellyStretchFromVelocity(0.5)).toBeGreaterThan(0);
  expect(jellyStretchFromVelocity(10)).toBe(MAX_JELLY_STRETCH);
});
