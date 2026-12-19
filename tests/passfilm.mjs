// One voyage with the same pilot, server and clock from castoff to home.
// The only change in playback speed happens inside the onboard viewer.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateKey } from '../web/galaxy.js'
import { leg, KM_AU } from '../web/astrometry.js'
const folder = process.env.SW_PASS_FILM
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const frame = async (ms, name) => {
      await p.mouse.move(71, 789)
      await p.waitForTimeout(folder ? ms : Math.min(ms, 275))
      if (name) await snapshot('passfilm-' + name)
    }
    const plan = async (target) => {
      await click('#rows [data-hop="' + target + '"]')
      await click('#subject .dc-chip')
      await wait(() => document.querySelector('#drive-check').open)
    }
    const launch = async () => {
      await click('#drive-check [data-dc=commit]')
      await wait(() => messages.self.action === 'spool')
      await p.mouse.move(19, 663)
    }
    const arrive = (way) =>
      wait(
        (n) =>
          messages.scene.sector.id === 0 &&
          (messages.scene.sector.orbit || 0) === n &&
          messages.self.action === 'idle',
        way,
        23000,
      )
    const contact = (btn) => click('.courser [data-ahead="' + btn + '"]')
    await key('h')
    await key('h')
    await p.waitForTimeout(1180)
    await p.evaluate(() => {
      const canvas = document.getElementById('world')
      window.passes = []
      new MutationObserver(() => {
        const mark = canvas.dataset.passBody || ''
        window.passes.push({ time: Math.round(performance.now()), mark })
      }).observe(canvas, { attributes: true, attributeFilter: ['data-pass-body'] })
    })
    const journey = async (mark) => {
      mark('曙光 VIII · 远洋船坞')
      await frame(1500, 'wharf')
      await plan(gateKey(0, 16))
      mark('到信风门 · 39.06 AU')
      // Both crossings occur during acceleration. Invert the exponential
      // flight law at the independently measured limb distances and scale
      // to the number of 200 ms server steps actually used by this hull.
      const path = leg(0,12,34,0,undefined,await p.evaluate(()=>messages.brief.stats.drive))
      const {entry,rate,rise,coast,fall,ticks}=path.inbound
      const times=[5.623267842158645e-7,0.000019291268050159077].map(f=>
        Math.log1p(rate*path.au*KM_AU*1000*f/entry)/rate)
      assert(times[0]>0&&times[1]<rise)
      const milliseconds=(times[1]-times[0])*ticks*200/(rise+coast+fall)
      assert.equal(milliseconds.toFixed(2),'680.98')
      assert((await p.locator('[data-dc=pass]').innerText()).includes(milliseconds.toFixed(2)+' ms'))
      await frame(3100, 'plan')
      await launch()
      await frame(950, 'spool')
      await key('h')
      await wait(() => messages.self.action === 'cross')
      mark('从行星另一侧离港')
      await wait(() => window.passes.some((e) => e.mark === '0/12/in'))
      mark('折航光幕 · 曙光 VIII')
      await frame(148, 'wave')
      await wait(() => messages.self.phase > 0.63)
      mark('曙光 VI · 进场')
      await arrive(34)
      await frame(1650, 'ring')
      await key('h')
      await frame(1250, 'gate')
      const log = await p.evaluate(() => messages.brief.career.travel)
      assert.equal(log.jumps, 0)
      assert.equal(log.folds, 1)
      assert(Math.abs(log.au - leg(0, 12, 34).au) < 1e-10)
      await key('Alt+j')
      await wait(() => document.querySelector('.courser')?.dataset.source === 'log')
      mark('回看 · 抵达记录')
      await frame(1950, 'log')
      await contact('pass')
      mark('航标直线 · 弦长 109,435 km')
      await frame(2380, 'chord')
      if (!folder) await p.selectOption('.cs-pad select', '4')
      await contact('play')
      mark('截面慢放 · 入界与出界')
      await frame(480)
      await wait(() => document.querySelector('.courser [data-ahead=play]').innerText === '重播')
      await frame(1150, 'exit')
      await key('Escape')
      await plan('port')
      assert.equal(await p.locator('[data-dc=pass]').count(), 0)
      mark('从同一道门回岚港 · 11.55 AU')
      await frame(2720, 'compare')
      await launch()
      await key('h')
      await wait(() => messages.self.action === 'cross')
      mark('离开信风门')
      await wait(() => messages.self.phase > 0.64)
      mark('曙光 III · 岚港')
      await arrive(0)
      await frame(2150, 'home')
      await key('h')
      await frame(1000, 'dock')
      await plan('o18-port')
      mark('月面精炼所 · 179,311 km')
      await frame(1770, 'moon')
      await click('#drive-check [data-dc=pass]')
      await wait(() => document.querySelector('.courser')?.dataset.cut === '18')
      await frame(1740, 'moon-chord')
      await contact('firstCut')
      await frame(1170)
      await contact('middleCut')
      await frame(1040)
      await contact('lastCut')
      await frame(1060)
      await key('Escape')
      await key('Escape')
      await key('h')
      await frame(1630, 'final')
      const [observed, book] = await p.evaluate(() => [window.passes, messages.brief.career.travel])
      assert.equal(book.folds, 2)
      assert.equal(book.jumps, 0)
      assert.deepEqual(
        observed.map((q) => q.mark),
        ['0/12/edge', '0/12/in', '0/12/edge', ''],
      )
      assert.equal(book.legs[0].charge.spent, 0)
      assert.deepEqual(errors, [])
      console.log('PASS from two different planets to the same gate in one star', observed, book.au)
    }
    if (folder) await record(p, folder, journey)
    else await journey(() => {})
  },
  { states: [{ Orbit: 12, Sector: 0 }], prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'raw.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/eclipse-pass.mp4', '星潮 · 同一道星门，两座空间站')
}
