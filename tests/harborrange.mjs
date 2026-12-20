import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const fixture = await chartworld('harbor-range')
fixture.pilotNames = ['岩鹭', '浔江', '霜灯']
const flat = process.argv.includes('--flat')
const small = process.argv.includes('--small')
const here = async (viewer) => viewer.p.evaluate(() => messages.scene)
const position = (e) => [e.x, e.y, e.z || 0]
const gap = (a, b) =>
  Math.hypot(...position(a).map((x, i) => x - position(b)[i])) - ((a.rimM || 0) + (b.rimM || 0)) / 1000
const wake = async (u, id) =>
  u.p.evaluate((id) => {
    const keep = (window.harborTrace = [])
    let frame = -1
    window.harborClock = setInterval(() => {
      const e = messages.scene.entities.find((e) => e.id === id)
      const other = messages.scene.entities.find((e) => e.variant === 5347)
      if (e && other && frame !== messages.scene.frame) {
        frame = messages.scene.frame
        keep.push({ frame, x: e.x, y: e.y, z: e.z || 0, action: e.action || 'idle' })
      }
    }, 30)
  }, id)
const trace = (u) =>
  u.p.evaluate(() => {
    clearInterval(window.harborClock)
    return window.harborTrace
  })
await game(
  async (pilot, errors) => {
    const a = await pilot(...(small ? [390, 844] : [1600, 1000]), 0)
    const b = await pilot(1440, 900, 1)
    try {
      await a.wait(() => messages.scene?.entities.filter((e) => e.kind === 'player').length === 2)
      await b.wait(() => messages.scene?.entities.filter((e) => e.kind === 'player').length === 2)
      const own = fixture.pilotIds[0]
      const select = async (u, id) => {
        if (await u.p.locator('#overview.collapsed').count()) await u.click('[data-act=collapseList]')
        await u.click('#tabs [data-filter=all]')
        await u.p
          .locator('#rows [data-select="' + id + '"]')
          .first()
          .click({ timeout: 8500 })
      }
      const crew = (msg) => msg.entities.find((e) => e.id === own)
      const tower = (msg) => msg.entities.find((e) => e.variant === 5347)
      const scope = await here(a)
      const observer = await here(b)
      const target = tower(scope)
      const dist = gap(crew(scope), target)
      console.log('departure', position(crew(scope)), dist, 'observer', position(crew(observer)))
      assert(dist > 1200 && dist < 1310)
      assert.deepEqual(position(crew(observer)), [1086.13, -515.24, 427.74])
      await select(a, target.id)
      await select(b, target.id)
      const button = '#commands [data-act=slip]'
      await a.p.waitForSelector(button)
      assert(await a.p.locator(button).isEnabled())
      assert(await b.p.locator(button).isDisabled())
      await b.p.keyboard.press('s')
      await b.p.waitForTimeout(390)
      assert.equal(await b.p.evaluate(() => messages.self.action), 'idle')
      await select(b, own)
      await a.snapshot('distant')
      await b.snapshot('observer')
      await wake(a, own)
      await wake(b, own)
      if (process.argv.includes('--board')) {
        await a.click('#nav-channel')
        await a.wait(() => document.querySelectorAll('.nt-line').length === 4)
        await a.p
          .locator('.nt-line')
          .filter({ hasText: '固定引导塔' })
          .getByText('查看', { exact: true })
          .click()
        const order = a.p.locator('.nt-select').getByText('滑跃至设施', { exact: true })
        await order.waitFor({ state: 'visible', timeout: 8000 })
        await a.snapshot('authorization')
        await order.click()
        if (await a.p.locator('.nt-select').isVisible()) await a.p.keyboard.press('Escape')
      } else {
        if (!small) {
          if (!flat) await a.p.keyboard.press('t')
          await a.wait(() => +document.querySelector('#effects').dataset.reach >= 1086)
          await a.snapshot('orbit')
          if (!flat) await a.p.keyboard.press('t')
        }
        await a.p.locator(button).click()
      }
      await a.wait(() => ['align', 'slip'].includes(messages.self.action), null, 8000)
      await a.snapshot('alignment')
      await a.wait(() => messages.self.action === 'slip', null, 70000)
      await a.snapshot('passage')
      await a.wait(() => messages.self.action === 'idle', null, 18000)
      await b.p.waitForTimeout(475)
      const end = await here(a)
      const finish = gap(crew(end), tower(end))
      const local = await trace(a)
      const remote = await trace(b)
      const seen = new Map(remote.map((o) => [o.frame, o]))
      let simultaneous = 0
      for (const m of local) {
        const witness = seen.get(m.frame)
        if (!witness) continue
        assert(position(m).every((x, i) => Math.abs(x - position(witness)[i]) < 0.0051))
        if (m.action === 'slip') simultaneous++
      }
      for (const route of [local, remote]) {
        assert(route.some((t) => t.action === 'align'))
        assert(route.some((t) => t.action === 'slip'))
        assert(route.some((t) => (t.x > 700 && t.x < 1000) || (t.x > 108 && t.x < 700)))
        assert(
          route.every(
            (t) => t.x >= -1 && t.x < 1100 && t.y <= 1 && t.y >= -520 && t.z >= -1 && t.z < 430,
          ),
        )
      }
      assert(simultaneous >= 2)
      await a.snapshot('arrival')
      await b.snapshot('arrival-observer')
      assert(finish > 1.3 && finish < 3.2, String(finish))
      assert(await a.p.locator(button).isDisabled())
      assert.deepEqual(errors, [])
      console.log(
        'PASS harbor range',
        dist,
        'to',
        finish,
        local.length,
        remote.length,
        simultaneous,
        'concurrent slip samples',
      )
    } catch (err) {
      for (const [n, u] of [
        ['a', a],
        ['b', b],
      ]) {
        console.log(
          n,
          await u.p.evaluate(() => [
            messages.self?.action,
            messages.scene?.sector?.orbit,
            document.querySelector('#commands')?.innerText,
            window.harborTrace?.length,
          ]),
        )
        await u.snapshot('failure-' + n)
      }
      console.log(errors.slice(0, 3))
      throw err
    }
  },
  { ...fixture, gpu: !flat, touch: small, serverBinary: process.env.SW_SYSTEM_SERVER },
)
