// Inspect the live law desk on a disposable grid. The thresholds in this
// test come from the jurisdiction policy, not the client formatting helper.
import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
const frontier = process.argv.includes('--frontier')
const pocket = process.argv.includes('--touch')
const layout = [
  [1536, 914],
  [1280, 720],
  [1024, 768],
  [800, 520],
  [430, 932],
  [390, 844],
  [360, 740],
  [320, 568],
  [844, 390],
]
await game(
  async (pilot, errors) => {
    const { p, click, wait, close, snapshot } = await pilot(...(pocket ? layout[5] : layout[0]), 0)
    const desk = p.locator('.res-law')
    const check = p.locator('.jr-check')
    const status = () =>
      p.evaluate(() => {
        const m = messages.self
        return [messages.scene.sector.id, m.action, !!m.docked, m.credits, m.law?.standing, m.fire]
      })
    const select = async (tier) => {
      const choice = p.locator('.jr-grades [data-grade="' + tier + '"]')
      if (pocket) await choice.tap()
      else await choice.click()
      await wait((n) => document.querySelector('.jr-grades [aria-pressed="true"]')?.dataset.grade === n, String(tier))
      assert.equal(await p.locator('.jr-grades [aria-pressed=true]').count(), 1)
    }
    const open = async () => {
      if (pocket) await p.locator('#security').tap()
      else await click('#security')
      await desk.waitFor({ state: 'visible' })
    }
    try {
      const before = await status()
      const sec = await p.evaluate(() => messages.scene.sector.security)
      assert.equal(frontier, sec < 0.5)
      assert.equal(await p.locator('#security').innerText(), sec.toFixed(1))
      assert.match(await p.locator('#security').getAttribute('aria-label'), /交战规约/)
      await open()
      assert.match(await check.innerText(), frontier ? /常驻掠袭舰/ : /没有随机矿匪/)
      assert.equal(await p.locator('.jr-grades [aria-pressed=true]').getAttribute('data-grade'), '0')
      assert.match(await desk.innerText(), /个人安等 −2\.50/)
      await snapshot(frontier ? 'low' : 'high')
      for (const [tier, limit] of [[9, '2.50'], [8, '3.00'], [7, '3.50'], [6, '4.00'], [5, '4.50']]) {
        await select(tier)
        const text = await check.innerText()
        assert(text.includes('个人安等 ≤ −' + limit), text)
        assert.match(text,/−4\.95.*−5\.0/)
        assert.equal(await check.locator('.jr-response b').innerText(), ({ 5:19,6:14,7:10,8:7,9:6 })[tier]+' 秒')
        assert(text.includes(tier === 9 ? '没有随机矿匪' : '可能引来矿匪'), text)
        assert.equal(await check.locator('.jr-row b').innerText(), tier === 9 ? '达到巡缉门槛' : '未达到巡缉门槛')
        if (tier === 8) await snapshot('compare')
      }
      await select(0)
      assert.match(await check.innerText(), frontier ? /常驻掠袭舰/ : /没有随机矿匪/)
      if (!frontier && !pocket) {
        for (const [width, height] of layout) {
          await p.setViewportSize({ width, height })
          await p.waitForTimeout(240)
          await select(8)
          const overflow = await p.evaluate(() => {
            const sel = '#dialog #content, .res-law, .res-law > div, .jr-chart, .jr-grades, .jr-grades button, .jr-check, .jr-legend, .jr-row, .jr-belt, .res-clause, .jr-ships, .jr-ship, .jr-protection'
            return Array.from(document.querySelectorAll(sel))
              .filter((n) => n.scrollWidth > n.clientWidth + 2 || n.getBoundingClientRect().right > innerWidth + 1 || n.getBoundingClientRect().left < -1)
              .map((n) => [n.className || n.id, n.scrollWidth, n.clientWidth, n.getBoundingClientRect().x])
          })
          assert.deepEqual(overflow, [], String(width) + ' ' + JSON.stringify(overflow))
          if ([1536, 1024, 390, 320, 844].includes(width)) await snapshot('desk-' + width)
          await select(0)
        }
        await p.setViewportSize({ width: 1536, height: 914 })
      }
      await close()
      await desk.waitFor({ state: 'hidden' })
      assert.deepEqual(await status(), before)
      await open()
      assert.ok((await check.innerText()).includes('本地 ' + sec.toFixed(1)))
      await close()
      await click('#system')
      await wait(() => document.querySelector('#dialog').open && document.querySelector('#planner'))
      await close()
      assert.deepEqual(await status(), before)
      assert.deepEqual(errors, [])
      console.log('PASS local area, standing, five comparisons, preserved map and unmoved pilot', sec, pocket)
    } catch (err) {
      await snapshot('failure')
      console.log(await status(), errors, (await p.locator('#dialog').innerText()).slice(0, 330))
      throw err
    }
  },
  { touch: pocket, gpu: !frontier && !pocket,
    states: [{ Sector: frontier ? 1 : 0, Docked: true, Law: { standing: -250 } }],
    pilotNames: ['雁回'],
  },
)

