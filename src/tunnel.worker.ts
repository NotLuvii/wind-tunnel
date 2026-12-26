import wasmUrl from './flow.wasm?url'
import { blow, open } from './tunnel'

/** What the page asks for: a new shape, or as many steps as fit in some milliseconds. */
export type Ask = { shape: Uint8Array; fresh: boolean } | { go: number }
export interface Frame { ux: Float32Array; uy: Float32Array; rho: Float32Array; steps: number; drag: number; lift: number; front: number; rear: number; restarted: boolean }
const ready = fetch(wasmUrl).then((r) => r.arrayBuffer()).then(open)
let cost = 1 // milliseconds a step, learnt as it runs
onmessage = async (e: MessageEvent<Ask>) => {
  const s = await ready
  if ('shape' in e.data) { s.shape(e.data.shape); if (e.data.fresh) s.calm(); return }
  const steps = Math.max(4, Math.min(64, Math.round(e.data.go / cost / 4) * 4)), t = performance.now(), p = blow(s, steps)
  cost += ((performance.now() - t) / steps - cost) * 0.2
  const restarted = !Number.isFinite(p.drag); if (restarted) s.calm()
  const f: Frame = { ux: s.ux.slice(), uy: s.uy.slice(), rho: s.rho.slice(), steps, ...p, restarted }
  postMessage(f, { transfer: [f.ux.buffer, f.uy.buffer, f.rho.buffer] })
}
