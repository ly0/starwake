import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { cabinSection, duty, limits } from '../web/rescue.js'
import { squadFrame } from '../web/squadframe.js'
import { wingFrame } from '../web/wingframe.js'
import { sightLines, podFrames } from '../web/lifeboats.js'
import { localBounds } from '../web/localorbit.js'
import { Vector3, PerspectiveCamera } from 'three'

const dims = [
  [320, 568],
  [393, 844],
  [428, 926],
  [844, 390],
  [1152, 640],
  [1440, 926],
  [2400, 1480],
  [3600, 1200],
]
const camera = new PerspectiveCamera()
const target = new Vector3(),
  world = new Vector3(),
  vec = new Vector3(),
  front = new Vector3(),
  up = new Vector3(),
  d = new Vector3()
let checks = 0,
  frames = 0,
  teams = 0,
  sections = 0,
  margin = Infinity
for (const [w, h] of dims) {
  const bounds = localBounds(w, h)
  if (w < 650) bounds.bottom = h - 145 - 231
  else bounds.left = (w >= 900 ? 68 : 10) + 330
  const { left, right, top, bottom } = bounds
  assert(bottom > top + 1)
  for (const [classID, hull] of catalog.hulls.entries()) {
    const first = hull.length / 1000
    const second = catalog.npcHulls[10].length / 1000
    for (const range of [1.15, 3, 5.6, 20]) {
      for (let j = 0; j < 28; j++) {
        d.set(Math.cos(j * 0.87), Math.sin(j * 1.2), Math.sin(j * 0.87))
          .normalize()
          .multiplyScalar(range)
        up.set(0.6 * Math.cos(j * 0.344), 0.8, 0.6 * Math.sin(j * 0.344))
        front
          .set(Math.sin(j * 0.21), 0.2, Math.cos(j * 0.21))
          .cross(up)
          .normalize()
        const delta = d.toArray()
        const corridors = sightLines(delta, front.toArray(), up.toArray())
        const shot = wingFrame(delta, first, second, { w, h, bounds, fov: 51, flank: j % 2 ? 1 : -1, corridors })
        function useCamera(shot) {
          camera.fov = shot.fov
          camera.near = 0.003
          camera.far = 1200
          camera.position
            .set(
              -Math.sin(shot.yaw) * Math.cos(shot.pitch),
              Math.sin(shot.pitch),
              Math.cos(shot.yaw) * Math.cos(shot.pitch),
            )
            .multiplyScalar(shot.range)
          camera.lookAt(target)
          camera.setViewOffset(w, h, w * 0.5 - shot.ox, h * 0.5 - shot.oy, w, h)
          camera.updateMatrixWorld()
        }
        useCamera(shot)
        const project = (pos) => {
          const p = pos.project(camera)
          const x = (1 + p.x) * w * 0.5,
            y = (1 - p.y) * h * 0.5
          margin = Math.min(margin, x - left, right - x, y - top, bottom - y)
          if (margin < 0 || !(p.z > -1 && p.z < 1)) throw Error([classID, j, range, w, h, margin, p.z].join(' '))
          checks++
        }
        // Denser than the camera's support samples. Evaluate the server's
        // curve independently, including both hull envelopes.
        for (let i = 0; i < 3; i++)
          for (let tick = 0; tick <= 80; tick++) {
            const a = tick / 80
            const t = a * a * (3 - 2 * a)
            const side = 1 - i
            world
              .copy(d)
              .multiplyScalar(0.5 - t)
              .addScaledVector(front, (1 - t) * side * (0.098 + t))
              .addScaledVector(up, (1 - t) * (0.045 + 1.68 * t))
            project(world)
          }
        for (const side of [-1, 1])
          for (let i = 0; i < 24; i++) {
            vec
              .set(Math.sin(i * 1.77), Math.cos(i), Math.sin(i * 0.71))
              .normalize()
              .multiplyScalar(0.625 * (side > 0 ? second : first))
            project(vec.addScaledVector(d, 0.5 * side))
          }
        frames++
        if (j % 4 !== 0) continue
        // Simulate 1..5 additional responders, anywhere in the 7 km frame.
        const center = d.clone().multiplyScalar(0.5)
        const crew = Array.from({ length: 1 + ((classID + j) % 5) }, (_, k) => {
          const az = classID * 0.72 + 1.38 * k + j
          const offset = new Vector3(Math.cos(az), Math.sin(az * 1.3), Math.sin(az))
            .normalize()
            .multiplyScalar([3, 1.15, 5.6, 7][(classID + k) % 4])
            .add(center)
          return {
            id: 'boat' + k,
            offset: offset.toArray(),
            radius: catalog.hulls[(k + classID) % 8].length * 0.000625,
          }
        })
        const pair = { delta, corridors, first, second, crew },
          opts = { w, h, bounds, fov: 51 }
        const group = squadFrame(pair, opts)
        assert.equal(squadFrame(pair, opts, group).bearing, group.bearing)
        useCamera(group)
        const relative = new Vector3()
        const arrivals = [{ offset: d.clone().multiplyScalar(-0.5).toArray(), radius: first * 0.625 }, ...crew]
        for (const { offset, radius } of arrivals) {
          const receiver = new Vector3(...offset)
          for (let k = 0; k < 32; k++) {
            relative
              .set(Math.cos(k * 0.72), Math.sin(k * 1.31), Math.sin(k * 0.72))
              .normalize()
              .multiplyScalar(radius)
            project(world.copy(receiver).add(relative))
            project(world.copy(center).addScaledVector(relative, (second * 0.625) / radius))
          }
          for (let side = -1; side <= 1; side++)
            for (let tick = 0; tick <= 48; tick++) {
              const progress = tick / 48
              const t = progress ** 2 * (3 - 2 * progress)
              world
                .copy(center)
                .lerp(receiver, t)
                .addScaledVector(front, side * (0.098 + t) * (1 - t))
                .addScaledVector(up, (0.045 + 1.68 * t) * (1 - t))
              if (tick % 7 === 0) {
                const width = w < 390 ? 288 : 324,
                  height = 84
                const section = cabinSection(center, receiver, world, width, height)
                for (const [x, y] of [section.left, section.right, section.pod])
                  assert(x >= 38 && x <= width - 38 && y >= 23 && y <= height - 9)
                assert.equal(section.metres, Math.round(receiver.distanceTo(world) * 1000))
                sections++
              }
              project(world)
            }
        }
        teams++
      }
    }
  }
}
const at = podFrames(),
  sector = { id: 0 }
const msg = (frame, x) => ({
  sector,
  frame,
  rescue: { id: 'rescue', pods: x === null ? [{ done: true }, {}, {}] : [{ point: [x, 1100, -20] }, {}, {}] },
})
let q = msg(1, 0)
const start = at(q, 200)
assert.equal(start[0].x, 0)
q = msg(2, 2000)
let prev = -1
for (let t = 400; t <= 600; t += 5) {
  const v = at(q, t)[0]
  assert(v.x >= prev && v.x < 0.39)
  prev = v.x
}
assert.equal(at(msg(3, null), 600)[0], null)
assert.equal(at(msg(4, 1000), 800)[0].x, 0.1)
assert.equal(at({ sector, frame: 5 }, 1000).length, 0)
const sample = {
  catalog,
  me: {},
  id: 'pilot',
  self: {},
  now: () => 157,
  scene: { rescue: { id: 'call', left: 60, pods: [{}, {}, {}] } },
  entities: [
    { id: 'base', kind: 'station' },
    { id: 'call', distance: 3, vector: { speed: 5 } },
  ],
}
const decision = (extra, i = 2) => limits({ ...duty(sample), ...extra }, i)
assert.equal(decision({}), '')
assert.equal(decision({ distance: 3.6, speed: 110 }), '')
assert.equal(decision({ distance: 1.149 }), '过近')
assert.equal(decision({ speed: 110.001 }), '减速')
assert.equal(decision({ blocked: true }), '航行中')
assert.equal(decision({ other: true }), '等待')
sample.scene.rescue.left = 49
assert.equal(decision({}), '时间不足')
assert.equal(decision({}, 1), '')
sample.scene.rescue.pods = [{ done: true, owner: 'pilot' }, { back: 14 }, { owner: 'partner' }]
assert.deepEqual(
  [0, 1, 2].map((i) => decision({}, i)),
  ['已撤离', '返航 3s', '接驳中'],
)
sample.brief = { career: { rescue: { incident: 'call', mask: 1 } } }
assert.equal(duty(sample).people, 4)
sample.scene.rescue.id = 'another'
assert(duty(sample).other)
assert(!duty(sample).live)
console.log('PASS rescue readiness, squad views', teams, 'sections', sections)
console.log(
  'PASS rescue 3D trajectories, all hulls, moving camera, frames',
  frames,
  'points',
  checks,
  'minimum margin px',
  margin,
)
