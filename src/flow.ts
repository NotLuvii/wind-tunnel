/**
 * Air as a grid of tiny parcels (lattice Boltzmann, D2Q9). Each cell holds nine numbers: how much air is moving in each of nine
 * directions. Every step they hop to the next cell, bouncing off anything solid, then relax towards an even mix. Drag and lift
 * are the push of the air that bounced. The sum itself is in wasm/flow.ts. Units here are cells and steps.
 */
interface Core {
  memory: WebAssembly.Memory
  setup(w: number, h: number, wind: number, nu: number, smooth: number): void; calm(): void; still(i: number): void; neighbours(): void; run(times: number): void; tare(): void
  solid(): number; ux(): number; uy(): number; rho(): number; drag(): number; lift(): number
}
export interface Flow {
  w: number; h: number; wind: number
  /** Speed along and down, and how squeezed the air is (1 is normal). */
  ux: Float32Array; uy: Float32Array; rho: Float32Array
  solid: Uint8Array
  /** Swaps the shape without stopping the wind. */
  shape(solid: ArrayLike<number>): void
  /** Starts the wind afresh, already at full speed. */
  calm(): void
  /** Runs some steps and gives the average push on the shape: with the wind, and up. */
  run(times: number): { drag: number; lift: number }
}

/** `nu` is how runny the air is. `smooth` soaks up swirls too small for the grid; 0 turns that off. */
export async function make(wasm: BufferSource, w: number, h: number, wind: number, nu: number, smooth = 0.14): Promise<Flow> {
  const { instance } = await WebAssembly.instantiate(wasm, { env: { abort: () => { throw new Error('The airflow sum stopped') } } }), c = instance.exports as unknown as Core
  // Four cells are handled at once, so the last few of a row must not spill past its end.
  if (w % 4) throw new Error('The width must divide by 4')
  c.setup(w, h, wind, nu, smooth)
  const n = w * h, b = c.memory.buffer, solid = new Uint8Array(b, c.solid(), n)
  return {
    w, h, wind, solid, ux: new Float32Array(b, c.ux(), n), uy: new Float32Array(b, c.uy(), n), rho: new Float32Array(b, c.rho(), n),
    shape(next) { for (let i = 0; i < n; i++) if (solid[i] && !next[i]) c.still(i); solid.set(next); c.neighbours() },
    calm: () => c.calm(),
    // In small batches, so the browser can switch to its faster compiled version part-way.
    run(times) { c.tare(); for (let left = times; left > 0; left -= 8) c.run(Math.min(8, left)); return { drag: c.drag() / times, lift: c.lift() / times } },
  }
}
