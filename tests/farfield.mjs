import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { fieldAt, lens } from '../web/parallax.js'
import { readFileSync } from 'node:fs'
import { dimensionsAt, sightline } from '../web/baseline.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json', 'utf8'))

// Inspect the pixels actually composited by Chrome, independently of the
// size and visibility claims on the readout or the GL projection matrix.
async function measure(p, id, way, number) {
  const f = fieldAt(id, way),
    z = sightline(f, f.byKey.get('w' + number), catalog)
  const box = await p.locator('.ob-hud').boundingBox()
  const { yaw, pitch, cone } = z.fit,
    v = lens(yaw, pitch, cone, box.width, box.height)
  const dims = dimensionsAt(z, v)
  await p.keyboard.press('h')
  await p.locator('.ob-acquire').waitFor({ state: 'hidden' })
  assert.equal(await p.locator('.ob-context').isVisible(), false)
  const result = await p.locator('.ob-hud').evaluate(
    (canvas, { f, r, u, fx, masks }) => {
      const { width: w, height: h } = canvas
      const data = canvas.getContext('2d').getImageData(0, 0, w, h).data
      let left = w,
        top = h,
        right = 0,
        bottom = 0,
        visible = 0,
        inside = 0
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          if (data[4 * (j * w + i) + 3] < 139) continue
          visible++
          left = Math.min(left, i)
          top = Math.min(top, j)
          bottom = Math.max(bottom, j + 1)
          right = Math.max(right, i + 1)
          if (!masks.length) continue
          const s = (i + 0.5 - w * 0.5) / fx,
            t = (h * 0.5 - j - 0.5) / fx
          const [x, y, z] = f.map((a, n) => a + s * r[n] + t * u[n])
          for (const {
            n: [a, b, c],
            half,
          } of masks) {
            const d = Math.atan2(
              Math.hypot(b * z - c * y, c * x - a * z, a * y - b * x),
              a * x + b * y + c * z,
            )
            inside = Math.max(inside, (half - d) * fx)
          }
        }
      return { top, bottom, left, right, visible, inside }
    },
    { f: v.f, r: v.r, u: v.u, fx: v.focal, masks: z.masks.map(({ n, half }) => ({ n, half })) },
  )
  const diff = ['left', 'top', 'right', 'bottom'].map((k) => +(result[k] - dims[k]).toFixed(2))
  console.log('measured', id, way, number, result, 'box delta', diff)
  assert.ok(result.visible > 150)
  assert.ok(result.inside < 1, 'structure penetrated foreground body')
  if (id === 0 && way === 0 && number === 34) assert.ok(diff.every((x) => Math.abs(x) < 2))
  await p.keyboard.press('h')
  await p.locator('.ob-acquire').waitFor({ state: 'visible' })
}

async function run(pilot, gpu) {
  const { p, wait, click, snapshot } = await pilot(1752, 1006, 0)
  p.on('pageerror', (e) => console.error(e.stack.slice(0, 430)))
  p.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text().slice(0, 230))
  })
  const key = (k) => p.keyboard.press(k)
  const instrument = p.locator('.ob-acquire')
  const stage = (mode) =>
    wait((mode) => document.querySelector('.ob-acquire')?.dataset.stage === mode, mode)
  const focus = (k) => wait((k) => document.querySelector('.ob-acquire')?.dataset.focus === k, k)
  const take = async (title) => {
    await p.mouse.move(3, 4)
    await p.waitForTimeout(230)
    await snapshot('resolution-' + title)
    console.log(
      title,
      await instrument.evaluate((e) => [
        e.dataset.focus,
        e.dataset.stage,
        +e.dataset.pixels,
        e.innerText.replaceAll('\n', ' '),
      ]),
    )
  }
  const choose = async (i) => {
    await click('.ob-specimens [data-object=w' + i + ']')
    await wait((i) => document.querySelector('#observatory').dataset.object === 'w' + i, i)
  }
  const seek = () => click('.ob-acquire button')
  const ready = gpu ? 'model' : 'hull'
  await key('/')
  await choose(34)
  await stage('marker')
  await take(gpu ? 'parent' : 'plan-parent')
  assert.equal(await p.locator('[data-res-width]').textContent(), '269.9 μas')
  assert.equal(await p.locator('[data-res-height]').textContent(), '286.6 μas')
  assert.match(await p.locator('[data-light]').innerText(), /1 小时 36 分 2 秒/)
  await seek()
  if (gpu) await focus('moving')
  await focus('close')
  await stage(ready)
  await take(gpu ? 'detail' : 'plan-detail')
  const depth = Number(await instrument.getAttribute('data-pixels'))
  assert.ok(depth > 360 && depth < 700)
  await measure(p, 0, 0, 34)
  if (!gpu) {
    await p.close()
    return
  }
  assert.ok(await p.locator('.ob-context').isVisible())
  await key('h')
  await p.waitForTimeout(270)
  await snapshot('resolution-clean')
  await key('h')
  await click('.ob-context')
  await focus('moving')
  await p.waitForTimeout(460)
  await take('mid')
  await key('r')
  await stage('marker')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  for (const [i, name] of [
    [35, 'rim'],
    [32, 'blue'],
    [37, 'way'],
    [5, 'sun'],
    [6, 'towers'],
    [20, 'ice'],
  ]) {
    await choose(i)
    await seek()
    await focus('close')
    await stage(ready)
    await take(name)
  }
  await choose(18)
  await stage('blocked')
  await take('block')
  await key('b')
  await stage('blocked')
  await seek()
  await wait(() => document.querySelector('#observatory').dataset.way !== '0')
  const way = Number(await p.locator('#observatory').getAttribute('data-way'))
  assert.ok(!fieldAt(0, way).byKey.get('w18')?.shadow?.full)
  await seek()
  await stage(ready)
  await take('clear')
  await click('#observatory [data-opt=origin]')
  await choose(34)
  await seek()
  await stage(ready)
  for (const [w, h] of [
    [1376, 780],
    [992, 550],
    [800, 565],
    [640, 360],
    [430, 850],
    [375, 755],
    [320, 650],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    await take('small' + w)
    assert.deepEqual(
      await p.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            '#observatory,.ob-tools,.ob-instrument,.ob-target,.ob-range,.ob-right,.ob-data,.ob-film,.ob-acquire',
          ),
        )
          .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 2)
          .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
      ),
      [],
    )
  }
  await key('Escape')
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), 0)
  await p.close()
}
const cases = [
  [3, 2, 8, 'limb-18'],
  [3, 14, 8, 'limb-47'],
  [10, 16, 5, 'limb-sun'],
  [155, 2, 17, 'sliver'],
  [1338, 16, 14, 'alternate'],
  [0, 0, 18, 'behind'],
]
if (!process.env.SW_GRAZING) await game((pilot) => run(pilot, true), { states: [{}] })
if (!process.env.SW_FAR_ONLY)
  await game(
    async (pilot) => {
      for (const [index, [id, way, site, label]] of cases.entries()) {
        const { p, wait, snapshot, click } = await pilot(1650, 945, index)
        p.on('pageerror', (e) => console.log(e.message))
        await p.emulateMedia({ reducedMotion: 'reduce' })
        await p.keyboard.press('/')
        await p.selectOption('.ob-origin select', String(way))
        await click('[data-family="port"]')
        await click('.ob-specimens [data-object=w' + site + ']')
        await wait(
          (site) => document.querySelector('#observatory').dataset.object === 'w' + site,
          site,
        )
        const expected = label === 'behind' ? 'blocked' : 'model'
        let origin = way
        // The current chart fully obscures the refinery at 1338/16.
        // The first click moves the observer. Measure its actual lens
        // only after the second click has magnified the station.
        if (label === 'alternate') {
          await p.locator('.ob-acquire[data-stage=blocked] button[data-opt=elsewhere]').click()
          await wait((way) => document.querySelector('#observatory').dataset.way !== String(way), way)
          origin = Number(await p.locator('#observatory').getAttribute('data-way'))
          assert(Number.isInteger(origin) && origin !== way)
        }
        if (label === 'sliver') {
          const field = fieldAt(id, way)
          const siteLine = sightline(field, field.byKey.get('w' + site), catalog)
          assert(!siteLine.dark && siteLine.masks.length, 'missing grazing occluder')
        }
        if (expected === 'model') {
          await click('.ob-acquire button[data-opt=resolve]')
          await wait(() => document.querySelector('.ob-acquire')?.dataset.focus === 'close')
        }
        await wait((m) => document.querySelector('.ob-acquire')?.dataset.stage === m, expected)
        await p.mouse.move(3, 5)
        await p.waitForTimeout(460)
        await snapshot('resolution-' + label)
        if (expected === 'model') await measure(p, id, origin, site)
        console.log(label, await p.locator('.ob-status').textContent())
        assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), 0)
        await p.close()
      }
    },
    { states: cases.map(([Sector]) => ({ Sector })) },
  )
if (!process.env.SW_GRAZING && !process.env.SW_FAR_ONLY)
  await game((pilot) => run(pilot, false), { states: [{}], gpu: false })
console.log(
  'PASS remote angular sizes, magnification, occlusion, alternative viewpoints, no flight',
)
