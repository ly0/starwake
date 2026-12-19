// Authoritative combat, two independent clients. Only the target sets
// its warning limit. A glance at the ship readout cannot send an order.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const field = await chartworld('gunner')
const recipient = field.pilotIds[1]
const flat = process.argv.includes('--reduced')
const setting = 'sw.alert.1.' + recipient
field.prepare = async (p) =>
  p.addInitScript(
    ({ setting }) => {
      localStorage.swSound = 'off'
      localStorage.setItem(
        setting,
        JSON.stringify([
          { enabled: true, level: 93 },
          { enabled: true, level: 95 },
          { enabled: true, level: 99 },
        ]),
      )
    },
    { setting },
  )
await game(
  async (pilot, errors) => {
    const [a, b] = await Promise.all([
      pilot(1440, 900, 0),
      pilot(flat ? 1152 : 1770, flat ? 720 : 1012, 1),
    ])
    const { p, wait, snapshot } = b
    const root = p.locator('#reserve-meter')
    const hover = async (name) => {
      await p.locator('.stats #' + name).hover()
      await root.waitFor({ timeout: 2400 })
    }
    const probe = () =>
      p.evaluate(() => ({
        fields: [...document.querySelectorAll('.stats .meter')].map((m) => [
          m.id,
          m.classList.contains('critical'),
          m.querySelector('span').textContent,
          m.querySelector('.reserve-limit').style.left,
        ]),
        left: [messages.self.shield, messages.self.hull],
        total: [messages.self.maxShield, messages.self.maxHull],
        label: document.querySelector('#reserve-meter strong').textContent,
        warnings: document.getElementById('reserve-status').textContent,
        alert: document.querySelector('.reserve-alarm').innerText,
        state: document.getElementById('reserve-meter').innerText,
        hits: window.received,
      }))
    try {
      if (flat) await p.emulateMedia({ reducedMotion: 'reduce' })
      await p.evaluate(() => {
        window.received = []
        window.sent = []
        const keep = WebSocket.prototype.send
        WebSocket.prototype.send = function (body) {
          const v = JSON.parse(body)
          if (['lock', 'attack', 'approach', 'orbit', 'hold', 'cycle', 'move'].includes(v.op))
            window.sent.push(v.op)
          return keep.call(this, body)
        }
        new MutationObserver(() => {
          const text = document.getElementById('reserve-status').textContent
          if (text) window.received.push(text)
        }).observe(document.getElementById('reserve-status'), { childList: true })
      })
      await hover('shield')
      await snapshot('reserve')
      const before = await probe()
      assert.equal(before.fields[0][3], '93%')
      assert.equal(await a.p.locator('#shield .reserve-limit').evaluate((el) => el.style.left), '25%')
      const order = a.p.locator('#rows [data-select="' + recipient + '"]').first()
      await order.click()
      await a.p.keyboard.press('l')
      await a.wait(() => messages.self.sensors?.tracks?.some((t) => t.layers), null, 18000)
      await a.p.keyboard.press('F1')
      await wait(() => window.received.length > 0, null, 9200)
      await snapshot('alarm')
      const after = await probe()
      assert.equal(before.hits.length, 0)
      assert.match(after.warnings, /舰体告警/)
      assert(!after.warnings.includes('电容'))
      assert.equal(await p.locator('#toasts>div').filter({ hasText: '舰体告警' }).count(), 0)
      assert.equal(
        await p.locator('.stats .meter.critical').count(),
        await p.locator('#gauge circle.critical').count(),
      )
      assert.match(await root.locator('[data-focus]').getAttribute('data-layer'), /shield/)
      const animation = await p
        .locator('.reserve-change')
        .evaluateAll((ns) => ns.filter((n) => n.getAnimations().length).length)
      if (flat) assert.equal(animation, 0)
      else assert(animation >= 1)
      await wait(
        () =>
          messages.battle?.rows?.some((row) => row.way === -1 && row.hp?.slice(1).some((x) => x > 0)),
        null,
        12000,
      )
      await a.p.keyboard.press('F1')
      await hover('armor')
      await snapshot('penetration')
      const damaged = await probe()
      const sum = (ns) => ns.reduce((a, b) => a + b, 0).toLocaleString('en-US')
      assert.equal(damaged.label, sum(damaged.left) + ' / ' + sum(damaged.total) + ' HP')
      assert.deepEqual(await p.evaluate(() => window.sent), [])
      await p.keyboard.press('Escape')
      await root.waitFor({ state: 'hidden', timeout: 900 })
      await p.locator('#armor').click({ button: 'right' })
      await p.locator('#damage-desk').waitFor()
      await b.click('[data-dc="watch"]')
      await p.locator('input[aria-label="护盾告警"]').uncheck()
      await wait(
        () =>
          !document.querySelector('#shield.critical') &&
          document.querySelector('.stats #shield .reserve-limit').hidden,
      )
      await b.click('[data-dc=close]')
      await hover('shield')
      assert.equal(await root.locator('[data-layer=shield] em').textContent(), '关闭')
      assert.equal(await p.locator('#ring-shield.critical').count(), 0)
      assert.equal(await p.locator('#reserve-meter [data-layer=shield][data-low]').count(), 0)
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      assert.equal(await root.isVisible(), false)
      assert.deepEqual(errors, [])
      console.log(
        'PASS per-pilot thresholds on private damage, independent ring and raw HP, reduced',
        flat,
      )
    } catch (err) {
      console.error(await probe(), errors)
      await snapshot('vitals-failed')
      throw err
    }
  },
  { ...field, gpu: !flat, pilotNames: ['临潮', '折光'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
