// Continue the same fresh pilot after the first five chapters. Only browser
// controls are used here. Fight, trading, fitting and each reward require
// their own navigation or button action. No server fixtures or time skips.
import assert from 'node:assert/strict'
import { pack, unpack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
export async function airVoyage({ p, click, open, close, action, wait, shot, use, claim, owner }) {
  const hold = (ms) => p.waitForTimeout(ms)
  const key = (k) => p.keyboard.press(k)
  const start = Date.now()
  const now = () => Math.round((Date.now() - start) / 1000) + 's'
  const print = async (label) => {
    const state = await p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
      messages.self.action,
      messages.self.credits,
      messages.self.cargo,
      messages.self.shield,
      messages.self.energy,
      messages.brief.career.chapter,
    ])
    console.log(now(), label, ...state)
  }
  const hp = () =>
    p.evaluate(() => ({
      shield: messages.self.shield,
      max: messages.self.maxShield,
      energy: messages.self.energy,
      boost: messages.self.boost,
      fire: messages.self.fire,
    }))
  const boost = async () => {
    const m = await hp()
    if (!m.boost && m.energy >= 47) await key('3')
  }
  const closePanel = async () => {
    if (await p.locator('#dialog').isVisible()) await close()
  }
  const undock = async () => {
    await closePanel()
    await click('#services [data-act=undock]')
    await wait(() => !messages.self.docked)
    await hold(490)
  }
  const dock = async () => {
    await closePanel()
    await key('5')
    await wait(() => messages.self.docked, null, 65000)
    await hold(500)
  }
  const step = async (idx) => {
    await wait(
      (n) =>
        messages.brief.career.chapter === n && document.querySelector('#air-live')?.dataset.stage === 'ready',
      idx,
      8500,
    )
    await shot('finish-' + (idx + 1))
    await claim(idx)
    await print('collected')
  }
  const jump = async (id) => {
    await click('[data-dest="' + id + '"]')
    await action('jump')
    await wait((k) => messages.scene.sector.id === k, id, 72000)
    await print('arrival')
    await hold(700)
  }
  const primary = () => p.locator('#air-live [data-air="0"]').innerText()
  const waitLabel = (q, ms = 20000) =>
    wait((t) => document.querySelector('#air-live [data-air="0"]')?.innerText.includes(t), q, ms)
  // A civilian port has no resident enemies. Follow the guide into a
  // shared encounter. Subsequent chapters can use the same active rift.
  async function openEncounter() {
    if ((await primary()).includes('发射探针')) await use('发射探针')
    await waitLabel('裂隙行动')
    await use('裂隙行动')
    await action('launch')
    await boost()
    await wait(() => messages.scene.rift, null, 50000)
  }
  // Patrol credit and closing the rift are consecutive objectives.
  // Record all three waves of the *same* encounter across the claim.
  const waves = new Set()
  let encounter
  async function engage(rift = false) {
    if (
      !rift &&
      (await p.evaluate(
        () =>
          !messages.scene.rift &&
          !messages.scene.entities.some((e) => ['pirate', 'raider', 'warden'].includes(e.kind) && e.hp > 0),
      ))
    ) {
      await openEncounter()
    }
    await waitLabel('选中目标', 65000)
    const progress = await p.evaluate(() => ({
      chapter: messages.brief.career.chapter,
      rift: messages.scene.rift,
    }))
    if (progress.chapter >= 12) {
      assert(progress.rift?.id && progress.rift.wave > 0)
      encounter ??= progress.rift.id
      assert.equal(progress.rift.id, encounter)
      const wave = progress.rift.wave
      if (!waves.has(wave)) {
        await shot('wave-' + wave)
        waves.add(wave)
        await print('tracking wave ' + wave)
      }
    }
    const target = await p.locator('#air-live [data-air-pick]').getAttribute('data-air-pick')
    await use('选中目标')
    await key('1')
    await wait(
      (id) =>
        messages.self.fire === id ||
        messages.self.target === id ||
        !messages.scene.entities.some((e) => e.id === id),
      target,
      5000,
    )
    const distant = await p.evaluate((id) => {
      const e = messages.scene.entities.find((e) => e.id === id)
      const own = messages.scene.entities.find((e) => e.id === messages.self.id)
      return (
        e && own && Math.hypot(e.x - own.x, e.y - own.y, (e.z || 0) - (own.z || 0)) > messages.self.reach + 8
      )
    }, target)
    if (distant && !rift) await boost()
    let repaired = 0
    const deadline = Date.now() + 62000
    while (Date.now() < deadline) {
      const data = await p.evaluate((id) => {
        const m = messages.self
        return {
          docked: m.docked,
          found: messages.scene.entities.some((e) => e.id === id),
          shield: m.shield,
          max: m.maxShield,
          energy: m.energy,
        }
      }, target)
      assert.ok(!data.docked, 'Rescued before the duel resolved')
      if (!data.found) return
      if (data.shield < data.max * 0.57 && data.energy >= 51 && Date.now() - repaired > 2050) {
        await key('4')
        repaired = Date.now()
      }
      await hold(190)
    }
    throw Error('contact still active ' + target)
  }
  async function recover() {
    // A previous visit may have left a single signal. The other one
    // needs a new scan, even if no probe was needed for the first.
    if (!(await p.evaluate(() => messages.scene.entities.some((e) => e.kind === 'echo')))) {
      await waitLabel('发射探针')
      await use('发射探针')
      await print('replenishing signals')
    }
    await waitLabel('接近解码')
    await use('接近解码')
    await boost()
    await wait(() => messages.self.signal, null, 55000)
    for (let idx = 0; idx < 3; idx++) {
      await wait(
        (i) =>
          messages.self.energy >= 4 &&
          (messages.self.sync || 0) === i &&
          document.querySelector('.tones button')?.dataset.index === String(i),
        idx,
      )
      const pick = await p.evaluate(() => {
        const ref = document.querySelector('.wave polyline').getAttribute('points')
        return [...document.querySelectorAll('.tones polyline')].findIndex(
          (x) => x.getAttribute('points') === ref,
        )
      })
      assert.ok(pick >= 0)
      await p.locator('.tones button').nth(pick).click()
    }
    await wait(() => !messages.self.signal && messages.self.action === 'idle')
    await hold(520)
  }
  try {
    await print('starting chapter six')
    await engage()
    await step(5)
    await use('规划航线')
    await jump(64)
    await step(6)
    await waitLabel('折航回主港')
    await shot('port-separation')
    await use('折航回主港')
    await wait(() => messages.self.docked, null, 65000)
    await print('port')
    await hold(540)
    await use('区域行情')
    await p.fill('#quantity', '30')
    await action('sell')
    await wait(() => messages.brief.career.achieved >= 30)
    await closePanel()
    await step(7)
    await use('离港')
    await wait(() => !messages.self.docked)
    await hold(620)
    await engage()
    await waitLabel('接近打捞')
    await use('接近打捞')
    await boost()
    await wait(() => messages.brief.career.achieved >= 1, null, 50000)
    await step(8)
    await use('停靠')
    await wait(() => messages.self.docked, null, 35000)
    await hold(500)
    await use('机库与采购')
    await p.locator('.fleet-yard .shelf-item').nth(4).click()
    await action('purchase')
    await wait(() => !!(messages.brief.career.owned & 16))
    await action('board')
    await wait(() => messages.self.class === 4)
    await closePanel()
    await step(9)
    await use('星港委托')
    await action('contract')
    await wait(() => messages.brief.career.task?.event === 'deliver')
    const contract = await p.evaluate(() => messages.brief.career.task)
    console.log('consignment', contract.units, contract.origin, contract.dest, contract.ports?.to)
    await shot('contract')
    if (contract.ports) {
      await action('mailSail')
      await wait(() => !messages.self.docked)
      await wait(() => messages.self.docked, null, 105000)
    } else {
      await undock()
      await open('map')
      await jump(contract.dest)
      await dock()
    }
    await hold(780)
    await use('任务追踪')
    await action('deliver')
    await wait(() => messages.brief.career.achieved >= 1)
    await closePanel()
    await step(10)
    await open('ship')
    const [oldCode, balance, licenses] = await p.evaluate(() => [
      messages.brief.career.equipment.ships[4],
      messages.self.credits,
      messages.brief.career.devices,
    ])
    const expected = unpack({ catalog }, oldCode)
    assert(expected && expected.hull === 4)
    assert.equal(expected.slots[9], 0)
    assert.equal(expected.slots[17], 0)
    expected.slots[9] = 4
    expected.slots[17] = 6
    for (const id of [4, 6]) {
      const item = '.ft-products [data-do=ftAdd][data-id="' + id + '"]'
      if (await p.locator('.ft-mobile [data-name=browser]').isVisible()) {
        await p.locator('.ft-mobile [data-name=browser]').tap()
        await p.locator(item).tap()
      } else await click(item)
    }
    if (await p.locator('.ft-mobile [data-name=desk]').isVisible())
      await p.locator('.ft-mobile [data-name=desk]').tap()
    await action('ftApply')
    await click('#checkAction [data-do=yes]')
    await wait(
      (code) => messages.brief.career.equipment.ships[4] === code,
      pack(expected),
    )
    // New fittings buy physical units for these two slots. No additional
    // legacy account license should be granted by an equipment purchase.
    assert.deepEqual(await p.evaluate(() => [
      messages.brief.career.equipment.paid[4],
      messages.self.credits,
      messages.brief.career.devices,
    ]), [(1 << 9) | (1 << 17), balance - catalog.hardware[4].cost - catalog.hardware[6].cost, licenses])
    await shot('refit')
    await closePanel()
    await use('离港')
    await wait(() => !messages.self.docked)
    await hold(580)
    await recover()
    await recover()
    await step(11)
    for (let k = 0; k < 3; k++) {
      await engage()
      await hold(510)
    }
    await step(12)
    if (!(await p.evaluate(() => !!messages.scene.rift))) await openEncounter()
    await wait(() => !messages.scene.rift || messages.scene.rift.wave > 0, null, 12000)
    const limit = Date.now() + 330000
    while (Date.now() < limit) {
      const wave = await p.evaluate(() => messages.scene.rift?.wave)
      if (wave == null) break
      if (wave === 0) throw Error('unexpected second assembly')
      if (!(await primary()).includes('选中目标')) {
        await hold(260)
        continue
      }
      await engage(true)
      await print('wave ' + wave)
    }
    assert.deepEqual([...waves], [1, 2, 3])
    await step(13)
    await use('停靠')
    await wait(() => messages.self.docked, null, 50000)
    await step(14)
    await shot('epilogue')
    const final = await p.evaluate(() => [messages.self.credits, messages.brief.career.history])
    assert.equal(final[1].losses || 0, 0)
    assert.equal(final[1].battles, 1)
    await p.reload()
    await wait(
      ([id, n]) =>
        messages.self?.id === id &&
        messages.brief?.career?.chapter === 15 &&
        messages.self.credits === n &&
        document.querySelector('#air-live')?.dataset.stage === 'done',
      [owner, final[0]],
    )
    console.log(
      'PASS unseeded campaign, 15 chapters in browser, three waves, durable payout',
      JSON.stringify(final),
    )
  } catch (error) {
    await print('stopped')
    console.log((await p.locator('#air-live').innerText()).slice(0, 220))
    await shot('stopped')
    throw error
  }
}
