// Two independent clients share one guarded landmark. Command only via UI.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { seaAddress } from '../web/reach.js'
import { chartworld } from './chartworld.mjs'

const watch = process.env.SW_WATCH || 'lantern'
const expected = Number(process.env.SW_LANDMARK || (watch === 'lantern' ? 6 : 2)) === 6 ? 4 : 3
const stage = await chartworld(watch)
await game(async (pilot, errors) => {
  const [a, b] = await Promise.all([charter(pilot), charter(pilot, 1, 1280, 800)])
  const { p, wait, read, click, snapshot, close, stable } = a
  await Promise.all(
    [a, b].map((d) => d.wait(() => messages.survey?.room?.reef && messages.scene.rift?.remaining)),
  )
  const room = await read(() => messages.survey.room)
  const second = await b.read(() => messages.survey.room)
  console.log('shared watch', room.title, room.reef, room.objective, room.waves)
  assert.equal(room.reef, second.reef)
  assert.equal(room.waves, expected)
  assert(room.objective.length > 5)
  await wait((key) => Number(document.querySelector('#world').dataset.enclave) === key, 7605 + room.reef)
  await p.waitForTimeout(360)
  await snapshot('yard')
  await a.shortcut('survey', 'x')
  await wait(() => document.querySelector('.ct-claims'))
  assert.equal(await p.locator('.ct-claims>span').count(), expected)
  await stable('orders')
  assert(await p.locator('.ct-landform img').evaluate((i) => i.naturalWidth === 660))
  const shown = await p
    .locator('.ct-claims')
    .evaluate(
      (i) =>
        i.getBoundingClientRect().bottom <=
        document.querySelector('.ct-window').getBoundingClientRect().bottom,
    )
  assert(shown, 'wave ledger should be visible without scrolling')
  await close()
  await b.snapshot('partner')
  if (process.env.SW_INSPECT) {
    const hostile = await read(() => messages.scene.entities.find((e) => e.kind === 'raider' && e.hp > 0))
    assert.equal(hostile.livery, 64)
    await click('#rows [data-select="' + hostile.id + '"]')
    await p.keyboard.press('p')
    const code = 7614 + hostile.variant
    await wait((n) => Number(document.querySelector('.fieldguide .model-holder')?.dataset.model) === n, code)
    await snapshot('profile')
    await click('.vessel-signal[data-key="echo-' + hostile.id + '"] .btn')
    await wait((n) => document.querySelector('#world').dataset.casting === String(n), code)
    await p.waitForTimeout(1150)
    await snapshot('subject')
    await p.keyboard.press('r')
  }
  if (!process.env.SW_SHORT) {
    const launched = new Set(),
      waves = new Set(),
      alerts = new Set()
    for (let j = 0; j < 390; j++) {
      const row = await read(() => {
        const { self, scene, survey } = messages
        return {
          active: self.action,
          hp: self.hull || self.hp,
          shield: self.shield,
          energy: self.energy,
          docked: self.docked,
          ready: survey?.room?.open,
          effect: document.querySelector('#distortions')?.innerText,
          wave: scene.rift?.wave,
          foes: scene.entities
            .filter((e) => ['raider', 'warden'].includes(e.kind) && e.hp > 0)
            .map((e) => ({ id: e.id, hp: e.hp })),
        }
      })
      if (row.docked) throw Error('flight ended ' + JSON.stringify(row))
      if (row.ready) break
      if (j % 20 === 0) console.log('watch', j, row)
      if (row.foes.length && row.wave && !waves.has(row.wave)) {
        waves.add(row.wave)
        await snapshot('watch-' + row.wave)
        if (row.wave === 3 && expected === 4) assert.equal(row.foes.length, 1)
      }
      if (row.effect && !alerts.size) {
        alerts.add(row.effect)
        await snapshot('effect')
      }
      if (row.energy > 70 && row.shield < 110 && j % 6 === 5) await p.keyboard.press('4')
      const e = row.foes[0]
      if (e && !launched.has(e.id)) {
        const locator = p.locator('#rows [data-select="' + e.id + '"]')
        if (await locator.isVisible()) {
          await click('#rows [data-select="' + e.id + '"]')
          await click('#commands [data-act="attack"]')
          launched.add(e.id)
        }
      }
      await p.waitForTimeout(400)
    }
    assert(await read(() => messages.survey.room?.open))
    assert.equal(waves.size, expected)
    await wait(
      () =>
        !messages.scene.rift &&
        Number(document.querySelector('#world').dataset.enclave) === 7605 + messages.scene.reef,
    )
    await snapshot('recovered')
    await a.shortcut('survey', 'x')
    await stable('unsealed')
    const frames = await read(() => messages.survey?.recovery?.entries)
    assert.equal(frames.length, launched.size)
    assert(frames.every((x) => x.access === 'own'))
    const supplies = p.locator('#content [data-cmd=signal]').filter({ hasText: '拾取补给' })
    if (!(await supplies.isEnabled())) await a.hit('supplyApproach')
    await wait(
      () =>
        [...document.querySelectorAll('#content [data-cmd=signal]')].some(
          (x) => x.innerText.includes('拾取补给') && !x.disabled,
        ),
      null,
      50000,
    )
    await supplies.click()
    await wait(() => !messages.survey.room?.spoils)
    await a.hit('jump', '虫洞航图')
    await a.arrive('soundchart')
    await a.set('本地星图')
    await p.locator('.ct-tracklist button').first().click()
    if (await a.ct('seaPick').count()) await a.pick('seaPick', seaAddress(1, 0))
    await a.hit('signal', '跃迁至行星')
    await wait(
      (k) =>
        messages.scene.sector.orbit === k &&
        !messages.scene.reef &&
        !document.querySelector('#world').dataset.enclave,
      seaAddress(1, 0),
      65000,
    )
    await wait(() => messages.self.action === 'idle', null, 27500)
    if (await p.locator('#dialog[open]').count()) await close()
    await a.shortcut('survey', 'x')
    await wait(() => messages.survey.site === messages.scene.sector.orbit && !messages.survey.recovery)
    assert.equal(await p.locator('.ct-hulk-choice').count(), 0)
    await close()
    await snapshot('offsite')
  }
  assert.deepEqual(errors, [])
}, stage)
