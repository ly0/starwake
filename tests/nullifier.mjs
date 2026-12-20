import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { show, selectUnit, check } from './systempilot.mjs'
import { gateKey, gateWay, stars } from '../web/galaxy.js'
import { fieldAdvice, fieldSettings } from '../web/fieldguard.js'
import { duration } from '../web/shipdevices.js'
import registry from '../internal/sim/territory.json' with { type: 'json' }

const from = 1090,
  to = stars[from].links[0],
  way = gateWay(from, to)
const spec = { device: 8117, steps: 100, slot: 0, cool: 100, draw: 50 }
const m = { class: 23, energy: 100, action: 'idle' }
const device = registry.articles[3117]
assert.equal(device.id, spec.device)
assert.equal(fieldSettings(device, 23).band, -50)
assert.equal(fieldSettings(device, 23).scan, -10)
assert.equal(fieldSettings(device, 21).scan, -50)
assert.equal(duration({ left: 0, cool: 50 }, device, 23), 0.5)
assert.equal(duration({ left: 0, cool: 50 }, device, 20), 0.1)
const row = { id: spec.device, slot: spec.slot, left: 50, length: 100, cool: 100 }
const moving = { ...m, systems: { runs: [row] } }
assert.equal(fieldAdvice(m, spec, 200).mode, 'ready')
assert.equal(fieldAdvice({ ...m, energy: 15 }, spec, 200).mode, 'low')
assert.equal(fieldAdvice({ ...m, action: 'spool' }, spec, 200).mode, 'late')
assert.equal(
  fieldAdvice({ ...m, action: 'align', interdiction: { screened: true } }, spec, 200).mode,
  'set',
)
assert.equal(fieldAdvice({ ...moving, waves: { held: true } }, spec, 200).text, '单体干扰仍生效')
assert.equal(fieldAdvice(moving, spec, 200).pct, 0.5)
const switched = {
  ...m,
  systems: { runs: [{ ...row, id: 8120, slot: 2, cold: true, left: 0, cool: 75 }] },
}
assert.equal(fieldAdvice(switched, spec, 200, registry).mode, 'wait')
assert.equal(fieldAdvice(switched, spec, 200, registry).pct, 0.5)

await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    const p = a.p
    p.on('console', (e) => {
      if (e.type() === 'error' && /WebGL|THREE|shader/i.test(e.text())) errors.push(e.text().slice(-280))
    })
    const strip = p.locator('#field-screen')
    async function stage(v, ms = 20000) {
      await a.wait(
        (v) => document.querySelector('#field-screen:not([hidden])')?.dataset.phase === v,
        v,
        ms,
      )
      assert(await strip.isVisible())
      assert(
        await strip.evaluate(
          (n) => n.disabled === (n.dataset.phase !== 'ready') && n.scrollWidth <= n.clientWidth + 1,
        ),
      )
      console.log('Mode', v, (await strip.innerText()).replaceAll('\n', ' '))
    }
    async function frame(key, ms = 440) {
      await p.mouse.move(2, 9)
      await p.waitForTimeout(ms)
      await a.snapshot(key)
    }
    try {
      await a.wait(() => messages.self?.docked && messages.self.class === 23)
      await show(a)
      await a.pick('sysKind', 'nullifier')
      await a.wait(() => document.querySelectorAll('.ss-entry').length === 4)
      for (const id of [8118, 8119, 8120, 8117]) {
        await selectUnit(a, id)
        await a.wait(
          (id) => document.querySelector('.ss-cast [data-equipment="' + (id + 10000) + '"] canvas'),
          id,
        )
        const t = await p.locator('.ss-spec').innerText()
        assert.match(t, /锁距 -10%/)
        assert.match(t, /扫描分辨率 -10%/)
        assert.match(t, /无人机带宽 -50%/)
        assert.match(t, /折线舰体加成/)
        if (id === 8120) {
          await a.set('拆解')
          await a.wait(() => document.querySelector('.ss-cast [data-explode="1"] canvas'))
          await frame('coils', 1480)
          await a.set('合拢')
        }
      }
      await p.waitForTimeout(860)
      await check(a, 'catalog')
      assert.match(await a.qFor('rackMount').innerText(), /购入/)
      await a.trade('rackMount')
      await a.wait(() => messages.brief?.batteries?.screen?.device === 8117)
      const ready = await a.read(() => messages.brief.batteries.screen)
      console.log('Installed', ready)
      for (const k in spec) assert.equal(ready[k], spec[k])
      assert(ready.advance)
      await check(a, 'installed')
      await a.trade('rackOff')
      await a.wait(
        () =>
          messages.workshop.pages.instruments.slots[0] === -8117 && !messages.brief?.batteries?.screen,
      )
      await a.trade('rackOn')
      await a.wait(
        () => messages.workshop.pages.instruments.slots[0] === 8117 && messages.brief?.batteries?.screen,
      )
      await p.setViewportSize({ width: 1010, height: 710 })
      await check(a, 'compact')
      await p.setViewportSize({ width: 1600, height: 1000 })
      await a.close()
      assert(!(await strip.isVisible()))
      await p.keyboard.press('Alt+f')
      await a.wait(() => document.querySelector('.ft-stat[data-key="target"]'))
      const stat = p.locator('.ft-stat[data-key="target"]')
      if (!(await stat.getByText('反拦截有效期').isVisible()))
        await stat.locator('[data-do=ftFold]').click()
      await stat.getByText('反拦截有效期').waitFor({ state: 'visible' })
      assert.match(await stat.innerText(), /36 km/)
      assert.match(await stat.innerText(), /968 mm/)
      await frame('sensors')
      await a.close()
      await a.click('#services [data-act=undock]')
      await stage('ready')
      await a.click('#rows [data-hop="' + gateKey(from, to) + '"]')
      await frame('ready', 1120)
      await strip.click()
      await stage('on')
      await a.wait(() =>
        messages.self.systems?.runs?.some(
          (r) => r.id === 8117 && r.left > 0 && r.length === 100 && r.cool === 100 && !r.repeat,
        ),
      )
      await frame('armed')
      await a.click('#commands [data-flyto=depart]')
      await stage('set')
      await a.wait(() => messages.self.action === 'cross', null, 40000)
      assert.equal(
        await a.read(() => !!messages.self.inbound.screened && !messages.self.inbound.intercept),
        true,
      )
      await a.wait(
        () => document.querySelector('.screen-leg') && document.querySelector('.screen-receipt'),
      )
      await frame('protected', 2810)
      await a.wait(
        () => messages.self.systems?.runs?.[0]?.cold && messages.self.action === 'cross',
        null,
        31000,
      )
      assert(await p.locator('.screen-leg').isVisible())
      await frame('retained', 100)
      await a.wait((way) => messages.scene.sector.orbit === way, way, 83000)
      const out = await a.read(() => ({
        mode: messages.self.action,
        sys: messages.scene.sector.id,
        grid: messages.scene.sector.orbit,
        depth: messages.self.interdiction?.depth || 0,
      }))
      console.log('Crossing', out)
      assert.equal(out.depth, 0)
      await stage('wait', 26000)
      await frame('cooldown')
      await stage('ready', 32000)
      await p.keyboard.press('F1')
      await stage('on')
      await a.wait(
        (to) =>
          messages.scene.sector.id === to &&
          document.querySelector('#veil-open [data-clock=veil]')?.innerText.length > 0,
        to,
      )
      const remaining = await a.read(() => Object.values(messages.scene.reception || {}))
      assert(remaining.some((x) => x > 0 && x < 300))
      console.log('Current post-jump cloak still active', remaining)
      await frame('return')
      assert.deepEqual(errors, [])
      console.log(
        'PASS Four models, live costs, power down, activation and unobstructed gate, second run by hotkey',
      )
    } catch (e) {
      await a.snapshot('fail')
      console.log(
        await a.read(() => ({
          action: messages.self?.action,
          screen: messages.brief?.batteries?.screen,
          text: document.querySelector('#content')?.innerText.slice(-860),
          status: document.querySelector('#field-screen')?.outerHTML.slice(0, 245),
          src: messages.self?.interdiction,
          units: messages.self?.systems?.runs,
          notice: messages.notice,
          cl: messages.self?.class,
        })),
        errors.slice(0, 3),
      )
      throw e
    }
  },
  { ...(await chartworld('nullifier')), serverBinary: process.env.SW_SYSTEM_SERVER },
)
