import { reefImprint } from '../web/reefshade.js'
import assert from 'node:assert/strict'
import { Sphere, Vector3 } from 'three'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
import { Crust, basis, polar, rangeBearing } from '../web/crust.js'
import { patchSurvey, reefBounds, reefDatum, reefSpan } from '../web/reefscape.js'
import { reefChart, reefRadius } from '../web/reefchart.js'
import { corallum, growthForms, reefParents } from '../web/corallum.js'
import { overlooks } from '../web/overlook.js'

// A narrow field of view can cut off the real colony while the image
// through the water is still in frame. Bound each vertex at both limits of
// apparent depth, at the largest lateral scale and with a buried base.
let enclosed = 0
const sphere = new Sphere()
const point = new Vector3()
function checkEnvelope(p, kind) {
  for (const [depth, size, top] of [
    [0.94, 0.32, 0.23],
    [4.51, 2.28, 1.39],
    [10.02, 0.68, 0.51],
  ]) {
    for (const optical of [0, 0.5, 1]) {
      const item = { x: 17, y: -depth, z: 39, depth, size, top }
      reefBounds(sphere, item, optical)
      for (let k = 0; k < p.length; k += 3) {
        const y = item.y + p[k + 1] * top - 0.036
        point.set(item.x + p[k] * size, y, item.z + p[k + 2] * size * 1.02)
        assert(sphere.containsPoint(point), kind)
        point.y *= 1 - 0.74 * optical
        assert(sphere.containsPoint(point), kind)
        enclosed += 2
      }
    }
  }
}
let triangles = 0
for (const [k, kind] of growthForms.entries()) {
  let last = Infinity
  for (const lod of [0, 1, 2]) {
    const { positions: p, colors, indices } = corallum(k, lod)
    checkEnvelope(p, kind)
    assert.equal(indices.length % 3, 0)
    assert(indices.length < last)
    last = indices.length
    assert(p.every(Number.isFinite) && colors.every(Number.isFinite))
    assert.equal(p.length * 4, colors.length * 3)
    let min = 0,
      max = 0
    for (let j = 0; j < p.length; j += 3) {
      assert(Math.hypot(p[j], p[j + 2]) < 1.36)
      min = Math.min(min, p[j + 1])
      max = Math.max(max, p[j + 1])
      assert(colors[(j / 3) * 4 + 3] >= 0 && colors[(j / 3) * 4 + 3] <= 1)
    }
    assert(min < -0.9 && max > 0.8 && max <= 1, kind)
    for (let j = 0; j < indices.length; j += 3) {
      const [a, b, c] = Array.from(indices.subarray(j, j + 3), (i) => i * 3)
      const x = p[b] - p[a],
        y = p[b + 1] - p[a + 1],
        z = p[b + 2] - p[a + 2]
      const i = p[c] - p[a],
        u = p[c + 1] - p[a + 1],
        v = p[c + 2] - p[a + 2]
      assert(
        Math.hypot(y * v - z * u, z * i - x * v, x * u - y * i) > 1e-9,
        kind + ' collapsed triangle ' + j,
      )
      triangles++
    }
  }
}
console.log('growth forms', growthForms.length, 'triangles', triangles, 'enclosed', enclosed)
// The smaller shape must be exactly the non-degenerate faces left by
// the larger one at the handover, including winding and index order.
let transitions = 0
for (const [kind, name] of growthForms.entries()) {
  let previous = corallum(kind, 0)
  for (const lod of [1, 2]) {
    const next = corallum(kind, lod)
    const pins = reefParents(previous, next)
    const residual = []
    const faces = previous.indices
    for (let i = 0; i < faces.length; i += 3) {
      const a = pins[faces[i]],
        b = pins[faces[i + 1]],
        c = pins[faces[i + 2]]
      if (a === b || b === c || c === a) continue
      assert(Math.min(a, b, c) >= 0)
      residual.push(a, b, c)
    }
    assert.deepEqual(new Uint16Array(residual), next.indices, name)
    for (const piece of previous.parts) {
      if (piece.limit < lod) assert(piece.origin?.length === 3 && piece.origin.every(Number.isFinite))
    }
    previous = next
    transitions++
  }
}
console.log('matched handovers', transitions)

const { chart } = await chartworld('cameraProof/coral')
const c = new Crust(chart)
assert.equal(reefDatum({ ...c, terrain: 7 }, chart.sites[0].at), undefined)
assert.equal(reefDatum({ ...c, solid: false }, chart.sites[0].at), undefined)
let objects = 0
const forms = new Set()
for (const { at } of chart.sites) {
  const port = reefDatum(c, at)
  assert.equal(port, at)
  const plan = patchSurvey(c, port),
    R = c.R
  const guide = overlooks(chart, at, c)[2]
  const [x, , z] = plan.where(guide.focus.at)
  const { e, n, u } = basis(at)
  const x0 = Math.floor(x / reefSpan),
    z0 = Math.floor(z / reefSpan)
  const points = []
  for (let a = x0 - 1; a <= x0 + 1; a++)
    for (let k = z0 - 1; k <= z0 + 1; k++) {
      const rows = plan.tile(a, k)
      assert.deepEqual(rows, patchSurvey(c, port).tile(a, k))
      for (const row of rows) {
        const { x, y, z, size, depth, kind, top } = row
        forms.add(kind)
        const q = polar(u.map((s, j) => s * (R + y) + e[j] * x - n[j] * z))
        assert(Math.abs(depth + c.at(q)) < 1e-6)
        assert(depth >= 0.91 && depth <= 12.8)
        assert(top > 0 && top < depth - 0.57)
        assert(size >= 0.32 && size <= 2.3)
        if (rangeBearing(q, guide.focus.at, R).range < 42) points.push(row)
        objects++
      }
    }
  assert(points.length > 0, guide.key)
}
assert.equal(forms.size, 3)
console.log({ objects })

// The 16 m survey grid may shift while old colonies fade and new
// ones arrive. Every retained pixel must translate by exactly the
// same amount, even with reversed draw order and overlapping crowns.
const reference = new Uint8Array(1024 * 1024)
const projected = new Uint8Array(reference.length)
let imprints = 0
for (const { at } of chart.sites) {
  const plan = patchSurvey(c, at)
  const [x, , z] = plan.where(overlooks(chart, at, c)[2].focus.at)
  const u = Math.floor(x / reefSpan),
    v = Math.floor(z / reefSpan)
  const rows = []
  for (let i = u - 1; i <= u + 1; i++) for (let j = v - 1; j <= v + 1; j++) rows.push(...plan.tile(i, j))
  reference.fill(0)
  for (const f of rows) reefImprint(reference, f, f.x - u * reefSpan, f.z - v * reefSpan, 1)
  rows.reverse()
  for (const [dx, dz, age] of [
    [0, 0, 1],
    [64, -192, 1],
    [-240, 96, 0.64],
    [16, -64, 1],
    [0, 0, 0],
  ]) {
    projected.fill(0)
    for (const f of rows) reefImprint(projected, f, f.x - u * reefSpan - dx, f.z - v * reefSpan - dz, age)
    let occupied = 0
    for (let row = 0; row < 1024; row++)
      for (let col = 0; col < 1024; col++) {
        const a = col + dx,
          b = row + dz
        const value = a < 0 || b < 0 || a >= 1024 || b >= 1024 ? 0 : reference[b * 1024 + a]
        const sample = projected[row * 1024 + col]
        if (sample) occupied++
        if (Math.abs(sample - value * age) > (age === 0.64 ? 1 : 0)) throw Error('shifted water depth')
      }
    assert.equal(occupied > 0, age > 0)
    imprints += occupied
  }
}
projected.fill(0)
reefImprint(projected, { depth: 6.01, size: 2 }, 0, 0, 1)
assert(!projected.some(Boolean))
reefImprint(projected, { depth: 6, size: 2 }, -511.5, -511.5, 1)
assert.equal(projected[0], 192)
assert.equal(projected[1023], 0)
reefImprint(projected, { depth: 4, size: 2 }, 511.5, 511.5, 1)
assert.equal(projected.at(-1), 128)
assert.equal(projected.at(-1024), 0)
console.log('translated wet pixels', imprints)

// A sharp turn may evict requests while the old worker is still
// running. A revisit must not accept the first generation's rows.
const port = chart.sites[2].at
const plan = patchSurvey(c, port)
const pending = []
let stops = 0
const mock = {
  postMessage(msg) {
    if (msg.batch) pending.push(msg.batch)
  },
  terminate() {
    stops++
  },
}
const pages = reefChart(c, port, () => mock)
const field = pages.update(port)
const first = pending.shift()
assert(first.length <= 16)
const elsewhere = overlooks(chart, port, c)[0].at
pages.update(elsewhere)
pages.update(port)
for (const job of first) mock.onmessage({ data: { ...job, rows: [{}], tail: job === first.at(-1) } })
assert.equal(field.tiles.get(first[0].key).rows, undefined)
while (pending.length) {
  const batch = pending.shift()
  for (const job of batch) mock.onmessage({ data: { ...job, rows: [], tail: job === batch.at(-1) } })
}
assert(field.tiles.size < 320)
for (const row of field.tiles.values()) assert.equal(row.rows.length, 0)
for (let i = -6; i <= 6; i++)
  for (let k = -6; k <= 6; k++) {
    if (Math.hypot(i, k) * reefSpan <= reefRadius) assert(field.tiles.has(i * 4096 + k))
  }
pages.dispose()
assert.equal(field.tiles.size, 0)
assert.equal(stops, 1)
assert.equal(pages.update(port), undefined)
const slow = reefChart(c, port, () => {
  throw new Error('No workers')
})
const focus = overlooks(chart, port, c)[2].focus.at
let before
for (let j = 1; j <= 12; j++) {
  const { tiles } = slow.update(focus)
  const done = Array.from(tiles.values()).filter((row) => row.rows)
  assert.equal(done.length, j)
  for (const { i, k, rows } of done) assert.deepEqual(rows, plan.tile(i, k))
  if (before) assert.equal(tiles.get(before.key).rows, before.rows)
  before = done[0]
}
slow.dispose()

if (!process.argv.includes('--data')) {
  const { routes } = await chartworld('cameraProof/coral')
  const guide = overlooks(chart, port, c)[2]
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1104, 720, 0)
      const report = await p.evaluate(overReef, { chart, guide, q: routes[9][10] })
      console.log(report)
      assert.equal(report.gl, 0)
      assert(report.ready && report.far > 2 && report.near > 0)
      assert.equal(report.sampled, 2)
      assert(report.calls > 1)
      assert(report.pixelDelta > 40 && report.visibleDelta > 40)
      assert(report.repeated < report.visibleDelta * 0.12)
      assert(report.inactive && report.resumed)
      if (process.argv.includes('--require-device')) assert.equal(report.gpu, 'high')
      if (report.optical) {
        const { colonies, step, reversals, eyeSpan, eyePixels } = report.optical
        assert(colonies > 0 && step > 0.35 && step < 7, 'moving waves over detailed colonies')
        assert(reversals < 0.0027, 'unstable refraction at a branch')
        assert(eyePixels > 12 && eyeSpan > 0 && eyeSpan < 0.028, 'missing or doubled submerged eye')
      }
      // Exercise a second, WebGL-only scene in the same page. Resources
      // from the first view must be gone before the replacement opens.
      if (report.gpu === 'high') {
        await p.evaluate(
          () => Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true }) && true,
        )
        const other = await p.evaluate(overReef, { chart, guide, q: routes[9][10] })
        console.log('WebGL fallback', other)
        assert.notEqual(other.gpu, 'high')
        assert(!other.gl && other.ready && other.inactive && other.resumed)
        assert(other.pixelDelta > 40 && other.visibleDelta > 40 && other.repeated < other.visibleDelta * 0.12)
      }
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}

async function overReef({ chart, guide, q }) {
  const { landscape } = await import('./landscape.js')
  const { rangeBearing } = await import('./crust.js')
  const { exerciseSky } = await import('./fieldsky.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, exerciseSky({ chart }, 'day', 2).chart, undefined, 'high')
  const root = view.scene.getObjectByName('Shallow reef')
  const gl = view.gl.getContext(),
    w = 980,
    h = 614
  const target = rangeBearing(guide.at, guide.focus.at, chart.radius)
  const state = { ...q, at: guide.at, height: 91, yaw: target.az, bank: 0, pitch: 0 }
  const tilt = Math.atan2(91 - 5.18, target.range)
  const time = 126
  const frame = () => new Promise(requestAnimationFrame)
  const draw = (t, quality = 'high') =>
    view.render(state, t, { weather: { seconds: t, preset: 'clear' }, preload: 'max', quality })
  const count = (k) =>
    root.visible
      ? root.children.filter((m) => m.visible && m.name.endsWith(' ' + k)).reduce((n, m) => n + m.count, 0)
      : 0
  const zoom = (z) => {
    view.lens(false)
    view.lens(true)
    view.drag(0, tilt - 0.11)
    view.zoom(1 / z)
  }
  try {
    view.resize(w, h, 1)
    await new Promise((ok) => view.startAtlas(ok, 1024))
    await view.prepare(state, 'max')
    zoom(1.38)
    for (let i = 0; i < 84; i++) {
      await frame()
      draw(time + i / 30)
    }
    const far = count(2) + count(1)
    zoom(8.1)
    for (let i = 0; i < 12; i++) {
      await frame()
      draw(time + 3 + i / 30)
    }
    const near = count(0) + count(1)
    const base = new Uint8Array(canvas.width * canvas.height * 4)
    const idle = new Uint8Array(base.length)
    const read = document.createElement('canvas')
    read.width = canvas.width
    read.height = canvas.height
    const sample = read.getContext('2d', { willReadFrequently: true })
    const picture = () => {
      let source = canvas
      if (view.lightStatus() === 'high') {
        source = canvas.nextElementSibling
        if (!source?.classList.contains('da-uplight') || source.hidden) throw Error('missing refracted image')
      }
      sample.drawImage(source, 0, 0)
      return sample.getImageData(0, 0, read.width, read.height).data
    }
    let seen, hidden, repeat
    // Compare the WebGL source for refraction at exactly the same
    // pose and time. Omit only these draws on the second pass.
    const renderer = view.gl,
      original = renderer.renderBufferDirect
    const pixels = (out) => gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, out)
    let current,
      skip = false,
      sampled = 0,
      calls = 0
    try {
      renderer.renderBufferDirect = function (cam, scene, geo, mat, mesh, group) {
        // Each water tile draws over the submerged pass. Read just
        // before the first tile, at the same point as planetLight.bed.
        if (current && mat.transparent && mat.defaultAttributeValues?.waveEdge) {
          pixels(current)
          sampled++
          current = null
        }
        if (mesh.parent === root) {
          calls++
          if (skip) return
        }
        return original.call(this, cam, scene, geo, mat, mesh, group)
      }
      current = base
      draw(time + 4)
      seen = picture()
      skip = true
      current = idle
      draw(time + 4)
      hidden = picture()
      draw(time + 4)
      repeat = picture()
    } finally {
      renderer.renderBufferDirect = original
    }
    const changes = (a, b) => {
      let changed = 0
      for (let i = 0; i < a.length; i += 4) {
        const delta = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
        if (delta > 16) changed++
      }
      return changed
    }
    const pixelDelta = changes(base, idle)
    // Compare the finished water image, with a repeated hidden pass as
    // a control for background motion and any uploads still in flight.
    const visibleDelta = changes(seen, hidden),
      repeated = changes(hidden, repeat)
    const ready = root.visible
    draw(time + 4, 'medium')
    const inactive = !root.visible
    for (let i = 0; i < 5; i++) {
      await frame()
      draw(time + 4.1 + i / 30)
    }
    const resumed = root.visible
    // Some devices need a few presentations to return from the medium
    // preset. Keep the software path covered if WebGPU is unavailable.
    for (let i = 0; i < 70 && view.lightStatus() !== 'high' && view.lightStatus() !== 'compat'; i++) {
      await frame()
      draw(time + 4.3 + i / 30)
    }
    const gpu = view.lightStatus()
    const optical = gpu === 'high' ? await waterPass() : undefined
    async function waterPass() {
      const { offsetPoint } = await import('./crust.js')
      async function hover(east, north, altitude, az, pitch, mag) {
        const at = offsetPoint(guide.at, east, north, chart.radius)
        Object.assign(state, {
          at,
          height: altitude,
          yaw: -1.99,
          bank: 0,
          pitch: 0,
          vs: 0,
          side: 0,
          speed: 0,
          groundSpeed: 0,
        })
        view.lens(false)
        view.lens(true)
        view.drag((az * Math.PI) / 180 - state.yaw, (pitch * Math.PI) / 180 - 0.11)
        view.zoom(1 / mag)
        for (let j = -70; j < 0; j++) {
          await frame()
          view.render(state, 463 + j / 30, {
            preload: 'max',
            weather: { seconds: 463 + j / 30, preset: 'clear' },
            cut: j === -70,
          })
        }
      }
      // Use the actual composite for a stationary high magnification view
      // with moving waves. Measure strong changes of direction in luminance
      // at the same pixel on successive frames.
      await hover(172, 25, 24, 61, 48, 5.5)
      const colonies = count(0)
      const x0 = Math.floor(0.335 * w),
        y0 = Math.floor(0.125 * h)
      const width = Math.floor(0.4 * w),
        height = Math.floor(0.455 * h)
      let last,
        before,
        delta = 0,
        flicker = 0,
        observations = 0
      for (let j = 0; j < 16; j++) {
        await frame()
        draw(463 + j / 30)
        const pixels = picture()
        const values = new Float32Array(width * height)
        let k = 0
        for (let y = y0; y < y0 + height; y++) {
          for (let x = x0; x < x0 + width; x++) {
            const i = (x + y * w) * 4
            const value = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
            values[k] = value
            if (before) {
              const step = value - last[k]
              delta += Math.abs(step)
              if (step * (last[k] - before[k]) < -28 * 28) flicker++
              observations++
            }
            k++
          }
        }
        before = last
        last = values
      }
      // A copper pennant with its fin above water. A second refracted
      // outline places an extra row of copper pixels under the eye.
      state.life = [
        {
          id: 41,
          kind: 1,
          at: offsetPoint(guide.at, -2647, -846, chart.radius),
          height: -0.78,
          yaw: -2.01,
          speed: 6.42,
          pitch: -0.045,
          bank: -0.051,
          stroke: 2.768,
          curl: -0.096,
        },
      ]
      await hover(-2667, -883, 23, 28, 23, 3.8)
      draw(463)
      const fish = picture(),
        lines = []
      let eyePixels = 0
      for (let y = Math.floor(0.605 * h); y < 0.755 * h; y++) {
        let amber = 0
        for (let x = Math.floor(0.347 * w); x < 0.49 * w; x++) {
          const i = (x + w * y) * 4
          const a = fish[i],
            g = fish[i + 1],
            b = fish[i + 2]
          if (a > 74 && a > g * 1.065 && g > b * 1.06) amber++
        }
        if (amber >= 2) {
          lines.push(y)
          eyePixels += amber
        }
      }
      const eyeSpan = lines.length ? (lines.at(-1) - lines[0] + 1) / h : 0
      return { colonies, step: delta / observations, reversals: flicker / observations, eyeSpan, eyePixels }
    }

    return {
      ready,
      far,
      near,
      pixelDelta,
      calls,
      sampled,
      gl: gl.getError(),
      inactive,
      resumed,
      visibleDelta,
      repeated,
      gpu,
      optical,
    }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
