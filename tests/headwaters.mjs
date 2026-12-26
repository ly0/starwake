// Compare the shipping WebGPU current calculation to the server's
// profile, after moving and rotating the local flight origin. All checks
// below use disposable pilots and the production controls.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { materialLevels } from '../web/bedrock.js'
import { wetland } from '../web/marsh.js'
import { game } from './harness.mjs'
import { orbitalAddress } from '../web/reach.js'
import { Crust, rangeBearing } from '../web/crust.js'
import { channelFix, stages } from '../web/coastfix.js'
import { riverPoint, flowTable } from '../web/river.js'
import { mapLocal } from '../web/planisphere.js'

const file = await readFile(new URL('../web/media/descent/shingle.bin', import.meta.url))
assert.equal(
  createHash('sha256').update(file).digest('hex'),
  'a7776ae04e528a171bde07636ac7f83fcfb0296c0b70e82a6cd4ea4d0d8bd16b',
)
const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
for (const bad of [data.slice(0, 7), data.slice(0, -1), new ArrayBuffer(data.byteLength)])
  assert.throws(() => materialLevels(bad, true))
assert.throws(() => materialLevels(data))
for (const chain of materialLevels(data, true)) {
  assert.equal(chain.length, 11)
  for (const [i, { width, height, data }] of chain.entries()) {
    assert.equal(width, 1024 >> i)
    assert.equal(height, width)
    assert.equal(data.byteLength, 32 * Math.ceil(width / 4) ** 2)
  }
}
let triangles = 0
for (let i = 0; i < 4; i++) {
  const g = wetland(i)
  const { position, normal, color } = g.attributes
  assert.ok(g.index.count % 3 === 0 && g.index.count > 1200)
  assert.ok(g.index.array.every((v) => v < position.count))
  triangles += g.index.count / 3
  for (const a of [position, normal, color]) {
    assert.equal(a.count, position.count)
    assert.ok(a.array.every(Number.isFinite))
  }
  g.computeBoundingBox()
  assert.ok(g.boundingBox.min.y < 0 && g.boundingBox.max.y > 0.32)
  g.dispose()
}
console.log('Wetland triangles', triangles)

async function probe(chart) {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) return null
  const gpu = await adapter.requestDevice()
  try {
    const { Crust, basis, unitPoint, offsetPoint } = await import('./crust.js')
    const { flowTable, flowFrame, riverPoint } = await import('./river.js')
    const { localPoint } = await import('./terrainkit.js')
    const { print, lightFrameFloats } = await import('./suntrace.js')
    const code =
      print +
      `
       @group(0) @binding(13) var<storage,read> checks:array<vec4f>;
       @group(0) @binding(14) var<storage,read_write> report:array<vec4f>;
       @compute @workgroup_size(64)
       fn gauge(@builtin(global_invocation_id) p:vec3u) {
          let flow=stream(checks[p.x].xyz);
          report[p.x]=vec4f(flow.level,flow.uv,flow.inFlow);
       }`
    const module = gpu.createShaderModule({ code })
    const pipeline = await gpu.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'gauge' },
    })
    const U = GPUBufferUsage
    const buffer = (size, usage) => gpu.createBuffer({ size, usage })
    const c = new Crust(chart),
      profile = flowTable(chart)
    const n = 256,
      len = 16 * n,
      // Bind the whole Frame used by print, including the lighting and
      // vent fields that follow the part consumed by stream().
      params = new Float32Array(lightFrameFloats)
    const frame = buffer(params.byteLength, U.UNIFORM | U.COPY_DST)
    const info = buffer(profile.byteLength, U.STORAGE | U.COPY_DST)
    const samples = buffer(len, U.STORAGE | U.COPY_DST)
    const output = buffer(len, U.STORAGE | U.COPY_SRC)
    const read = buffer(len, U.COPY_DST | U.MAP_READ)
    gpu.pushErrorScope('validation')
    const inputs = gpu.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [frame, info, samples, output].map((buffer, i) => ({
        binding: [0, 11, 13, 14][i],
        resource: { buffer },
      })),
    })
    const validation = await gpu.popErrorScope()
    if (validation) throw Error('Stream bindings: ' + validation.message)
    gpu.queue.writeBuffer(info, 0, profile)
    let level = 0,
      motion = 0,
      cross = 0,
      active = 0,
      count = 0
    for (const bed of c.channels) {
      for (const [x, z, t] of [
        [0, 0, 0],
        [-931, 571, 10.25],
        [3500, -3244, 65.125],
      ]) {
        const site = bed.route.site
        const at = offsetPoint(chart.sites[site].at, x, z, c.R)
        const grid = basis(at),
          height = 257
        const pos = new Float32Array(n * 4)
        const nodes = bed.route.nodes
        for (let j = 0; j < n; j++) {
          const q = localPoint(grid, c.R, riverPoint(bed, c.R, j), nodes[j][1])
          q[1] -= height
          pos.set(q, j * 4)
        }
        params[27] = t
        params[31] = height
        params[32] = c.R
        flowFrame(params, 60, c, grid, unitPoint(at, c.R), height)
        gpu.queue.writeBuffer(frame, 0, params)
        gpu.queue.writeBuffer(samples, 0, pos)
        const enc = gpu.createCommandEncoder(),
          pass = enc.beginComputePass()
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, inputs)
        pass.dispatchWorkgroups(n / 64)
        pass.end()
        enc.copyBufferToBuffer(output, 0, read, 0, len)
        gpu.queue.submit([enc.finish()])
        await read.mapAsync(GPUMapMode.READ)
        const v = new Float32Array(read.getMappedRange())
        for (let i = 0; i < n; i++) {
          level = Math.max(level, Math.abs(v[i * 4] - nodes[i][1]))
          motion = Math.max(motion, Math.abs(v[i * 4 + 1] - (profile[4 * (n * site + i) + 3] - t)))
          cross = Math.max(cross, Math.abs(v[i * 4 + 2]))
          if (v[i * 4 + 3] > 0.96) active++
          count++
        }
        read.unmap()
      }
    }
    return { count, level, motion, cross, active }
  } finally {
    gpu.destroy()
  }
}

// The local chart grades shallow water from green to blue. At these
// river centres relief and contour lines scale all three channels alike.
// Check the ratios against the depth stops, independently of the map LUT.
function riverTint(pixel, depth) {
  const stops = [
    [0, 153, 207, 190],
    [3, 76, 164, 149],
    [9, 51, 130, 136],
    [19, 37, 105, 120],
  ]
  const i = stops.findIndex(([d]) => d >= depth)
  assert.ok(i > 0)
  const a = stops[i - 1],
    b = stops[i]
  const t = (depth - a[0]) / (b[0] - a[0])
  const tone = (k) => a[k] + (b[k] - a[k]) * t
  const [r, g, blue, alpha] = pixel
  const shade = g / tone(2)
  // Allow for two rounds of byte quantisation and the measured shade.
  return (
    alpha === 255 &&
    g > r + 20 &&
    Math.abs(r - shade * tone(1)) <= 2 &&
    Math.abs(blue - shade * tone(3)) <= 2
  )
}

function survey(c) {
  const dry = { R: c.R, terrain: c.terrain, liquid: false, height: c.height.bind(c) }
  const profile = flowTable(c.chart)
  let points = 0
  for (const bed of c.channels) {
    const { site, nodes } = bed.route
    let prior = -1
    for (const [i, n] of nodes.entries()) {
      const pos = riverPoint(bed, c.R, i)
      const { wet, h, water } = c.surface(pos)
      assert.ok(wet && water - h > 1.1 && Math.abs(water - n[1]) < 1e-4)
      assert.ok(Math.abs(c.level(pos) - water) < 1e-4)
      const t = profile[(site * 256 + i) * 4 + 3]
      assert.ok(Number.isFinite(t) && t > prior)
      prior = t
      points++
    }
    for (const [key] of stages) {
      const fix = channelFix(c, c.chart.sites[site].at, key)
      assert.ok(fix && fix.depth > 1.74 && fix.level > 0)
      const dim = { point: fix.at, step: 1, width: 17, height: 17 }
      const center = (8 * 17 + 8) * 4
      const pixel = (crust) => mapLocal(crust, dim).subarray(center, center + 4)
      assert.ok(riverTint(pixel(c), fix.depth))
      assert.ok(!riverTint(pixel(dry), fix.depth))
    }
  }
  assert.equal(points, 768)
  assert.equal(channelFix(new Crust({ ...c.chart, streams: undefined }), c.chart.home, 'spring'), null)
}

const way = orbitalAddress(0, 10)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1512, 944, 0)
    const press = (k) => p.keyboard.press(k)
    const btn = (k) => p.locator('#sw-landing [data-air="' + k + '"]:visible')
    await wait(
      (w) =>
        messages.scene?.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
      way,
    )
    await p.evaluate(() => {
      const proto = WebGL2RenderingContext.prototype,
        upload = proto.compressedTexSubImage3D
      const seen = []
      proto.compressedTexSubImage3D = function (...a) {
        if (a[0] === this.TEXTURE_2D_ARRAY && a[7] === 2) seen.push([a[1], a[5], a[6], a[8], a[9].byteLength])
        return upload.apply(this, a)
      }
      window.bankTransfers = () => {
        proto.compressedTexSubImage3D = upload
        return seen
      }
    })
    await click('#deep-card [data-act=landingDesk]')
    await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
    const chart = await p.evaluate(() => messages.descentChart.chart)
    const c = new Crust(chart)
    survey(c)
    const stats = await p.evaluate(probe, chart)
    if (process.argv.includes('--require-device')) assert.ok(stats)
    if (stats) {
      console.log('Current field at three origins', stats)
      assert.ok(stats.level < 0.004 && stats.motion < 0.007 && stats.cross < 0.007)
      assert.ok(stats.count === 2304 && stats.active > 1820)
    }
    await btn('launch').click()
    await wait(() => messages.self.descent?.phase === 'air', null, 60000)
    await press('x')
    await wait(() => !messages.self.descent.auto && messages.self.descent.groundSpeed < 1)
    if (stats) {
      await press('F1')
      await p.locator('#sw-landing .da-manual [data-land-light]').selectOption('high')
      await p.waitForSelector('[data-light-status][data-mode=high]')
      await press('Escape')
    }
    const uploads = await p.evaluate(() => window.bankTransfers())
    if (uploads.length || process.argv.includes('--require-device')) {
      assert.equal(uploads.length, 22)
      assert.equal(new Set(uploads.map((r) => r[3])).size, 2)
      assert.equal(
        uploads.reduce((n, r) => n + r[4], 0),
        file.byteLength - 8,
      )
      for (const [level, x, y, , size] of uploads) {
        assert.equal(x, 1024 >> level)
        assert.equal(y, x)
        assert.equal(size, 32 * Math.ceil(x / 4) ** 2)
      }
    }
    console.log('Shore mip levels uploaded', uploads.length)
    const from = await p.evaluate(() => messages.self.descent.at)
    await press('l')
    const selected = p.locator('#sw-landing [aria-current=true][data-fix="20"]')
    for (const [key] of [stages[0], stages[2], stages[1]]) {
      const fix = channelFix(c, from, key)
      await btn(key).click()
      await p.waitForSelector('.da-sights [data-air=' + key + '][aria-pressed=true]')
      const chosen = await p.evaluate(() => messages.self.descent.mark)
      assert.ok(rangeBearing(fix.at, chosen, c.R).range < 0.01)
      assert.ok((await selected.textContent()).includes(fix.label))
      assert.match(await p.locator('.da-sights output').textContent(), /顺流.*水深约/)
    }
    for (const [width, height] of [
      [414, 812],
      [990, 624],
      [1512, 944],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(420)
      assert.ok(
        await p.locator('.da-sights').evaluate((el) => {
          const b = el.closest('.da-map').getBoundingClientRect()
          return Array.from(el.children).every((v) => {
            const r = v.getBoundingClientRect()
            return (
              r.left >= b.left &&
              r.right <= b.right &&
              r.top >= b.top &&
              r.bottom <= b.bottom &&
              (v.tagName !== 'BUTTON' ||
                v.contains(document.elementFromPoint(r.x + r.width * 0.5, r.y + r.height * 0.5)))
            )
          })
        }),
      )
      await snapshot('channel-' + width)
    }
    await press('l')
    await btn('bend').waitFor({ state: 'hidden' })
    await press('l')
    await selected.waitFor()
    assert.match(await selected.textContent(), /中游河湾/)
    await press('r')
    await wait(() => messages.self.descent.auto)
    await wait(
      () =>
        !messages.self.descent.auto &&
        messages.self.descent.groundSpeed < 2 &&
        messages.self.descent.distance < 3,
      null,
      60000,
    )
    await snapshot('channel-arrival')
    const vessel = await p.evaluate(() => messages.self.descent)
    const level = c.level(vessel.at)
    assert.ok(level > 10 && Math.abs(level - vessel.surface.level) < 0.05)
    assert.ok(vessel.surface.block)
    await press('f')
    await p.waitForTimeout(710)
    assert.equal(await p.evaluate(() => messages.self.descent.phase), 'air')
    await p.keyboard.down('k')
    await wait(() => messages.self.descent.skids < 18, null, 16500)
    await p.keyboard.up('k')
    await press('x')
    await p.waitForTimeout(1630)
    const held = await p.evaluate(() => messages.self.descent)
    assert.ok(held.skids > 0 && held.surface.block && held.height > level)
    assert.equal(held.phase, 'air')
    await press('b')
    await wait(() => document.querySelector('[data-air=lens]')?.dataset.zoom === '1.0')
    await p.waitForTimeout(580)
    await snapshot('river')
    console.log('River level, bed and skids', level, c.at(vessel.at), held.skids, held.surface.block)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
