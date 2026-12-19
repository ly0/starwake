import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { resolve } from 'node:path'
const flat = process.argv.includes('--flat'),
  touch = process.argv.includes('--touch')
const earlier = process.env.SW_EARLIER_CLAIM
const tag = 'support-' + (earlier ? 'prior' : touch ? 'phone' : flat ? 'chart' : 'wide')
const ids = ['u0000000000012501', 'u0000000000012502', 'u0000000000012503']
const origin = { X: 18 + Math.sin(3.55) * 3, Y: -30 + Math.cos(3.55) * 3 }
const packets = []
const prepare = async (p) => {
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const c = JSON.parse(payload)
      if (
        ['attack', 'activate', 'cycle', 'cruise', 'move', 'hold', 'trim', 'approach', 'orbit', 'stop'].includes(
          c.op,
        )
      )
        packets.push([c.op, c.item, c.target])
    }),
  )
  await p.addInitScript(() => {
    window.report = []
    window.testOnSnapshot = (q) => {
      if (q.type === 'notice') window.report.push(q.text)
      if (q.type === 'scene' && q.rift && ('claim' in q.rift || 'points' in q.rift || 'repairs' in q.rift))
        throw Error('public credit')
    }
  })
}
await game(
  async (pilot, errors, companion) => {
    const { p, wait, snapshot, close } = await pilot(touch ? 390 : 1640, touch ? 844 : 940, 0)
    const helper = await companion(1, 's3')
    const watcher = await companion(2, 's1')
    let leakage = 0
    const ledger = []
    watcher.onSnapshot = (q) => {
      if (watcher.self.claim || q.rift?.claim || (q.type === 'notice' && q.text.includes('贡献'))) leakage++
    }
    const mark = async (label) => {
      const row = await p.evaluate(() => [
        messages.scene.frame,
        messages.scene.rift?.wave,
        messages.self.action,
        messages.self.shield,
        messages.self.credits,
        messages.self.claim,
        document.querySelector('.claim-strip')?.innerText,
      ])
      ledger.push({ label, row })
      console.log(label, JSON.stringify(row))
      await snapshot(tag + '-' + label)
    }
    const press = async (q) => {
      const el = p.locator(q).first()
      if (touch) await el.tap({ timeout: 3700 })
      else await el.click({ timeout: 3700 })
    }
    const soon = async (cond, n = 7500) => {
      const end = Date.now() + n
      while (Date.now() < end) {
        if (cond()) return
        await p.waitForTimeout(55)
      }
      throw Error('no progress ' + cond.toString())
    }
    try {
      helper.send('scan')
      await soon(() => helper.scene.entities.some((e) => e.kind === 'breach'), 12000)
      const id = helper.scene.entities.find((e) => e.kind === 'breach').id
      helper.send('breach', { target: id, value: 1 })
      await wait(() => document.querySelector('.echo-clock'))
      if (earlier) {
        await wait(() => messages.scene.rift?.wave === 1)
        assert.equal(await p.locator('.claim-strip').count(), 0)
        await press('nav [data-page=scan]')
        await press('.paneTabs [data-tab=rift]')
        await wait(() => document.querySelector('.riftPoster'))
        assert.equal(await p.locator('.claim-scope,.claim-crew').count(), 0)
        assert.deepEqual(errors, [])
        console.log('PASS earlier server, live local raid and old panel without a personal record')
        return
      }
      await wait(() => messages.self.claim?.state === 'short' && document.querySelector('.claim-strip'))
      await mark('opening')
      await press('.claim-strip')
      await wait(() => document.querySelector('.claim-scope') && document.querySelector('.claim-crew'))
      await mark('link')
      const target = '[data-help-target="' + ids[1] + '"]'
      assert(await p.locator(target).isEnabled())
      assert.equal(helper.self.claim?.points, 0)
      await soon(() => helper.scene.rift?.wave === 1)
      const choose = () =>
        helper.scene.entities
          .filter((q) => ['raider', 'warden'].includes(q.kind) && q.hp > 0)
          .sort((a, b) => Number(b.variant === 3) - Number(a.variant === 3))[0]
      helper.send('attack', { target: choose().id })
      await soon(() => helper.self.claim?.points >= 24)
      await press(target)
      await wait(() => messages.self.claim?.repairs >= 24, null, 6500)
      await wait(() => document.querySelector('.claim-scope strong')?.dataset.state === 'ready')
      const initial = await p.evaluate(() => messages.self.claim)
      assert.equal(initial.repairs, initial.points)
      assert(initial.repairs <= 62)
      assert.equal(helper.self.claim.repairs, 0)
      assert(await p.locator(target).isDisabled())
      await mark('ready')
      await close()
      let last = ''
      const end = Date.now() + 135000
      let lastLink = Date.now()
      while (helper.scene.rift && Date.now() < end) {
        const m = helper.self,
          r = helper.scene.rift
        assert(!m.docked, 'lead ship lost')
        if (!m.fire && choose()) helper.send('attack', { target: choose().id })
        const current = String(r.wave) + (r.pulse ? 'p' : '')
        if (current !== last) {
          last = current
          await mark('wave-' + current)
        }
        if (Date.now() - lastLink > 7400 && m.maxShield - m.shield >= 35 && !r.pulse) {
          const ok = await p.evaluate(() => !!document.querySelector('.claim-strip'))
          if (ok) {
            await press('.claim-strip')
            await wait(() => document.querySelector('.claim-scope'))
            if (await p.locator(target).isEnabled()) await press(target)
            await close()
          }
          lastLink = Date.now()
        }
        await p.waitForTimeout(170)
      }
      await wait(
        () => !messages.scene.rift && messages.self.credits > 28500 && report.some((t) => t.includes('会战结算')),
        null,
        5600,
      )
      const [funds, claim, receipt, contrib] = await p.evaluate(() => [
        messages.self.credits,
        !!messages.self.claim,
        report.find((t) => t.includes('会战结算')),
        document.querySelectorAll('.claim-strip').length,
      ])
      await soon(() => helper.self.credits === 43300 && !watcher.scene.rift)
      assert.equal(funds, 43300)
      assert.equal(watcher.self.credits, 28500)
      assert.equal(leakage, 0)
      assert(!claim && !contrib)
      const result = receipt.match(/贡献 (\d+)，含修复 (\d+)/)
      assert(result && result[1] === result[2] && +result[1] >= 24, receipt)
      assert(
        packets.length >= 1 && packets.every((row) => row[0] === 'activate' && row[1] === 3 && row[2] === ids[1]),
        JSON.stringify(packets),
      )
      await mark('paid')
      console.log(
        'receipt',
        JSON.stringify({
          receipt,
          funds,
          lead: helper.self.credits,
          bystander: watcher.self.credits,
          leakage,
          packets,
        }),
      )
      assert.deepEqual(errors, [])
      console.log('PASS', tag, 'support only, personal report, two rewards, observer and cleared HUD')
    } catch (e) {
      await mark('failure').catch(() => {})
      console.log(
        'helper',
        JSON.stringify([
          helper.self.action,
          helper.self.fire,
          helper.self.claim,
          helper.self.shield,
          helper.scene.rift?.wave,
          helper.notice,
          packets,
        ]),
      )
      console.log('errors', errors.slice(-2), await p.evaluate(() => window.report.slice(-5)))
      throw e
    } finally {
      helper.close()
      watcher.close()
    }
  },
  {
    prepare,
    touch,
    gpu: !flat,
    serverBinary: earlier ? resolve(earlier) : undefined,
    pilotIds: ids,
    pilotNames: ['深蓝', '鸣沙', '白帆'],
    states: [
      { ...origin, Z: 10.7, Level: 8, Face: [1200, -7800], Career: { owned: 254, active: 6 } },
      { ...origin, Z: 0.003, X: origin.X + 0.014, Shield: 112, Level: 8, Career: { owned: 254, active: 3 } },
      { ...origin, Z: 48, Level: 1 },
    ],
  },
)
