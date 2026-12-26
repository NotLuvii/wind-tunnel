/** The clay: how full each cell is, from 0 to 1. Half full or more blocks the wind. Lengths are in metres unless they say cells. */
export const WIDE = 400, TALL = 160
/** One cell is 3 cm, the car's nose starts 3 m from the wind, and the road is the bottom of the tunnel. */
export const CELL = 0.03, NOSE = 3
export const cx = (x: number) => (x + NOSE) / CELL, cy = (y: number) => TALL - y / CELL

type P = [number, number]
export interface Model { id: string; name: string; /** Drag and lift as measured by this tunnel over a long run. */ drag: number; lift: number; wheels: boolean; parts: { sharp?: boolean; line: P[] }[] }
const FLOOR = 0.17
export const MODELS: Model[] = [
  { id: 'brick', drag: 1.96, lift: 6.73, name: 'Brick', wheels: true, parts: [{ sharp: true, line: [[0, FLOOR], [4.5, FLOOR], [4.5, 1.42], [0, 1.42]] }] },
  { id: 'van', drag: 2.16, lift: 8.47, name: 'Van', wheels: true, parts: [{ line: [[0.08, FLOOR], [0, 0.45], [0.05, 0.85], [0.5, 1.05], [1.05, 1.75], [1.45, 1.95], [2.6, 2], [4.3, 1.97], [4.62, 1.9], [4.66, 1], [4.62, FLOOR], [2.4, FLOOR]] }] },
  { id: 'wagon', drag: 1.24, lift: 2.56, name: 'Wagon', wheels: true, parts: [{ line: [[0.1, FLOOR], [0, 0.42], [0.12, 0.68], [0.6, 0.83], [1.3, 0.93], [1.95, 1.34], [2.4, 1.44], [3.4, 1.44], [4.2, 1.36], [4.5, 1.05], [4.62, 0.75], [4.58, 0.35], [4.45, FLOOR], [2.4, FLOOR]] }] },
  { id: 'saloon', drag: 1.3, lift: 2.46, name: 'Saloon', wheels: true, parts: [{ line: [[0.1, FLOOR], [0, 0.42], [0.12, 0.66], [0.6, 0.81], [1.3, 0.92], [1.95, 1.32], [2.4, 1.41], [2.9, 1.38], [3.65, 1.02], [4.2, 0.98], [4.6, 0.95], [4.66, 0.7], [4.55, 0.32], [4.4, FLOOR], [2.4, FLOOR]] }] },
  { id: 'coupe', drag: 1.1, lift: 0.94, name: 'Fastback', wheels: true, parts: [{ line: [[0.12, FLOOR], [0, 0.36], [0.14, 0.55], [0.65, 0.71], [1.3, 0.84], [1.95, 1.17], [2.35, 1.24], [2.8, 1.21], [3.6, 0.99], [4.3, 0.77], [4.5, 0.66], [4.46, 0.4], [4.2, 0.24], [3.7, FLOOR], [2.2, FLOOR]] }] },
  { id: 'racer', drag: 0.97, lift: 0.63, name: 'Track car', wheels: true, parts: [
    { line: [[0, 0.1], [0.02, 0.2], [0.6, 0.52], [1.3, 0.76], [1.9, 1.08], [2.3, 1.13], [2.8, 1.07], [3.6, 0.85], [4.3, 0.75], [4.45, 0.66], [4.42, 0.5], [3.9, 0.26], [3.4, 0.12], [2, 0.1]] },
    { line: wing(3.95, 1.2, 0.62, 14, 0.12, true) }] },
  { id: 'drop', drag: 0.93, lift: 1.71, name: 'Raindrop', wheels: false, parts: [{ line: [[0.02, 0.6], [0.25, 0.95], [0.8, 1.2], [1.5, 1.3], [2.3, 1.22], [3.3, 0.96], [4.4, 0.7], [5.1, 0.57], [4.4, 0.46], [3.3, 0.36], [2.2, 0.27], [1.2, 0.26], [0.45, 0.36]] }] },
  { id: 'wing', drag: 0.64, lift: -2.0, name: 'Rear wing', wheels: false, parts: [{ line: wing(1, 1.4, 2.4, 12, 0.13, true) }] },
]
/** An aerofoil from its nose at (x, y): its length, how far it tilts in degrees, how thick, and whether it's fitted upside down. */
function wing(x: number, y: number, chord: number, tilt: number, thick: number, flip: boolean): P[] {
  const pts: P[] = [], t = (tilt * Math.PI) / 180, s = flip ? -1 : 1
  const at = (u: number, side: number): P => {
    const half = 5 * thick * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) + 0.01, camber = 0.28 * u * (1 - u), a = u * chord, b = s * (camber + side * half) * chord
    // Tail up when it's upside down, so it throws the air upwards and gets pushed down.
    return [x + a * Math.cos(t) + s * b * Math.sin(t), y - s * a * Math.sin(t) + b * Math.cos(t)]
  }
  for (const u of [0, 0.03, 0.1, 0.25, 0.45, 0.7, 1]) pts.push(at(u, 1))
  for (const u of [1, 0.7, 0.45, 0.25, 0.1, 0.03]) pts.push(at(u, -1))
  return pts
}
/** Rounds a closed outline off with a curve through every point. */
function round(p: P[]): P[] {
  const out: P[] = [], n = p.length
  for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n]
    for (let k = 0; k < 8; k++) { const t = k / 8, m = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3); out.push([m(0), m(1)]) } }
  return out
}
/** Pours a model into the grid. */
export function pour(m: Model): Float32Array {
  const f = new Float32Array(WIDE * TALL)
  for (const { line, sharp } of m.parts) {
    const p = (sharp ? line : round(line)).map(([x, y]) => [cx(x), cy(y)]), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), left = Math.min(...xs), right = Math.max(...xs), hi = Math.min(...ys), lo = Math.max(...ys)
    for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) {
      let hit = 0
      if (y + 1 < hi || y > lo || x + 1 < left || x > right) continue
      for (let a = 0; a < 16; a++) { const px = x + (a % 4) / 4 + 0.125, py = y + (a >> 2) / 4 + 0.125; let inside = false
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > py !== p[j][1] > py && px < ((p[j][0] - p[i][0]) * (py - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside
        if (inside) hit++ }
      const i = y * WIDE + x; f[i] = Math.max(f[i], hit / 16)
    }
  }
  return f
}
export const blocks = (f: Float32Array) => Uint8Array.from(f, (v) => (v >= 0.5 ? 1 : 0))

/** Someone sitting in the car: strokes with a radius. Clay has to cover all of them for a run to count. */
export const DRIVER: { from: P; to: P; r: number }[] = [{ from: [1.35, 0.5], to: [2.15, 0.42], r: 0.1 }, { from: [2.2, 0.44], to: [2.42, 0.74], r: 0.16 }, { from: [2.46, 0.92], to: [2.46, 0.92], r: 0.12 }]
const seat: number[] = []
for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) for (const { from: [ax, ay], to: [bx, by], r } of DRIVER) {
  const px = (x + 0.5) * CELL - NOSE, py = (TALL - y - 0.5) * CELL, dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)))
  if (Math.hypot(px - ax - dx * t, py - ay - dy * t) < r) { seat.push(y * WIDE + x); break }
}
export const fits = (f: Float32Array) => seat.every((i) => f[i] >= 0.5)

/** Works the clay with a round brush, in cells. Adding and carving are soft at the edge; smoothing evens out bumps. */
export function work(f: Float32Array, tool: 'add' | 'carve' | 'smooth', x: number, y: number, r: number): void {
  const before = tool === 'smooth' ? f.slice() : f
  for (let j = Math.max(1, Math.floor(y - r - 1)); j <= Math.min(TALL - 2, y + r + 1); j++) for (let i = Math.max(12, Math.floor(x - r - 1)); i <= Math.min(WIDE - 40, x + r + 1); i++) {
    const at = j * WIDE + i, d = Math.hypot(i + 0.5 - x, j + 0.5 - y), much = Math.max(0, Math.min(1, r - d + 0.5))
    if (!much) continue
    if (tool === 'add') f[at] = Math.max(f[at], much)
    else if (tool === 'carve') f[at] = Math.min(f[at], 1 - much)
    else { let sum = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) sum += before[Math.max(0, Math.min(TALL - 1, j + a)) * WIDE + i + b]; f[at] += (sum / 25 - f[at]) * Math.min(1, much) }
  }
}
/** The clay's outline, as closed loops in cells, found where it's exactly half full. */
export function outline(f: Float32Array): P[][] {
  // Cell centres are the corners of the squares being checked. Each square adds up to two short lines, clay on their right.
  const next = new Map<number, number>(), spot = new Map<number, P>(), v = (x: number, y: number) => (x < 0 || y < 0 || x >= WIDE || y >= TALL ? 0 : f[y * WIDE + x]), W1 = WIDE + 2
  for (let y = -1; y < TALL; y++) for (let x = -1; x < WIDE; x++) {
    const a = v(x, y), b = v(x + 1, y), c = v(x + 1, y + 1), d = v(x, y + 1), kind = (a >= 0.5 ? 1 : 0) | (b >= 0.5 ? 2 : 0) | (c >= 0.5 ? 4 : 0) | (d >= 0.5 ? 8 : 0)
    if (kind === 0 || kind === 15) continue
    const at = (p: number, q: number) => (0.5 - p) / (q - p), id = (X: number, Y: number, down: number) => ((Y + 1) * W1 + X + 1) * 2 + down
    const top = () => { const k = id(x, y, 0); spot.set(k, [x + 0.5 + at(a, b), y + 0.5]); return k }, bottom = () => { const k = id(x, y + 1, 0); spot.set(k, [x + 0.5 + at(d, c), y + 1.5]); return k }
    const left = () => { const k = id(x, y, 1); spot.set(k, [x + 0.5, y + 0.5 + at(a, d)]); return k }, right = () => { const k = id(x + 1, y, 1); spot.set(k, [x + 1.5, y + 0.5 + at(b, c)]); return k }
    const go = (p: number, q: number) => next.set(p, q)
    switch (kind) {
      case 1: go(top(), left()); break; case 2: go(right(), top()); break; case 3: go(right(), left()); break; case 4: go(bottom(), right()); break
      case 5: go(top(), left()); go(bottom(), right()); break; case 6: go(bottom(), top()); break; case 7: go(bottom(), left()); break; case 8: go(left(), bottom()); break
      case 9: go(top(), bottom()); break; case 10: go(right(), top()); go(left(), bottom()); break; case 11: go(right(), bottom()); break; case 12: go(left(), right()); break
      case 13: go(top(), right()); break; case 14: go(left(), top()); break
    }
  }
  const loops: P[][] = []
  for (const start of [...next.keys()]) { if (!next.has(start)) continue; const loop: P[] = []; let k: number | undefined = start; while (k !== undefined && next.has(k)) { loop.push(spot.get(k)!); const to: number = next.get(k)!; next.delete(k); k = to } if (loop.length > 5) loops.push(loop) }
  return loops
}
