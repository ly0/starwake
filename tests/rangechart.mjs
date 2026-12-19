import { coastFrame } from './coastframe.mjs'
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay, portList, stars } from '../web/galaxy.js'

const states = [{ Docked: true }, { Sector: 64, Docked: true }]
await game(
  async (pilot, errors) => {
    for (const sector of [64, 0]) {
      const { p, click, wait, action, snapshot, close } = await pilot(1632, 918, sector ? 1 : 0)
      const exit = sector ? stars[sector].links[0] : 16
      const port = portList(sector).find((n) => n !== 0)
      await wait((id) => messages.self.docked && messages.scene.sector.id === id, sector)
      const key = (k) => p.keyboard.press(k)
      const chart = p.locator('#dialog')
      const root = p.locator('#approach-plan')
      await key('.')
      const choose = async (group, way) => {
        await click('.sky-filter [data-changes*="' + group + '"]')
        await click('.orbital-row[data-way="' + way + '"]')
        await wait(
          (i) => document.querySelector('.orbital-row.chosen')?.dataset.way === String(i),
          way,
        )
      }
      await choose('survey', 1)
      assert.equal(await chart.locator('[data-do=orbitRange]').count(), 0)
      await choose('ports', port)
      await action('orbitRange')
      await root.waitFor({ state: 'visible' })
      await click('#approach-plan [data-km="5"]')
      // Station sentries respond to illegal engagement throughout a low-security
      // port grid. Moving from 5 km to 6 km does not cross a protection boundary.
      const checkPort = async (km) => {
        assert.equal(await root.getAttribute('data-range'), String(km))
        assert.equal(await root.locator('.fp-hint.pending').count(), sector ? 1 : 0)
        const hint = await root.locator('.fp-hint').innerText()
        if (sector) assert.match(hint, /低安星系.*站区哨卫/)
        else assert.doesNotMatch(hint, /低安星系/)
        assert.doesNotMatch(hint, /5 km 外可交战/)
      }
      await checkPort(5)
      await click('#approach-plan [data-more]')
      await checkPort(6)
      await p.waitForTimeout(260)
      await snapshot('range-chart-port-' + sector)
      await key('Escape')
      await root.waitFor({ state: 'hidden' })
      assert(await chart.isVisible())
      assert(await p.evaluate(() => messages.self.docked))
      await choose('gates', gateWay(sector, exit))
      await p.waitForTimeout(420)
      await snapshot('range-chart-before-' + sector)
      await action('orbitRange')
      await click('#approach-plan [data-km="2"]')
      assert.equal(await root.locator('.fp-hint.pending').count(), sector ? 1 : 0)
      assert.match(await root.innerText(), /离港并折航/)
      await p.waitForTimeout(520)
      await snapshot('range-chart-gate-' + sector)
      if (sector) {
        await click('#approach-plan [data-dismiss]')
        await close()
        assert(await p.evaluate(() => messages.self.docked))
        await p.close()
        continue
      }
      await click('#approach-plan [data-begin]')
      await wait(
        () =>
          !messages.self.docked && messages.self.action === 'spool' && messages.self.orbitKm === 2,
      )
      assert(await chart.isHidden())
      await wait(() => messages.self.action === 'cross')
      const glide = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
      await key('Alt+j')
      await wait(() => document.querySelector('.cs-aux')?.textContent.includes('留在门外 · 落点距外缘 2000 m'))
      await key('Escape')
      await wait(() => messages.scene.sector.orbit === 34 && messages.self.action === 'idle', undefined, 27000)
      await p.waitForTimeout(2020)
      await snapshot('range-two')
      const [r, frame, speed] = await p.evaluate(() => {
        const e = messages.scene.entities,
          me = e.find((q) => q.id === messages.self.id),
          gate = e.find((q) => q.kind === 'gate')
        return [window.testGap(me, gate), messages.scene.frame, messages.self.speed]
      })
      const drift = glide(frame)
      console.log('Near gate', r, drift)
      assert.equal(speed, drift.speed)
      assert(Math.abs(r + drift.km - 2) < 0.012)
      await key('Alt+j')
      await wait(
        () =>
          document.querySelector('.cs-aux')?.textContent.includes('留在门外 · 落点距外缘 2000 m') &&
          document.querySelector('.courser')?.dataset.source !== 'preview',
      )
      await key('Escape')
      await key('d')
      await wait(() => messages.scene.sector.id === 16)
      await p.waitForTimeout(1310)
      const range = await p.evaluate(() => {
        const e = messages.scene.entities,
          me = e.find((q) => q.id === messages.self.id),
          gate = e.find((q) => q.kind === 'gate')
        return window.testGap(me, gate)
      })
      assert(Math.abs(range - 12) < 0.012)
      assert(await p.evaluate(() => messages.scene.reception?.[messages.self.id] > 0))
      await snapshot('range-twelve')
      console.log('Receiving gate', range)
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS map, parent, docked launch, 2 km approach, explicit crossing, receiving protection, low security warnings',
    )
  },
  { states },
)
