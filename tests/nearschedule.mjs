import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { phase, shipCode } from '../web/timetable.js'
// Tag the scheduled hull from a live timetable, then observe its actual
// presence, departure and return through local server snapshots.
await game(async (pilot) => {
  const { p, click, wait, snapshot } = await pilot(1550, 918)
  const sample = () =>
    p.evaluate(() => [messages.scene.lines, Math.floor(messages.scene.sampled / 200)])
  await wait(() => messages.scene.lines?.some((l) => l.code === 'C000B'))
  await p.keyboard.press('Alt+l')
  await click('.packet-manifest [data-line="C000B"]')
  await click('.packet-tools [data-go=map]')
  await wait(() => document.querySelector('.line-plot')?.textContent.includes('C000B'))
  const [list] = await sample()
  const route = list.find((l) => l.code === 'C000B')
  const id = shipCode(route)
  await click('[data-scale=near]')
  await wait(() => document.querySelector('.near-info')?.dataset.id)
  await p.mouse.move(20, 20)
  const card = p.locator('.near-info')
  const phaseAt = async () => phase(route, (await sample())[1])
  const atPort = async () => {
    const t = await phaseAt()
    return t.from === 0 && t.stage === 0 && t.left >= 20
  }
  const end = Date.now() + 55000
  while (!(await atPort()) && Date.now() < end) await p.waitForTimeout(170)
  assert.ok(await atPort())
  await wait((id) => document.querySelector('.near-info')?.dataset.id === id, id)
  await click('.near-info [data-zoom-contact]')
  await wait((id) => document.querySelector('.near-info')?.dataset.tracked === id, id)
  await p.waitForTimeout(930)
  assert.match(await card.getAttribute('data-asset'), /^ship/)
  await snapshot('near-liner')
  await wait(
    (id) => messages.scene.entities.some((e) => e.id === id && e.action === 'move'),
    id,
    12000,
  )
  await p.waitForTimeout(1380)
  await snapshot('near-running')
  assert.equal(await card.getAttribute('data-tracked'), id)
  await wait(
    () => document.querySelector('.near-info')?.innerText.includes('离开本地'),
    null,
    16000,
  )
  await p.waitForTimeout(1320)
  assert.equal(await card.getAttribute('data-id'), null)
  assert.equal(await card.getAttribute('data-tracked'), null)
  assert.equal(await card.locator('[data-action=focusTarget]').count(), 0)
  assert.equal(await card.locator('[data-go=cargo]').count(), 1)
  assert.doesNotMatch(await card.innerText(), /巡防官/)
  await snapshot('near-departed')
  await wait((id) => document.querySelector('.near-info')?.dataset.id === id, id, 54000)
  assert.equal(await card.getAttribute('data-tracked'), null)
  assert.equal(await card.locator('[data-action=focusTarget]').getAttribute('data-target'), id)
  await snapshot('near-returned')
  await click('.near-info [data-go=cargo]')
  await wait(() => document.querySelector('.packet-desk')?.dataset.focused === 'C000B')
  console.log('PASS same ship selected by line, scoped retirement, fresh signal on return')
})
