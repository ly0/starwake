import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'

const dir = await mkdtemp(join(tmpdir(), 'starwake-port-'))
try {
  const serverBinary = process.env.SW_SYSTEM_SERVER || join(dir, 'server')
  if (!process.env.SW_SYSTEM_SERVER) execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  const data = JSON.parse(execFileSync(serverBinary, ['-rehearsal', 'frontier']))
  const { stops, universe } = data
  assert.ok(!universe.surveySchool && !universe.districts)
  const home = stops[0]
  await game(async (pilot) => {
    const { p, wait, click, shortcut, stable, peek, hit, pick, close, trade, snapshot } =
      await charter(pilot, 0, 1512, 944)
    const visit = async (mask, descend = false) => {
      await wait(() => messages.self?.action === 'idle' && !messages.self.docked)
      await click('#planet-call')
      await click('#planet-desk [data-globe=descent]')
      await wait((wanted) => document.querySelector('#sw-landing.da-ready') &&
        messages.descentChart?.chart?.ports?.built === wanted, mask)
      const plan = await p.evaluate(() => messages.descentChart.chart)
      assert.equal(plan.ports.open, mask)
      const list = p.locator('.da-prep [data-fix="0"]')
      assert.match(await list.innerText(), mask ? /军团登陆站/ : /野外勘察/)
      await snapshot(mask ? 'commissioned' : 'wilderness')
      if (descend) {
        await click('#sw-landing [data-air=launch]:enabled')
        await wait(() => messages.self.descent?.phase === 'air', null, 50000)
        await p.keyboard.press('f')
        await wait(() => messages.self.descent?.phase === 'ground')
        const check = async () => {
          const d = await p.evaluate(() => messages.self.descent)
          assert.equal(d.surface.site, mask ? 0 : -1)
          assert.equal(d.ports.built, mask)
          assert.equal(d.service?.length || 0, mask ? 2 : 0)
          assert.equal(d.log.ports || 0, mask)
        }
        await check()
        await p.waitForTimeout(1350)
        await snapshot(mask ? 'apron' : 'wild-camp')
        await p.keyboard.press('u')
        await p.waitForTimeout(710)
        await snapshot(mask ? 'apron-clear' : 'wild-camp-clear')
        await p.keyboard.press('u')
        // Leave time for construction to finish around the parked craft.
        // The station only appears once the craft clears the work site.
        if (!mask) {
          await p.waitForTimeout(24000)
          await check()
          await click('#sw-landing [data-air=return]:visible')
          await wait(() => !messages.self.descent, null, 72000)
        }
        return
      }
      await click('#sw-landing [data-air=close]:visible')
      await wait(() => !document.querySelector('#sw-landing[open]'))
    }
    await visit(0)
    await shortcut('planet', 'p')
    await pick('chooseBody', home.planet)
    await wait((body) => messages.workshop?.pages.planet?.planet === body, home.planet)
    const surface = async () => (await peek()).pages.planet
    const d = (await surface()).district
    assert.ok(d.allowed && d.above)
    assert.equal(d.orbit, home.hub)
    assert.equal(d.areas.length, 3)
    assert.ok(d.stations.every((s) => s === null))
    await hit('landTab', '登陆站')
    await wait(() => document.querySelectorAll('.ct-landing-row').length === 3)
    await hit('landDistrict', 'B-02')
    await wait(() => document.querySelectorAll('.ct-landing-row')[1]?.getAttribute('aria-pressed') === 'true')
    await hit('landDistrict', 'A-01')
    await stable('survey')
    await snapshot('sites')
    await trade('buildLanding')
    const next = (await surface()).district
    const station = next.stations[0]
    assert.equal(station.corp, d.corp)
    assert.equal(station.anchor, d.orbit)
    assert.equal(station.ready - station.started, d.wait)
    assert.equal(next.opened, station.ready)
    await stable('worksite')
    await snapshot('worksite')
    await close()
    await visit(0, true)
    await visit(1, true)
    console.log('PASS Chrome survey, deployment, construction and live flight clearance')
  }, { ...data, serverBinary })
} finally {
  await rm(dir, { recursive: true, force: true })
}
