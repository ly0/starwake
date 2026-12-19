// Use independent Go trajectories and projected Three.js camera bounds.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync, createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import * as T from 'three'
import { manifest } from '../web/astrometry.js'
import { wingPaths, lineupAt, bearingFor, wingBounds, formationView } from '../web/lineup.js'
import { formationLeg } from '../web/formation.js'
import { transferAt } from '../web/sightline.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const tmp = mkdtempSync(join(tmpdir(), 'sw-lineup-'))
const file = join(tmp, 'geometry')
const camera = new T.PerspectiveCamera()
const point = new T.Vector3(),
  target = new T.Vector3(),
  forward = new T.Vector3()
let tracks = 0,
  readings = 0,
  flights = 0,
  samples = 0,
  framesChecked = 0,
  corners = 0,
  drift = 0,
  worst = 0
function verify(group, view, w, h, clear, caption) {
  const box = wingBounds(w, h, clear, caption)
  const data = formationView(group, view, w, h, box)
  camera.position.fromArray(data.aim).addScaledVector(forward.fromArray(data.view), -data.range)
  camera.lookAt(target.fromArray(data.aim))
  camera.fov = data.fov
  camera.setViewOffset(w, h, w / 2 - data.ox, h / 2 - data.oy, w, h)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  framesChecked++
  for (const row of group) {
    // Circumscribe an entire hull using a 0.61-length sphere. Rotate
    // its samples in camera coordinates at each of the supplied points.
    for (let k = 0; k < 16; k++) {
      const az = k * 0.392699081698724
      point
        .set(Math.sin(az), Math.cos(az), 0)
        .multiplyScalar(row.length * 0.61)
        .applyQuaternion(camera.quaternion)
      point.add(target.fromArray(row.rel)).project(camera)
      const x = ((point.x + 1) * w) / 2,
        y = ((1 - point.y) * h) / 2
      worst = Math.max(worst, box.left - x, x - box.right, box.top - y, y - box.bottom)
      if (!(worst < 0.1 && Math.abs(point.z) < 1))
        throw Error(JSON.stringify({ w, h, box, x, y, z: point.z, worst, data }))
      corners++
    }
  }
}
try {
  execFileSync('go', ['test', '-count=1', '-run', '^TestWingCoordinates$', './internal/sim'], {
    env: { ...process.env, STARWAKE_WING_CHECK: file },
  })
  let left = 0,
    state,
    all,
    path,
    look,
    route
  for await (const ln of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) {
    if (!left) {
      const [system, from, to, head, frames, wing, entities] = JSON.parse(ln)
      const me = entities[head],
        id = me.id,
        self = { ...me, wing }
      state = { me, id, self, scene: { sector: { id: system, orbit: from }, entities }, catalog }
      const result = manifest(state)
      assert.equal(Math.round((result.time - 2.6) * 5), frames)
      path = result.path
      all = wingPaths(state, path)
      assert.equal(all.length, entities.length)
      route = { from, to, frames, class: self.class ?? 0, pace: wing.pace }
      look = bearingFor(all, path)
      left = 10
      flights++
      tracks += all.length
      continue
    }
    left--
    const [step, fraction, positions] = JSON.parse(ln)
    const { from, to, frames, pace } = route,
      sector = state.scene.sector.id
    const phase = step / frames
    state.self.phase = phase
    const o = formationLeg(state, { sector, moving: true, leg: { ...route, elapsed: step } })
    const p = transferAt(sector, from, to, pace, phase, path)
    assert.ok(o && Math.abs(o.fraction - fraction) < 1e-10)
    assert.ok(Math.abs(p.fraction - fraction) < 1e-10)
    const group = lineupAt(all, path, p.fraction)
    for (const [i, q] of group.entries()) {
      const error = Math.hypot(...positions[i].map((v, j) => v - q.rel[j]))
      drift = Math.max(drift, error)
      if (!(drift < 0.0002))
        throw Error(
          JSON.stringify({
            sector,
            from,
            to,
            head: state.id,
            i,
            q: q.rel,
            want: positions[i],
            phase,
            error,
          }),
        )
      readings++
    }
    samples++
    if (phase > 0.18 && phase < 0.81) {
      for (const [w, h, clear, caption] of [
        [320, 420, true, true],
        [390, 844, true, true],
        [844, 390, false, false],
        [1440, 860, false, false],
        [1920, 1080, true, true],
        [2440, 920, true, false],
      ]) {
        verify(group, look, w, h, clear, caption)
      }
    }
  }
  assert.equal(left, 0)
  assert.ok(tracks > 25000 && readings === tracks * 10)
  console.log('PASS synchronized flights', {
    flights,
    tracks,
    samples,
    readings,
    driftKM: drift,
    framesChecked,
    corners,
    worst,
  })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
