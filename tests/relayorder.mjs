// Play an optional relay survey end to end through the same menus as
// the pilot. No fixtures, coordinate setters or accelerated clock.
import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { prepare, record, encode, chapters } from './capture.mjs'
import { KM_AU, leg } from '../web/astrometry.js'
const dir = process.env.SW_RIDE
const phone = process.argv.includes('--phone')
const manual = process.argv.includes('--manual')
const slug = 'relay' + (phone ? '-phone' : '') + (manual ? '-manual' : '')
await game(
  async (pilot, errors) => {
    const { p, wait, click, tab, snapshot, close } = await pilot(
      ...(phone ? [390, 844] : [1920, 1080]),
    )
    p.on('pageerror', (e) => console.error(e.stack))
    const hold = (ms) => p.waitForTimeout(dir ? ms : Math.min(ms, 380))
    const key = (k) => p.keyboard.press(k)
    const shot = async (name, duration = 2300) => {
      await p.mouse.move(4, 4)
      await hold(duration)
      if (!dir) await snapshot(slug + '-' + name)
      assert.deepEqual(errors, [])
    }
    const read = () => p.evaluate(() => messages.brief.career.relay)
    const desk = async () => {
      await wait(
        () =>
          messages.self &&
          messages.scene &&
          messages.brief &&
          document.querySelector('#dossier button'),
      )
      await key('j')
      await tab('relaySurvey')
      await wait(() => document.querySelector('.rs-desk'))
    }
    const arrived = (i) =>
      wait(
        (way) =>
          messages.scene.sector.id === 0 &&
          messages.scene.sector.orbit === way &&
          messages.self.action === 'idle',
        i,
        36000,
      )
    const rs = (op) => click('.rs-desk [data-do=' + op + ']')
    const meta = () =>
      p.evaluate(() => [
        messages.self.credits,
        messages.brief.career.standing || 0,
        messages.brief.career.markers?.length || 0,
      ])
    const filmView = async () => {
      await key('Shift+v')
      await wait(() => !!document.querySelector('#world')?.dataset.pair)
      await p.mouse.move(3, 3)
      await hold(1740)
      await key('h')
      await hold(700)
    }
    const viewBack = async () => {
      await key('h')
      await hold(780)
      await key('Shift+v')
      await hold(980)
    }
    const run = async (mark) => {
      const [cr, standing, start] = await meta()
      mark('委托站 · 曙光 III')
      await hold(2630)
      if (dir) await viewBack()
      await desk()
      mark('选址条件 · 标准半径与盲区')
      await shot('offer', 4200)
      assert.match(await p.locator('.rs-reading').first().innerText(), /km[\s\S]*距停靠信标/)
      await click('.rs-controls [data-mode=' + (manual ? 'manual' : 'book') + ']')
      await wait(() => messages.brief.career.relay?.gate === 35)
      await shot('accepted')
      mark('直飞长夜之冠门 · 39.71 AU')
      await rs('rsFly')
      await wait(() => messages.self.action === 'cross')
      if (manual) {
        await wait(() => document.querySelector('[data-do=rsMark]:not(:disabled)'))
        await p.waitForTimeout(720)
        await rs('rsMark')
      }
      await wait(() => messages.brief.career.relay?.site)
      mark('留标 · 站门信号之间')
      const order = await read()
      assert(order.site >= 2 ** 25)
      assert.equal((await meta())[2], start + 1)
      console.log('mark', order)
      await shot('saved', 1200)
      await close()
      await arrived(35)
      mark('本地星门 · 停留在曙光星系')
      await shot('outside', 2040)
      if (dir) {
        await filmView()
        await hold(2960)
        await viewBack()
      }
      await desk()
      await shot('gate', 2350)
      mark('折返 · 深空私人航标')
      await rs('rsReturn')
      await wait(() => messages.self.action === 'cross')
      if (await p.locator('#dialog[open]').count()) await close()
      await arrived(order.site)
      await shot('site', 3050)
      await desk()
      await shot('bearings', 2700)
      mark('站端 · 12° 定向测量')
      await click('.rs-readings [data-aim="0"]')
      await wait(() => messages.brief.career.relay?.toPort)
      await shot('port', 3150)
      const sample1 = await p.evaluate(() => messages.echoes)
      assert.equal(sample1.angle, 120)
      assert.equal(sample1.rangeKm, Math.round(24 * KM_AU))
      assert(sample1.beacons.includes(0))
      assert(!sample1.beacons.includes(35))
      if (manual) {
        await key('Escape')
        await p.reload()
        await wait(() => messages.brief?.career?.relay?.toPort)
        await desk()
        await click('.rs-readings [data-aim="35"]')
      } else await click('#longwave [data-wave=relayRead]')
      await wait(() => messages.brief.career.relay?.toGate)
      mark('门端 · 同一位置反向测量')
      await shot('other', 3350)
      const sample2 = await p.evaluate(() => messages.echoes)
      assert(sample2.beacons.includes(35) && !sample2.beacons.includes(0))
      const data = await read()
      assert.equal(data.site, order.site)
      assert(Math.abs(data.toPort + data.toGate - leg(0, 0, 35).au * KM_AU) < 1.1)
      console.log('measured', data)
      await click('#longwave [data-wave=relayRead]')
      await wait(() => document.querySelector('.rs-desk[data-stage="3"]'))
      await shot('confirmed', 2960)
      mark('回程 · 折航与停靠')
      await rs('rsFly')
      await wait(() => messages.self.action === 'cross')
      await close()
      await wait(() => messages.self.docked, null, 60000)
      await shot('berth', 2260)
      await desk()
      await shot('invoice', 2030)
      mark('交付 · 结算与私人航标')
      await click('.rs-desk [data-mode=file]')
      await wait(() => !messages.brief.career.relay && messages.brief.career.relays?.includes(35))
      await wait(() => document.querySelector('.rs-desk[data-stage="4"]'))
      await shot('filed', 4200)
      assert.deepEqual(await meta(), [cr + 1680, standing + 1, start + 1])
      assert.deepEqual(errors, [])
    }
    if (dir) {
      await filmView()
      await record(p, dir, run)
    } else await run(() => {})
    await p.reload()
    await wait(() => messages.brief?.career?.relays?.includes(35))
    await desk()
    assert.notEqual(await p.locator('.rs-desk').getAttribute('data-job'), '35')
    await click('.rs-archive')
    await wait(() => document.querySelector('.rs-records'))
    assert.match(await p.locator('.rs-records').innerText(), /39\.71 AU/)
    await snapshot(slug + '-receipt')
    await click('.rs-records>div [data-do=go]')
    await wait(() => document.querySelector('#dialog[data-tab=orbits]'))
    assert.match(await p.locator('#dialog').innerText(), /长夜之冠/)
    assert.deepEqual(errors, [])
    console.log('PASS real reservation, return to site, opposite bearings, credit and persistence')
  },
  { prepare: dir ? prepare : undefined, touch: phone },
)
if (dir) {
  const file = resolve(dir, 'survey.mp4')
  encode(dir, file, true)
  chapters(dir, file, 'docs/relay-survey.mp4', '星潮 · 站门之间的中继委托')
}
