// A single continuous game session. From a local harbour buoy, compare
// nearby and distant infrastructure and sample the passage in real time.
import { gateArrival } from './coastframe.mjs'
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { gateKey, gateDest, stars } from '../web/galaxy.js'
import { prepare, record, encode, chapters } from './capture.mjs'

const dir = process.env.SW_RIDE
await game(
  async (pilot, errors) => {
    const { p, click, close, wait, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const hold = (ms) => p.waitForTimeout(dir ? ms : Math.min(ms, 440))
    const out = () => p.mouse.move(4, 2)
    const shot = async (n, ms) => {
      await out()
      await hold(ms)
      if (!dir) await snapshot('receiver-' + n)
      assert.deepEqual(errors, [])
    }
    const field = async () => {
      await key('Shift+v')
      await wait(() => !!document.querySelector('#world')?.dataset.pair)
      await out()
      await p.waitForTimeout(1650)
    }
    const distance = async (n, km) => {
      await click('#subject .local-route')
      await wait(() => document.querySelector('#dialog[open] .orbit-target'))
      await shot(n, 3220)
      assert.ok((await p.locator('#dialog').innerText()).includes(km))
      await close()
    }
    await field()
    await key('h')
    await hold(970)
    async function run(mark) {
      mark('曙光 III · 岚港空间站')
      await hold(3050)
      await key('h')
      await hold(1060)
      await key('Shift+v')
      await click('#rows [data-select].beacon')
      mark('港区引航标 · 公里与天文单位')
      await shot('buoy', 2470)
      const first = await p.locator('#subject').innerText()
      assert.match(first, /港区补给/)
      assert.match(first, /11\.55 AU/)
      console.log(first.split('\n'))
      mark('最近星门 · 曙光 VI 高轨')
      await distance('near', '11.55 AU')
      await shot('chosen', 610)
      const via = gateKey(0, gateDest(stars[0], 35))
      const remote = p.locator(`#rows [data-hop="${via}"]`)
      await remote.scrollIntoViewIfNeeded()
      await remote.click()
      await shot('remote', 1480)
      await remote.click({ button: 'right' })
      mark('折航去长夜之冠门 · 39.71 AU')
      await hold(1090)
      await click('#context [data-flyto=warp]')
      await out()
      await wait(() => messages.self.action === 'cross')
      const atRim = await gateArrival(p)
      await shot('buttons', 485)
      await click('#passage [data-act=longwave]')
      await out()
      const until = async (bits) => {
        await wait(
          (b) =>
            messages.echoes?.ride &&
            +messages.echoes.beacons.includes(0) + 2 * messages.echoes.beacons.includes(35) === b,
          bits,
          10400,
        )
        console.log(
          'measured',
          bits,
          await p.evaluate(() => [messages.echoes.frame, messages.echoes.ride.fraction]),
        )
      }
      await until(1)
      mark('12 AU 全向 · 从港口起飞')
      await shot('start', 890)
      await until(0)
      mark('越过量程 · 两端均无信号')
      await shot('quiet', 800)
      await until(2)
      mark('进入门区量程')
      await shot('inbound', 890)
      await wait(
        () =>
          messages.scene.sector.orbit === 35 &&
          document.querySelector('#longwave')?.dataset.flight === 'landed',
      )
      mark('抵达 · 回看实测记录')
      await shot('arrival', 1760)
      const slider = p.locator('#longwave [data-scrub]')
      await slider.press('Home')
      await shot('first', 1670)
      const len = +(await slider.getAttribute('max'))
      for (let i = 0; i < Math.floor(len / 2); i++) {
        await slider.press('ArrowRight')
        await hold(420)
      }
      await shot('history', 1760)
      await slider.press('End')
      await hold(1000)
      await key('Escape')
      await click('#rows [data-select].gate')
      mark('抵达星门 · 最近港口仍有 21.26 AU')
      await shot('gate', 2060)
      const last = await p.locator('#subject').innerText()
      await atRim(true)
      assert.match(last, /21\.26 AU/)
      console.log(last.split('\n'))
      await distance('dock', '21.26 AU')
      await field()
      await key('h')
      await hold(4560)
      const s = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit,
        messages.self.action,
        messages.scene.entities.some((e) => e.kind === 'station'),
      ])
      assert.deepEqual(s, [0, 35, 'idle', false])
    }
    if (dir) await record(p, dir, run)
    else await run(() => {})
    assert.deepEqual(errors, [])
    console.log('PASS live harbour to gate, both signal boundaries and opposite-side range lookup')
  },
  { prepare: dir ? prepare : undefined },
)
if (dir) {
  const file = resolve(dir, 'contact.mp4')
  encode(dir, file, true)
  chapters(dir, file, 'docs/near-and-far.mp4', '星潮 · 从引航标到星门')
}
