// The airflow sum itself, in AssemblyScript so it compiles to WebAssembly and handles four cells at a time. See src/flow.ts.
// Directions: rest, E, N, W, S, NE, NW, SW, SE. Rows are counted downwards, so "N" is one row less.
const CX: StaticArray<i32> = [0, 1, 0, -1, 0, 1, -1, -1, 1], CY: StaticArray<i32> = [0, 0, -1, 0, 1, -1, -1, 1, 1], BACK: StaticArray<i32> = [0, 3, 4, 1, 2, 7, 8, 5, 6]
const W: StaticArray<f32> = [4.0 / 9.0, 1.0 / 9.0, 1.0 / 9.0, 1.0 / 9.0, 1.0 / 9.0, 1.0 / 36.0, 1.0 / 36.0, 1.0 / 36.0, 1.0 / 36.0]
const got = new StaticArray<f32>(9)

let w: i32 = 0, h: i32 = 0, n: i32 = 0, wind: f32 = 0, nu: f32 = 0, smooth: f32 = 0, now: usize = 0, next: usize = 0
let solidAt: usize = 0, uxAt: usize = 0, uyAt: usize = 0, rhoAt: usize = 0, listAt: usize = 0, listed: i32 = 0
let dragSum: f64 = 0, liftSum: f64 = 0

export function solid(): usize { return solidAt }
export function ux(): usize { return uxAt }
export function uy(): usize { return uyAt }
export function rho(): usize { return rhoAt }
export function drag(): f64 { return dragSum }
export function lift(): f64 { return liftSum }

@inline function even(k: i32, r: f32, u: f32, v: f32): f32 { const c = <f32>CX[k] * u + <f32>CY[k] * v; return W[k] * r * (<f32>1 + <f32>3 * c + <f32>4.5 * c * c - <f32>1.5 * (u * u + v * v)) }
// Each direction's grid starts a little further along than the last, so they don't all fight for the same cache lines.
@inline function grid(base: usize, k: i32): usize { return base + <usize>k * ((<usize>n << 2) + 1088) }

export function setup(width: i32, height: i32, speed: f32, runny: f32, soak: f32): void {
  w = width; h = height; n = w * h; wind = speed; nu = runny; smooth = soak
  const set: usize = 9 * ((<usize>n << 2) + 1088)
  let at: usize = (__heap_base + 15) & ~15; const need = at + 2 * set + <usize>n * 17 + 256
  const pages = <i32>((need + 0xffff) >>> 16) - memory.size(); if (pages > 0) memory.grow(pages)
  now = at; at += set; next = at; at += set; uxAt = at; at += <usize>n << 2; uyAt = at; at += <usize>n << 2; rhoAt = at; at += <usize>n << 2; listAt = at; at += <usize>n << 2; solidAt = at
  memory.fill(solidAt, 0, n); neighbours(); calm()
}
export function calm(): void {
  for (let k = 0; k < 9; k++) { const e = even(k, 1, wind, 0), a = grid(now, k), b = grid(next, k); for (let i = 0; i < n; i++) { store<f32>(a + (<usize>i << 2), e); store<f32>(b + (<usize>i << 2), e) } }
  for (let i = 0; i < n; i++) { store<f32>(uxAt + (<usize>i << 2), wind); store<f32>(uyAt + (<usize>i << 2), 0); store<f32>(rhoAt + (<usize>i << 2), 1) }
}
/** Fills one cell with still air. */
export function still(i: i32): void { for (let k = 0; k < 9; k++) store<f32>(grid(now, k) + (<usize>i << 2), W[k]) }
/** Lists the cells that need care: at the edge of the tunnel, beside the shape, or inside it. */
export function neighbours(): void {
  listed = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let near = x == 0 || y == 0 || x == w - 1 || y == h - 1 || load<u8>(solidAt + i) != 0
    if (!near) for (let k = 1; k < 9; k++) if (load<u8>(solidAt + i + CY[k] * w + CX[k])) { near = true; break }
    if (near) { store<i32>(listAt + (<usize>listed << 2), i); listed++ }
  }
}

@inline function s(x: f32): v128 { return f32x4.splat(x) }
@inline function add(a: v128, b: v128): v128 { return f32x4.add(a, b) }
@inline function sub(a: v128, b: v128): v128 { return f32x4.sub(a, b) }
@inline function mul(a: v128, b: v128): v128 { return f32x4.mul(a, b) }

/** Relaxes four cells towards an even mix and stores them from cell `i`. `one` means only the first of the four counts. */
@inline function mix(i: i32, a0: v128, a1: v128, a2: v128, a3: v128, a4: v128, a5: v128, a6: v128, a7: v128, a8: v128, one: bool,
  o0_: usize, o1_: usize, o2_: usize, o3_: usize, o4_: usize, o5_: usize, o6_: usize, o7_: usize, o8_: usize, uA: usize, vA: usize, rA: usize, tau: f32, soak: f32): void {
  const r = add(add(add(add(a0, a1), add(a2, a3)), add(add(a4, a5), add(a6, a7))), a8), per = f32x4.div(s(1), r)
  // The speed is held under about half that of sound, so a knife-edge of clay can't make the sum run away.
  const u = f32x4.max(s(-0.3), f32x4.min(s(0.3), mul(sub(add(add(a1, a5), a8), add(add(a3, a6), a7)), per))), v = f32x4.max(s(-0.3), f32x4.min(s(0.3), mul(sub(add(add(a4, a7), a8), add(add(a2, a5), a6)), per)))
  const uu = mul(s(4.5), mul(u, u)), vv = mul(s(4.5), mul(v, v)), q = sub(s(1), mul(add(uu, vv), s(1.0 / 3.0))), r9 = mul(r, s(1.0 / 9.0)), r36 = mul(r, s(1.0 / 36.0))
  const p = sub(u, v), m = add(u, v), pp = add(q, mul(s(4.5), mul(p, p))), mm = add(q, mul(s(4.5), mul(m, m))), u3 = mul(s(3), u), v3 = mul(s(3), v), p3 = mul(s(3), p), m3 = mul(s(3), m)
  const e1 = mul(r9, add(add(q, uu), u3)), e3 = mul(r9, sub(add(q, uu), u3)), e4 = mul(r9, add(add(q, vv), v3)), e2 = mul(r9, sub(add(q, vv), v3))
  const e5 = mul(r36, add(pp, p3)), e7 = mul(r36, sub(pp, p3)), e8 = mul(r36, add(mm, m3)), e6 = mul(r36, sub(mm, m3))
  // How hard the air is being sheared here decides how much extra mixing it needs (Smagorinsky).
  const n5 = sub(a5, e5), n6 = sub(a6, e6), n7 = sub(a7, e7), n8 = sub(a8, e8), d = add(add(n5, n6), add(n7, n8))
  const xx = add(add(sub(a1, e1), sub(a3, e3)), d), yy = add(add(sub(a2, e2), sub(a4, e4)), d), xy = sub(add(n6, n8), add(n5, n7))
  const shear = f32x4.sqrt(add(add(mul(xx, xx), mul(yy, yy)), mul(s(2), mul(xy, xy))))
  const o = f32x4.div(s(2), add(s(tau), f32x4.sqrt(add(s(tau * tau), mul(mul(s(soak), shear), per))))), t = sub(s(1), o), o4 = mul(mul(s(4), r9), q)
  const at = <usize>i << 2
  if (one) {
    store<f32>(uA + at, f32x4.extract_lane(u, 0)); store<f32>(vA + at, f32x4.extract_lane(v, 0)); store<f32>(rA + at, f32x4.extract_lane(r, 0))
    store<f32>(o0_ + at, f32x4.extract_lane(add(mul(t, a0), mul(o, o4)), 0)); store<f32>(o1_ + at, f32x4.extract_lane(add(mul(t, a1), mul(o, e1)), 0)); store<f32>(o2_ + at, f32x4.extract_lane(add(mul(t, a2), mul(o, e2)), 0))
    store<f32>(o3_ + at, f32x4.extract_lane(add(mul(t, a3), mul(o, e3)), 0)); store<f32>(o4_ + at, f32x4.extract_lane(add(mul(t, a4), mul(o, e4)), 0)); store<f32>(o5_ + at, f32x4.extract_lane(add(mul(t, a5), mul(o, e5)), 0))
    store<f32>(o6_ + at, f32x4.extract_lane(add(mul(t, a6), mul(o, e6)), 0)); store<f32>(o7_ + at, f32x4.extract_lane(add(mul(t, a7), mul(o, e7)), 0)); store<f32>(o8_ + at, f32x4.extract_lane(add(mul(t, a8), mul(o, e8)), 0))
  } else {
    v128.store(uA + at, u); v128.store(vA + at, v); v128.store(rA + at, r)
    v128.store(o0_ + at, add(mul(t, a0), mul(o, o4))); v128.store(o1_ + at, add(mul(t, a1), mul(o, e1))); v128.store(o2_ + at, add(mul(t, a2), mul(o, e2)))
    v128.store(o3_ + at, add(mul(t, a3), mul(o, e3))); v128.store(o4_ + at, add(mul(t, a4), mul(o, e4))); v128.store(o5_ + at, add(mul(t, a5), mul(o, e5)))
    v128.store(o6_ + at, add(mul(t, a6), mul(o, e6))); v128.store(o7_ + at, add(mul(t, a7), mul(o, e7))); v128.store(o8_ + at, add(mul(t, a8), mul(o, e8)))
  }
}
/** Where each direction's air comes from, and where it's written, for the step being run. */
const out = memory.data(36), src = memory.data(36)
@inline function aim(): void { for (let k = 0; k < 9; k++) { store<usize>(out + (<usize>k << 2), grid(next, k)); store<usize>(src + (<usize>k << 2), grid(now, k) - (<usize>(CY[k] * w + CX[k]) << 2)) } }

/** Runs `times` steps. */
export function run(times: i32): void {
  const tau: f32 = <f32>3 * nu + <f32>0.5, soak: f32 = <f32>25.455844 * smooth * smooth, uA = uxAt, vA = uyAt, rA = rhoAt, wide = w, tall = h
  for (let z = 0; z < times; z++) {
    aim()
    const o0 = load<usize>(out, 0), i0 = load<usize>(src, 0), o1 = load<usize>(out, 4), i1 = load<usize>(src, 4), o2 = load<usize>(out, 8), i2 = load<usize>(src, 8), o3 = load<usize>(out, 12), i3 = load<usize>(src, 12), o4 = load<usize>(out, 16), i4 = load<usize>(src, 16), o5 = load<usize>(out, 20), i5 = load<usize>(src, 20), o6 = load<usize>(out, 24), i6 = load<usize>(src, 24), o7 = load<usize>(out, 28), i7 = load<usize>(src, 28), o8 = load<usize>(out, 32), i8 = load<usize>(src, 32)
    // First treat every cell as open air, four at a time...
    for (let y = 1; y < tall - 1; y++) for (let i = y * wide, end = i + wide; i < end; i += 4) {
      const at = <usize>i << 2
      mix(i, v128.load(i0 + at), v128.load(i1 + at), v128.load(i2 + at), v128.load(i3 + at), v128.load(i4 + at), v128.load(i5 + at), v128.load(i6 + at), v128.load(i7 + at), v128.load(i8 + at), false,
        o0, o1, o2, o3, o4, o5, o6, o7, o8, uA, vA, rA, tau, soak)
    }
    // ...then redo the ones by a wall, where air bounces straight back. That push is the drag and lift.
    let dx: f64 = 0, dy: f64 = 0
    for (let j = 0; j < listed; j++) {
      const i = load<i32>(listAt + (<usize>j << 2)), y = i / w, x = i - y * w
      if (load<u8>(solidAt + i)) { store<f32>(uxAt + (<usize>i << 2), 0); store<f32>(uyAt + (<usize>i << 2), 0); store<f32>(rhoAt + (<usize>i << 2), 1); for (let k = 0; k < 9; k++) store<f32>(grid(next, k) + (<usize>i << 2), W[k]); continue }
      const own = x == w - 1 ? i - 1 : i // On the right, the wind leaves as it pleases: copy the cell before.
      for (let k = 0; k < 9; k++) {
        const yf = y - CY[k], from = own - CY[k] * w - CX[k]
        if (x == 0) got[k] = even(k, 1, wind, 0) // On the left, it arrives at a set speed.
        else if (yf < 0 || yf >= h) got[k] = load<f32>(grid(now, BACK[k]) + (<usize>own << 2)) + <f32>6 * W[k] * <f32>CX[k] * wind // The road and roof move with it.
        else if (load<u8>(solidAt + from)) { const b = load<f32>(grid(now, BACK[k]) + (<usize>own << 2)); got[k] = b; if (own == i) { dx -= 2 * <f64>b * CX[k]; dy -= 2 * <f64>b * CY[k] } }
        else got[k] = load<f32>(grid(now, k) + (<usize>from << 2))
      }
      // Leaving air drifts back to normal pressure. Gently, because a firm fix would echo pressure waves back up the tunnel.
      if (x == w - 1) { let r: f32 = 0; for (let k = 0; k < 9; k++) r += got[k]; for (let k = 0; k < 9; k++) got[k] *= <f32>1 + <f32>0.01 * (<f32>1 - r) }
      mix(i, s(got[0]), s(got[1]), s(got[2]), s(got[3]), s(got[4]), s(got[5]), s(got[6]), s(got[7]), s(got[8]), true,
        o0, o1, o2, o3, o4, o5, o6, o7, o8, uA, vA, rA, tau, soak)
    }
    dragSum += dx; liftSum -= dy
    const swap = now; now = next; next = swap
  }
}
/** Zeroes the running totals of drag and lift. */
export function tare(): void { dragSum = 0; liftSum = 0 }
