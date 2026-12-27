import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { decode } from '../web/keel.js'
import { submesh } from '../web/rotors.js'
import { panes, glassFlow } from '../web/glassflow.js'

const rig = JSON.parse(await readFile(new URL('../web/media/descent/sandpiper.json', import.meta.url)))
const binary = await readFile(new URL('../web/media/descent/sandpiper.bin', import.meta.url))
const { layers } = decode(
  binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.length),
  null,
)
const part = rig.parts.find((p) => p.group === 'windscreen')
const pane = submesh(layers[0], ...part.steel, new Vector3(...rig.groups.windscreen.pivot))
const { layout, area } = panes(pane, rig.scale)
const eye = new Vector3(-0.435, 1.125, -2.57).multiplyScalar(rig.scale)
assert.equal(layout.length, 48)
assert(area > 81.6 && area < 81.8)
let joined = 0
for (const p of layout) {
  assert(p.normal.dot(p.a.clone().sub(eye)) > 0)
  assert(Math.abs(p.normal.length() - 1) < 1e-12)
  for (const other of p.next) {
    if (!other) continue
    assert(other.next.includes(p))
    joined++
  }
}
assert.equal(joined, 124)

const film = glassFlow(pane, rig.scale)
const twin = glassFlow(pane, rig.scale)
const { count, moving, data } = film
const pinned = data.slice(moving * 12)
assert(count < 16000 && count > 9000 && moving > 700 && moving < 1800)
assert.equal(data.length, twin.data.length)
assert(data.every((value, i) => Object.is(value, twin.data[i])), 'unstable seed on re-entry')
const pos = new Vector3()
const n = new Vector3()
const tmp = new Vector3()
const velocity = new Vector3()
let checked = 0,
  peak = 0
function onGlass(number) {
  for (let k = 0; k < number; k++) {
    const base = k * 12
    pos.fromArray(data, base)
    n.fromArray(data, base + 4)
    assert(data[base + 3] > 0 && data[base + 3] < 0.025)
    assert(data[base + 7] >= 0 && data[base + 7] <= 1)
    assert(k < moving ? data[base + 11] >= 0 && data[base + 11] <= 1 : data[base + 11] === -1)
    let best = Infinity
    for (const { a, du, dv, normal } of layout) {
      if (n.dot(normal) < 0.999999) continue
      tmp.subVectors(pos, a)
      const u = du.dot(tmp)
      const v = dv.dot(tmp)
      if (Math.min(u, v, 1 - u - v) < -0.00001) continue
      best = Math.min(best, Math.abs(tmp.dot(normal)))
    }
    assert(best < 0.000002, 'drop outside the pressure canopy')
    peak = Math.max(best, peak)
    checked++
  }
}
onGlass(count)
const gravity = new Vector3(0, -9.81, 0)
const flow = new Vector3(0, -8.4, 0)
const downhill = new Vector3()
const upwind = new Vector3()
const before = data.slice(0, moving * 12)
let drains = 0,
  bends = 0,
  maxSlip = 0
for (let i = 0; i < 300; i++) {
  before.set(data.subarray(0, moving * 12))
  const dt = i % 71 === 0 ? 0.1 : 1 / 60
  if (i === 120) flow.set(0, -8.4, 115)
  if (i === 240) {
    gravity.set(8, 1, -5)
    flow.set(-89, 122, -375)
  }
  film.advance(dt, gravity, flow)
  for (let base = 0; base < before.length; base += 12) {
    velocity.fromArray(data, base + 8)
    if (!data[base + 11]) {
      assert.equal(velocity.lengthSq(), 0, 'streak inherited by a new drop')
      drains++
      continue
    }
    n.fromArray(data, base + 4)
    if (n.dot(tmp.fromArray(before, base + 4)) < 0.9999) bends++
    maxSlip = Math.max(maxSlip, Math.abs(n.dot(velocity)))
    assert(velocity.length() < 5, 'unbounded flow')
  }
  if (i % 10 === 0) onGlass(moving)
  if (i === 110 || i === 230) {
    for (let k = 0; k < moving; k++) {
      const base = k * 12
      const n = data[base + 5]
      if (n < 0.76 || data[base + 6] > -0.26) continue
      velocity.fromArray(data, base + 8)
      const target = i === 110 ? downhill : upwind
      target.add(velocity)
    }
  }
}
assert(maxSlip < 1e-6, 'streak points through the glass')
assert(drains > 1500 && bends > 3500)
assert(downhill.y < -1 && downhill.z < -1)
assert(upwind.y > 1 && upwind.z > 1)
assert.deepEqual(data.subarray(12 * moving), pinned)
assert.deepEqual(twin.data.subarray(12 * moving), pinned)
assert(data.every(Number.isFinite))
console.log('PASS sealed windscreen, gravity, relative wind, panel crossings and drainage', {
  count,
  moving,
  area,
  joined,
  checked,
  peak,
  drains,
  bends,
  maxSlip,
})
