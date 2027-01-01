// Offline field, physical mount points and independent circuits. The
// actual depth resolve, occlusion and picking are exercised in commanddeck.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import * as T from '../web/vendor/three.module.js'
import { frames, readVents, ventField } from '../web/ventfield.js'
import { cabinHeat } from '../web/cabinheat.js'
import { watchPlan } from '../web/galleryframe.js'

const file = await readFile(new URL('../web/media/ventfire.bin', import.meta.url))
const data = Uint8Array.from(file).buffer
const { bytes, lights } = await readVents(data)
const [w, h, d, cols, rows] = file.subarray(5, 10)
assert.equal(w * h * d * 2 * frames, bytes.length)
assert.equal(lights.length, frames * 4)
assert(lights.every(Number.isFinite))
assert(file.byteLength < 8 * 1024 * 1024)
const invalid = data.slice(0)
new Uint8Array(invalid)[7]++
await assert.rejects(readVents(invalid))
await assert.rejects(readVents(data.slice(0, -17)))

function offset(frame) {
  return (
    (frame % cols) * w +
    (Math.floor(frame / cols) % rows) * h * cols * w +
    Math.floor(frame / (cols * rows)) * cols * w * rows * h * d
  )
}
const motion = [],
  energy = []
for (let j = 0; j < frames; j++) {
  let delta = 0,
    flame = 0,
    freeSmoke = 0
  const base = offset(j),
    previous = offset((j + frames - 1) % frames)
  for (let z = 0; z < d; z++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const at = x + cols * w * (y + rows * h * z)
        const i = 2 * (base + at),
          gas = bytes[i],
          soot = bytes[i + 1]
        // The trilinear filter must not reach the next tile.
        if (!x || !y || !z || x === w - 1 || y === h - 1 || z === d - 1) assert.equal(gas + soot, 0)
        if (gas > 60) flame++
        if (!gas && soot > 28 && y > h / 3) freeSmoke++
        delta += Math.abs(gas - bytes[2 * (previous + at)])
      }
  assert(flame > 150 && freeSmoke > 250)
  energy.push(lights[4 * j + 3])
  motion.push(delta)
}
// The wrap must look like an ordinary advancing frame, not the restart
// of a cached sequence. No two consecutive samples should be identical.
assert(Math.min(...motion) > 0)
assert(motion[0] <= Math.max(...motion.slice(1)) * 1.15)
assert(Math.max(...energy) > 1.2 && Math.min(...energy) < 0.8)
console.log('PASS fire volume, insulating boundaries, soot and loop', file.length, frames)

const fetch = globalThis.fetch
let requests = 0,
  uploads = 0
const gpu = {
  getContext: () => ({ getParameter: () => 512 }),
  initTexture: () => uploads++,
}
try {
  globalThis.fetch = async () => {
    requests++
    return new Response(data)
  }
  const narrow = ventField()
  await narrow.prepare({ getContext: () => ({ getParameter: () => 256 }) })
  assert(!narrow.ready.value && requests === 0)
  narrow.dispose()
  const discarded = ventField(),
    live = ventField()
  const cold = discarded.prepare(gpu)
  discarded.dispose()
  await Promise.all([live.prepare(gpu), cold])
  assert.equal(requests, 1)
  assert.equal(uploads, 1)
  assert(!discarded.volume.value && live.ready.value)
  const first = live.light(0, new T.Vector4())
  const wrap = live.light(frames - 0.5, new T.Vector4())
  const last = live.light(frames - 1, new T.Vector4())
  assert(first.lerp(last, 0.5).equals(wrap))
  let clean = 0
  live.volume.value.addEventListener('dispose', () => clean++)
  live.dispose()
  live.dispose()
  assert(!live.volume.value && !live.ready.value)
  assert.equal(clean, 1)
} finally {
  globalThis.fetch = fetch
}

for (let tier = 0; tier <= 5; tier++) {
  const room = new T.Scene(),
    heat = cabinHeat(room)
  const mount = tier ? new T.Vector3(0, -0.201, -0.141) : new T.Vector3()
  heat.install(tier ? watchPlan(tier) : null, mount)
  const fire = room.getObjectByName('Burning conduits')
  const soot = room.getObjectByName('Split switch housings')
  const scatter = room.getObjectByName('Hot air scatter')
  const { outlet, flow } = fire.geometry.attributes
  const hit = { stage: 2, alarm: 1, breach: 0.3, age: 0, arcAt: -Infinity, side: 1, impact: 0.41, lamp: 0.55 }
  assert(soot.geometry.attributes.position.array.every(Number.isFinite))
  assert(soot.geometry.attributes.normal.array.every(Number.isFinite))
  assert(outlet.count > 4)
  assert(Math.abs(outlet.getX(0) + 0.692) < 0.06)
  assert(Math.abs(outlet.getZ(1) - mount.z + 0.936) < 0.08)
  heat.update(hit, 0.5, false, 1080)
  heat.update({ ...hit, age: 0.13, breach: 0.95 }, 0.63, false, 1080)
  assert(flow.getY(0) === 0 && flow.getY(1) > 0.5)
  assert(heat.uniforms.scars.value[0].w === 0 && heat.uniforms.scars.value[1].w > 0)
  heat.update({ ...hit, age: 2, breach: 1 }, 2.5, false, 1080)
  const track = flow.array.slice()
  const flash = scatter.geometry.attributes.centre.array.slice()
  assert(fire.visible && soot.visible && scatter.visible)
  assert(flow.getX(0) !== flow.getX(1) && flow.getY(0) > 0.5)
  heat.update({ ...hit, age: 2.5, breach: 1 }, 3, false, 1080)
  assert.notDeepEqual(track, flow.array)
  assert.notDeepEqual(flash, scatter.geometry.attributes.centre.array)
  for (let i = 0; i < 2; i++) {
    const light = heat.uniforms.hotBay.value[i]
    const center = scatter.geometry.attributes.centre
    assert(Math.abs(light.y - center.getY(i)) < 1e-5)
    assert(Math.abs(light.w - outlet.getW(i) ** 2 * center.getW(i) * 0.71) < 1e-5)
  }
  const rest = { ...hit, breach: 1, quiet: true, age: 6 }
  heat.update(rest, 7, true, 1080)
  const still = flow.array.slice()
  heat.update({ ...rest, age: 8 }, 9, true, 1080)
  assert.deepEqual(flow.array, still)
  heat.update(undefined, 10, true, 1080)
  assert(!fire.visible && !soot.visible && !scatter.visible)
  heat.dispose()
}
console.log('PASS six deck layouts, staggered circuit ignition, moving light and recovery')
