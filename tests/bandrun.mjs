import assert from 'node:assert/strict'
import { bridgeCamera, deliver, film, soundtrack } from './bandcamera.mjs'
import { game } from './harness.mjs'
import { markerAngle } from '../web/flightdial.js'
import { returnPath, transition } from '../web/claimband.js'

const flat = process.argv.includes('--flat')
const remain = process.argv.includes('--outside')
const touch = process.argv.includes('--touch')
const tag = 'glide-' + (remain ? 'outside' : touch ? 'touch' : flat ? 'flat' : 'home')
const ids = ['u0000000000012541', 'u0000000000012542']
const origin = { X: 18 + Math.sin(3.55) * 3, Y: -30 + Math.cos(3.55) * 3 }
const commands = []
const prepare = async (p) => {
  await soundtrack(p)
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const c = JSON.parse(payload)
      if (
        [
          'attack',
          'activate',
          'cycle',
          'cruise',
          'move',
          'hold',
          'trim',
          'approach',
          'orbit',
          'stop',
          'boost',
        ].includes(c.op)
      )
        commands.push([c.op, c.item, c.target])
    }),
  )
  await p.addInitScript(() => {
    window.report = []
    window.trace = []
    window.testOnSnapshot = (q) => {
      if (q.type === 'notice') report.push(q.text)
      const s = messages.self,
        b = s?.claim,
        scene = messages.scene
      if (!b || !scene?.rift || (!q.owner && q.type !== 'self') || window.trace.at(-1)?.i === scene.frame) return
      trace.push({ i: scene.frame, b, action: s.action, speed: s.speed, boostTicks: s.boostTicks, helm: s.helm })
    }
  })
}

await game(
  async (pilot, errors, companion) => {
    const { p, wait, snapshot, close } = await pilot(
      film ? 1760 : touch ? 390 : 1640,
      film ? 1000 : touch ? 844 : 936,
      0,
    )
    const lead = await companion(1)
    const mark = async (label) => {
      const row = await p.evaluate(() => [
        messages.scene.frame,
        messages.self.speed,
        messages.self.action,
        messages.self.boostTicks,
        messages.self.claim?.range,
        messages.self.claim?.points,
        messages.self.credits,
        document.querySelector('.claim-strip')?.innerText.replaceAll('\n', ' '),
      ])
      console.log(label, JSON.stringify(row))
      await snapshot((film ? 'overrun' : tag) + '-' + label)
    }
    const press = async (selector) => {
      const el = p.locator(selector).first()
      if (touch) await el.tap({ timeout: 3900 })
      else await el.click({ timeout: 3900 })
    }
    const soon = async (cond, n = 8000) => {
      const deadline = Date.now() + n
      while (Date.now() < deadline) {
        if (cond()) return
        await p.waitForTimeout(50)
      }
      throw Error('timed out: ' + cond.toString())
    }
    const live = () =>
      lead.scene.entities
        .filter((q) => ['raider', 'warden'].includes(q.kind) && q.hp > 0)
        .sort((a, b) => Number(b.variant === 3) - Number(a.variant === 3))[0]
    const send = () => lead.send('attack', { target: live().id })
    let repaired = 0
    const { scene, run } = bridgeCamera(p, mark, press)
    const journey = async () => {
      await scene('first')
      lead.send('scan')
      await soon(() => lead.scene.entities.some((e) => e.kind === 'breach'), 12000)
      const id = lead.scene.entities.find((q) => q.kind === 'breach').id
      lead.send('breach', { target: id, value: 1 })
      await wait(() => messages.self.claim?.state === 'short' && document.querySelector('.claim-strip'))
      await press('.claim-strip')
      await wait(() => document.querySelector('.claim-scope') && document.querySelector('.claim-crew'))
      await scene('link')
      await soon(() => lead.scene.rift?.wave === 1)
      send()
      await soon(() => lead.self.claim?.points >= 24)
      await press('[data-help-target="' + ids[1] + '"]')
      await wait(() => messages.self.claim?.state === 'ready')
      await scene('paid')
      await close()
      await mark('assist')
      const dial = await p.locator('.speed').boundingBox()
      const angle = ((markerAngle(96) - 90) * Math.PI) / 180
      const xy = [
        dial.x + dial.width * (0.5 + (Math.cos(angle) * 66) / 160),
        dial.y + dial.height * (0.5 + (Math.sin(angle) * 66) / 160),
      ]
      if (touch) await p.touchscreen.tap(...xy)
      else await p.mouse.click(...xy)
      await wait(() => messages.self.action === 'cruise', null, 5700)
      await scene('dial')
      await wait(() => messages.self.claim?.range > 17400)
      await mark('cruise')
      await p.keyboard.press('3')
      await wait(() => messages.self.boostTicks > 1)
      await scene('boost')
      await wait(
        () =>
          messages.self.claim?.range > 23400 &&
          document.querySelector('.claim-strip')?.innerText.includes('收油越界'),
        null,
        9200,
      )
      await mark('warning')
      await p.keyboard.press('Space')
      await wait(
        () =>
          messages.self.action === 'idle' && messages.self.speed > 500 && messages.self.claim?.state === 'ready',
        null,
        2800,
      )
      await scene('coast')
      await mark('cut')
      await press('.claim-strip')
      await wait(() => document.querySelector('.claim-orbit'))
      await mark('readout')
      await scene('warning')
      await wait(() => messages.self.claim?.state === 'outside', null, 8600)
      await mark('crossed')
      await wait(
        () => {
          const t = trace.find((q) => q.action === 'idle' && q.speed > 500)
          return t && trace.at(-1).i >= t.i + 30
        },
        null,
        8900,
      )
      const [t, d] = await p.evaluate(() => [trace, messages.brief.stats.drive])
      const at = t.find((q) => q.action === 'idle' && q.speed > 500)
      const crossing = t.find((q) => q.b.state === 'outside')
      const plan = returnPath(d, at, origin, at.b)
      const edge = transition(plan, at.b)
      assert(Math.abs(at.helm.motion[2]) > 1000000, 'fixture must include vertical velocity')
      assert(at.boostTicks > 0 && at.boostTicks < 30)
      assert(edge && edge.edge === '越界')
      assert.equal(crossing.i, at.i + edge.tick)
      let max = 0,
        samples = 0
      for (const cur of t) {
        const diff = cur.i - at.i
        if (diff < 0 || diff > 30) continue
        const gap = Math.abs(plan.points[diff].range - Math.hypot(...cur.b.offset) / 1000)
        max = Math.max(gap, max)
        samples++
      }
      assert(samples >= 25 && max < 0.01, JSON.stringify({ samples, max }))
      const reading = {
        initial: at.b.range,
        speed: at.speed,
        hot: at.boostTicks,
        first: at.i,
        predict: at.i + edge.tick,
        actual: crossing.i,
        metres: crossing.b.range,
        samples,
        max,
      }
      console.log('crossing', JSON.stringify(reading))
      if (!remain) {
        if (flat) {
          await press('#content [data-action="approach"][data-target="' + id + '"]')
        } else {
          await close()
          const before = await p.locator('#subject b').first().innerText()
          await scene('back')
          await mark('recover')
          await press('.claim-return')
          await wait(() => document.querySelector('.claim-return:disabled'))
          assert.equal(await p.locator('#subject b').first().innerText(), before)
        }
        await wait(() => messages.self.action === 'approach')
        await mark('returning')
        await scene('turn')
        await wait(() => messages.self.claim?.state === 'ready', null, 30000)
        await mark('returned')
      } else await close()
      const deadline = Date.now() + 112000
      let last = 0
      while (lead.scene.rift && Date.now() < deadline) {
        const k = lead.self,
          z = lead.scene.rift
        assert(!k.docked, 'lead ship lost')
        if (!k.fire && live()) send()
        if (k.energy >= 55 && k.shield < 90 && Date.now() - repaired > 2600) {
          repaired = Date.now()
          lead.send('repair')
        }
        if (z.wave !== last) {
          last = z.wave
          await mark('wave-' + last)
          await scene('wave' + last)
        }
        await p.waitForTimeout(140)
      }
      await wait(
        () => !messages.scene.rift && report.some((t) => t.includes('本次未结算') || t.includes('会战结算')),
        null,
        6500,
      )
      const [funds, claim, receipt] = await p.evaluate(() => [
        messages.self.credits,
        !!messages.self.claim,
        report.find((t) => t.includes('本次未结算') || t.includes('会战结算')),
      ])
      await soon(() => lead.self.credits === 43300)
      assert.equal(funds, remain ? 28500 : 43300)
      assert(!claim)
      assert(receipt.includes(remain ? '超过 30 km' : '会战结算'), receipt)
      assert.deepEqual(
        commands.map((c) => c[0]),
        ['activate', 'cruise', 'boost', 'stop', ...(remain ? [] : ['approach'])],
      )
      await mark('receipt')
      await scene('end')
      console.log('receipt', JSON.stringify({ funds, lead: lead.self.credits, receipt, commands }))
      assert.deepEqual(errors, [])
      console.log('PASS', tag, 'boost expiry, 3D coast boundary, manual actions and payment')
    }
    try {
      await run(journey)
    } catch (e) {
      await mark('failure').catch(() => {})
      console.log(
        'lead',
        JSON.stringify([lead.self.action, lead.self.fire, lead.self.shield, lead.notice, commands]),
      )
      console.log('last', await p.evaluate(() => [window.report.slice(-5), JSON.stringify(window.trace.at(-1))]))
      throw e
    } finally {
      lead.close()
    }
  },
  {
    prepare,
    touch,
    gpu: !flat,
    pilotIds: ids,
    pilotNames: ['深蓝', '鸣沙'],
    states: [
      { ...origin, Z: 10.7, Level: 8, Face: [9000, 9000], Career: { owned: 254, active: 6 } },
      { ...origin, X: origin.X + 0.014, Z: 0.003, Shield: 108, Level: 8, Career: { owned: 254, active: 3 } },
    ],
  },
)
await deliver()
