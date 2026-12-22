import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { Crust, scatter, offsetPoint, rangeBearing } from '../web/crust.js'
import { materialLevels } from '../web/bedrock.js'
import { crownTileSize } from '../web/crownviews.js'
import { conifer } from '../web/evergreen.js'
import { gridBasis, pitch } from '../web/heightfield.js'
import { localPoint } from '../web/terrainkit.js'
import { floorSampler, treeSeed, treeStride } from '../web/stand.js'
import { packStand } from '../web/standbuffer.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

assert.equal(crownTileSize(10, 2048), 64)
assert.equal(crownTileSize(10, 4096), 96)
assert.equal(crownTileSize(6, 2048), 96)
const bytes = await readFile(new URL('../web/media/descent/rind.bin', import.meta.url))
assert.equal(
  createHash('sha256').update(bytes).digest('hex'),
  '835fa57d32c395d370e6a0e976e18974b807897801df64102e24243847b0352f',
)
for (const planes of materialLevels(bytes, 'rind')) {
  assert.equal(planes.length, 10)
  for (const [n, mip] of planes.entries()) {
    const size = 512 >> n,
      count = Math.ceil(size / 4) ** 2 * 16
    assert.equal(mip.width, size)
    assert.equal(mip.height, size)
    assert.equal(mip.data.length, 4 * count)
    if (n > 4) continue
    const layers = new Set()
    for (let i = 0; i < 4; i++)
      layers.add(
        createHash('sha256')
          .update(mip.data.subarray(i * count, (i + 1) * count))
          .digest('hex'),
      )
    assert.equal(layers.size, 4)
  }
}
assert.throws(() => materialLevels(bytes, 'littoral'))
assert.throws(() => materialLevels(bytes.subarray(1), 'rind'))
assert.throws(() => materialLevels(Buffer.alloc(bytes.length), 'rind'))
const { chart, routes } = await chartworld('cameraProof/coral')
const c = new Crust(chart)
// Check the same signed lift as settleTrunk. Check all 28 lateral toes independently against each triangulation.
function checkGround(c, sites, report) {
  const shell = new Map()
  for (const lod of [0, 1, 3]) {
    const g = conifer(c, lod, 6)
    const a = g.attributes.spine
    for (let i = 0; i < a.count; i++) {
      if (a.getY(i) > -0.58) continue
      const foot = [a.getX(i), a.getY(i), a.getZ(i)]
      shell.set(foot.join(), foot)
    }
    g.dispose()
  }
  assert.equal(shell.size, 28)
  for (const site of sites) {
    const frame = gridBasis(site.at)
    const bed = floorSampler(c, frame)
    const r = c.R
    scatter(c, site.at, 1950, (f) => {
      if (f.kind !== 1 || f.rise >= 18) return
      const [x, y, z] = localPoint(frame, r, f.at, f.h)
      const seed = treeSeed(c.terrain, f)
      const raw = new Float32Array([x, y, z, 1, f.rise, f.width, seed, y, y, y, y, y, y])
      const { key, matrix: m } = packStand(r, site.at, raw, x, z, 0, true).layers[0]
      if (key !== 106) return
      report.count++
      const u = (m[12] * r) / (r + m[13]),
        v = (m[14] * r) / (r + m[13])
      for (let j = 0; j < 6; j++) {
        const d = pitch(j)
        const t = (bed.at(u, v, d) - m[13]) / m[5]
        const e = Math.max(0, Math.abs(t) - (t < 0 ? 0.09 : 0.044))
        const delta = Math.sign(t) * (e < 0.06 ? (e * e) / 0.12 : e - 0.03)
        for (const [a, b, z] of shell.values()) {
          const h = b + delta
          const tip = m[13] + a * m[1] + h * m[5] + z * m[9]
          const sx = ((m[12] + a * m[0] + h * m[4] + z * m[8]) * r) / (r + tip)
          const sz = ((m[14] + a * m[2] + h * m[6] + z * m[10]) * r) / (r + tip)
          const gap = tip - bed.at(sx, sz, d)
          if (gap > 0) report.gaps[j]++
          report.max[j] = Math.max(gap, report.max[j])
          report.pairs++
        }
      }
    })
  }
}
const report = { count: 0, pairs: 0, gaps: Array(6).fill(0), max: Array(6).fill(-Infinity) }
checkGround(c, chart.sites, report)
assert.ok(report.count > 1000)
assert.equal(report.pairs, 28 * 6 * report.count)
assert.ok(report.max.every((y) => y < 0))
console.log(report)
const counts = []
let vertices = 0,
  triangles = 0
for (let k = 6; k < 10; k++) {
  const levels = []
  for (const lod of [0, 1, 3]) {
    const portrait = conifer(c, lod, k, true)
    portrait.computeBoundingBox()
    assert.ok(portrait.boundingBox.min.y >= -0.181 && portrait.boundingBox.max.y <= 1)
    portrait.dispose()
    const g = conifer(c, lod, k)
    const { position: p, normal, color, uv, bough, spine, cylinder } = g.attributes
    assert.equal(g.index.count % 3, 0)
    assert.ok(g.index.array.every((i) => i < p.count))
    for (const attr of Object.values(g.attributes)) {
      assert.equal(attr.count, p.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    let below = 0,
      top = 0,
      bark = 0,
      folded = 0
    for (let i = 0; i < p.count; i++) {
      for (const a of [p, spine]) {
        assert.ok(Math.hypot(a.getX(i), a.getZ(i)) <= 1)
        assert.ok(a.getY(i) >= (k === 6 ? -0.59 : -0.181) && a.getY(i) <= 1)
      }
      if (p.getY(i) < -0.143) below++
      if (p.getY(i) > 0.999) top++
      const n = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))
      assert.ok(Math.abs(n - 1) < 1e-6)
      assert.ok(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1)
      assert.ok(color.getY(i) > 0)
      assert.ok(Math.abs(bough.getX(i)) <= 1)
      assert.equal(cylinder.getW(i), k - 6)
      if (cylinder.getZ(i) > 0) bark++
      if (Math.hypot(p.getX(i) - spine.getX(i), p.getZ(i) - spine.getZ(i)) > 1e-6) folded++
    }
    if (lod === 1) assert.ok(below > 5 && top >= 1 && bark >= 32)
    assert.ok(folded > p.count * 0.4)
    vertices += p.count
    triangles += g.index.count / 3
    levels.push(g.index.count / 3)
    g.dispose()
  }
  counts.push(levels)
}
const origins = chart.sites.map((s) => s.at)
const tallies = new Uint32Array(10)
let changes = 0,
  high = 0
for (const origin of origins) {
  const near = offsetPoint(origin, 192, -263, c.R)
  const items = [[], []]
  scatter(c, origin, 1900, (f) => {
    if (f.kind !== 1) return
    const seed = Math.fround(treeSeed(c.terrain, f))
    assert.equal(treeSeed(7, f), f.salt / 4294967296)
    if (f.h < 52) assert.ok(seed <= -1)
    if (f.h >= 194) {
      assert.ok(seed >= 0)
      high++
    }
    for (const [i, o] of [origin, near].entries()) {
      const { az, range } = rangeBearing(o, f.at, c.R)
      const h = f.h - (range * range) / (2 * c.R)
      items[i].push(
        range * Math.sin(az),
        h,
        -range * Math.cos(az),
        1,
        f.rise,
        f.width,
        seed,
        h,
        h,
        h,
        h,
        h,
        h,
      )
    }
  })
  let before
  for (const [i, o] of [origin, near].entries()) {
    const raw = new Float32Array(items[i])
    assert.equal(raw.length % treeStride, 0)
    const { layers } = packStand(c.R, o, raw, 0, 0, 320, true)
    const inventory = []
    for (const { lod, key, matrix, count } of layers) {
      if (lod !== 2) continue
      const k = key % 10
      if (!i) tallies[k] += count
      for (let j = 0; j < count; j++) {
        const m = matrix.subarray(j * 16, (j + 1) * 16)
        const size = Math.hypot(m[4], m[5], m[6])
        const span = Math.hypot(m[0], m[1], m[2])
        assert.ok(size >= 5.29 && size <= 49.01 && span >= 2.74 && span <= 13.91)
        inventory.push([k, ...m.subarray(0, 12)])
      }
    }
    assert.equal(inventory.length, raw.length / treeStride)
    if (before)
      for (let j = 0; j < inventory.length; j++) {
        if (inventory[j][0] !== before[j][0]) changes++
        for (let n = 1; n < 13; n++) assert.ok(Math.abs(inventory[j][n] - before[j][n]) < 0.16)
      }
    before = inventory
  }
}
assert.ok(tallies.slice(6).every((n) => n > 100))
assert.ok(high > 0)
assert.equal(changes, 0)
console.log({ vertices, triangles, counts, tallies, high, changes })

if (!process.argv.includes('--data')) {
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1216, 806, 0)
      const requests = []
      p.on('request', (req) => {
        if (req.url().endsWith('/rind.bin')) requests.push(req.url())
      })
      await p.route('**/media/descent/rind.bin', (r) => r.fulfill({ status: 200, body: 'SWRIND01' }), {
        times: 1,
      })
      for (const pass of ['missing', 'basic', 'high']) {
        const stats = await p.evaluate(renderGrove, { chart, state: routes[0][0], pass })
        console.log(pass, stats)
        if (pass === 'high' && process.argv.includes('--require-device')) assert.equal(stats.mode, 'high')
        assert.equal(stats.angleViews, 4)
        assert.equal(stats.species, 4)
        assert.ok(stats.changed > 750)
        assert.ok(stats.repeated < stats.changed * 0.1)
        assert.ok(stats.depth >= 4 && stats.close >= 1)
        if (pass === 'missing') assert.equal(stats.banks, 0)
        else if (stats.supported || process.argv.includes('--require-device')) assert.equal(stats.banks, 1)
      }
      assert.equal(requests.length, 2)
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
async function renderGrove({ chart, state, pass }) {
  const { landscape } = await import('./landscape.js')
  const { crownTileSize } = await import('./crownviews.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'auto')
  try {
    const at = offsetPoint(chart.sites[2].at, 1506, 918, chart.radius)
    Object.assign(state, {
      at,
      height: view.c.level(at) + 21,
      skids: 21 - 6.627,
      groundSpeed: 0,
      speed: 0,
      vs: 0,
      yaw: (50 * Math.PI) / 180,
      pitch: 0,
      bank: 0,
      throttle: 0,
      thrust: 0,
    })
    view.resize(884, 504, 1)
    await view.prepare(state, 'max')
    view.lens(true)
    view.drag(0, -0.135)
    const draw = (t = 2710) =>
      view.render(state, t, {
        cut: true,
        force: true,
        quality: pass === 'high' ? 'high' : 'basic',
        preload: 'max',
        weather: { seconds: t, preset: 'clear' },
      })
    for (let i = 0; i < 480; i++) {
      const ok = draw(2708 + Math.min(i, 90) * 0.02)
      await new Promise(requestAnimationFrame)
      const mode = view.lightStatus()
      if (ok !== false && i >= 3 && (pass !== 'high' || mode === 'high' || mode === 'unavailable')) break
    }
    draw()
    const mode = view.lightStatus()
    const source = mode === 'high' ? document.querySelector('.da-uplight') : canvas
    const output = document.createElement('canvas')
    output.width = 384
    output.height = 216
    const ctx = output.getContext('2d', { willReadFrequently: true })
    const image = () => {
      ctx.drawImage(source, 0, 0, 384, 216)
      return ctx.getImageData(0, 0, 384, 216).data
    }
    const base = image()
    function compare() {
      const next = image()
      let changed = 0
      for (let i = 0; i < base.length; i += 4) {
        if (
          Math.abs(base[i] - next[i]) +
            Math.abs(base[i + 1] - next[i + 1]) +
            Math.abs(base[i + 2] - next[i + 2]) >
          48
        )
          changed++
      }
      return changed
    }
    const all = new Set(),
      seen = new Set(),
      angles = new Set(),
      banks = new Set()
    let depth = 0,
      close = 0
    view.scene.traverse((obj) => {
      const a = obj.geometry?.attributes
      if (!a || !obj.count) return
      if (a.species?.getX(0) >= 6) {
        if (obj.material.map.image.height !== 30 * crownTileSize(10, view.gl.capabilities.maxTextureSize))
          throw Error('coastal atlas')
        angles.add(a.species.getX(0))
      }
      if (!a.cylinder) return
      seen.add(a.cylinder.getW(0))
      if (obj.customDepthMaterial?.map === obj.material.map) depth++
      if (obj.name === 'Crown wood' && obj.visible) close++
      if (obj.material.isMeshStandardMaterial) banks.add(obj.material)
      all.add(obj.material)
    })
    for (const m of all) m.visible = false
    draw()
    const changed = compare()
    for (const m of all) m.visible = true
    draw()
    const repeated = compare()
    const supported =
      view.gl.extensions.has('WEBGL_compressed_texture_s3tc') &&
      view.gl.extensions.has('EXT_texture_compression_rgtc')
    if (view.gl.getContext().getError()) throw Error('island renderer')
    return {
      mode,
      species: seen.size,
      angleViews: angles.size,
      depth,
      close,
      banks: banks.size,
      supported,
      changed,
      repeated,
    }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
