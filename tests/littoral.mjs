import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { unpackFoliage } from '../web/thicket.js'
import { materialLevels } from '../web/bedrock.js'
import { densityLevels, packMist } from '../web/mistmap.js'
import { frothTile } from '../web/spindrift.js'
import { understory } from '../web/litter.js'
import { Crust, offsetPoint } from '../web/crust.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

const data = await readFile(new URL('../web/media/descent/littoral.bin', import.meta.url))
assert.equal(data.byteLength, 11185032)
assert.equal(
  createHash('sha256').update(data).digest('hex'),
  'ce3e0b9cdc28d4c54c2267cd6ee7fd43c4e95f5e2bcc7a976287124abc0573fe',
)
assert.throws(() => materialLevels(data, 'shingle'))
assert.throws(() => materialLevels(data, 'bedrock'))
assert.throws(() => materialLevels(data.slice(0, -1), 'littoral'))
function tileRange(map, layer) {
  const w = map.width
  const len = w * w
  const rgba = unpackFoliage({ ...map, data: map.data.subarray(layer * len, (layer + 1) * len) })
  const means = new Float64Array(64)
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++)
      means[Math.floor((j * 8) / w) * 8 + Math.floor((i * 8) / w)] += (rgba[(j * w + i) * 4] * 64) / len
  return Math.max(...means) - Math.min(...means)
}
// Broad ramps in a seamless scan still cast a conspicuous square lattice.
// Test the luminance after BC3 quantization, including the descent mips.
const materials = materialLevels(data, 'littoral')
for (const layer of [0, 1]) {
  const range = materials[0].slice(0, 7).map((level) => tileRange(level, layer))
  assert.ok(range[0] < 3 && Math.max(...range) < 11, String(range))
}
for (const levels of materials) {
  assert.equal(levels.length, 11)
  for (const [i, level] of levels.entries()) {
    const w = 1024 >> i
    assert.equal(level.width, w)
    assert.equal(level.height, w)
    assert.equal(level.data.length, 4 * Math.ceil(w / 4) ** 2 * 16)
  }
}

const { chart, routes } = await chartworld('cameraProof/coral')
const c = new Crust(chart)
const layer = frothTile(c.seed)
assert.deepEqual(layer, frothTile(c.seed))
assert.notDeepEqual(layer, frothTile(c.seed + 1))
const chain = densityLevels(layer, 512)
assert.equal(chain.length, 8)
let bytes = 0
for (const [level, block] of chain.entries()) {
  const w = 512 >> level
  assert.equal(block.length, 2 * w * w)
  const bc = packMist(block, w)
  assert.equal(bc.byteLength, w * w)
  bytes += bc.byteLength
}
const models = (datum) => {
  const counts = new Uint32Array(20)
  for (let i = 0; i < 16000; i++) {
    const x = i % 160,
      z = Math.floor(i / 160)
    const at = offsetPoint(chart.sites[2].at, x + 989, z + 537, c.R)
    const elev = ((i % 7) - 1) * 0.46
    // Local height is deliberately different from geodetic altitude.
    understory(
      null,
      c,
      at,
      i,
      x,
      elev - 17,
      z,
      elev,
      0.068,
      0.12,
      (_, u, h, v, dx, dz, id) => {
        counts[id]++
      },
      elev + datum,
    )
  }
  return [...counts]
}
const sum = (a) => a.reduce((u, v) => u + v, 0)
const marine = models(0),
  inland = models(18)
assert.equal(sum(marine.slice(16)), 0)
assert(sum(inland.slice(16)) > 900 && sum(marine.slice(8, 14)) > 900)
console.log({ bytes, marine, inland })
if (!process.argv.includes('--materials'))
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1216, 806, 0)
      const downloads = []
      p.on('request', (request) => {
        const name = new URL(request.url()).pathname.split('/').at(-1)
        if (name === 'littoral.bin' || name === 'shingle.bin') downloads.push(name)
      })
      await p.route(
        '**/media/descent/littoral.bin',
        (route) => route.fulfill({ status: 200, body: 'SWFOAM01' }),
        { times: 1 },
      )
      for (const stage of ['truncated', 'standard', 'fine']) {
        const result = await p.evaluate(film, { chart, state: routes[0][0], stage })
        console.log(stage, result)
        if (process.argv.includes('--require-device')) {
          if (stage === 'fine') {
            assert.equal(result.mode, 'high')
            assert.ok(result.motion > 1000 && result.unique > 20 && result.skips === 0)
          }
          assert.equal(result.layers, stage === 'truncated' ? 0 : 4)
        }
        assert.ok(result.visible > 7000)
      }
      assert.deepEqual(downloads, ['littoral.bin', 'littoral.bin'])
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )

async function film({ chart, state, stage }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const view = await landscape(canvas, chart, undefined, 'auto')
  const gl = view.gl.getContext()
  try {
    const high = stage === 'fine'
    const at = offsetPoint(chart.sites[2].at, 982, 665, chart.radius)
    const h = view.c.level(at) + 9
    Object.assign(state, {
      at,
      height: h,
      skids: 2.373,
      groundSpeed: 0,
      speed: 0,
      vs: 0,
      yaw: 0.54,
      pitch: 0,
      bank: 0,
      thrust: 0,
      throttle: 0,
    })
    view.resize(884, 504, 1)
    await view.prepare(state, 'max')
    for (let i = 0; i < 480 && view.lightStatus() === 'warming'; i++) await new Promise(requestAnimationFrame)
    view.lens(true)
    view.drag(0, 0.51)
    const draw = (t, cut) =>
      view.render(state, t, {
        weather: { seconds: t, preset: 'clear' },
        quality: high ? 'high' : 'basic',
        force: cut,
        cut,
      })
    draw(2709, true)
    await new Promise(requestAnimationFrame)
    draw(2709.9, true)
    let layers = 0
    view.scene.traverse((obj) => {
      if (obj.material?.defines?.LITTORAL) layers = 4
    })
    const ctx = document.createElement('canvas')
    ctx.width = 256
    ctx.height = 144
    const image = ctx.getContext('2d', { willReadFrequently: true })
    const mode = view.lightStatus()
    const source = mode === 'high' ? document.querySelector('.da-uplight') : canvas
    const capture = () => {
      image.drawImage(source, 0, 0, ctx.width, ctx.height)
      return image.getImageData(0, 0, ctx.width, ctx.height).data
    }
    const base = capture()
    let motion = 0,
      visible = 0,
      unique = 0,
      skips = 0,
      previous = base
    for (let i = 1; i < base.length; i += 4) visible += +(base[i] > 10)
    if (high && mode === 'high')
      for (let j = 0; j < 90; j++) {
        await new Promise(requestAnimationFrame)
        if (draw(2710 + j / 30, false) === false) skips++
        const frame = capture()
        let changed = 0,
          shift = 0
        for (let i = 1; i < base.length; i += 4) {
          changed += +(Math.abs(frame[i] - base[i]) > 10)
          shift += +(Math.abs(frame[i] - previous[i]) > 3)
        }
        if (shift > 150) unique++
        motion = Math.max(motion, changed)
        previous = frame
        if (view.lightStatus() !== 'high') throw Error('lost lighting')
      }
    if (gl.getError()) throw Error('bad shore draw')
    return { mode, layers, visible, unique, skips, motion }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
