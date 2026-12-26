import { describe, expect, it } from 'vitest'
import { blocks, cx, cy, fits, MODELS, outline, pour, TALL, WIDE, work } from '../src/clay'

const area = (l: [number, number][]) => Math.abs(l.reduce((a, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return a + x * v - u * y }, 0)) / 2
describe('the clay', () => {
  it.each(MODELS.filter((m) => m.id !== 'wing').map((m) => [m.name, m] as const))('%s has room for the driver', (_, m) => expect(fits(pour(m))).toBe(true))
  it('knows when the driver is sticking out', () => { const f = pour(MODELS[3]); work(f, 'carve', cx(2.46), cy(1.0), 6); expect(fits(f)).toBe(false) })
  it('draws an outline that holds the same amount of clay', () => {
    for (const m of MODELS) { const f = pour(m), loops = outline(f), cells = f.reduce((a, b) => a + b, 0); expect(Math.abs(loops.reduce((a, l) => a + area(l), 0) - cells) / cells, m.name).toBeLessThan(0.03) }
    expect(outline(pour(MODELS.find((m) => m.id === 'racer')!)).length).toBe(2)
  })
  it('adds, carves and smooths where the brush is, and nowhere else', () => {
    const f = new Float32Array(WIDE * TALL); work(f, 'add', 200, 80, 8); const full = blocks(f).reduce((a, b) => a + b, 0)
    expect(full).toBeGreaterThan(Math.PI * 64 * 0.95); expect(full).toBeLessThan(Math.PI * 64 * 1.05)
    work(f, 'smooth', 100, 80, 8); expect(blocks(f).reduce((a, b) => a + b, 0)).toBe(full); work(f, 'carve', 200, 80, 9); expect(blocks(f).some((v) => v)).toBe(false)
  })
  it('keeps clay out of the way of the wind coming in and going out', () => { const f = new Float32Array(WIDE * TALL); work(f, 'add', 0, 80, 14); work(f, 'add', WIDE, 80, 14); const b = blocks(f); for (let y = 0; y < TALL; y++) { expect(b[y * WIDE + 5]).toBe(0); expect(b[y * WIDE + WIDE - 20]).toBe(0) } })
})
it('the marks are in the order you would expect', () => { const d = Object.fromEntries(MODELS.map((m) => [m.id, m.drag])); expect(d.drop).toBeLessThan(d.coupe); expect(d.coupe).toBeLessThan(d.saloon); expect(d.saloon).toBeLessThan(d.brick) })
