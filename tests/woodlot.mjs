// Validate the packed mesh independently from Chrome's upload, then
// exercise the public camera controls and the software texture fallback.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { readThicket, forestMaterials, unpackFoliage } from '../web/thicket.js'
import { forestStamps, litterStride } from '../web/litter.js'
import { plantingFrame } from '../web/planting.js'
import { inspectOutcrops } from './outcrop.mjs'
import { orbitalAddress } from '../web/reach.js'
import { game } from './harness.mjs'

const bytes = await readFile(new URL('../web/media/descent/thicket.bin', import.meta.url))
assert.equal(
  createHash('sha256').update(bytes).digest('hex'),
  '3ea8b902481f6fba5585df53786e437cf6eecc28093637d1cb6476ed735d980d',
)
const bin = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
const assets = readThicket(bin)
for (const b of [bin.slice(0, 7), bin.slice(0, -1), bin.slice(0, 111), new ArrayBuffer(bytes.length + 1)])
  assert.throws(() => readThicket(b))
const corrupt = bin.slice(0)
const v = new DataView(corrupt)
v.setUint16(12 + 16 * v.getUint16(8, true), 65535, true)
assert.throws(() => readThicket(corrupt), /索引/)
v.setUint16(10, 5, true)
assert.throws(() => readThicket(corrupt), /大小/)
assert.equal(assets.models.length, 16)
let faces = 0
for (const { position, normal, index, uv } of assets.models) {
  const n = position.length / 3
  assert.equal(normal.length, n * 3)
  assert.equal(uv.length, 2 * n)
  assert.equal(new Set(index).size, n)
  assert.ok(index.every((i) => i < n))
  assert.ok(position.every((v) => Number.isFinite(v) && Math.abs(v) < 4))
  assert.ok(uv.every((v) => v > 0 && v < 65535))
  for (let j = 0; j < n; j++) {
    const len = Math.hypot(normal[j * 3], normal[j * 3 + 1], normal[j * 3 + 2])
    assert.ok(Math.abs(len / 32767 - 1) < 0.002)
  }
  faces += index.length / 3
}
assert.ok(faces > 9500 && faces < 14000)
for (const [chain, size] of [
  [assets.diffuse, 2048],
  [assets.bump, 1024],
]) {
  assert.equal(chain.length, 1 + Math.log2(size))
  for (const [i, t] of chain.entries()) {
    assert.equal(t.width, size >> i)
    assert.equal(t.width, t.height)
    assert.equal(t.data.length, 16 * Math.ceil(t.width / 4) ** 2)
  }
}
const plain = forestMaterials({ extensions: { has: () => false } }, assets)
assert.equal(plain.normal, null)
assert.equal(plain.color.generateMipmaps, true)
let clear = 0,
  dense = 0
const rgba = plain.color.image.data
for (let j = 3; j < 2048 * 1024 * 4; j += 4) {
  if (rgba[j] < 15) clear++
  if (rgba[j] > 241) dense++
}
assert.ok(clear > 200000 && dense > 160000)
assert.equal(unpackFoliage(assets.diffuse.at(-1)).length, 4)
plain.dispose()
const rocks = inspectOutcrops(
  [
    { terrain: 7, seed: 166 },
    { terrain: 0, seed: 57 },
  ],
  assets.models,
)
assert.equal(rocks.stable, 16)
assert.ok(rocks.triangles > 8 * 236 * 3)

// Compare each axis of a worker-built pose with the expected surface
// normal, including near a pole and on both sides of the date line.
const rows = []
for (const latitude of [0, 0.78, Math.PI / 2, -Math.PI / 2])
  for (const longitude of [-Math.PI, 0, Math.PI]) {
    const place = plantingFrame(3820000, [latitude, longitude])
    const stamp = forestStamps(3820000, place, () => 327.4)
    for (let id = 0; id < 16; id++)
      for (const x of [-25760, 0, 79876]) {
        const i = rows.length
        stamp(rows, x, 327, 128, id * 0.11, -0.45, id, 0.67 * id, 0.89, 0.93, 0.27)
        assert.equal(rows.length, i + litterStride)
        assert.ok(Math.abs(rows[i + 19] - 0.4) < 1e-9)
        assert.equal(rows[i + 20], id)
        const xAxis = rows.slice(i, i + 3),
          up = rows.slice(i + 4, i + 7),
          z = rows.slice(i + 8, i + 11)
        const dot = (a, b) => a.reduce((s, v, k) => s + v * b[k], 0)
        for (const pair of [
          [xAxis, up],
          [up, z],
          [xAxis, z],
        ])
          assert.ok(Math.abs(dot(...pair)) < 1e-10)
        assert.ok(Math.abs(Math.hypot(...xAxis) - 0.89) < 1e-10)
        if (id >= 8) {
          assert.ok(Math.abs(up[0] / up[1] + id * 0.11) < 1e-10)
          assert.ok(Math.abs(up[2] / up[1] - 0.45) < 1e-10)
        }
      }
  }
assert.ok(rows.every(Number.isFinite))
console.log({ faces, clear, dense, rocks, poses: rows.length / litterStride })
if (!process.argv.includes('--data')) {
  const way = orbitalAddress(0, 10)
  await game(
    async (pilot) => {
      const { p, wait, click, snapshot } = await pilot(1440, 900, 0)
      const downloads = () =>
        p.evaluate(
          () =>
            performance
              .getEntriesByType('resource')
              .filter((r) => new URL(r.name).pathname.endsWith('/thicket.bin')).length,
        )
      const key = (k) => p.keyboard.press(k)
      const act = (k) => click('#sw-landing [data-air=' + k + ']:visible')
      await wait(
        (w) =>
          messages.scene.sector.orbit === w && document.querySelector('#deep-card [data-act=landingDesk]'),
        way,
      )
      assert.equal(await downloads(), 0)
      await click('#deep-card [data-act=landingDesk]')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
      assert.equal(await downloads(), 1)
      await act('launch')
      await wait(() => messages.self.descent?.phase === 'air', null, 56000)
      await key('x')
      await key('F1')
      const select = p.locator('#sw-landing .da-manual select[data-land-light]')
      await select.selectOption('high')
      if (process.argv.includes('--require-device'))
        await p.waitForSelector('[data-light-status][data-mode=high]')
      await key('Escape')
      await wait(() => !messages.self.descent.auto && messages.self.descent.groundSpeed < 1)
      const lens = p.locator('#sw-landing [data-air=lens]')
      const zoom = (power) =>
        wait((x) => document.querySelector('#sw-landing [data-air=lens]')?.dataset.zoom === x, power)
      await zoom('0.0')
      await key('b')
      await zoom('1.0')
      assert.equal(await lens.getAttribute('aria-pressed'), 'true')
      const sky = p.locator('#sw-landing .da-sky')
      const b = await sky.boundingBox()
      const px = b.x + b.width / 2,
        py = b.y + b.height / 2
      await p.mouse.move(px, py)
      await p.mouse.down()
      await p.mouse.move(px - 158, py - 57, { steps: 12 })
      await p.mouse.up()
      for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -555)
      await zoom('16.0')
      await snapshot('optic-zoom')
      const glass = p.locator('#sw-landing [data-air=aperture]')
      if (process.argv.includes('--require-device')) {
        await key('F2')
        const meter = p.locator('#sw-landing [data-read=plane]')
        await wait(() =>
          document.querySelector('#sw-landing [data-read=plane]')?.textContent.startsWith('焦平面'),
        )
        await act('aperture')
        await wait(
          () => document.querySelector('#sw-landing [data-air=aperture]')?.dataset.plane === '焦点已锁定',
        )
        await p.waitForTimeout(550)
        const distance = await meter.textContent()
        await p.setViewportSize({ width: 1103, height: 733 })
        await p.waitForTimeout(560)
        assert.equal(await meter.textContent(), distance)
        await key('F2')
        await wait(
          () =>
            document.querySelector('#sw-landing [data-air=aperture]')?.getAttribute('aria-pressed') ===
            'false',
        )
        await p.setViewportSize({ width: 1440, height: 900 })
        assert.equal(await meter.textContent(), '')
      }
      await key('F1')
      await select.waitFor()
      await key('Escape')
      await zoom('16.0')
      await key('u')
      await wait(() => document.querySelector('#sw-landing.da-hidden'))
      await key('Escape')
      await wait(() => !document.querySelector('#sw-landing.da-hidden'))
      await zoom('16.0')
      await key('Escape')
      await zoom('0.0')
      assert.equal(await lens.getAttribute('aria-pressed'), 'false')
      for (const [width, height] of [
        [1440, 900],
        [1100, 710],
        [851, 686],
        [414, 812],
      ]) {
        await p.setViewportSize({ width, height })
        await act('lens')
        await zoom('1.0')
        const visible = await lens.evaluate((btn) => {
          const b = btn.getBoundingClientRect()
          return (
            b.width > 0 &&
            b.height > 0 &&
            b.left >= 0 &&
            b.right <= innerWidth &&
            b.bottom < innerHeight &&
            btn.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
          )
        })
        assert.ok(visible, [width, height].join('x'))
        if (process.argv.includes('--require-device')) {
          await act('aperture')
          await wait(() =>
            document.querySelector('#sw-landing [data-read=plane]')?.textContent.startsWith('焦平面'),
          )
          assert.equal(await glass.getAttribute('aria-pressed'), 'true')
        }
        const occluded = await p.locator('#sw-landing .da-camera').evaluate((root) => {
          // There is no celestial lock in this view. A release control
          // must not cover the finder or intercept a pointer until lock.
          const release = root.querySelector('[data-air=dropStar]')
          const bad = []
          if (!release?.hidden || release.getClientRects().length) bad.push('unexpected release')
          for (const node of root.querySelectorAll('button')) {
            if (node === release) continue
            const b = node.getBoundingClientRect()
            if (
              !b.width ||
              b.left < 0 ||
              b.right > innerWidth ||
              b.top < 0 ||
              b.bottom > innerHeight ||
              !node.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
            )
              bad.push(node.dataset.air)
          }
          return bad
        })
        assert.deepEqual(occluded, [], [width, height, occluded].join('/'))
        await snapshot('optic-' + width)
        await key('Home')
        await zoom('0.0')
      }
      await p.setViewportSize({ width: 1440, height: 900 })
      await key('b')
      await zoom('1.0')
      await act('lens')
      await zoom('0.0')
      await key('b')
      await zoom('1.0')
      await p.mouse.move(px, py)
      await p.mouse.wheel(0, 777)
      await zoom('1.0')
      await key('b')
      await zoom('0.0')
      await key('F1')
      await select.waitFor()
      await select.selectOption('auto')
      await key('Escape')
      await snapshot('optic-exit')
      assert.equal(await downloads(), 1)
      assert.equal(await p.evaluate(() => messages.self.descent.phase), 'air')
      console.log(
        'Chrome mount, drag, zoom limits, HUD, help, lens exit, controls and four viewport sizes passed',
      )
    },
    { states: [{ Sector: 1, Orbit: way, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
