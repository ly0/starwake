// Fly two independent sessions in a port grid. A spectator can see
// velocity and exhaust, never the other pilot's helm or fine position.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const tag = 'wingwake-' + (small ? 'touch' : flat ? 'flat' : 'bridge')
const states = [
  { X: 10, Y: -8, Z: 6 },
  { X: 11.5, Y: -7.45, Z: 6.25 },
]
await game(
  async (pilot, errors, companion) => {
    const b = await companion(1)
    const id = b.self.id
    const a = await pilot(...(small ? [393, 852] : [1728, 984]), 0)
    const { p, wait, click, snapshot } = a
    const q = '#rows [data-select="' + id + '"]'
    const report = async (label) => {
      const row = await p.evaluate(
        ({ q, id }) => {
          const e = messages.scene.entities.find((x) => x.id === id)
          const local = messages.scene.owner.helm?.motion || [0, 0, 0]
          const v = (e.wake || [0, 0, 0]).slice(0, 3).map((n) => n / 10)
          const cell = document.querySelector(q + ' .velocity')
          const header = document.querySelector('#rate-select')
          return {
            name: header.textContent,
            value: cell.textContent,
            rate: Math.hypot(...v.map((n, i) => n - local[i] / 1000)),
            change: +cell.textContent,
            v: Math.hypot(...v),
            action: e.action,
            wake: e.wake,
            excess: cell.scrollWidth - cell.clientWidth,
            overflow: header.scrollWidth - header.clientWidth,
            position: [e.x, e.y, e.z || 0],
            leak: 'helm' in e || 'position' in e || 'drive' in e,
          }
        },
        { q, id },
      )
      console.log(label, JSON.stringify(row))
      assert(row.excess <= 1 && row.overflow <= 1 && !row.leak)
      for (const v of row.position) assert(Math.abs(v * 100 - Math.round(v * 100)) < 1e-5)
      return row
    }
    const field = async (key) => {
      await click('#rate-select')
      const menu = p.locator('#rate-menu')
      const rect = await menu.boundingBox()
      assert(
        rect.x >= 0 &&
          rect.y >= 0 &&
          rect.x + rect.width <= p.viewportSize().width + 0.5 &&
          rect.y + rect.height <= p.viewportSize().height + 0.5,
      )
      if (key === 'driveSpeed') await snapshot(tag + '-choice')
      await click('[data-rate="' + key + '"]')
      await wait((k) => localStorage.swRate === k, key)
    }
    const drive = (n, x = 1) => b.send('cruise', { origin: 1, value: n, mode: 'along', x, y: 0, z: 0 })
    await p.locator(q).first().waitFor({ state: 'attached' })
    if (small && !(await p.locator(q).isVisible())) await p.locator('[data-act=collapseList]').first().tap()
    await click(q)
    await field('driveSpeed')
    drive(1)
    await wait((id) => messages.scene.entities.find((e) => e.id === id)?.wake?.[0] >= 177, id)
    const slow = await report('1%')
    assert.equal(slow.value, '18')
    assert(slow.wake[3] !== 0)
    await snapshot(tag + '-slow')
    await field('speedChange')
    drive(100)
    await wait((q) => +document.querySelector(q + ' .velocity').textContent > 500, q)
    const up = await report('100%')
    assert(up.value.startsWith('+') && up.change > 400)
    await snapshot(tag + '-up')
    if (!small && !flat) {
      await p.keyboard.press('Shift+v')
      await wait(() => document.querySelector('#world').dataset.wingEye)
      await p.waitForTimeout(1750)
      await snapshot(tag + '-pair')
    }
    await wait((id) => messages.scene.entities.find((e) => e.id === id)?.wake?.[0] > 11700, id)
    b.send('stop')
    await wait((q) => +document.querySelector(q + ' .velocity').textContent < -350, q)
    const coast = await report('coast')
    assert(coast.action === 'idle' && coast.value.startsWith('-') && coast.v > 700 && !coast.wake[3])
    await snapshot(tag + '-coast')
    drive(98, -1)
    await wait((id) => messages.scene.entities.find((e) => e.id === id)?.wake?.[0] < -3000, id)
    const back = await report('astern')
    assert(back.change > 0)
    await snapshot(tag + '-reverse')
    if (!small && !flat) await p.keyboard.press('Shift+v')
    await field('speed')
    const press = async (percentage) => {
      if (small) await p.tap('#drive-tab')
      else await p.keyboard.press('Alt+a')
      await click('[data-thrust="' + percentage + '"]')
    }
    await press(50)
    await wait(() => messages.self.speed > 480)
    const relative = await report('both moving')
    assert(Math.abs(+relative.value - relative.rate) < 0.51 && Math.abs(relative.v - relative.rate) > 50)
    await field('driveSpeed')
    const own = await report('independent')
    assert(Math.abs(+own.value - own.v) < 0.51)
    assert.deepEqual(errors, [])
    console.log('PASS one percent, measured acceleration, coast, astern and moving observer', tag)
  },
  { states, touch: small, gpu: !flat },
)
