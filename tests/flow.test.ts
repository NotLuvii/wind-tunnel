import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { make } from '../src/flow'

const wasm = readFileSync(new URL('../src/flow.wasm', import.meta.url))

/** Runs the wind past a round pole and reports how hard it pushes and how often the wake swings. */
async function pole(re: number, d = 16) {
  const w = 260, h = 200, wind = 0.1, s = await make(wasm, w, h, wind, (wind * d) / re, 0), solid = new Uint8Array(w * h), cy = h / 2 + 0.7
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - 60, y - cy) < d / 2) solid[y * w + x] = 1
  s.shape(solid)
  const lift: number[] = []; let drag = 0
  s.run(5000); for (let k = 0; k < 6000; k++) { const p = s.run(1); lift.push(p.lift); drag += p.drag }
  const n = lift.length, mean = lift.reduce((a, b) => a + b) / n, up: number[] = [], q = 0.5 * wind * wind * d
  for (let k = 1; k < n; k++) if (lift[k - 1] < mean && lift[k] >= mean) up.push(k)
  return { drag: drag / n / q, rate: up.length > 2 ? (((up.length - 1) / (up[up.length - 1] - up[0])) * d) / wind : 0, swing: (Math.max(...lift) - Math.min(...lift)) / 2 / q, lift: mean / q }
}
it('a round pole in a gentle wind sheds swirls at the known rate', async () => {
  // Measured in real tunnels at Reynolds number 100: a rate near 0.165 and a drag near 1.35. Walls this close and a grid
  // this coarse push both up, the drag by about a quarter.
  const p = await pole(100)
  expect(p.rate).toBeGreaterThan(0.155); expect(p.rate).toBeLessThan(0.195)
  expect(p.drag).toBeGreaterThan(1.25); expect(p.drag).toBeLessThan(1.8); expect(Math.abs(p.lift)).toBeLessThan(0.1)
})
it('in syrup the wake stays still', async () => { expect((await pole(25)).swing).toBeLessThan(0.01) })
