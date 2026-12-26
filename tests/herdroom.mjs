// Exercise the complete orbit against real stride data and the triangles
// of each posed LOD. The renderer only uses the small set of joint bounds.
import assert from 'node:assert/strict'
import * as T from 'three'
import { checkedHide } from './hide.mjs'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'
import { Crust } from '../web/crust.js'
import { tine } from '../web/tine.js'
import { bristle } from '../web/bristle.js'
import { herdRoom } from '../web/herdroom.js'

const { chart, line } = await chartworld('hoofProof')
const field = new Crust(chart)
const models = []
models[3] = await checkedHide('tine')
models[4] = await checkedHide('bristle')
const units = new Map()
const lift = herdRoom(models, units)
const camera = new T.PerspectiveCamera(48, 1, 0.33, 460000)
const pos = new T.Vector3(),
  hit = new T.Vector3(),
  tri = new T.Triangle()
let poses = 0,
  faces = 0,
  room = Infinity,
  touched = 0
for (const [kind, small, create] of [
  [3, false, tine],
  [3, true, tine],
  [4, false, bristle],
]) {
  const model = models[kind],
    animal = create(model, null, small),
    mesh = animal.rig
  const node = new T.Group()
  node.add(mesh)
  node.position.set(-7, 1, 9)
  const vertices = Array.from({ length: mesh.geometry.attributes.position.count }, () => new T.Vector3())
  const rows = line.flat().filter((v) => v.kind === kind && !!v.small === small)
  const targets = rows.filter((v) => v.graze > 0.75)
  for (let j = 0; j < 24; j++) {
    const set = targets.length && j % 4 === 0 ? targets : rows
    const v = set[Math.floor(set.length * ((j * 0.618033989) % 1))]
    node.rotation.set(v.pitch || 0, -v.yaw, v.bank || 0, 'YXZ')
    mesh.geometry = model.levels[j % 3]
    animal.pose(0.2 * j, v, field)
    node.updateMatrixWorld(true)
    for (let i = 0; i < vertices.length; i++)
      mesh.getVertexPosition(i, vertices[i]).applyMatrix4(mesh.matrixWorld)
    units.clear()
    units.set(v.id, { mesh, node })
    // Put the eye exactly on a moving surface, once with the animal
    // selected, then with that same animal walking past the observer.
    const p = vertices[(j * 9587 + 71) % vertices.length]
    camera.aspect = [0.46, 1.6, 2.4, 3.5][j % 4]
    camera.position.copy(p)
    lift(camera, v.id)
    assert(camera.position.equals(p))
    node.visible = false
    lift(camera, -1)
    assert(camera.position.equals(p))
    node.visible = true
    lift(camera, -1)
    const edge = Math.tan((camera.fov * Math.PI) / 360)
    const radius = camera.near * Math.sqrt(1 + edge * edge * (1 + camera.aspect ** 2))
    assert(camera.position.y >= p.y + radius)
    assert.equal(camera.position.x, p.x)
    assert.equal(camera.position.z, p.z)
    const indices = mesh.geometry.index.array
    for (let i = 0; i < indices.length; i += 3) {
      tri.set(vertices[indices[i]], vertices[indices[i + 1]], vertices[indices[i + 2]])
      tri.closestPointToPoint(camera.position, hit)
      room = Math.min(room, camera.position.distanceTo(hit) - radius)
      faces++
    }
    if (v.graze > 0.75) touched++
    pos.set(p.x + 48, p.y, p.z)
    camera.position.copy(pos)
    lift(camera, -1)
    assert(camera.position.equals(pos))
    poses++
  }
  animal.dispose()
}
for (const m of models) if (m) for (const g of m.levels) g.dispose()
console.log('Clearance', { poses, faces, touched, room })
assert(poses === 72 && faces > 1000000 && touched > 0 && room > 0.116)

const { routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1120, 700, 0)
    const r = await p.evaluate(cross, { chart, pose: routes[0][0] })
    console.log('Crossing', r)
    assert.equal(r.gl, 0)
    assert(r.visible === r.frames && r.frames > 200)
    assert(r.bearing < 1e-6 && r.rest < 0.001)
    assert(r.deer > 1.1 && r.hunter > 0.44)
    assert(r.juvenile < r.deer && r.juvenile > 0)
    assert(r.step < 0.24)
    assert(r.crowd < 1e-6 && r.margin > 0.2)
    assert.deepEqual(errors, [])
    console.log('PASS posed mesh, orbit clearance, moving neighbours')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function cross({ chart, pose }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const v = await landscape(canvas, chart, undefined, 'compat')
  const at = offsetPoint(chart.home, 165, 359, chart.radius)
  const subject = { id: 6, kind: 3, small: true, at, height: v.c.level(at), yaw: -1.74, stroke: 0, speed: 0 }
  const state = { ...pose, life: [subject] }
  let frames = 0,
    visible = 0,
    bearing = 0,
    rest = 0,
    step = 0
  const draw = async () => {
    await new Promise(requestAnimationFrame)
    v.render(state, 202, { cut: true, preload: 'max', weather: { seconds: 202, preset: 'clear' } })
  }
  try {
    v.resize(768, 480, 1)
    await new Promise((done) => v.startAtlas(done, 1024))
    await v.prepare(state, 'max')
    v.observe(subject.id)
    v.drag(0.95, -0.53)
    v.zoom(0.92)
    for (let i = 0; i < 6; i++) await draw()
    const base = v.cam.position.clone(),
      eye = v.cam.position
    const test = async (id, kind, small) => {
      let prev = 0,
        rise = 0
      for (let i = -60; i <= 60; i++) {
        const other = offsetPoint(at, base.x + 0.14 * i, -base.z, chart.radius)
        state.life = [
          subject,
          { id, kind, at: other, height: subject.height + base.y - 1.76, yaw: 0, stroke: 0, speed: 0, small },
        ]
        await draw()
        const mesh = v.scene.getObjectByName('field-' + id)
        if (mesh?.visible && mesh.children[0].castShadow) visible++
        const d = eye.y - base.y
        bearing = Math.max(bearing, Math.hypot(eye.x - base.x, eye.z - base.z))
        if (Math.abs(i) === 60) rest = Math.max(rest, Math.abs(d))
        rise = Math.max(rise, d)
        step = Math.max(step, Math.abs(d - prev))
        prev = d
        frames++
      }
      return rise
    }
    const deer = await test(1, 3, false)
    const juvenile = await test(3, 3, true)
    const hunter = await test(8, 4, false)
    // Two adult animals on the same crossing. Exchange their roles in
    // the existing scene to check that iteration order has no effect.
    const neighbour = (id, dy) => ({
      id,
      kind: 3,
      at: offsetPoint(at, base.x, -base.z, chart.radius),
      height: subject.height + base.y - 1.76 + dy,
      yaw: 0,
      speed: 0,
      stroke: 0,
    })
    async function measure(...others) {
      state.life = [subject, ...others]
      await draw()
      return eye.y
    }
    // Horn size and the stride phase vary by ID. Measure the two
    // animals separately at both heights for the expected maxima.
    const left = await measure(neighbour(1, 0))
    const right = await measure(neighbour(9, 0))
    const highLeft = await measure(neighbour(1, 2))
    const highRight = await measure(neighbour(9, 2))
    const both = await measure(neighbour(1, 0), neighbour(9, 2))
    const swapped = await measure(neighbour(1, 2), neighbour(9, 0))
    const crowd = Math.max(Math.abs(both - highRight), Math.abs(swapped - highLeft))
    const margin = Math.min(highRight - left, highLeft - right)
    return {
      deer,
      juvenile,
      hunter,
      visible,
      frames,
      bearing,
      step,
      rest,
      crowd,
      margin,
      gl: v.gl.getContext().getError(),
    }
  } finally {
    v.dispose()
    canvas.remove()
  }
}
