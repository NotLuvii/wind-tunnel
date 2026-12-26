import { CELL, TALL, WIDE } from './clay'
import { make, type Flow } from './flow'

/** Wind speed in cells a step, how runny the air is, and how much the smallest swirls are soaked up. */
export const WIND = 0.1, RUNNY = 0.002, SOAK = 0.22
/** Every shape is scored against the same 1.4 m height, so a smaller car really does score lower. */
const FACE = 0.5 * WIND * WIND * (1.4 / CELL)
/** Steps to let the wind settle round a new shape, then steps to average over, because the wake never holds still. */
export const SETTLE = 4000, MEASURE = 12000
export interface Push { drag: number; lift: number; front: number; rear: number }
export const open = (wasm: BufferSource) => make(wasm, WIDE, TALL, WIND, RUNNY, SOAK)

/** Runs some steps and says how hard the wind pushed, and how much of it was push on the front or pull from behind. */
export function blow(s: Flow, steps: number): Push {
  const p = s.run(steps); let front = 0, rear = 0, still = 0
  // Pressure is counted from the calm air well ahead of the car.
  for (let y = 20; y < 60; y++) still += s.rho[y * WIDE + 25] / 40
  for (let y = 0; y < TALL; y++) for (let i = y * WIDE + 1, end = i + WIDE - 2; i < end; i++) if (!s.solid[i]) { if (s.solid[i + 1]) front += s.rho[i] - still; if (s.solid[i - 1]) rear += still - s.rho[i] }
  return { drag: p.drag / FACE, lift: p.lift / FACE, front: front / 3 / FACE, rear: rear / 3 / FACE }
}
/** Settles, then averages. */
export function measure(s: Flow, settle = SETTLE, steps = MEASURE): Push {
  s.calm(); s.run(settle); const sum = { drag: 0, lift: 0, front: 0, rear: 0 }, times = Math.round(steps / 40)
  for (let k = 0; k < times; k++) { const p = blow(s, 40); for (const key of ['drag', 'lift', 'front', 'rear'] as const) sum[key] += p[key] / times }
  return sum
}
