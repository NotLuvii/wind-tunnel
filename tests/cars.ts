import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { blocks, MODELS, pour } from '../src/clay'
import { measure, open } from '../src/tunnel'

const wasm = readFileSync(new URL('../src/flow.wasm', import.meta.url))
/** Measures shapes just as the page does, and checks them against the marks on the page's drag scale. */
export function check(id: string) {
  it(`${id} scores what its mark on the scale says`, async () => {
    const m = MODELS.find((x) => x.id === id)!, s = await open(wasm); s.shape(blocks(pour(m))); const p = measure(s)
    expect(p.drag).toBeGreaterThan(m.drag * 0.8); expect(p.drag).toBeLessThan(m.drag * 1.2); expect(Math.sign(p.lift)).toBe(Math.sign(m.lift))
    // Push on the front and pull from behind are the bulk of the drag. What's left is the air rubbing along the sides,
    // which counts for more on a thin wing.
    expect(p.front + p.rear).toBeGreaterThan(p.drag * 0.45); expect(p.front + p.rear).toBeLessThan(p.drag * 1.1)
  }, 180000)
}
