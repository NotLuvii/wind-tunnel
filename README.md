# Wind Tunnel

Shape a car in clay and watch the air go round it, live. See how much drag it makes, where the drag comes from, and whether the
air lifts the car or presses it down.

**Try it: https://notluvii.github.io/wind-tunnel/**

```
npm install
npm run dev      # the page
npm test         # the airflow against known answers, every shape's score, and the clay
npm run build    # a static site in dist/
```

TypeScript and Vite. The airflow is written in AssemblyScript and compiled to WebAssembly. No server.

## What to try

- Start with the Saloon and look at where its drag comes from. It's nearly all pull from behind, not push on the nose.
- Stretch the tail into a long gentle slope. Then carve it off square and watch the wake come back.
- Load the Track car, carve away its wing, and see what happens to the lift.
- The driver has to fit. If you carve too far, a yellow outline shows what to cover.

## How it works

- **The air** (`wasm/flow.ts`): a lattice Boltzmann simulation on 64,000 cells of 3 cm. Each cell holds nine numbers for how
  much air is heading which way. Every step the air hops one cell, bounces off anything solid, then mixes. Swirls too small for
  the grid are soaked up with a Smagorinsky model.
- **Speed:** four cells are worked out at once with SIMD, in a worker, so the page stays smooth.
- **Drag and lift:** added up from the air that bounces off the clay. The wake never holds still, so the page lets the wind
  settle for 4,000 steps, then averages over 12,000.
- **The clay** (`src/clay.ts`): how full each cell is, from 0 to 1. The brushes change that, and the outline is drawn where it's
  exactly half full.

## Is it right?

The classic check is a round pole in a gentle wind, whose wake swings from side to side at a steady, well-measured rate. The
known figure is about 0.165 (the Strouhal number at a Reynolds number of 100). This tunnel gives 0.18, and a drag about a quarter
high, which is what close walls and a coarse grid do. In a thicker fluid the wake should stop swinging, and it does.

The shapes also come out in the order you'd expect: raindrop, fastback, saloon, brick.

## Known limitations

- **It's a flat slice.** Real air also goes round the sides of a car, so the numbers here are bigger than a real car's, above
  all the lift. Use them to compare shapes with each other.
- The air is thousands of times "thicker" than real air at road speed. Real flow holds on to gentle curves better than this.
- The wheels are only drawn. In a flat slice they'd be a wall that blocked all the air under the car.
- The roof of the tunnel is close, which squeezes the air over tall shapes and makes them score worse.
- Readings move by a few percent from run to run.

## Credits

Typeface: Instrument Sans, SIL Open Font License 1.1.
