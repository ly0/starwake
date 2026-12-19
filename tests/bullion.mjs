import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { resolve } from 'node:path'
import { prepare, record, encode, chapters } from './capture.mjs'
const folder = process.env.SW_BULLION
await game(
  async (pilot) => {
    const { p, dock, open, tab, wait, action, click, snapshot } = await pilot(1920, 1080, 0)
    const cursor = () => p.mouse.move(16, 939)
    const rest = async (ms) => {
      await cursor()
      if (folder) await p.waitForTimeout(ms)
    }
    const shoot = async (mark) => {
      mark('岚港 · 停靠装货')
      await dock()
      await rest(1460)
      mark('星际商路 · 两跳以内的收购价')
      await open('market')
      await tab('merchant')
      await wait(() => document.querySelector('[data-do=merchantBuy]'))
      await rest(2680)
      await action('merchantSimilar')
      await rest(2210)
      const quote = await p.locator('.merchant-sheet').innerText()
      assert.match(quote, /97\.2 秒/)
      assert.match(quote, /进港 · 8\.2 秒/)
      await action('merchantBuy')
      mark('购入三十六件夜铱')
      await rest(2150)
      await click('#checkAction [data-do=yes]')
      await wait(
        () =>
          messages.exchange.lot?.state === 'open' &&
          document.querySelector('[data-do=merchantSail]'),
      )
      const info = () => p.locator('.merchant-sheet').innerText()
      assert.match(await info(), /随舰 36 \/ 36 件/)
      mark('三段折航 · 统一比例')
      await rest(3010)
      await snapshot('alloy-active')
      const start = Date.now()
      mark('离港 · 曙光 VI 高轨  11.55 AU')
      await action('merchantSail')
      await cursor()
      const log = []
      for (const [id, grid] of [
        [0, 0],
        [0, 34],
        [16, 28],
        [16, 31],
        [1421, 35],
        [1421, 19],
      ]) {
        await wait(
          ([i, w]) =>
            messages.scene.sector.id === i &&
            (messages.scene.sector.orbit || 0) === w &&
            !messages.self.docked,
          [id, grid],
          42000,
        )
        const x = await p.evaluate(() => [
          messages.scene.sector.name,
          messages.scene.sector.orbit || 0,
          messages.self.credits,
          messages.self.freight,
          messages.self.action,
          messages.scene.frame,
        ])
        log.push(x)
        assert.equal(x[2], 492)
        assert.equal(x[3], 36)
        console.log('ARRIVE', Date.now() - start, x)
        if (!id && !grid) await p.keyboard.press('Shift+h')
        if (id === 16 && grid === 28) mark('穿越信风 · 门与门相距 61.77 AU')
        if (id === 1421 && grid === 35) mark('北极滨 · 从深空飞向 V-1  31.72 AU')
        if (folder && grid === 31) await rest(780)
        await snapshot('alloy-' + id + '-' + grid)
        if (grid === 19) {
          await p.keyboard.press('h')
          await wait(() => document.querySelector('.berth-bar [data-act=berthCamera]'), null, 5500)
          await click('.berth-bar [data-act=berthCamera]')
          await wait(() => document.querySelector('#world').dataset.berthCamera)
          await cursor()
          mark('返航灯列 · 减速停稳')
        }
      }
      await wait(() => messages.self.docked, null, 11000)
      const arrival = await p.evaluate(() => messages.scene.frame)
      assert.equal(await p.evaluate(() => messages.self.speed), 0)
      await wait(() => !document.querySelector('#world').dataset.berthCamera)
      // The three calibrated legs, two approaches and final docking quote 486 simulation steps.
      // Allow for delayed browser commands at the two gate handovers.
      const seconds = (arrival - log[0][5]) / 5
      console.log('route timing', log.map(row => [row[1], row[5] - log[0][5]]), seconds)
      assert.ok(Math.abs(seconds - 97.2) <= 1.2, 'two-gate timing ' + seconds)
      assert.ok(log.every((x, i) => i === 0 || x[5] > log[i - 1][5]))
      console.log('AT QUAY', Date.now() - start, log.length, 'frames', arrival - log[0][5])
      mark('进港 · 核对实际收购价')
      await rest(1900)
      await open('market')
      await wait(
        () =>
          messages.exchange.sector === 79245 && document.querySelector('[data-do=merchantSell]'),
      )
      await rest(2760)
      await snapshot('alloy-arrival')
      assert.equal(await p.evaluate(() => messages.exchange.lot.no), 1)
      assert.match(await info(), /随舰 36 \/ 36 件/)
      await action('merchantSell')
      await rest(1700)
      await click('#checkAction [data-do=yes]')
      await wait(
        () =>
          messages.exchange.lot.state === 'done' &&
          messages.self.credits === 29976 &&
          document.querySelector('.merchant-stamp'),
      )
      const actual = await p.evaluate(() => [
        messages.exchange.lot,
        messages.self.freight || 0,
        messages.self.credits,
      ])
      assert.equal(actual[0].paid, 778)
      assert.equal(actual[0].sold, 819)
      assert.equal(actual[1], 0)
      assert.equal(actual[2], 28500 + 1476)
      mark('结账 · 核对两笔资金流水')
      await rest(2360)
      await snapshot('alloy-receipt')
      await click('.merchant-sheet [data-go=wallet]')
      await wait(() => document.querySelector('#content')?.textContent.includes('星港销售 · 夜铱'))
      await rest(2820)
      await snapshot('alloy-wallet')
      console.log('PASS two-gate trading run', actual)
    }
    if (folder) {
      await click('nav [data-page=market]')
      await click('#dialog [data-do=close]')
      await cursor()
      await record(p, resolve(folder), shoot)
    } else await shoot(() => {})
  },
  { prepare: folder ? prepare : undefined, states: [{}], pilotIds: ['u00000000000005e4'] },
)
if (folder) {
  const raw = resolve(folder, 'night.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/bullion.mp4', '星潮 · 夜铱商路　从岚港到北极滨')
}
