import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, lyPerUnit } from '../web/galaxy.js'
const small = process.argv.includes('--phone') || process.argv.includes('--tiny')
const width = small ? (process.argv.includes('--tiny') ? 320 : 390) : 1712
const height = small ? 844 : 990
await game(
  async (pilot) => {
    const { p, click, open, wait, snapshot } = await pilot(width, height)
    const key = (k) => p.keyboard.press(k)
    const find = async (n) => {
      const input = p.locator('.route-find input')
      await input.fill('#' + n)
      await input.press('Enter')
    }
    const snap = async (k) => {
      await p.mouse.move(3, 3)
      await p.waitForTimeout(720)
      const layout = await p.locator('.route-sky').evaluate((box) => {
        const r = box.getBoundingClientRect()
        const issues = []
        const items = [
          ...box.querySelectorAll(
            '.star-ruler,.star-ruler button,.map-depth,.galactic-scale,.galactic-scale i',
          ),
        ]
        for (const el of items) {
          if (!el.offsetWidth) continue
          const b = el.getBoundingClientRect()
          if (
            b.x < r.x - 1 ||
            b.y < r.y - 1 ||
            b.right > r.right + 1 ||
            b.bottom > r.bottom + 1 ||
            el.clientWidth < el.scrollWidth - 1
          )
            issues.push([
              el.className || el.tagName,
              el.clientWidth,
              el.scrollWidth,
              b.left,
              b.right,
              r.right,
            ])
        }
        return issues
      })
      await snapshot('perspective-' + (width === 320 ? 'tiny-' : small ? 'phone-' : '') + k)
      assert.deepEqual(layout, [])
    }
    const sky = p.locator('.route-sky canvas').first()
    const measure = () => click('.sky-tools [data-nav=measure]')
    const align = () => click('.star-ruler [data-nav=faceStars]')
    const code = () =>
      p.locator('.route-hop [data-nav=locate]').evaluateAll((ns) => ns.map((b) => b.dataset.id))
    const field = () =>
      p.locator('.star-ruler [data-axial]').evaluate((e) => {
        const box = e.closest('.star-ruler')
        return {
          span: +e.dataset.span,
          depth: +e.dataset.depth,
          distance: +e.dataset.length,
          pointer: box.querySelector('.axial-cut')?.getBoundingClientRect().width
            ? box.querySelector('.axial-cut').dataset.vector
            : null,
          text: box.innerText,
          action: box.querySelector('[data-nav=faceStars]').textContent,
          bad: [box, ...box.querySelectorAll('button, small')]
            .filter((q) => q.clientWidth && q.scrollWidth > q.clientWidth + 1)
            .map((q) => [q.textContent, q.scrollWidth, q.clientWidth]),
        }
      })
    const gauge = (q) => {
      if (small) return assert.equal(q.pointer, null)
      const [x, y] = q.pointer.split(',').map(Number)
      assert(Math.abs(x - (16 + (29 * q.span) / q.distance)) <= 0.0051)
      assert(Math.abs(y - (38 - (29 * q.depth) / q.distance)) <= 0.0051)
      assert(Math.abs(Math.hypot(x - 16, 38 - y) - 29) < 0.008)
    }
    await open('map')
    const theme = p.locator('.route-controls select')
    if (small) await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.locator('.route-controls input[type=checkbox]').uncheck()
    for (const [i, j] of [
      [0, 16],
      [3661, 3693],
    ]) {
      const a = stars[i],
        b = stars[j]
      const x = b.x - a.x,
        y = b.y - a.y,
        z = b.z - a.z
      const d = Math.hypot(x, y, z) * lyPerUnit
      await find(i)
      await measure()
      await find(j)
      await click('.star-ruler [data-nav=fitStars]')
      await snap(i + '-flat')
      const baseline = await field()
      gauge(baseline)
      console.log('reading', i, j, baseline)
      assert.deepEqual(baseline.bad, [])
      assert(baseline.text.includes(d.toFixed(3) + ' 光年'))
      assert(Math.abs(baseline.depth - z * lyPerUnit) < 1e-10)
      assert(Math.abs(baseline.span - Math.hypot(x, y) * lyPerUnit) < 1e-10)
      const steps = await code()
      await theme.selectOption('depth')
      await align()
      if (!small) await wait(() => document.querySelector('.route-sky canvas[data-slewing]'))
      await wait(() => document.querySelector('[data-nav=faceStars]').textContent === '俯视')
      await snap(i + '-aligned')
      const face = await field()
      gauge(face)
      assert(Math.abs(face.span - d) < 1e-10)
      assert(Math.abs(face.depth) < 1e-10)
      assert(face.text.includes('纵深 0.000'))
      assert.deepEqual(face.bad, [])
      assert.deepEqual(await code(), steps)
      await align()
      await wait(
        () =>
          document.querySelector('[data-nav=faceStars]').textContent === '正侧' &&
          !document.querySelector('.route-sky canvas[data-slewing]'),
      )
      await p.waitForTimeout(180)
      assert.deepEqual(await field(), baseline)
      if (!small) {
        await align()
        await p.waitForTimeout(140)
        const r = await sky.boundingBox()
        await p.mouse.move(r.x + r.width * 0.44, r.y + r.height * 0.46)
        await p.mouse.down({ button: 'right' })
        await p.mouse.move(r.x + r.width * 0.36, r.y + r.height * 0.19, { steps: 10 })
        await p.mouse.up({ button: 'right' })
        assert.equal(await sky.getAttribute('data-slewing'), null)
        await snap(i + '-rotate')
        const side = await field()
        gauge(side)
        assert(Math.abs(side.distance - d) < 1e-10)
        assert(Math.abs(Math.hypot(side.span, side.depth) - d) < 1e-10)
        assert(Math.abs(side.span - d) > 1e-4)
        await click('.sky-tools [data-nav=orient]')
        await p.waitForTimeout(520)
        assert.deepEqual(await field(), baseline)
      }
      await click('.star-ruler [data-nav=measure]')
    }
    await click('[data-nav=scope][data-id=galaxy]')
    await snap('galaxy')
    await click('[data-nav=scope][data-id=group]')
    await snap('neighbours')
    await key('Escape')
    assert.deepEqual(
      await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
      ]),
      [0, 0, 'idle'],
    )
    console.log(
      'PASS map depth, true-size view, reset, interrupted rotation and route continuity',
      width,
      height,
    )
  },
  { touch: small },
)
