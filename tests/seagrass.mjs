import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { Crust, basis, polar } from '../web/crust.js'
import { bladeFan, grassBeds } from '../web/seagrass.js'
import { grassRadius, grassStride, patchSurvey, reefSpan } from '../web/reefscape.js'
import { reefChart } from '../web/reefchart.js'
import { overlooks } from '../web/overlook.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

// The fine mesh at zero detail must cover the distant mesh exactly.
// Strip triangles which collapse to a point or edge at handover.
function collapsed(fine) {
  const g = bladeFan(fine)
  const { position, ribbon, rib } = g.attributes
  const key = (j) => {
    if (rib.getY(j)) return 'root'
    return [
      position.getX(j),
      rib.getZ(j),
      position.getZ(j),
      ribbon.getX(j),
      ribbon.getY(j),
      ribbon.getZ(j),
      ribbon.getW(j),
      rib.getX(j),
      rib.getW(j),
    ].join(',')
  }
  const kept = []
  for (let n = 0; n < g.index.count; n += 3) {
    const t = [n, n + 1, n + 2].map((i) => key(g.index.getX(i)))
    if (new Set(t).size === 3) kept.push(t)
  }
  g.dispose()
  return kept
}
const coarse = collapsed(false)
assert.equal(coarse.length, 54)
assert.deepEqual(collapsed(true), coarse)

const { chart, routes } = await chartworld('cameraProof/coral')
const ground = new Crust(chart)
const survey = (port) => patchSurvey(ground, port)
const pass = (port) => overlooks(chart, port, ground)[0].at
let checked = 0,
  places = 0,
  worst = 0,
  extremes = [10, 0]
for (const { at } of chart.sites) {
  const plan = survey(at)
  const { u, e, n } = basis(at)
  const [x, , z] = plan.where(pass(at))
  let here = 0
  for (let a = -2; a <= 2; a++)
    for (let b = -2; b <= 2; b++) {
      const i = Math.floor(x / reefSpan) + a,
        k = Math.floor(z / reefSpan) + b
      const rows = plan.tile(i, k)
      const v = plan.shoots(i, k, rows)
      assert.deepEqual(rows, survey(at).tile(i, k))
      assert.equal(v.length % grassStride, 0)
      assert.deepEqual(v, survey(at).shoots(i, k, rows))
      for (let j = 0; j < v.length; j += grassStride) {
        const [x, y, z, h, d, yaw, tint, phase] = v.subarray(j, j + grassStride)
        assert(h > 0.289 && h < d - 0.739 && d >= 1.059 && d < 8.601)
        assert(yaw >= 0 && yaw < 2 * Math.PI && tint >= 0 && tint <= 1 && phase >= 0 && phase <= 1)
        const q = polar(u.map((s, t) => s * (ground.R + y) + e[t] * x - n[t] * z))
        worst = Math.max(worst, Math.abs(d + ground.at(q)))
        extremes[0] = Math.min(extremes[0], d)
        extremes[1] = Math.max(extremes[1], d)
        here++
      }
    }
  assert(here > 0)
  checked += here
  places++
}
assert(worst < 0.001 && checked > 1000 && extremes[0] < 2 && extremes[1] > 6)
console.log('Anchors', { places, checked, worst, extremes, triangles: coarse.length })

const port = chart.sites[2].at,
  centre = pass(port),
  plan = survey(port)
const fallback = reefChart(ground, port, () => {
  throw Error('no worker')
})
let rooted = 0
for (let j = 1; j <= 25; j++) {
  const grid = fallback.update(centre)
  const ready = Array.from(grid.tiles.values()).filter((t) => t.rows)
  assert.equal(ready.length, j)
  const { i, k, grass, rows } = ready.at(-1)
  assert.deepEqual(grass, plan.shoots(i, k, rows))
  rooted += grass.length / grassStride
}
assert(rooted > 0)
fallback.dispose()

// All instances survive a buffer expansion, including their per-plant
// data. A frustum miss or the far cutoff leaves no old draw visible.
const group = new Group()
const field = grassBeds(group, { shelfView: { value: new Vector3(0, 0, 1) } })
const [fine, far] = group.children
const all = { intersectsSphere: () => true }
const eye = new Vector3()
const many = new Float32Array(grassStride * 1200)
for (let n = 0; n < 1200; n++)
  many.set([n * 0.0001, -2, 12, 0.85, 2, n / 250, n / 1200, 0.5], n * grassStride)
for (const [pixels, draw] of [
  [100, far],
  [700, fine],
  [100, far],
]) {
  field.select(many, eye, all, pixels, 1)
  assert.equal(field.flush(), 1200)
  assert.equal(draw.geometry.instanceCount, 1200)
  const { grassRoot, grassTurn } = draw.geometry.attributes
  assert.equal(grassRoot.getX(1199), many[1199 * grassStride])
  assert.equal(grassTurn.getZ(0), 0)
  assert.equal(grassTurn.getZ(1199), many[1199 * grassStride + 6])
  assert.equal(grassTurn.getW(1199), draw === fine ? 1 : 0)
  assert(draw.visible && !(draw === fine ? far : fine).visible)
}
field.select(many, eye, { intersectsSphere: () => false }, 500, 1)
assert.equal(field.flush(), 0)
const farEye = new Vector3(0, 0, -grassRadius)
field.select(many, farEye, all, 12000, 1)
assert.equal(field.flush(), 0)
assert(!fine.visible && !far.visible)
field.dispose()
console.log('PASS fallback and LOD', { rooted })

if (!process.argv.includes('--data')) {
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1104, 720, 0)
      const scene = { chart, centre, pose: routes[9][10] }
      const check = (r) => {
        console.log(r)
        assert.equal(r.gl, 0)
        assert(r.fine > 0 && r.far > 0 && r.gone && r.back)
        assert(r.bed > 180 && r.visible > 80, 'missing leaves under water')
        assert.equal(r.covered, r.fine, 'the wave solver needs the sand depth beneath each root')
        assert(r.current > 80 && r.current < r.bed * 2.5, 'leaves must follow the swell')
        assert(r.repeat < Math.max(5, 0.01 * r.current), 'drift with frozen waves')
        assert(r.calls === 1 && r.moved, 'one visible batch fed by moving water')
      }
      const a = await p.evaluate(inlet, scene)
      if (process.argv.includes('--require-device')) assert.equal(a.gpu, 'high')
      check(a)
      if (a.gpu === 'high') {
        await p.evaluate(() => {
          Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true })
        })
        const b = await p.evaluate(inlet, scene)
        assert.notEqual(b.gpu, 'high')
        check(b)
      }
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}

async function inlet({ chart, centre, pose }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const { exerciseSky } = await import('./fieldsky.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, exerciseSky({ chart }, 'day', 2).chart, undefined, 'high')
  const reef = view.scene.getObjectByName('Shallow reef')
  const fan = reef.getObjectByName('Sea grass blades')
  const far = reef.getObjectByName('Sea grass shoots')
  const renderer = view.gl,
    gl = renderer.getContext()
  const w = 980,
    h = 614,
    t = 463
  const q = {
    ...pose,
    at: offsetPoint(centre, -2.27, 0.503, chart.radius),
    height: 42.8,
    yaw: -1.35,
    bank: 0,
    pitch: 0,
    side: 0,
    vs: 0,
    speed: 0,
    groundSpeed: 0,
  }
  const aim = (degrees, down, mag) => {
    view.lens(false)
    view.lens(true)
    const a = (degrees * Math.PI) / 180 - q.yaw
    view.drag(Math.atan2(Math.sin(a), Math.cos(a)), (down * Math.PI) / 180 - 0.11)
    view.zoom(1 / mag)
  }
  const draw = (seconds, quality = 'high') =>
    view.render(q, seconds, { preload: 'max', quality, weather: { seconds, preset: 'clear' } })
  const frame = () => new Promise(requestAnimationFrame)
  const original = renderer.renderBufferDirect
  try {
    // Isolate blade motion without advancing the camera, caustics, or sea.
    const skin = fan.material,
      build = skin.onBeforeCompile
    let shifts = [],
      skip = false,
      shift = 0,
      pre,
      calls = 0,
      covered = 0
    skin.onBeforeCompile = (s, r) => {
      build.call(skin, s, r)
      shifts = ['seaPhase', 'priorSeaPhase'].map((key) => {
        const ref = s.uniforms[key]
        const live = ref.value.clone()
        s.uniforms[key] = { value: live }
        return { ref, live }
      })
    }
    renderer.renderBufferDirect = function (cam, world, geo, mat, mesh, group) {
      if (mat === skin) {
        if (skip) return
        calls++
        for (const { ref, live } of shifts) {
          live.copy(ref.value)
          live.x += shift
          live.y -= shift * 0.86
        }
      }
      if (pre && mat.transparent && mat.defaultAttributeValues?.waveEdge) {
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pre)
        pre = undefined
        // Surf breaks against the ground underneath a porous canopy.
        // Read the actual atlas used by the sea, including cached stamps.
        const floor = mat.uniforms.reefFloor.value
        const centre = floor.guide,
          n = floor.extent
        const { grassRoot, grassTurn } = fan.geometry.attributes
        covered = 0
        for (let i = 0; i < fan.geometry.instanceCount; i++) {
          const x = Math.floor(grassRoot.getX(i) - centre.x + n / 2)
          const z = Math.floor(grassRoot.getZ(i) - centre.y + n / 2)
          if (floor.data[x + z * n] >= Math.round(32 * grassTurn.getY(i))) covered++
        }
      }
      return original.call(this, cam, world, geo, mat, mesh, group)
    }
    view.resize(w, h, 1)
    await new Promise((ok) => view.startAtlas(ok, 1024))
    await view.prepare(q, 'max')
    aim(98, 60, 1.32)
    for (let i = -95; i < -12; i++) {
      await frame()
      draw(t + i / 30)
    }
    const distant = far.visible ? far.geometry.instanceCount : 0
    const old = shifts[0].ref.value.clone()
    aim(101.68, 62.74, 16)
    view.polarize()
    for (let i = -12; i < 0; i++) {
      await frame()
      draw(t + i / 30)
    }
    const moved = old.distanceTo(shifts[0].ref.value) > 0.05
    const fine = fan.visible ? fan.geometry.instanceCount : 0
    const gpu = view.lightStatus()
    const read = document.createElement('canvas')
    read.width = w
    read.height = h
    const ctx = read.getContext('2d', { willReadFrequently: true })
    const picture = () => {
      const source = gpu === 'high' ? canvas.nextElementSibling : canvas
      if (!source || source.hidden) throw Error('missing sea')
      ctx.drawImage(source, 0, 0, w, h)
      return ctx.getImageData(0, 0, w, h).data
    }
    const changes = (a, b) => {
      let n = 0
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 16) n++
      }
      return n
    }
    const bed = () => {
      const out = new Uint8Array(w * h * 4)
      pre = out
      calls = 0
      draw(t)
      if (pre) throw Error('missing submerged pass')
      return out
    }
    const seen = bed(),
      water = picture()
    const batches = calls
    shift = 1.77
    const pushed = bed()
    shift = 0
    const restored = bed()
    skip = true
    const hidden = bed(),
      without = picture()
    skip = false
    draw(t, 'medium')
    const gone = !reef.visible
    for (let j = 1; j <= 6; j++) {
      await frame()
      draw(t + j / 30)
    }
    return {
      gpu,
      gl: gl.getError(),
      covered,
      fine,
      far: distant,
      moved,
      calls: batches,
      bed: changes(seen, hidden),
      current: changes(seen, pushed),
      repeat: changes(seen, restored),
      visible: changes(water, without),
      gone,
      back: reef.visible && fan.visible,
    }
  } finally {
    renderer.renderBufferDirect = original
    view.dispose()
    canvas.remove()
  }
}
