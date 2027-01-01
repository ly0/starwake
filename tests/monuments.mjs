// A disposable district, a live confirmation and a real WebGL flight.
// --commission also waits for the first production batch and the repair.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'

const dir = await mkdtemp(join(tmpdir(), 'starwake-works-'))
try {
  const serverBinary = process.env.SW_SYSTEM_SERVER || join(dir, 'server')
  if (!process.env.SW_SYSTEM_SERVER) execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  const data = JSON.parse(execFileSync(serverBinary, ['-rehearsal', 'quarry']))
  const planet = data.stops[0].planet
  const commission = process.argv.includes('--commission')
  await game(
    async (pilot) => {
      const { p, wait, click, shortcut, stable, peek, hit, pick, snapshot, qFor, trade, quote, sign } =
        await charter(pilot, 0, 1512, 944)
      p.on('console', (line) => {
        if (line.text().startsWith('行星视图初始化失败')) console.error(line.text())
      })
      const district = async () => (await peek()).pages.planet.district
      const plots = async () => (await district()).survey.plots
      const action = (key) => click('#sw-landing [data-air="' + key + '"]:visible:enabled')
      await shortcut('planet', 'p')
      // The quarry adds a works tab ahead of the survey. A pointer or
      // keyboard action on the old survey must never turn into a works click.
      const survey = await p
        .locator('.ct-rightland > .ct-segments [data-cmd="landTab"]')
        .filter({ hasText: '巨构' })
        .elementHandle()
      await pick('chooseBody', planet)
      await wait(
        (n) =>
          messages.workshop?.pages.planet?.planet === n &&
          document.querySelector('.ct-landscroll')?.dataset.key?.startsWith('pane-control-' + n + '-'),
        planet,
      )
      assert.ok(await survey.evaluate((el) => !el.isConnected || JSON.parse(el.dataset.meta).k === 'monuments'))
      await survey.dispose()
      await hit('landTab', '巨构')
      const old = (await plots())[0]
      assert.equal(old.ruin, 2)
      assert.ok(!old.job)
      assert.ok(await qFor('monument').first().isDisabled())
      if (commission) {
        await hit('landTab', '军团产线')
        await trade('plantBuild')
        await hit('landTab', '巨构')
        assert.ok(await qFor('monument').first().isDisabled())
        console.log('waiting for in-game production')
      }
      for (const [width, height] of [
        [844, 390],
        [390, 844],
        [1512, 944],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(450)
        await stable('plots-' + width)
      }
      const box = await p.locator('.ct-terrain').first().boundingBox()
      const select = async (i) => {
        const { distance, azimuth } = (await plots())[i]
        const scale = Math.min(box.width - 2, box.height - 2) / 43100
        await p.mouse.click(
          box.x + box.width * 0.5 + distance * Math.sin(azimuth) * scale,
          box.y + box.height * 0.5 - distance * Math.cos(azimuth) * scale,
        )
        await wait(
          (n) => document.querySelector('[data-cmd=monumentPlot].selected')?.textContent.startsWith(n),
          '0' + (i + 1),
        )
      }
      await select(1)
      assert.equal(await qFor('monument').count(), 3)
      await select(0)
      assert.equal(await qFor('monument').count(), 1)
      if (commission) {
        await wait(() => messages.workshop.pages.planet.district.works[0].line.first > 0, null, 320000)
        await stable('first-output')
        const offer = await quote('monument')
        assert.equal(offer.charge, 13800)
        assert.match(offer.label, /复工/)
        assert.ok(!(await plots())[0].job)
        await stable('restoration')
        await sign('monument')
        const started = (await plots())[0].job
        assert.equal(started.ready - started.started, 90)
        await select(1)
        assert.ok(await qFor('monument').first().isDisabled())
        await wait((end) => messages.workshop.time >= end, started.ready, 110000)
        assert.equal((await quote('monument', 0)).charge, 41400)
        await sign('monument')
        const plan = await plots()
        assert.equal(plan[1].job.kind, 1)
        assert.equal(plan[1].job.ready - plan[1].job.started, 180)
        assert.ok(!plan[2].job)
        await select(0)
        await stable('deeds')
      }
      await hit('visitMonument')
      await wait(() => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'))
      const active = p.locator('.da-prep [data-air="site-1"][aria-current="true"]')
      assert.match(await active.innerText(), commission ? /已复工/ : /古老遗迹/)
      assert.equal(await p.locator('.da-prep [data-air=site-2]').count(), Number(commission))
      const group = p.locator('.da-series [data-air=series]')
      assert.equal(await group.count(), Number(commission))
      if (commission) assert.match(await group.innerText(), /连飞 2 座/)
      const plate = p.locator('.da-elevation.da-scanned')
      await plate.waitFor({ state: 'visible' })
      assert.match(await plate.getAttribute('aria-label'), /深海蒸馏塔.*3.14 km/)
      assert.equal(await plate.getAttribute('aria-expanded'), 'false')
      await action('elevation')
      assert.equal(await plate.getAttribute('aria-expanded'), 'true')
      assert.match(await plate.innerText(), /短横线长 32 m/)
      await snapshot('passage')
      await action('elevation')
      assert.equal(await plate.getAttribute('aria-expanded'), 'false')
      await snapshot('visits')
      await action(commission ? 'series' : 'launch')
      await wait(() => messages.self?.descent?.vista === 1)
      const series = () => p.evaluate(() => messages.self.descent?.series)
      assert.deepEqual(await series(), commission ? [1, 2] : undefined)
      await action('map')
      await action('locateGate')
      const list = p.locator('[aria-label=巨构航点]')
      assert.equal(await list.inputValue(), '1')
      await snapshot('gates')
      await action('proj-relief')
      await p.waitForSelector('.da-map canvas[data-relief=ready]')
      await action('locateGate')
      await wait(() => document.querySelector('[data-air=proj-relief]')?.getAttribute('aria-current') === 'true')
      await p.waitForSelector('.da-map canvas[data-relief=ready]')
      assert.equal(await list.inputValue(),'1')
      assert.equal(await p.evaluate(() => messages.self.descent?.vista),1)
      await snapshot('raised-gates')
      await action('hide')
      await wait(() => messages.self.descent?.circuit === 1, null, 57000)
      await wait(() => document.querySelector('[data-read=landing]')?.textContent.includes('航线剩余'))
      await action('pilot')
      await action('circuit')
      await wait(() => messages.self.descent?.circuit === -1)
      await snapshot('canopy')
      await action('circuit')
      await wait(() => messages.self.descent?.circuit === 1)
      await p.keyboard.press('x')
      await wait(() => !messages.self.descent?.vista && !messages.self.descent?.auto)
      assert.equal(await series(), undefined)
      assert.equal(await p.evaluate(() => messages.self.descent?.tourLeft), undefined)
      console.log(
        'PASS district map, site selection, orbital gate, pilot controls',
        commission ? 'with construction' : 'in ruins',
      )
    },
    { ...data, serverBinary },
  )
} finally {
  await rm(dir, { recursive: true, force: true })
}
