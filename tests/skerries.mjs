import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { Crust } from '../web/crust.js'
import { readThicket } from '../web/thicket.js'
import { outcrop } from '../web/outcrop.js'
import { treeStride } from '../web/stand.js'
import { packStand } from '../web/standbuffer.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

const bytes = await readFile(new URL('../web/media/descent/skerries.bin', import.meta.url))
assert.equal(
  createHash('sha256').update(bytes).digest('hex'),
  'df003e061cde607bb5d41ac94c2be76e9f7025b34b4ffa2d8aab3696905453f2',
)
const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
assert.throws(() => readThicket(data))
assert.throws(() => readThicket(data, true))
assert.throws(() => readThicket(data.slice(0, -1), 'shore'))
const { models, diffuse, bump } = readThicket(data, 'shore')
assert.equal(models.length, 8)
for (const atlas of [diffuse, bump]) {
  assert.equal(atlas.length, 12)
  for (const [i, level] of atlas.entries()) {
    assert.equal(level.width, 2048 >> i)
    assert.equal(level.height, level.width)
    assert.equal(level.data.byteLength, 16 * Math.ceil(level.width / 4) ** 2)
  }
}

const sizes = []
let triangles = 0,
  boundaries = 0
for (const [i, { position: p, index, uv }] of models.entries()) {
  const edges = new Set()
  const vertex = (j) => p.slice(3 * j, 3 * j + 3).join()
  const u = (j) => uv[2 * j],
    v = (j) => uv[2 * j + 1]
  sizes.push(index.length / 3)
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t],
      b = index[t + 1],
      c = index[t + 2]
    const area = (u(b) - u(a)) * (v(c) - v(a)) - (v(b) - v(a)) * (u(c) - u(a))
    assert.ok(area > 0)
    for (const [l, r] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      assert.equal((u(l) >> 15) + 2 * (v(l) >> 15), i >> 1)
      assert.ok(Math.hypot(u(l) - u(r), v(l) - v(r)) < 0.21 * 32768)
      const key = [vertex(l), vertex(r)].sort().join('|')
      if (!edges.delete(key)) edges.add(key)
    }
    triangles++
  }
  // Every open edge in either size lies on the buried plane. Full
  // boulders have no boundary at all, even across an atlas seam.
  assert.equal(edges.size === 0, (i & 2) !== 0)
  for (const pair of edges)
    for (const corner of pair.split('|')) {
      assert.equal(Number(corner.split(',')[1]), 0)
      boundaries++
    }
}
assert.deepEqual(sizes, [889, 111, 896, 112, 886, 107, 896, 112])

const { chart, routes } = await chartworld('cameraProof/coral')
const c = new Crust(chart)
let tested = 0
for (let style = 0; style < 4; style++) {
  const core = outcrop(c, 0, 2, style, null, models)
  const p = core.attributes.position
  assert.equal(p.count, models[2 * style].index.length)
  let peak = 0,
    foot = 0
  for (let lod = 0; lod <= 2; lod++) {
    const shape = outcrop(c, 0, lod, style, null, models)
    const { position: q, normal, uv } = shape.attributes
    assert.equal(q.count, uv.count)
    assert.equal(normal.count, q.count)
    // A smaller chip may disappear. The crown must be bit-identical
    // right through the handoff, including the texture coordinates.
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const ref = core.attributes[name].array
      assert.deepEqual(shape.attributes[name].array.subarray(0, ref.length), ref)
    }
    for (let k = 0; k < q.count; k++) {
      const h = q.getY(k)
      peak = Math.max(peak, h)
      foot = Math.min(foot, h)
      assert.ok(Math.hypot(q.getX(k), q.getZ(k)) <= 1.000001)
      assert.ok(h <= 1.000001 && h >= -1.43001)
      assert.ok(Math.abs(Math.hypot(normal.getX(k), normal.getY(k), normal.getZ(k)) - 1) < 1e-5)
      tested++
    }
    shape.dispose()
  }
  assert.equal(peak, 1)
  assert.ok(foot < -1.4)
  core.dispose()
}

// The four shapes must each span the whole compass, even on regular
// neighbour salts. No change to the in-flight footprint or hazard.
const rows = 4096
const items = new Float32Array(rows * treeStride)
for (let j = 0; j < rows; j++) {
  const salt = (chart.seed + Math.imul(j, 0x297a2d39)) >>> 0
  items.set([0, 0, 0, 0, 5, 9, salt / 4294967296], j * treeStride)
}
const pack = (x = 0) => packStand(c.R, chart.sites[2].at, items, x, 0, 0, true)
const { layers, buffer } = pack()
assert.deepEqual(buffer, pack().buffer)
assert.equal(layers.length, 4)
assert.ok(layers.every((batch) => batch.lod === 0))
for (const [distance, level] of [
  [1000, 1],
  [1600, 2],
]) {
  const shifted = pack(distance)
  assert.equal(shifted.layers.length, 4)
  for (const { lod, key, matrix, color } of shifted.layers) {
    const reference = layers.find((group) => group.key === key - lod * 10)
    assert.equal(lod, level)
    assert.deepEqual(matrix, reference.matrix)
    assert.deepEqual(color, reference.color)
  }
}
const compass = []
for (const { lod, count, matrix, key } of layers) {
  if (lod) continue
  const sectors = new Uint16Array(8)
  for (let j = 0; j < count; j++) {
    const q = matrix.subarray(j * 16, j * 16 + 16)
    for (const column of [0, 4, 8]) {
      assert.ok(Math.abs(Math.hypot(...q.subarray(column, column + 3)) - (column === 4 ? 5 : 9)) < 1e-5)
    }
    const yaw = Math.atan2(q[2], q[0])
    sectors[(Math.floor((yaw * 4) / Math.PI) + 8) % 8]++
  }
  compass[key] = Array.from(sectors)
  assert.ok(Math.min(...sectors) > 72)
}
console.log({ triangles, boundaries, tested, compass })

if (!process.argv.includes('--data')) {
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1216, 806, 0)
      const downloads = []
      p.on('request', (req) => {
        const name = new URL(req.url()).pathname.split('/').at(-1)
        if (name === 'skerries.bin' || name === 'rubble.bin') downloads.push(name)
      })
      await p.route('**/media/descent/skerries.bin', (r) => r.fulfill({ status: 200, body: 'SWSKRY01' }), {
        times: 1,
      })
      for (const stage of ['damaged', 'standard', 'fine']) {
        const s = await p.evaluate(renderShore, { chart, state: routes[0][0], stage })
        console.log(stage, s)
        if (process.argv.includes('--require-device') && stage === 'fine') assert.equal(s.mode, 'high')
        assert.ok(s.visible > 7000)
        if (stage === 'damaged') assert.equal(s.draws, 0)
        else {
          assert.ok(s.draws >= 4 && s.textured > 0)
          assert.ok(s.all > 50 && s.all > s.textured)
          assert.equal(s.difference, 0)
          assert.ok(s.effect > 700 && s.back < s.effect * 0.1)
        }
      }
      assert.deepEqual(downloads, ['skerries.bin', 'skerries.bin'])
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}

async function renderShore({ chart, state, stage }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const view = await landscape(canvas, chart, undefined, 'auto')
  try {
    const at = offsetPoint(chart.sites[2].at, 1109, 657, chart.radius)
    const height = view.c.level(at) + 22
    Object.assign(state, {
      at,
      height,
      skids: 22 - 6.627,
      groundSpeed: 0,
      speed: 0,
      vs: 0,
      yaw: (214 * Math.PI) / 180,
      pitch: 0,
      bank: 0,
      thrust: 0,
      throttle: 0,
    })
    view.resize(884, 504, 1)
    await view.prepare(state, 'max')
    for (let k = 0; k < 480 && view.lightStatus() === 'warming'; k++) await new Promise(requestAnimationFrame)
    view.lens(true)
    view.drag(0, 0.34)
    view.zoom(1 / 1.45)
    const draw = (t=2710) =>
      view.render(state, t, {
        weather: { seconds: t, preset: 'clear' },
        quality: stage === 'fine' ? 'high' : 'basic',
        cut: true,
        force: true,
        preload: 'max',
      })
    // Advance the compositor's clock before freezing the lighting.
    draw(2708)
    for(let i=0;i<32 && stage==='fine' && view.lightStatus()!=='high';i++){
       await new Promise(requestAnimationFrame)
       draw(2709+i/40)
    }
    await new Promise(requestAnimationFrame)
    draw()
    const mode = view.lightStatus()
    const source = mode === 'high' ? document.querySelector('.da-uplight') : canvas
    const out = document.createElement('canvas')
    out.width = 320
    out.height = 180
    const ctx = out.getContext('2d', { willReadFrequently: true })
    const snap = () => {
      ctx.drawImage(source, 0, 0, out.width, out.height)
      return ctx.getImageData(0, 0, out.width, out.height).data
    }
    const list = new Set()
    let textured = 0,
      draws = 0,
      visible = 0
    view.scene.traverse((obj) => {
      if (obj.material?.defines?.TIDAL_SCAN && obj.geometry?.attributes?.uv && obj.count > 0) {
        list.add(obj.material)
        draws++
        textured += obj.count
      }
    })
    const before = snap()
    for (let i = 1; i < before.length; i += 4) if (before[i] > 10) visible++
    const compare = (image) => {
      let count = 0
      for (let i = 0; i < image.length; i += 4)
        if (
          Math.abs(image[i] - before[i]) +
            Math.abs(image[i + 1] - before[i + 1]) +
            Math.abs(image[i + 2] - before[i + 2]) >
          44
        )
          count++
      return count
    }
    // Measure the complete survey as well as the smaller draw list. At
    // this fixed camera, forcing every bounding sphere in must leave the
    // same rocks and shadows in the picture.
    const { Frustum } = await import('three')
    const original = Frustum.prototype.intersectsSphere
    let all = 0, difference = 0
    try {
      Frustum.prototype.intersectsSphere = () => true
      draw()
      view.scene.traverse((obj) => {
        if (obj.material?.defines?.TIDAL_SCAN && obj.geometry?.attributes?.uv && obj.count > 0)
          all += obj.count
      })
      difference = compare(snap())
    } finally {
      Frustum.prototype.intersectsSphere = original
    }
    for (const material of list) material.visible = false
    draw()
    const effect = compare(snap())
    for (const material of list) material.visible = true
    draw()
    const back = compare(snap())
    if (view.gl.getContext().getError()) throw Error('shore renderer')
    return { mode, visible, draws, textured, effect, back, all, difference }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
