import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { show, selectUnit, check } from './systempilot.mjs'
import { fieldChoice, generator, script, coil, fieldOrigin } from '../web/limiter.js'
import { fitsCharge as chargeFits } from '../web/gunstock.js'
import registry from '../internal/sim/territory.json' with { type: 'json' }
const generators = registry.articles.filter(generator),
  lenses = registry.articles.filter(script)
assert.deepEqual([generators.length, lenses.length, registry.articles.filter(coil).length], [8, 2, 1])
for (const a of generators) {
  assert.deepEqual(
    registry.articles.filter((q) => chargeFits(a, q)),
    lenses,
  )
  assert.equal(fieldChoice(a, 0, 5), a.stats.radiusM * 1.25)
  for (const lens of lenses)
    assert.equal(
      fieldChoice(a, lens.id, 5, lens),
      Math.round(a.stats.radiusM * 1.25 * (lens.role === 'focusPoint' ? 1.5 : 0.8)),
    )
  if (a.field) assert.notEqual(fieldOrigin(a), '港务采购')
}
const shot = async (a, label, pause = 250) => {
  await a.p.mouse.move(6, 7)
  await a.p.waitForTimeout(pause)
  await a.snapshot(label)
}
const device = (a, id) =>
  a.wait((id) => messages.self.systems?.runs?.some((x) => x.slot === id && x.left && !x.cold), id)
const filled = (a, id) =>
  a.wait(
    (id) =>
      Number(document.querySelector('.sw-chamber')?.dataset.filled) === id &&
      Number(document.querySelector('.lf-plot')?.dataset.active) === id,
    id,
  )
async function scenario(name, run) {
  if (process.env.SW_COIL_CASE && process.env.SW_COIL_CASE !== name) return
  const data = await chartworld(name)
  await game(
    async (pilot, errors) => {
      const [a, b] = await Promise.all([
        charter(pilot, 0, 1600, 1000),
        name === 'limiterDock' ? null : charter(pilot, 1, 1366, 900),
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
              mode: document.querySelector('.lf-plot')?.innerText,
              locks: messages.self.sensors?.tracks,
              selected: messages.systemReadings?.target,
              tracks: messages.scene.fields,
              notice: messages.notice,
              signals: messages.self.waves,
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
  await a.p.locator('select[aria-label=选择聚焦脚本]').selectOption(String(id))
  await a.wait((id) => Number(document.querySelector('.sw-chamber')?.dataset.ord) === id, id)
}
await scenario('limiterDock', async (a) => {
  await show(a)
  await a.pick('sysKind', 'limiter')
  await a.wait(() => document.querySelectorAll('.ss-entry').length === 8)
  await selectUnit(a, 8302)
  await a.wait(() => document.querySelector('.ss-cast [data-equipment="18302"] canvas'))
  const chart = a.p.locator('.lf-plot')
  for (const size of [1600, 1280, 1050, 820, 390]) {
    await a.p.setViewportSize({ width: size, height: size === 1600 ? 1000 : 890 })
    await a.p.waitForTimeout(270)
    assert.deepEqual(
      await a.read(() =>
        [...document.querySelectorAll('.lf-plot,.lf-range')]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => el.className),
      ),
      [],
    )
    if (size === 1600 || size === 1280) await check(a, 'desk' + size)
  }
  await a.p.setViewportSize({ width: 1600, height: 1000 })
  await chart.scrollIntoViewIfNeeded()
  assert.match(await chart.innerText(), /37\.5 km/)
  await a.trade('rackMount')
  await filled(a, 0)
  for (const id of [8306, 8307]) {
    await choose(a, id)
    await a.trade('dealer')
    await a.wait((id) => messages.workshop.stock?.[id] === 1, id)
    await a.trade('load')
    await a.wait((id) => messages.systemReadings.stock?.[id] === 1, id)
  }
  await choose(a, 8306)
  await a.hit('gunFeed', '装入脚本')
  await filled(a, 8306)
  await a.wait(
    () => messages.systemReadings.stock?.[8307] === 1 && !messages.systemReadings.stock?.[8306],
  )
  await shot(a, 'loaded', 1720)
  await choose(a, 8307)
  await a.hit('gunFeed', '换脚本')
  await filled(a, 8307)
  await a.wait(
    () => messages.systemReadings.stock?.[8306] === 1 && !messages.systemReadings.stock?.[8307],
  )
  await shot(a, 'brake', 1680)
  await a.hit('gunFeed', '卸下')
  await filled(a, 0)
  await a.set('设备目录')
  await a.pick('sysKind', 'massCoil')
  await selectUnit(a, 8308)
  await a.wait(() => document.querySelector('.lf-mass'))
  await shot(a, 'mass', 1040)
})
async function lock(a, victim) {
  const row = a.p
    .locator('#rows :is([data-select="' + victim + '"],[data-entity="' + victim + '"])')
    .first()
  await row.click({ modifiers: ['Control'], timeout: 7200 })
  await a.wait(
    (id) => messages.self.sensors?.tracks?.some((t) => t.id === id && !t.left && !t.waiting),
    victim,
    24000,
  )
  await row.click()
}
await scenario('limiter', async (a, b, data) => {
  const p = a.p
  await p.bringToFront()
  await a.wait(() => document.querySelectorAll('.lf-dial').length === 3)
  await lock(a, data.pilotIds[1])
  await p.keyboard.press('F2')
  await device(a, 1)
  await b.wait(() => messages.self.waves?.focus === 1 && !messages.self.waves?.scram)
  await b.click('#ew-summary')
  await shot(b, 'target')
  await a.wait(() => document.querySelector('canvas[data-projections]'))
  await shot(a, 'point')
  await p.keyboard.press('F3')
  await device(a, 2)
  await b.wait(() => messages.self.waves?.focus === 2 && messages.self.waves.scram)
  await b.wait(() => document.querySelector('#receivers')?.innerText.includes('聚焦扰断'))
  await shot(b, 'incoming')
  await p.keyboard.press('F2')
  await p.keyboard.press('F3')
  await b.wait(() => !messages.self.waves?.focus, null, 11500)
  await p.locator('[data-flight="1"]').first().click({ button: 'right' })
  await a.wait(
    () =>
      document.querySelector('.ss-control')?.innerText.includes('超载一轮') &&
      messages.systemReadings?.locked,
  )
  await shot(a, 'linked', 1190)
  await a.hit('fire', '超载一轮')
  await a.wait(() => document.querySelector('#dialog[open]')?.innerText?.includes('超载可能'))
  await a.click('#dialog [data-do=yes]')
  await a.wait(() =>
    messages.self.systems?.runs?.some((r) => r.slot === 1 && r.heated && r.length === 21),
  )
  await a.close()
  await b.wait(() => !messages.self.waves?.focus, null, 10000)
  await p.keyboard.press('F1')
  await device(a, 0)
  for (const u of [a, b])
    await u.wait(
      () =>
        messages.self.interdiction?.depth === 1 &&
        document.querySelector('#field-contact:not([hidden])'),
    )
  assert.equal(
    await a.read(() => messages.scene.fields.find((x) => x.kind === 'movingField').radius),
    25000,
  )
  assert.ok(!(await a.p.locator('[data-act=leaveField]').isVisible()))
  assert.ok(await b.p.locator('[data-act=leaveField]').isVisible())
  await shot(a, 'moving')
  await shot(b, 'receiver')
  await p.mouse.move(740, 477)
  for (let i = 0; i < 6; i++) await p.mouse.wheel(0, 530)
  await shot(a, 'scale', 1560)
  await b.click('[data-act=leaveField]')
  await b.wait(() => messages.self.action !== 'idle')
  await p.keyboard.press('F4')
  await a.wait(() => document.querySelector('.lf-mass'))
  await a.hit('fire', '启动一轮')
  await a.click('#dialog [data-do=yes]')
  await device(a, 3)
  await a.wait(
    () =>
      messages.self.waves?.transitMass > 0 &&
      document.querySelector('.lf-mass')?.innerText.includes('当前穿越质量'),
  )
  await shot(a, 'quench', 1200)
})
await scenario('limiterGuard', async (a, b, data) => {
  await a.p.bringToFront()
  await a.wait(() => document.querySelectorAll('.lf-dial').length === 3)
  await a.p.keyboard.press('F1')
  await a.wait(() => document.querySelector('.ss-control')?.innerText.includes('虫洞航区'))
  await shot(a, 'neutral')
  assert.equal(await a.read(() => !!messages.self.systems?.runs?.length), false)
  await a.close()
  await lock(a, data.pilotIds[1])
  await a.p.keyboard.press('F2')
  await a.wait(() => document.querySelector('.ss-control')?.innerText.includes('安全等级'))
  await shot(a, 'protected')
  assert.equal(await b.read(() => !!messages.self.waves?.focus), false)
})
