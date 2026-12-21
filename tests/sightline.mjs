import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'

const scenes = (await chartworld('lifeProof')).filter((x) => x.life?.length)
assert.equal(scenes.length, 2)
const out = process.env.SW_TEST_ARTIFACTS
const baseline = process.argv.includes('--baseline')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1240, 790, 0)
    if (out)
      await p.exposeFunction('keep', async (k, value) => {
        await writeFile(join(out, k + '.jpg'), Buffer.from(value.split(',')[1], 'base64'))
      })
    p.on('console', (msg) => {
      if (msg.text().startsWith('FRAME')) console.log(msg.text())
    })
    let n = 0,
      peak = 0,
      maxWait = 0
    for (const row of scenes) {
      const m = await p.evaluate(verify, { row, shots: !!out, baseline })
      assert.equal(m.workers, 3)
      if (!baseline) assert.equal(m.primed, 6)
      n += m.n
      peak = Math.max(peak, m.peak)
      maxWait = Math.max(maxWait, m.maxWait)
      console.log(row.chart.name, JSON.stringify(m))
    }
    console.log('Observation frames', n, peak, maxWait)
    if (!baseline) {
      assert.equal(n, 56)
      assert.ok(peak < 40)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function verify({ row, shots, baseline }) {
  const { landscape } = await import('./landscape.js')
  const { rangeBearing, offsetPoint } = await import('./crust.js')
  const { closestSpecies, observationTarget } = await import('./flightcards.js')
  const { chart, state } = row
  let clock = 90,
    preload = true,
    primed = 0
  const view = await landscape(document.createElement('canvas'), chart)
  const width = 896,
    height = 512
  view.resize(width, height, 1)
  const gl = view.gl.getContext()
  const Native = window.Worker
  let n = 0,
    peak = 0,
    maxWait = 0,
    waited = 0,
    count = 0,
    requests = 0
  const ids = new Set()
  const busy = new Map()
  let seq = 0
  window.Worker = class extends Native {
    constructor(url, opts) {
      super(url, opts)
      if (!String(url).endsWith('/landworker.js')) return
      this.screen = ++seq
      ids.add(this)
      busy.set(this, 0)
      this.addEventListener('message', () => busy.set(this, busy.get(this) - 1))
    }
    postMessage(msg, ...args) {
      if (this.screen) {
        requests++
        busy.set(this, busy.get(this) + 1)
      }
      super.postMessage(msg, ...args)
    }
    terminate() {
      ids.delete(this)
      busy.delete(this)
      super.terminate()
    }
  }
  try {
    await new Promise((r) => view.startAtlas(r, 512))
    const inactive = () => [...busy.values()].every((v) => v === 0)
    // Hold time, heading, and all server poses constant, including the sun.
    const draw = () => view.render(state, clock, { preload }) !== false
    const next = () => new Promise((r) => requestAnimationFrame(r))
    const sample = () => {
      const pixels = new Uint8Array(width * height * 4)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      if (gl.getError() || gl.isContextLost()) throw Error('No terrain sample')
      return pixels
    }
    async function settle() {
      let quiet = 0
      const until = performance.now() + 10000
      do {
        await next()
        const q = requests
        quiet = draw() && view.groundReady() && inactive() && q === requests ? quiet + 1 : 0
        if (performance.now() > until) throw Error('Not stable ' + [requests, quiet, ...busy.values()])
      } while (quiet < 3)
    }
    async function cut(id, key, extra = false) {
      const start = performance.now()
      const frame = view.gl.info.render.frame
      const anchor = view.getAnchor()
      view.observe(id)
      let waits = 0
      while (!draw()) {
        if (view.gl.info.render.frame !== frame || view.getAnchor() !== anchor)
          throw Error('Plane changed during wait')
        if (performance.now() - start > 5000) throw Error('Stalled observer ' + key)
        await next()
        waits++
      }
      if (view.getAnchor() !== (id ? state.life.find((a) => a.id === id) : state))
        throw Error('Wrong camera ' + key)
      if (waits) waited++
      maxWait = Math.max(maxWait, waits)
      const first = sample()
      const keep = shots && !extra && ((id === 8 && chart.terrain === 7) || (id === 6 && chart.terrain === 0))
      const before = keep ? gl.canvas.toDataURL('image/jpeg', 0.95) : undefined
      const firstPose = view.terrainStatus()
      await settle()
      const stable = sample()
      let changed = 0
      for (let j = 0; j < stable.length; j += 4) {
        let high = 0
        for (let k = j; k < j + 3; k++) high = Math.max(high, Math.abs(first[k] - stable[k]))
        if (high > 24) changed++
      }
      if (keep) {
        const after = gl.canvas.toDataURL('image/jpeg', 0.95)
        await window.keep(key + '-start', before)
        await window.keep(key + '-settled', after)
      }
      if (changed || waits)
        console.log(
          'FRAME ' +
            JSON.stringify([
              key,
              changed,
              waits,
              firstPose.center.map(Math.round),
              view.terrainStatus().center.map(Math.round),
            ]),
        )
      peak = Math.max(peak, changed)
      if (!extra) n++
      return waits
    }
    const nearest = closestSpecies(chart, state)
    await settle()
    if (!view.groundReady()) throw Error('No home')
    for (const a of [nearest, ...row.life.filter((x) => x.id !== nearest.id)]) {
      const d = Math.hypot(rangeBearing(state.at, a.at, view.c.R).range, state.height - a.height)
      if (d > 2500) throw Error('Too far')
      const name = 'site-' + chart.terrain + '-' + a.id
      const there = await cut(a.id, name)
      const back = await cut(0, name + '-home')
      if (!baseline && a === nearest && (there || back)) throw Error('Nearest target was not ready')
      count++
    }
    if (!baseline) {
      // The automatic setting prepares a selected species while hovering
      // or on the pad. Repeated draws must not ping-pong the worker.
      preload = false
      for (const phase of ['air', 'ground']) {
        state.phase = phase
        for (const kind of new Set(row.life.map((a) => a.kind))) {
          state.target = 13 + kind
          const animal = observationTarget(chart, state)
          if (animal !== closestSpecies(chart, state, kind)) throw Error('Wrong species')
          await settle()
          const quiet = requests
          for (let j = 0; j < 5; j++) draw()
          if (requests !== quiet) throw Error('Repeated idle request')
          if (await cut(animal.id, 'tracked-' + kind, true)) throw Error('Tracking not primed')
          if (await cut(0, 'return-' + kind, true)) throw Error('Home not primed')
          primed++
        }
      }
      // Simulate a stalled worker by performing the following cuts inside
      // one event-loop task. No asynchronous reply can be delivered yet.
      state.phase = 'air'
      state.target = 0
      const contact = (i, x, z) => {
        const at = offsetPoint(state.at, x, z, chart.radius)
        return { ...nearest, at, height: view.c.level(at) + 4, id: 80 + i }
      }
      const [west, east] = [contact(1, -2110, 270), contact(2, 2030, 180)]
      state.life = [west, east]
      if (observationTarget(chart, state) !== east || observationTarget(chart, state, false))
        throw Error('Nearest fallback')
      if (observationTarget(chart, { ...state, life: [contact(3, 2560, 0)] })) throw Error('Out of range')
      await settle()
      const frame = view.gl.info.render.frame
      const expectHeld = (id, t) => {
        clock = t
        view.observe(id)
        if (draw() || view.gl.info.render.frame !== frame || view.getAnchor() !== state || view.observed())
          throw Error('Premature cut ' + [id, t])
      }
      expectHeld(west.id, 91)
      expectHeld(west.id, 92.49)
      expectHeld(east.id, 92.5)
      expectHeld(east.id, 93.99)
      clock = 94
      if (!draw() || view.getAnchor() !== east) throw Error('Timed out cut did not release')
      await settle()
      // Losing a radio contact returns to the ship. Late replies from
      // another animal may not take over after a cancellation.
      state.life = [west]
      await settle()
      if (view.getAnchor() !== state || view.observed()) throw Error('Missing pilot')
      view.observe(0)
      await settle()
      const other = contact(3, 230, -2220)
      state.life = [other]
      view.observe(other.id)
      if (draw()) throw Error('No cold cut')
      view.observe(0)
      if (!draw() || view.getAnchor() !== state) throw Error('Cannot cancel cut')
      await settle()
      if (view.getAnchor() !== state || view.observed()) throw Error('Late observer')
    }
    return { n, peak, waited, maxWait, count, requests, primed, workers: seq }
  } finally {
    view.dispose()
    window.Worker = Native
    if (ids.size) throw Error('Observer workers leaked')
  }
}
