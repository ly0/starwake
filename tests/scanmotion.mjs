// Follow a real sensor report through the rendered controls. Measuring the
// CSS (rather than the requested endpoint) catches a backwards first frame.
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'

const reduced = process.argv.includes('--reduced')
const flat = process.argv.includes('--flat')
const field = await chartworld('operation-3')
const orders = []
const prepare = (page) =>
  page.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      const { op, target } = JSON.parse(payload)
      if (
        ['lock', 'unlock', 'attack', 'cycle', 'cease', 'approach', 'orbit', 'hold', 'move'].includes(op)
      )
        orders.push([op, target])
    }),
  )
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(1740, 989, 0)
    if (reduced) await p.emulateMedia({ reducedMotion: 'reduce' })
    await wait(() => document.querySelector('#incident .op-pins button.is-active'))
    const id = await p.evaluate(
      () => messages.scene.rift.objective.marks.find((m) => m.role === 'medic').id,
    )
    const row = p.locator('#rows [data-select="' + id + '"]')
    await row.click()
    const camera = p.locator('#incident [data-op-camera=field]')
    if (await camera.isVisible()) await camera.click()
    await p.waitForTimeout(1600)
    await p.evaluate((id) => {
      const select = (q) => document.querySelector(q)
      const val = (node, prop) => (node ? getComputedStyle(node).getPropertyValue(prop) : '')
      const num = (v) => parseFloat(v.replace('calc(', ''))
      const angle = (n) => (n ? num(val(n, '--sweep')) / 360 : null)
      const fraction = (node, raw) => (node ? Math.min(Number(val(node, '--scan-phase')), raw) : null)
      const out = (window.framesSeen = [])
      function sample() {
        const t = messages.self.sensors?.tracks?.find((x) => x?.id === id)
        const dial = select('#locks [data-contact="' + id + '"]')
        if (!t || !dial) {
          requestAnimationFrame(sample)
          return
        }
        const marker = select('#markers [data-entity="' + id + '"]')
        const row = select('#rows .row[data-select="' + id + '"]')
        const circle = dial.querySelector('.sight-scan')
        const card = select('#mission-contact .cc-meter[data-meter="' + id + '"]')
        const lane = select('#incident .op-quick .op-scanning[data-op-target="' + id + '"] span')
        const wedge = select('#helm-rose[data-sensor=acquiring][data-target="' + id + '"] .cr-sweep')
        const values = {
          contact: 1 - num(val(circle, 'stroke-dashoffset')) / 100,
          marker: angle(marker),
          radar: angle(select('#ls-targets [data-scanning][data-select="' + id + '"]')),
          overview: angle(row),
          card: fraction(card, num(val(card, '--done')) / 100),
          quick: fraction(lane, num(val(lane, '--op-scan')) / 100),
          wheel: wedge
            ? (num(val(wedge, 'stroke-dasharray')) - num(val(wedge, 'stroke-dashoffset'))) / 100
            : null,
        }
        const ready = dial.hasAttribute('data-locked')
        out.push({
          left: t.left || 0,
          total: t.total,
          values,
          ready,
          layers: dial.querySelectorAll('.sight-layer.available').length,
          text: dial.querySelector('small').textContent,
          local: marker?.querySelector('.scan-clock').textContent,
          cardText: select('#mission-contact .cc-channel time')?.textContent,
        })
        if (!ready && out.length < 5000) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }, id)
    await row.click({ modifiers: ['Control'] })
    await p.mouse.move(943, 650)
    await wait(() => window.framesSeen.at(-1)?.left)
    await snapshot('start')
    await wait(() => window.framesSeen.at(-1).left * 2 < window.framesSeen.at(-1).total)
    await snapshot('half')
    if (!flat) {
      await p.keyboard.press('Backquote')
      await p.locator('#helm-rose[data-sensor=acquiring]').waitFor({ timeout: 1750 })
      await p.waitForTimeout(670)
      await snapshot('wheel')
      await p.keyboard.press('Escape')
    }
    await wait(() => window.framesSeen.at(-1).ready)
    await snapshot('ready')
    const data = await p.evaluate(() => window.framesSeen)
    const locked = data.pop()
    assert.equal(locked.left, 0)
    const values = new Set()
    const seen = {},
      problems = []
    const fail = (index, reason) => {
      if (problems.length < 6) problems.push([index, reason, data[index]])
    }
    let last = 0
    for (const [i, frame] of data.entries()) {
      const { left, total, values: v } = frame
      assert(left > 0 && !frame.ready && !frame.layers)
      const raw = 1 - left / total
      const caption = (left / 5).toFixed(1) + ' s'
      if (!frame.text.includes(caption)) fail(i, 'timer')
      if (frame.local && !frame.local.includes(caption)) fail(i, 'space timer')
      if (frame.cardText && frame.cardText !== caption) fail(i, 'panel timer')
      if (v.contact + 0.0001 < last) fail(i, 'reversed')
      if (v.contact - raw > 0.0001) fail(i, 'prediction')
      if (reduced && Math.abs(v.contact - raw) > 0.0001) fail(i, 'reduced')
      for (const [key, value] of Object.entries(v)) {
        if (value === null) continue
        seen[key] = (seen[key] || 0) + 1
        if (!Number.isFinite(value) || Math.abs(value - v.contact) > 0.001) fail(i, key)
      }
      last = v.contact
      values.add(v.contact.toFixed(5))
    }
    const counts = new Set(data.map((f) => f.left)).size
    console.log(
      'render samples',
      data.length,
      'owner',
      counts,
      'sweep values',
      values.size,
      'instruments',
      seen,
    )
    assert.deepEqual(problems, [])
    assert(counts >= 16)
    if (reduced) assert.equal(values.size, counts)
    else if (!flat) assert(values.size >= 2 * counts)
    for (const key of ['contact', 'overview', 'card', 'quick', 'radar', ...(!flat ? ['marker', 'wheel'] : [])])
      assert(seen[key] > 3, key)
    assert.deepEqual(orders, [['lock', id]])
    assert.deepEqual(errors, [])
    console.log('PASS confirmed scan, no prediction, reversal, cross-panel drift or extra order', {
      reduced,
      flat,
    })
  },
  { ...field, gpu: !flat, prepare, serverBinary: process.env.SW_SYSTEM_SERVER },
)
