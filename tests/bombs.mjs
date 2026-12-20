import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { show, selectUnit, check } from './systempilot.mjs'
import { fitsCharge as chargeFits } from '../web/gunstock.js'
import { dropZone, firingAxis } from '../web/dropstrip.js'
assert.equal(dropZone({ security: 0, orbit: (1 << 27) + (11 << 3) }), false)
assert.equal(dropZone({ security: 0, orbit: (1 << 27) + (9 << 3) }), true)
assert.equal(dropZone({ security: 0.1 }), false)
assert.equal(dropZone({ security: -1 }), true)
assert.equal(firingAxis([0, 0]), null)
assert.deepEqual(
  firingAxis([9000, 0]).map((n) => Math.round(1000 * n)),
  [1000, 0, 0],
)
import registry from '../internal/sim/territory.json' with { type: 'json' }
import { capacity } from '../web/gunstock.js'
import { tube, payload, payloadYield } from '../web/dropdata.js'
const shot = async (a, label, pause = 250) => {
  await a.p.mouse.move(6, 7)
  await a.p.waitForTimeout(pause)
  await a.snapshot(label)
}
async function scenario(name, run) {
  if (process.env.SW_BOMB_CASE && process.env.SW_BOMB_CASE !== name) return
  const data = await chartworld(name)
  await game(
    async (pilot, errors) => {
      const [a, b] = await Promise.all([
        charter(pilot, 0, 1600, 1000),
        name === 'bombDock' ? null : charter(pilot, 1, 1366, 900),
      ])
      const clients = [a, b].filter(Boolean)
      for (const u of clients)
        u.p.on('console', (msg) => {
          if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(msg.text()))
            errors.push(msg.text().slice(-720))
        })
      try {
        await run(a, b, data)
        assert.deepEqual(errors, [])
        console.log('PASS', name)
      } catch (e) {
        for (const [i, u] of clients.entries()) {
          await u.snapshot('issue-' + name + i)
          console.error(
            i,
            await u.read(() => ({
              dialog: document.querySelector('#dialog[open]')?.innerText.slice(-400),
              info: document.querySelector('.ss-control')?.innerText.slice(0, 440),
              mode: document.querySelector('.bt-profile')?.innerText,
              locks: messages.self.sensors?.tracks,
              selected: messages.systemReadings?.target,
              tracks: messages.scene.hazards,
              notice: messages.notice,
              strip: document.querySelector('#drop-bank')?.innerText,
              speed: messages.self.speed,
              face: messages.self.face,
              clock: messages.self.systems?.runs,
              item: messages.systemReadings?.slots?.[0],
              work: messages.workshop?.message,
            })),
            errors.slice(-2),
          )
        }
        throw e
      }
    },
    { ...data, serverBinary: process.env.SW_SYSTEM_SERVER, pilotNames: ['北屿', '聆潮'] },
  )
}
const choose = async (a, id) => {
  await a.p.locator('select[aria-label=匹配弹药]').selectOption(String(id))
  await a.wait((id) => Number(document.querySelector('.sw-chamber')?.dataset.ord) === id, id)
}
const bays = registry.articles.filter(tube),
  rounds = registry.articles.filter(payload)
assert.equal(bays.length, 3)
assert.equal(rounds.length, 8)
for (const a of bays)
  for (const b of rounds) {
    const match = (a.id === 8312) === (b.id === 8320)
    assert.equal(chargeFits(a, b), match)
    assert.equal(capacity(a, b), match ? [2, 4, 10][a.id - 8310] : 0)
  }
for (const [idx, id] of [8313, 8316, 8314, 8315].entries())
  assert.equal(payloadYield(registry.articles[id - 5000], 36 + idx, { 286: 5 }), 7250)
const at = (a, id) =>
  a.wait((id) => document.querySelector('.bt-profile')?.dataset.release === String(id), id)
await scenario('bombDock', async (a) => {
  await show(a)
  await a.pick('sysKind', 'bombBay')
  await a.wait(() => document.querySelectorAll('.ss-entry').length === 2)
  await selectUnit(a, 8311)
  await a.wait(() => document.querySelector('.ss-cast [data-equipment="18311"] canvas'))
  for (const w of [1600, 1280, 1050, 820, 390]) {
    await a.p.setViewportSize({ width: w, height: w === 1600 ? 1000 : 890 })
    await a.p.waitForTimeout(300)
    assert.deepEqual(
      await a.read(() =>
        [...document.querySelectorAll('.bt-profile,.bt-profile header,.bt-profile div')]
          .filter((x) => x.clientWidth + 2 < x.scrollWidth)
          .map((x) => [x.className, x.clientWidth, x.scrollWidth]),
      ),
      [],
    )
    if (w === 1600 || w === 1280) await check(a, 'locker' + w)
  }
  await a.p.setViewportSize({ width: 1600, height: 1000 })
  await a.trade('rackMount')
  await at(a, 0)
  await choose(a, 8313)
  await a.trade('dealer')
  await a.wait(() => messages.workshop.stock?.[8313] >= 1)
  await a.trade('load')
  await a.wait(() => messages.systemReadings.stock?.[8313] >= 1)
  await a.hit('gunFeed', '装填')
  await at(a, 8313)
  await a.wait(() => document.querySelector('.bt-profile')?.innerText.includes('7,250'))
  await shot(a, 'supply', 3400)
  await a.hit('gunFeed', '卸回货舱')
  await at(a, 0)
  await a.wait(() => messages.systemReadings.stock?.[8313] >= 1)
})
async function approach(a, id) {
  await a.p.bringToFront()
  await a.wait(() => document.querySelector('#drop-bank[data-phase="still"]'))
  await a.p
    .locator('#rows :is([data-select="' + id + '"],[data-entity="' + id + '"])')
    .first()
    .click()
  await a.click('#commands [data-act=approach]')
  await a.wait(() => messages.self.speed > 2 && document.querySelector('#drop-bank[data-phase="ready"]'))
  await a.wait(() => document.querySelector('#drop-bank')?.innerText.includes('目标在爆区'))
}
await scenario('bombGuard', async (a) => {
  await a.wait(() => document.querySelector('#drop-bank[data-phase="barred"]'))
  await a.p.bringToFront()
  await a.p.keyboard.press('F1')
  await a.wait(() => document.querySelector('.ss-control')?.innerText.includes('零安'))
  await shot(a, 'guard', 1160)
  assert.equal(await a.read(() => messages.scene.entities.filter((e) => e.kind === 'bomb').length), 0)
})
const hasFlight = (a) =>
  a.wait(
    () =>
      messages.scene.entities.some((e) => e.kind === 'bomb') &&
      document.querySelector('#drop-alert[data-shell]:not([hidden])'),
  )
await scenario('bomb', async (a, b, data) => {
  await approach(a, data.pilotIds[1])
  await shot(a, 'ready', 760)
  await a.p.keyboard.press('F1')
  await Promise.all([hasFlight(a), hasFlight(b)])
  const check = await b.read(() => [
    messages.scene.hazards[0],
    messages.scene.entities.find((e) => e.kind === 'bomb'),
  ])
  assert.equal(check[0].mark, check[1].id)
  assert.equal(check[0].shape, 'bomb')
  assert.equal(check[0].radius, 15000)
  assert.equal(check[1].maxHp, 108)
  await b.wait(() => document.querySelector('#drop-alert')?.dataset.threat === 'in')
  await b.p.bringToFront()
  await b.click('#drop-alert')
  await b.wait(() => document.querySelector('#drop-bank')?.innerText.includes('发现 1 枚炸弹'))
  await b.wait(() => document.querySelector('#commands [data-act=attack]:enabled'))
  await shot(b, 'alert')
  await b.click('#drop-bank [data-act=dropShot]')
  await b.wait(() => messages.self.systems?.runs?.some((r) => r.id === 8312 && r.cool === 300))
  await b.wait(
    () =>
      !messages.scene.entities.some((e) => e.kind === 'bomb') &&
      document.querySelector('#drop-alert').hidden,
  )
  await b.wait(() => messages.brief.career.magazines?.[48]?.[0]?.units === 9)
  await b.wait(() => document.querySelector('canvas[data-bombs=caught]'))
  await shot(b, 'caught', 100)
  await b.click('#drop-bank [data-act=dropLoad]')
  await b.wait(() => document.querySelector('.bt-profile[data-release="8320"]'))
  await shot(b, 'defense', 850)
  await b.wait(() => messages.self.systems?.runs?.some((r) => r.id === 8312 && r.cool > 0 && !r.left))
  await b.hit('gunFeed', '补满弹仓')
  await b.wait(() =>
    messages.self.systems?.runs?.some((r) => r.id === 8312 && r.reloading && r.cool > 0),
  )
  await b.wait(() => messages.brief.career.magazines?.[48]?.[0]?.units === 10)
})
await scenario('bombDrain', async (a, b, data) => {
  await approach(a, data.pilotIds[1])
  await a.p.mouse.move(720, 476)
  await a.wait(() => document.querySelector('canvas[data-bombs=bearing]'))
  await a.click('#drop-bank [data-act=dropLens]')
  await a.wait(() => document.querySelector('canvas[data-flight-lens=preview]'))
  await shot(a, 'bearing', 1890)
  await a.click('#drop-bank [data-act=dropLens]')
  await a.wait(() => !document.querySelector('canvas[data-flight-lens]'))
  await a.click('#drop-bank [data-act=dropLens]')
  await a.wait(() => document.querySelector('canvas[data-flight-lens=preview]'))
  const start = await b.read(() => messages.self.energy)
  await a.click('#drop-bank [data-act=dropShot]')
  await Promise.all([hasFlight(a), hasFlight(b)])
  await a.wait(() => document.querySelector('canvas[data-bombs=flying]'))
  await a.wait(() => document.querySelector('canvas[data-flight-lens=flight]'))
  await a.wait(() =>
    document
      .querySelector('#drop-scale:not([hidden]) span:last-child:not([hidden])')
      ?.innerText.includes('km'),
  )
  await shot(a, 'trajectory', 3000)
  await b.p.bringToFront()
  await b.click('#drop-alert')
  await b.click('#commands [data-act=lock]')
  await b.wait(() => messages.self.sensors?.tracks?.some((x) => x.id?.startsWith('shell-') && !x.left))
  await shot(b, 'locked', 350)
  await b.wait(
    () => !messages.scene.entities.some((e) => e.kind === 'bomb') && messages.self.energy < 95,
    null,
    15000,
  )
  const end = await b.read(() => messages.self.energy)
  assert(end < start)
  await b.wait(() => document.querySelector('canvas[data-bombs=burst]'))
  await shot(b, 'impact', 118)
  await b.wait(() => messages.self.sensors?.tracks?.every((x) => !x.id?.startsWith('shell-')) ?? true)
  await a.p.bringToFront()
  await a.wait(() => !document.querySelector('canvas[data-flight-lens]'))
  console.log('Capacitor', start, end)
})
