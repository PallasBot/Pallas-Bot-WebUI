/**
 * Lightweight damped spring & gesture physics for the liquid glass dock lens.
 * Pure functions so spring convergence, rubber-band limits and jelly stretch are unit-testable.
 */

export interface SpringState {
  value: number;
  velocity: number;
}

export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export const POSITION_SPRING: SpringConfig = { stiffness: 460, damping: 34, mass: 0.75 };
export const JELLY_SPRING: SpringConfig = { stiffness: 320, damping: 28, mass: 0.85 };

export const OVERDRAG_LIMIT = 0.24;
export const MAX_JELLY_STRETCH = 0.18;
export const JELLY_ASPECT = 1.35;

/** Smooth rubber-band resistance when dragging past the first or last tab. */
export function rubberBand(overshoot: number, limit = OVERDRAG_LIMIT): number {
  if (overshoot === 0 || limit <= 0) return 0;
  const pull = 1 - 1 / ((Math.abs(overshoot) * 0.55) / limit + 1);
  return limit * pull * Math.sign(overshoot);
}

/** Converts horizontal pointer velocity (px/ms) into a clamped positive jelly stretch factor. */
export function jellyStretchFromVelocity(pxPerMs: number): number {
  const speed = Math.abs(pxPerMs);
  return Math.min(MAX_JELLY_STRETCH, speed * 0.085);
}

/** Semi-implicit Euler spring step with sub-stepping for stability on slow frames. */
export function stepSpring(
  state: SpringState,
  target: number,
  config: SpringConfig,
  dtSeconds: number,
): boolean {
  const clampedDt = Math.min(Math.max(dtSeconds, 0.001), 0.05);
  const substeps = clampedDt > 0.018 ? 2 : 1;
  const h = clampedDt / substeps;
  for (let i = 0; i < substeps; i++) {
    const force = -config.stiffness * (state.value - target) - config.damping * state.velocity;
    const accel = force / config.mass;
    state.velocity += accel * h;
    state.value += state.velocity * h;
  }
  const settled = Math.abs(state.value - target) < 0.0015 && Math.abs(state.velocity) < 0.005;
  if (settled) {
    state.value = target;
    state.velocity = 0;
  }
  return settled;
}
