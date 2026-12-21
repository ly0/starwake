import assert from 'node:assert/strict'
import { entryFlow, entryLight } from '../web/entryflow.js'
import { offsetPoint } from '../web/crust.js'

export function checkStream({ air, radius }) {
  // A guided entry, a vertical drop, and an airless body.
  const first = {
    phase: 'entry',
    height: 56000,
    at: [0.41, Math.PI - 0.000001],
    vs: -29500,
    groundSpeed: 15800,
    yaw: Math.PI / 2,
  }
  const read = entryFlow({ air, radius })
  const leg = read(first, 1)
  assert.ok(leg.x < -0.46 && leg.y > 0.87 && Math.abs(leg.z) < 1e-10)
  assert.ok(Math.abs(Math.hypot(leg.x, leg.y, leg.z) - 1) < 1e-9)
  assert.ok(leg.strength > 0.8 && leg.strength < 1)
  const high = read({ ...first, height: 240000 }, 1.02)
  assert.ok(!high || high.strength < 0.01)
  assert.ok(read({ ...first, groundSpeed: 0 }, 1.04).y === 1)
  assert.equal(entryFlow({ air: 0, radius })(first, 1), undefined)
  assert.equal(read({ ...first, phase: 'air', boost: true }, 1.06), undefined)
  assert.equal(entryLight(air, 350, 425), 0)
  assert.equal(entryLight(air, 350, 1800), 0)
  assert.ok(entryLight(air, 350, 1801) < 1e-7)
  // Another crew sends position only. Cross the date line flying east
  // and ensure that a reacquisition cannot create a false flare.
  const remote = { phase: first.phase, height: first.height, at: first.at }
  assert.equal(read(remote, 2), undefined)
  const next = { ...remote, at: offsetPoint(remote.at, 790, 0, radius), height: 54525 }
  assert.ok(next.at[1] < 0)
  const other = read(next, 2.05)
  assert.ok(other.x < -0.46 && other.y > 0.87 && other.strength > 0.4 && other.strength < leg.strength)
  assert.deepEqual(read(next, 2.05), other)
  assert.equal(read(remote, 3), undefined)
  assert.equal(read(remote, 3.05), undefined)
  assert.equal(read({ ...remote, phase: 'coast' }, 3.1), undefined)
  assert.equal(read(next, 3.15), undefined)
}

// Draw with the actual rig and grain. The camera and pose stay fixed so
// the difference measures the shader contribution, including occlusion.
export async function entryPixels(chart) {
  const T = await import('three')
  const { Crust } = await import('./crust.js')
  const { groundPictures } = await import('./lowerair.js')
  const { sandpiperMesh, sandpiper } = await import('./sandpiper.js')
  const [hull, assets] = await Promise.all([sandpiperMesh(), groundPictures(new Crust(chart))])
  const w = 512,
    h = 288
  const renderer = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
  renderer.setSize(w, h, false)
  const gl = renderer.getContext(),
    scene = new T.Scene()
  const cam = new T.PerspectiveCamera(48, w / h, 0.33, 460000)
  cam.position.set(65, 11, 24)
  cam.lookAt(0, 0, 0)
  const craft = sandpiper(hull, chart, assets.grain)
  scene.add(craft.node, new T.AmbientLight(0xd2e0ff, 1.6))
  const frame = (s, t) => {
    craft.update(t, 0, 0, 1, 0, 0, s)
    renderer.render(scene, cam)
    const out = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out)
    if (gl.getError() !== gl.NO_ERROR) throw Error('entry readback')
    return out
  }
  function delta(a, b, channel) {
    let count = 0
    for (let i = channel; i < a.length; i += 4) if (a[i] - b[i] > 32) count++
    return count
  }
  const air = { phase: 'air', boost: false }
  const descent = { phase: 'entry', groundSpeed: 15800, vs: -29500, height: 56000, yaw: 0 }
  craft.node.rotation.x = -0.812
  const cold = frame(air, 1)
  const hot = frame(descent, 1)
  const vertical = frame({ ...descent, groundSpeed: 0 }, 1)
  const gone = frame({ ...descent, vs: -45, groundSpeed: 0 }, 1)
  craft.node.rotation.x = 0
  const off = frame(air, 2)
  const on = { ...air, boost: true }
  const rising = frame(on, 2.015)
  for (let i = 1; i < 5; i++) craft.update(2 + 0.08 * i, 0, 0, 1, 0, 0, on)
  const jet = frame(on, 2.4)
  for (let i = 1; i < 12; i++) craft.update(2.4 + 0.08 * i, 0, 0, 1, 0, 0, air)
  const cooled = frame(air, 3.4)
  const base = frame({ phase: 'ground' }, 3.4)
  craft.dispose()
  assets.dispose()
  renderer.dispose()
  renderer.forceContextLoss()
  return {
    flare: delta(hot, cold, 0),
    vertical: delta(vertical, cold, 0),
    turn: delta(hot, vertical, 0),
    dim: delta(gone, cold, 0),
    rising: delta(rising, off, 2),
    burn: delta(jet, off, 2),
    idle: delta(cooled, base, 2),
  }
}
