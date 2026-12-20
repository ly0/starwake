// Synthetic camera track on a real chart. No pilot actions are injected
// into the simulation and no command changes its clock or flight position.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
const way = orbitalAddress(0, 10)
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1412, 794, 0)
    await wait(
      (w) =>
        messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready') && messages.descentChart?.chart)
    const chart = await p.evaluate(() => messages.descentChart.chart)
    assert.equal(chart.name, '白鹿径 VI')
    await click('#sw-landing [data-air=close]')
    await p.evaluate(async (chart) => {
      const { landscape } = await import('./landscape.js')
      const { offsetPoint } = await import('./crust.js')
      const canvas = document.createElement('canvas')
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9999999'
      document.body.append(canvas)
      const view = await landscape(canvas, chart)
      view.resize(innerWidth, innerHeight, 1)
      const home = chart.sites[0]
      const ctx = view.gl.getContext()
      await new Promise((ok) => view.startAtlas(() => ok(), 1024))
      function read() {
        const pixels = new Uint8Array(innerWidth * innerHeight * 4)
        ctx.readPixels(0, 0, innerWidth, innerHeight, ctx.RGBA, ctx.UNSIGNED_BYTE, pixels)
        if (ctx.getError() !== ctx.NO_ERROR) throw Error('WebGL read failed')
        return pixels
      }
      function frame(x, z, h, force = false, yaw = 1.185, time = 130) {
        const at = offsetPoint(home.at, x, z, chart.radius)
        view.render(
          {
            phase: 'air',
            at,
            height: h,
            yaw,
            pitch: 0,
            bank: 0,
            gear: 0,
            tilt: 0,
            groundSpeed: 116,
            thrust: 0.47,
            lift: 0.32,
          },
          time,
          { cut: true, force },
        )
        return view.terrainStatus()
      }
      frame(0, 0, 259, true)
      window.walk = {
        probe(x, move, dx, h = 259) {
          frame(x - dx, 0, h, true)
          const before = frame(x, 0, h)
          const a = read()
          frame(x + move, 0, h, true)
          const after = frame(x, 0, h)
          const b = read()
          let jumps = 0,
            bright = 0
          for (let i = 0; i < a.length; i += 4) {
            const v = Math.max(
              Math.abs(a[i] - b[i]),
              Math.abs(a[i + 1] - b[i + 1]),
              Math.abs(a[i + 2] - b[i + 2]),
            )
            if (v > 8) jumps++
            if (v > 32) bright++
          }
          return {
            x,
            h,
            anchors: [before.anchor[0], after.anchor[0]],
            trees: [before.trees, after.trees],
            jumps: (jumps * 400) / a.length,
            bright: (bright * 400) / a.length,
          }
        },
        async fly() {
          const frames = 360
          let moves = 0,
            plants = 0,
            farthest = 0,
            prev
          for (let i = 0; i <= frames; i++) {
            await new Promise(requestAnimationFrame)
            const t = i / frames
            const x = t <= 0.5 ? 2100 * t : 2100 * (1 - t)
            const z = 113 * Math.sin(Math.PI * 4 * t)
            const v = frame(
              x,
              z,
              Math.max(259, view.c.level(offsetPoint(home.at, x, z, chart.radius)) + 90),
              false,
              t < 0.5 ? 1.3 : -1.9,
              130 + i / 60,
            )
            if (!v.origin || !v.trees || !view.groundReady()) throw Error('Missing coverage')
            if (prev) {
              if (v.anchor[0].join() !== prev.anchor[0].join()) moves++
              if (v.trees.join() !== prev.trees.join()) plants++
            }
            farthest = Math.max(farthest, Math.hypot(x - v.trees[0], z - v.trees[1]))
            prev = v
          }
          return { moves, plants, farthest }
        },
        show(x, z, h, yaw) {
          frame(x, z, h, true, yaw)
          function still() {
            frame(x, z, h, false, yaw)
            window.walk.raf = requestAnimationFrame(still)
          }
          still()
        },
        drain() {
          cancelAnimationFrame(window.walk.raf)
        },
        dispose() {
          view.dispose()
          canvas.remove()
        },
      }
    }, chart)
    for (const [x, step, prior, alt] of [
      [0, 44, 0, 259],
      [32, 5, 5, 166],
      [80, 5, 5, 259],
      [160, 6, 6, 315],
      [480, 7, 7, 332],
      [-64, 3, 3, 400],
    ]) {
      const r = await p.evaluate((args) => window.walk.probe(...args), [x, step, prior, alt])
      console.log(r)
      assert.ok(r.jumps < 0.8 && r.bright < 0.24)
      if (x === 32) assert.notDeepEqual(r.anchors[0], r.anchors[1])
      if (x === 80) assert.notDeepEqual(r.trees[0], r.trees[1])
    }
    const route = await p.evaluate(() => window.walk.fly())
    console.log(route)
    assert.ok(route.moves > 10 && route.plants >= 5)
    for (const [id, x, z, h, yaw] of [
      ['pass', 0, 0, 259, 1.185],
      ['line', 32, 0, 166, 1.185],
      ['high', 120, -72, 828, 1.27],
      ['sweep', 840, 80, 407, -1.71],
    ]) {
      if (!process.env.SW_TEST_ARTIFACTS) break
      await p.evaluate((args) => window.walk.show(...args), [x, z, h, yaw])
      await snapshot(id)
      await p.evaluate(() => window.walk.drain())
    }
    await p.evaluate(() => window.walk.dispose())
  },
  { states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
