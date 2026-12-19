// A disappearing transponder must not turn an order into one for the
// next hull with matching type. Keep the timetable link usable in transit.
import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { phase, shipCode } from '../web/timetable.js'

await game(async (pilot) => {
  const { p, wait, click, snapshot } = await pilot(1420, 915)
  const sample = () =>
    p.evaluate(() => ({ lines: messages.scene.lines, t: Math.floor(messages.scene.sampled / 200) }))
  const start = Date.now()
  let line
  while (Date.now() - start < 30000 && !line) {
    const { lines, t } = await sample()
    line = lines.find((l) => {
      const q = phase(l, t)
      return q.from === 0 && (q.stage === 0 || (q.stage === 1 && q.left >= 17))
    })
    if (!line) await p.waitForTimeout(130)
  }
  assert.ok(line)
  const id = shipCode(line)
  await click('#rows [data-select="' + id + '"]')
  await p.keyboard.press('p')
  const live = p.locator('.vessel-signal[aria-current="true"]')
  await wait(() => !!document.querySelector('.vessel-signal[aria-current=true]'))
  assert.equal(await live.getAttribute('data-key'), 'echo-' + id)
  assert.equal(await p.locator('.vessel-signal').first().getAttribute('data-key'), 'echo-' + id)
  assert.equal(
    await p.locator('.fieldguide [data-action=approach]').getAttribute('data-target'),
    id,
  )
  assert.equal(await p.locator('.vessel-signal[data-key=echo-t1]').count(), 1)
  await p.mouse.move(13, 15)
  await p.waitForTimeout(450)
  await snapshot('liner-identified')
  await wait(() => !!document.querySelector('.fieldguide .no-signal'), null, 20000)
  assert.match(await p.locator('.no-signal').innerText(), new RegExp(line.code))
  for (const op of ['approach', 'orbit'])
    assert.equal(await p.locator('.fieldguide [data-action=' + op + ']').count(), 0)
  await snapshot('liner-lost')
  await click('.fieldguide [data-go=cargo]')
  await wait((code) => document.querySelector('.packet-desk')?.dataset.focused === code, line.code)
  console.log(
    'PASS departure on named ship, no redirect to another vessel, timetable after transit',
    id,
  )
})
