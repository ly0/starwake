import assert from 'node:assert/strict'
import { conifer } from '../web/evergreen.js'
import { skyLattice, skyProbes } from '../web/skylattice.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

// An empty volume passes the whole sky. Reject a visibility fit that
// favours any axis when all 26 directions are unobstructed.
const exposed = skyLattice([])
let probes = 0
let inner = 0,
  outer = 0,
  n = 0,
  m = 0,
  outward = 0
for (let v = 0; v < 10; v++) {
  const parts = [0, 1, 3].map((lod) => conifer({ terrain: 7 }, lod, v))
  const bare = parts.slice(0, 2)
  const left = skyLattice(bare)
  const right = skyLattice(bare.map((p) => p.clone().scale(-1, 1, 1)))
  for (const part of parts) {
    const empty = skyProbes(exposed, part.clone()).attributes.windowLight
    const pos = part.attributes.position
    const a = skyProbes(left, part).attributes.windowLight
    const b = skyProbes(right, part.clone().scale(-1, 1, 1)).attributes.windowLight
    assert.equal(pos.count, a.count)
    for (let j = 0; j < pos.count; j++) {
      assert.ok(Math.abs(empty.getW(j) - 1) < 0.0001)
      assert.ok(
        Math.abs(empty.getX(j) - 0.5) < 0.002 &&
          Math.abs(empty.getY(j) - 0.5) < 0.002 &&
          Math.abs(empty.getZ(j) - 0.5) < 0.002,
      )
      assert.ok(Math.abs(a.getW(j) - b.getW(j)) < 0.004)
      assert.ok(Math.abs(a.getY(j) - b.getY(j)) < 0.004)
      assert.ok(Math.abs(a.getZ(j) - b.getZ(j)) < 0.004)
      assert.ok(Math.abs(a.getX(j) + b.getX(j) - 1) < 0.004)
      probes++
      const x = pos.getX(j),
        z = pos.getZ(j)
      const r = Math.hypot(x, z)
      if (r < 0.19 && pos.getY(j) > 0.34 && pos.getY(j) < 0.78) {
        inner += a.getW(j)
        n++
      }
      if (r > 0.52) {
        outer += a.getW(j)
        outward += ((2 * a.getX(j) - 1) * x + (2 * a.getZ(j) - 1) * z) / r
        m++
      }
    }
  }
}
console.log({ probes, inner: inner / n, outer: outer / m, outward: outward / m })
assert.ok(probes > 40000 && n > 2000 && m > 2000)
assert.ok(inner / n < 0.3 && outer / m > inner / n + 0.25 && outward / m > 0.25)
if (!process.argv.includes('--data')) {
  const { chart, routes } = await chartworld('cameraProof')
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1216, 806, 0)
      const stats = await p.evaluate(lookAcross, { chart, state: routes[0][0] })
      console.log('crowns', stats)
      assert.equal(stats.terrain, 7)
      if (process.argv.includes('--require-device')) assert.equal(stats.mode, 'high')
      assert.equal(stats.atlas.images, 10 * 42)
      assert.equal(stats.atlas.unlit, 0)
      assert.equal(stats.atlas.bad, 0)
      assert.ok(stats.atlas.filled > 40000)
      assert.ok(stats.atlas.tile >= 48)
      assert.ok(stats.mid.changed > 1000 && stats.near.changed > 3000)
      for (const result of [stats.mid, stats.near]) {
        assert.ok(result.cloudy > 0 && result.cloudy < result.changed)
        assert.equal(result.maskRestored, 0)
        assert.ok(result.repeated < result.changed * 0.01)
        assert.ok(result.restored < result.changed * 0.01)
        assert.equal(result.error, 0)
      }
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
async function lookAcross({ chart, state }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  function inspect(gl, target) {
    if (!target || target.textures.length !== 2) throw Error('missing canopy atlas')
    const w = target.width,
      h = target.height,
      tile = w / 16
    const records = [0, 1].map((index) => {
      const data = new Uint8Array(w * h * 4)
      gl.readRenderTargetPixels(target, 0, 0, w, h, data, undefined, index)
      return data
    })
    let filled = 0,
      bad = 0,
      images = 0,
      unlit = 0
    for (let t = 0; t < 480; t++) {
      let seen = 0,
        lit = 0
      for (let y = 0; y < tile; y++)
        for (let x = 0; x < tile; x++) {
          const i = 4 * (w * (Math.floor(t / 16) * tile + y) + (t % 16) * tile + x)
          const a = records[0][i + 3],
            b = records[1][i + 3]
          if (a !== 255) {
            if (a || b || records[1][i] || records[1][i + 1] || records[1][i + 2]) bad++
          } else {
            seen++
            if (b > 50) lit++
          }
        }
      if (t % 48 < 42) {
        filled += seen
        images++
        if (!lit || seen < 16) unlit++
      } else if (seen) bad += seen
    }
    return { filled, bad, images, unlit, tile }
  }
  let atlas
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'auto')
  try {
    view.resize(992, 612, 1)
    const capture = document.createElement('canvas')
    capture.width = 496
    capture.height = 306
    const ctx = capture.getContext('2d', { willReadFrequently: true })
    const shot = () => {
      const layer = view.lightStatus() === 'high' ? document.querySelector('.da-uplight') : canvas
      ctx.drawImage(layer, 0, 0, 496, 306)
      return ctx.getImageData(0, 0, 496, 306).data
    }
    async function scene(x, y, agl, heading, power, pitch) {
      view.reset()
      const at = offsetPoint(chart.sites[0].at, x, y, chart.radius)
      Object.assign(state, {
        at,
        height: view.c.level(at) + agl,
        skids: agl - 6.627,
        yaw: (heading * Math.PI) / 180,
        speed: 0,
        groundSpeed: 0,
        pitch: 0,
        bank: 0,
        throttle: 0,
        thrust: 0,
        gear: 0,
        vs: 0,
        tilt: 0,
        boost: false,
        auto: false,
      })
      await view.prepare(state, 'max')
      view.lens(true)
      view.drag(0, pitch)
      view.zoom(1 / power)
      const draw = (t = 2710) =>
        view.render(state, t, {
          cut: true,
          force: true,
          preload: 'max',
          quality: 'high',
          weather: { seconds: t, preset: 'clear' },
        })
      for (let i = 0; i < 240; i++) {
        const ok = draw(2708 + Math.min(1.91, i * 0.027))
        await new Promise(requestAnimationFrame)
        if (ok !== false && i > 3 && ['high', 'unavailable'].includes(view.lightStatus())) break
      }
      // The same timetable can now place this stand under a dense
      // cloud. Measure the attenuation there, then repeat the original
      // unfiltered comparison without changing the sun or camera.
      let receiver
      view.scene.traverse((node) => {
        if (node.material?.uniforms?.cloudLoss) receiver = node.material.uniforms
      })
      if (!receiver?.beamAmount.value) throw Error('Missing cloud mask')
      const onBefore = view.scene.onBeforeRender
      let clear = false
      view.scene.onBeforeRender = function (...args) {
        onBefore.apply(this, args)
        if (clear) receiver.beamAmount.value = 0
      }
      draw()
      const muted = shot()
      clear = true
      draw()
      const before = shot()
      const compare = (ref = before) => {
        const a = shot()
        let changed = 0
        for (let i = 0; i < a.length; i += 4) {
          const delta =
            Math.abs(a[i] - ref[i]) +
            Math.abs(a[i + 1] - ref[i + 1]) +
            Math.abs(a[i + 2] - ref[i + 2])
          if (delta > 22) changed++
        }
        return changed
      }
      // Pan off the grove and reset at the exact same survey bearing.
      view.drag(0.318, 0.016)
      draw()
      view.drag(-0.318, -0.016)
      draw()
      const repeated = compare()
      const materials = new Set()
      view.scene.traverse((o) => {
        if (o.geometry?.attributes?.species && o.material?.defines?.SKY_LATTICE && !atlas)
          atlas = inspect(view.gl, o.material.map.renderTarget)
        if (o.material?.defines?.SKY_LATTICE) materials.add(o.material)
      })
      for (const m of materials) {
        delete m.defines.SKY_LATTICE
        m.needsUpdate = true
      }
      draw()
      const changed = compare()
      clear = false
      draw()
      const cloudy = compare(muted)
      for (const m of materials) {
        m.defines.SKY_LATTICE = 1
        m.needsUpdate = true
      }
      draw()
      const maskRestored = compare(muted)
      clear = true
      draw()
      const restored = compare()
      view.scene.onBeforeRender = onBefore
      return { changed, repeated, cloudy, maskRestored, restored, error: view.gl.getContext().getError() }
    }
    const mid = await scene(0, 0, 440, 86, 2.1, 0.54)
    const near = await scene(12, 18, 85, 75, 1.15, 0.07)
    return { mid, near, mode: view.lightStatus(), terrain: view.c.terrain, atlas }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
