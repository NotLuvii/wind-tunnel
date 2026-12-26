import '@fontsource-variable/instrument-sans/index.css'
import './style.css'
import { blocks, cx, cy, DRIVER, fits, MODELS, outline, pour, TALL, WIDE, work, type Model } from './clay'
import { MEASURE, SETTLE, WIND } from './tunnel'
import type { Ask, Frame } from './tunnel.worker'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const air = $<HTMLCanvasElement>('air'), g = air.getContext('2d')!, worker = new Worker(new URL('./tunnel.worker.ts', import.meta.url), { type: 'module' })
const ask = (a: Ask) => worker.postMessage(a)
const CLAY = '#b4683a', RED = [209, 52, 40], BLUE = [28, 92, 201], AIR = [226, 231, 235]

let model: Model = MODELS[3], clay = pour(model), path = new Path2D(), past: Float32Array[] = [], fit = true
let tool: 'add' | 'carve' | 'smooth' = 'add', size = 6, view: 'pressure' | 'speed' = 'pressure', paused = false, touched = false
let ux: Float32Array = new Float32Array(WIDE * TALL).fill(WIND), uy: Float32Array = new Float32Array(WIDE * TALL), rho: Float32Array = new Float32Array(WIDE * TALL).fill(1), waiting = false
let done = 0, settled = false, sum = { drag: 0, lift: 0, front: 0, rear: 0 }, road = 0

/* The part of the tunnel on show, in cells, and how it maps to the screen. Phones get a closer view. */
let see = { x: 40, y: 16, w: 350, h: 144 }, k = 1, dpr = 1
function resize() {
  const wide = air.clientWidth, small = wide < 620; dpr = Math.min(2, devicePixelRatio || 1)
  see = small ? { x: 78, y: 40, w: 205, h: 120 } : { x: 34, y: 14, w: 356, h: 146 }
  // Keep the road in view and let the width decide the scale.
  k = wide / see.w; const tall = Math.min(see.h, Math.max(90, (innerHeight * 0.58) / k)); see.y = TALL - tall; see.h = tall
  air.style.height = `${tall * k}px`; air.width = Math.round(wide * dpr); air.height = Math.round(tall * k * dpr); draw()
}

/* Smoke: threads let out by a rake at the front, each a string of puffs that the wind carries off. */
const THREADS = 26, GAP = 10
interface Puff { x: number; y: number }
const smoke: Puff[][] = Array.from({ length: THREADS }, () => []); let since = 0
const rakeY = (i: number) => TALL - 2.5 - (i ** 1.12 * (TALL - 26)) / (THREADS - 1) ** 1.12
const at = (f: Float32Array, x: number, y: number) => { const X = Math.max(0, Math.min(WIDE - 2, x - 0.5)), Y = Math.max(0, Math.min(TALL - 2, y - 0.5)), i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, o = j * WIDE + i; return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + WIDE] * (1 - a) + f[o + WIDE + 1] * a) * b }
function blowSmoke(steps: number) {
  since += steps; const fresh = since >= GAP; if (fresh) since = 0
  smoke.forEach((thread, i) => {
    if (fresh) thread.unshift({ x: 26, y: rakeY(i) })
    for (const p of thread) { const u = at(ux, p.x, p.y), v = at(uy, p.x, p.y), mx = p.x + (u * steps) / 2, my = p.y + (v * steps) / 2; p.x += at(ux, mx, my) * steps; p.y = Math.min(TALL - 0.6, p.y + at(uy, mx, my) * steps) }
    while (thread.length && (thread[thread.length - 1].x > WIDE - 3 || thread.length > 620)) thread.pop()
  })
}

const image = document.createElement('canvas'); image.width = WIDE; image.height = TALL
const ig = image.getContext('2d')!, pixels = ig.createImageData(WIDE, TALL), dots = new Uint32Array(pixels.data.buffer), shown = new Float32Array(WIDE * TALL)
/** Colours for readings from -2.4 to 2.4, worked out once. */
const colours = (of: (v: number) => [number[], number]) => Uint32Array.from({ length: 512 }, (_, n) => { const [c, t] = of(n / 106.5 - 2.4), m = (i: number) => Math.round(AIR[i] + (c[i] - AIR[i]) * t); return (255 << 24) | (m(2) << 16) | (m(1) << 8) | m(0) })
const PRESSURE = colours((v) => [v > 0 ? RED : BLUE, Math.min(1, Math.abs(v) / (v > 0 ? 1.1 : 2.2)) ** 0.8 * 0.92])
const SPEED = colours((v) => [v > 1 ? [240, 158, 20] : [52, 66, 92], Math.min(1, Math.abs(v - 1) / (v > 1 ? 0.9 : 1)) * 0.9])
function paint() {
  // Turning the wind on sends a thump of pressure down the tunnel, so the colours fade in once that has passed.
  const d = dots, q = (settled ? 1 : Math.min(1, Math.max(0, (done - 500) / 1500))) / (1.5 * WIND * WIND); let still = 0; for (let y = 20; y < 60; y++) still += rho[y * WIDE + 25] / 40
  const look = view === 'pressure' ? PRESSURE : SPEED, from = Math.floor(see.y) * WIDE, pressure = view === 'pressure'
  for (let i = from; i < shown.length; i++) {
    // Pressure: 1 is air brought to a dead stop. Speed: 0 is still, 1 is the wind's own speed.
    const v = pressure ? (rho[i] - still) * q : Math.sqrt(ux[i] * ux[i] + uy[i] * uy[i]) / WIND
    shown[i] += (v - shown[i]) * 0.35; d[i] = look[Math.max(0, Math.min(511, ((shown[i] + 2.4) * 106.5) | 0))]
  }
  ig.putImageData(pixels, 0, 0)
}
let tip: { x: number; y: number } | null = null
function draw() {
  const s = k * dpr; g.setTransform(s, 0, 0, s, -see.x * s, -see.y * s); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium'
  g.drawImage(image, 0, 0)
  g.lineJoin = g.lineCap = 'round'; g.strokeStyle = view === 'pressure' ? '#1c2733b8' : '#ffffffd0'; g.lineWidth = Math.max(0.28, 1.1 / k); g.beginPath()
  for (const t of smoke) for (let i = 0; i < t.length; i++) { const p = t[i], o = t[i - 1]; if (o && Math.abs(o.x - p.x) + Math.abs(o.y - p.y) < 4.5) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y) }
  g.stroke()
  // The rolling road.
  g.fillStyle = '#4b545c'; g.fillRect(0, TALL - 1.4, WIDE, 1.4); g.fillStyle = '#aeb7be'; for (let x = (road % 24) - 24; x < WIDE; x += 24) g.fillRect(x, TALL - 0.9, 9, 0.45)
  if (model.wheels) for (const x of [0.86, 3.62]) wheel(cx(x), cy(0.33), 0.33 / 0.03, false)
  const top = g.createLinearGradient(0, cy(1.5), 0, cy(0.1)); top.addColorStop(0, '#cf8551'); top.addColorStop(0.45, CLAY); top.addColorStop(1, '#8f4c27')
  g.fillStyle = top; g.fill(path); g.strokeStyle = '#6d3719'; g.lineWidth = 0.5; g.stroke(path)
  if (model.wheels) for (const x of [0.86, 3.62]) wheel(cx(x), cy(0.33), 0.33 / 0.03, true)
  // Someone has to sit in it.
  g.strokeStyle = fit ? '#ffffff5c' : '#ffd23f'; g.lineWidth = 0.55
  if (model.id !== 'wing') for (const { from, to, r } of DRIVER) { const [ax, ay, bx, by, R] = [cx(from[0]), cy(from[1]), cx(to[0]), cy(to[1]), r / 0.03], a = Math.atan2(by - ay, bx - ax); g.beginPath(); g.arc(ax, ay, R, a + Math.PI / 2, a - Math.PI / 2); g.arc(bx, by, R, a - Math.PI / 2, a + Math.PI / 2); g.closePath(); g.stroke() }
  if (tip) { g.beginPath(); g.arc(tip.x, tip.y, size, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 3 / k; g.stroke(); g.strokeStyle = '#1b242c'; g.lineWidth = 1.3 / k; g.stroke() }
}
function wheel(x: number, y: number, r: number, front: boolean) {
  g.beginPath(); g.arc(x, y, r + (front ? 0 : 1.2), 0, 7); g.fillStyle = front ? '#2c3339' : '#5a2f18'; g.fill(); if (!front) return
  g.beginPath(); g.arc(x, y, r * 0.66, 0, 7); g.fillStyle = '#c3cad0'; g.fill()
  g.strokeStyle = '#2c3339'; g.lineWidth = 1.1; g.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * Math.PI + road / r; g.moveTo(x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16); g.lineTo(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62) } g.stroke()
}

/* Readings */
function restart() { done = 0; sum = { drag: 0, lift: 0, front: 0, rear: 0 }; $<HTMLButtonElement>('save').disabled = true }
const mean = () => { const n = Math.max(1, done - SETTLE); return { drag: sum.drag / n, lift: sum.lift / n, front: sum.front / n, rear: sum.rear / n } }
const state = $('state')
function say() {
  const going = done >= SETTLE, ready = done >= SETTLE + MEASURE, m = mean()
  state.textContent = !fit && model.id !== 'wing' ? 'The driver is sticking out. Cover the yellow outline with clay' : ready ? 'Measured' : going ? `Measuring, ${Math.round(((done - SETTLE) / MEASURE) * 100)}%` : 'Letting the wind settle'
  state.className = !fit && model.id !== 'wing' ? 'warn' : ready ? 'ready' : ''
  $<HTMLButtonElement>('save').disabled = !ready || (!fit && model.id !== 'wing')
  $('reading').classList.toggle('waiting', done < SETTLE + 1200); if (done < SETTLE + 1200) return
  $('cd').textContent = m.drag.toFixed(2); needle.style.left = pos(m.drag)
  for (const [id, v] of [['front', m.front], ['rear', m.rear]] as const) { const i = $(id); i.style.width = `${Math.max(0, Math.min(1, v / 2)) * 100}%`; i.nextElementSibling!.textContent = Math.max(0, v).toFixed(2) }
  const total = Math.max(0.01, m.front) + Math.max(0.01, m.rear)
  $('advice').textContent = m.drag < 0.35 ? 'Hardly anything. The air closes up neatly behind it.' : m.front / total > 0.42 ? 'The nose is stopping too much air. Round it off so the wind can slide past.' : 'The air can’t close up behind the car, and the gap sucks it backwards. Try a longer, gently falling tail.'
  $('liftname').textContent = m.lift < -0.15 ? 'Pressed down' : m.lift > 0.15 ? 'Lifted' : 'Level'
  $('lifttext').textContent = `${Math.abs(m.lift).toFixed(1)}. ` + (m.lift < -0.15 ? 'It pushes the tyres into the road, so it can corner harder.' : m.lift > 4 ? 'A lot. The air races over the roof and pulls it up.' : m.lift > 0.15 ? 'Air speeds up over the roof and pulls it up. A tilted-up tail pushes back.' : 'The air neither lifts it nor holds it down.')
}
const MOST = 2.4, pos = (d: number) => `${Math.max(0, Math.min(1, d / MOST)) * 100}%`
$('scale').innerHTML = `<div class="bar"></div>${MODELS.map((m, i) => `<span class="${i % 2 ? 'low' : ''}" data-id="${m.id}" style="left:${pos(m.drag)}">${m.name}</span>`).join('')}<i id="needle"></i>`
{ // Names take turns above and below the bar, in order, so neighbours don't collide.
  const by = [...MODELS].sort((a, b) => a.drag - b.drag); by.forEach((m, i) => { const e = document.querySelector(`#scale [data-id=${m.id}]`)!; e.className = ['a', 'b', 'c', 'd'][i % 4] })
}
const needle = $('needle')

/* Shaping */
function reshape(fresh: boolean) {
  path = new Path2D(); for (const loop of outline(clay)) { loop.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); path.closePath() }
  fit = fits(clay); ask({ shape: blocks(clay), fresh }); restart(); if (fresh) for (const t of smoke) t.length = 0; settled = !fresh
  $<HTMLButtonElement>('undo').disabled = !past.length; say(); draw()
}
function choose(m: Model) { model = m; clay = pour(m); past = []; touched = false; mark(); reshape(true) }
const spot = (e: PointerEvent) => { const r = air.getBoundingClientRect(); return { x: (e.clientX - r.left) / k + see.x, y: (e.clientY - r.top) / k + see.y } }
let stroke: { x: number; y: number } | null = null, dirty = false
function rub(to: { x: number; y: number }) {
  const from = stroke ?? to, far = Math.hypot(to.x - from.x, to.y - from.y), n = Math.max(1, Math.ceil(far / (size * 0.35)))
  for (let i = 1; i <= n; i++) work(clay, tool, from.x + ((to.x - from.x) * i) / n, from.y + ((to.y - from.y) * i) / n, size)
  stroke = to; dirty = true
}
const keep = () => { past.push(clay.slice()); if (past.length > 40) past.shift(); if (!touched) { touched = true; mark() } }
air.addEventListener('pointerdown', (e) => { if (e.button) return; air.setPointerCapture(e.pointerId); keep(); stroke = null; tip = spot(e); rub(tip) })
air.addEventListener('pointermove', (e) => { tip = spot(e); if (stroke) for (const c of e.getCoalescedEvents?.() ?? [e]) rub(spot(c as PointerEvent)); else if (paused) draw() })
for (const t of ['pointerup', 'pointercancel']) air.addEventListener(t, () => { stroke = null })
air.addEventListener('pointerleave', () => { tip = null })
air.addEventListener('keydown', (e) => {
  const d = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]
  if (d) { e.preventDefault(); tip = { x: (tip?.x ?? cx(2.3)) + d[0], y: (tip?.y ?? cy(1.4)) + d[1] }; draw() }
  if (e.key === ' ') { e.preventDefault(); tip ??= { x: cx(2.3), y: cy(1.4) }; if (!e.repeat) keep(); stroke = null; rub(tip); stroke = null }
})
window.addEventListener('keydown', (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo() } })
function undo() { const p = past.pop(); if (p) { clay = p; reshape(false) } }

/* Buttons */
$('models').innerHTML = MODELS.map((m) => `<button data-model="${m.id}">${m.name}</button>`).join('')
function mark() {
  for (const b of document.querySelectorAll<HTMLElement>('[data-model]')) b.setAttribute('aria-pressed', String(b.dataset.model === model.id && !touched))
  for (const b of document.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool))
  for (const b of document.querySelectorAll<HTMLElement>('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === view))
}
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button'); if (!b) return
  if (b.dataset.model) choose(MODELS.find((m) => m.id === b.dataset.model)!)
  if (b.dataset.tool) { tool = b.dataset.tool as typeof tool; mark() }
  if (b.dataset.view) { view = b.dataset.view as typeof view; shown.fill(view === 'speed' ? 1 : 0); mark(); for (let i = 0; i < 8; i++) paint(); draw() }
  if (b.dataset.load) { const s = saved[Number(b.dataset.load)]; keep(); model = MODELS.find((m) => m.id === s.base)!; clay = unpack(s.clay); reshape(true); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  if (b.dataset.drop) { saved.splice(Number(b.dataset.drop), 1); store() }
})
$('undo').onclick = undo
$('size').oninput = (e) => { size = Number((e.target as HTMLInputElement).value) }
$('pause').onclick = () => { paused = !paused; $('pause').textContent = paused ? 'Play' : 'Pause'; if (!paused) next() }

/* Saved shapes: the clay is packed as run lengths of 0 to 8 eighths full. */
interface Saved { base: string; drag: number; lift: number; clay: string }
const pack = (f: Float32Array) => { let out = '', i = 0; while (i < f.length) { const v = Math.round(f[i] * 8); let n = 1; while (i + n < f.length && Math.round(f[i + n] * 8) === v) n++; out += 'abcdefghi'[v] + (n > 1 ? n : ''); i += n } return out }
const unpack = (s: string) => { const f = new Float32Array(WIDE * TALL); let i = 0; for (const [, c, n] of s.matchAll(/([a-i])(\d*)/g)) { const m = Number(n || 1); f.fill('abcdefghi'.indexOf(c) / 8, i, i + m); i += m } return f }
let saved: Saved[] = []
try { saved = JSON.parse(localStorage.getItem('wind-tunnel') ?? '[]') } catch { /* Nothing saved, or storage is off. */ }
function store() { saved.sort((a, b) => a.drag - b.drag); saved.length = Math.min(saved.length, 12); try { localStorage.setItem('wind-tunnel', JSON.stringify(saved)) } catch { /* It just won't be remembered. */ } shelf() }
function shelf() {
  $('shelf').hidden = !saved.length
  $('saved').innerHTML = saved.map((s, i) => { const d = outline(unpack(s.clay)).map((l) => 'M' + l.filter((_, j) => j % 2 === 0).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z').join(''); return `<li><button data-load="${i}" aria-label="Load shape ${i + 1}, drag ${s.drag.toFixed(2)}"><svg viewBox="92 88 176 72" aria-hidden="true"><path d="${d}"/></svg><b>${s.drag.toFixed(2)}</b></button><button data-drop="${i}">Remove</button></li>` }).join('')
}
$('save').onclick = () => { const m = mean(); saved.push({ base: model.id, drag: m.drag, lift: m.lift, clay: pack(clay) }); store(); $<HTMLButtonElement>('save').disabled = true; done = SETTLE + 1200 }

/* The loop: the wind works out the next moment while the page draws this one. */
let last = 0, drawing = false, shownAt = 0, pace = 16
worker.onmessage = (e: MessageEvent<Frame>) => {
  const f = e.data; waiting = false; ({ ux, uy, rho } = f)
  if (f.restarted) { restart(); for (const t of smoke) t.length = 0 }
  else { done += f.steps; if (done > 2000) settled = true; if (done > SETTLE) for (const key of ['drag', 'lift', 'front', 'rear'] as const) sum[key] += f[key] * f.steps }
  road += f.steps * WIND; for (let left = f.steps; left > 0; left -= 16) blowSmoke(Math.min(16, left)); next()
  if (!drawing) { drawing = true; requestAnimationFrame((t) => { drawing = false; pace += (Math.min(80, t - shownAt) - pace) * 0.1; shownAt = t; if (dirty) { dirty = false; reshape(false) } paint(); draw(); if (t - last > 120) { last = t; say() } }) }
}
function next() { if (!waiting && !paused && !document.hidden) { waiting = true; ask({ go: Math.max(11, Math.min(50, pace * 0.75)) }) } else if (paused && dirty) { dirty = false; reshape(false) } }
document.addEventListener('visibilitychange', next)
Object.assign(window, { tunnel: { get done() { return done }, mean } })
new ResizeObserver(resize).observe($('stage')); addEventListener('resize', resize)
shelf(); choose(model); resize(); next()
