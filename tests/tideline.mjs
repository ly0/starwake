// Paired bounds for two vertex programs, including mixed-sign height,
// tile curvature, clipped indices and a wave crest at either endpoint.
import * as T from 'three'
import assert from 'node:assert/strict'
import { half, line, stride, indices } from '../web/heightfield.js'
import { screenSheet, sightLines } from '../web/viewshed.js'
const cells = line - 1
const span = 16,
  across = cells / span,
  count = across ** 2
const regular = indices()
const region = new T.Box3()
const see = { intersectsBox: (box) => box.intersectsBox(region) }
const radius = 2420000
let probes = 0,
  splits = 0,
  transitions = 0
function sheet(F, t) {
  const a = new Float32Array(line * line * stride)
  for (let j = 0; j < line; j++)
    for (let i = 0; i < line; i++) {
      const start = (j * line + i) * stride
      for (let q of [0, 10]) {
        const x = (i - half) * t + (q ? Math.cos(j / 6) * t * 0.11 : 0)
        const z = (j - half) * t + (q ? Math.sin(i / 8) * t * 0.072 : 0)
        const h = F(i, j, q)
        const y = Math.sqrt(Math.max(0, (radius + h) * (radius + h) - x * x - z * z)) - radius
        a.set([x, y, z, h], start + q)
      }
    }
  return { vertices: a }
}
function setup(data) {
  const origin = new T.BufferGeometry()
  origin.setIndex(new T.BufferAttribute(regular, 1))
  const clip = screenSheet(origin)
  clip.load(data)
  clip.build(count - 1, radius, true)
  for (const k of ['bed', 'liquid']) assert.equal(clip.select(see, null, null, k), origin)
  clip.build(1, radius, true)
  function boxes(which) {
    const result = []
    clip.select(
      {
        intersectsBox(b) {
          result.push(b.clone())
          return true
        },
      },
      null,
      null,
      which,
    )
    assert.equal(result.length, count)
    return result
  }
  return { origin, clip, bed: boxes('bed'), sea: boxes('liquid') }
}

for (const pitch of [2, 512, 2048]) {
  const data = sheet(
    (i, j, k) => 730 * Math.sin(i * 0.071) * Math.cos(j * 0.051) + (k ? 580 : -310) + i * 9,
    pitch,
  )
  const { origin, clip, bed, sea } = setup(data)
  const pos = new T.Vector3(),
    wave = new T.Vector3(),
    n = new T.Vector3()
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) {
      const b = Math.floor(j / span) * across + Math.floor(i / span)
      for (const offset of [0, 1, line, line + 1]) {
        const index = (j * line + i + offset) * stride
        for (const phase of [0, 0.17, 0.5, 0.86, 1]) {
          const value = (k) => data.vertices[index + k] * (1 - phase) + data.vertices[index + k + 10] * phase
          pos.set(value(0), value(1), value(2))
          if (!bed[b].containsPoint(pos)) assert.fail('lost a bed corner')
          n.copy(pos)
          n.y += radius
          wave.copy(pos).addScaledVector(n.normalize(), -value(3))
          wave.y -= 0.42
          if (!sea[b].containsPoint(wave)) assert.fail('lost a trough')
          wave.y += 0.84
          if (!sea[b].containsPoint(wave)) assert.fail('lost a crest')
          probes += 3
        }
      }
    }
  // Compare exact compacted element order, including transitions
  // from different sheets to identical sheets and back.
  const masks = [bed, sea]
  for (let j = 0; j < 37; j++) {
    const x = ((j % 9) - 4) * pitch * 19
    const top = j % 4 === 0 ? 1900 : j % 4 === 1 ? 120 : 360
    const base = j % 4 === 2 ? 140 : -3500
    region.min.set(x - pitch * 41, base, -pitch * 68)
    region.max.set(x + pitch * 32, top, pitch * 79)
    const strips = ['bed', 'liquid'].map((layer) => clip.select(see, null, null, layer))
    if (strips[0] !== strips[1]) splits++
    for (const [k, part] of strips.entries()) {
      const flags = masks[k].map((box) => box.intersectsBox(region))
      const trim = flags.filter((x) => !x).length >= 8
      let cursor = 0
      for (let row = 0; row < cells; row++)
        for (let column = 0; column < cells; column++) {
          if (trim && !flags[Math.floor(row / span) * across + Math.floor(column / span)]) continue
          const idx = (row * cells + column) * 6
          for (let t = 0; t < 6; t++)
            if (part.index.array[cursor++] !== regular[idx + t]) assert.fail('changed face ordering')
        }
      assert.equal(cursor, Math.min(part.index.count, part.drawRange.count))
      transitions++
    }
  }
  origin.dispose()
}
// A vehicle high above sea level can have an entirely dry frustum.
// The reverse is also possible when a valley is filled with water.
for (const offset of [-104, 116]) {
  const data = sheet(() => offset, 2)
  const { origin, clip } = setup(data)
  const stone = { geometry: origin },
    lake = { geometry: origin, visible: true }
  const draw = sightLines(new T.Group(), [{ geometry: origin, limits: clip, stone, lake }], radius)
  const eye = new T.PerspectiveCamera(45, 1.4, 0.1, 47)
  for (const y of [0, offset, 0, offset]) {
    eye.position.y = y
    eye.updateMatrixWorld()
    draw(
      {
        render() {
          const [shown, hidden] = y === 0 ? [lake, stone] : [stone, lake]
          assert(shown.geometry.drawRange.count > 0)
          assert.equal(hidden.geometry.drawRange.count, 0)
        },
      },
      null,
      eye,
    )
    assert(stone.geometry === origin && lake.geometry === origin)
  }
  origin.dispose()
}
assert(splits > 40)
console.log({ probes, splits, transitions })

import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

for (const flag of ['cameraProof', 'cameraProof/coral']) {
  const { chart, routes } = await chartworld(flag)
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1024, 700, 0)
      const report = await p.evaluate(throughShore, {
        chart,
        state: routes[chart.terrain === 0 ? 9 : 157][10],
      })
      console.log(flag, report)
      assert.equal(report.gl, 0)
      assert(report.frames >= 12 && report.stable > 2000000)
      assert(report.water > 0 && report.surface > 0 && report.skipped > 300000)
      assert.equal(report.different, 0)
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}

async function throughShore({ chart, state }) {
  const { Frustum } = await import('three')
  const { Crust, offsetPoint, rangeBearing } = await import('./crust.js')
  const { riverPoint } = await import('./river.js')
  const { landscape } = await import('./landscape.js')
  const terrain = new Crust(chart),
    curve = terrain.channels[0]
  const coast = chart.terrain === 0
  const site = chart.sites[coast ? 2 : 0]
  const at = coast ? offsetPoint(site.at, 982, 665, terrain.R) : riverPoint(curve, terrain.R, 176)
  const direction = coast ? 1.96 : rangeBearing(at, riverPoint(curve, terrain.R, 182), terrain.R).az
  const canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  const view = await landscape(canvas, chart, undefined, 'high')
  const renderer = view.gl,
    gl = renderer.getContext()
  const draw = renderer.renderBufferDirect
  const intersects = Frustum.prototype.intersectsBox
  let stats
  const r = {
    frames: 0,
    different: 0,
    stable: 0,
    water: 0,
    surface: 0,
    skipped: 0,
    gl: 0,
    control: 0,
    peak: 0,
  }
  const poses = [
    [site.at, site.h + 24, 0.1],
    [at, Math.max(0, terrain.level(at)) + 7, direction],
  ]
  const next = () => new Promise(requestAnimationFrame)
  try {
    view.resize(800, 500, 1)
    await new Promise((done) => view.startAtlas(done, 1024))
    const buffers = [0, 1, 2].map(() => new Uint8Array(canvas.width * canvas.height * 4))
    renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (
        stats &&
        camera === view.cam &&
        geometry.attributes?.ground &&
        geometry.index &&
        !this.getRenderTarget()
      ) {
        const n = Math.min(geometry.index.count, geometry.drawRange.count) / 3
        if (object.renderOrder === -2) stats.surface += n
        if (object.renderOrder === 3) stats.water += n
      }
      return draw.call(this, camera, scene, geometry, material, object, group)
    }
    for (const [at, height, yaw] of poses) {
      const pose = {
        ...state,
        at,
        height,
        yaw,
        skids: height - terrain.level(at),
        groundSpeed: 0,
        speed: 0,
        pitch: 0,
        side: 0,
        vs: 0,
        bank: 0,
      }
      await view.prepare(pose, 'max')
      for (let j = -48; j < 9; j++) {
        await next()
        const t = 260 + j / 30,
          az = yaw + Math.max(j, 0) * 0.47
        const options = {
          preload: 'max',
          camera: [0, 2.8, 0],
          target: [14 * Math.sin(az), 2.8 - (Math.max(j, 0) % 3) * 6, -14 * Math.cos(az)],
          weather: { seconds: t, preset: 'squall' },
          cut: j === -48,
        }
        if (j < 0) {
          view.render(pose, t, options)
          continue
        }
        const counts = []
        for (let k = 0; k < 3; k++) {
          stats = { water: 0, surface: 0 }
          if (k === 1) Frustum.prototype.intersectsBox = () => true
          try {
            view.render(pose, t, options)
            gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, buffers[k])
          } finally {
            Frustum.prototype.intersectsBox = intersects
            counts.push(stats)
            stats = null
          }
        }
        const [a, b, c] = buffers
        for (let i = 0; i < a.length; i += 4) {
          let change = 0,
            control = 0
          for (let j = i; j < i + 3; j++) {
            change = Math.max(change, Math.abs(a[j] - b[j]))
            control = Math.max(control, Math.abs(a[j] - c[j]))
          }
          if (control > 1) {
            r.control++
            continue
          }
          r.stable++
          if (change > 1) r.different++
          r.peak = Math.max(r.peak, change)
        }
        r.frames++
        r.water += counts[0].water
        r.surface += counts[0].surface
        r.skipped += counts[1].water - counts[0].water
      }
    }
    r.gl = gl.getError()
    return r
  } finally {
    Frustum.prototype.intersectsBox = intersects
    renderer.renderBufferDirect = draw
    view.dispose()
    canvas.remove()
  }
}
