import { coastFrame } from './coastframe.mjs'
// Visit three distant gates in the same system. Only the final approach
// crosses into the neighbouring region. All buttons are in the public UI.
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { gateDest, stars, gateKey, gateWay } from '../web/galaxy.js'
import { leg, separation } from '../web/astrometry.js'
import { prepare, record, encode, chapters } from './capture.mjs'
const folder = process.env.SW_THREE_GATES
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const root = p.locator('#flightStrip')
    const go = (op) => click('#flightStrip [data-strip="' + op + '"]')
    const label = (name) => root.locator('[data-label="' + name + '"]').textContent()
    const rest = (ms) => p.waitForTimeout(folder ? ms : Math.min(310, ms))
    const off = () => p.mouse.move(18, 942)
    const shot = async (name, ms = 798) => {
      await off()
      await rest(ms)
      await snapshot('span-' + name)
      const report = await root.evaluate((el) => ({
        text: [...el.querySelectorAll('[data-label]')].map((n) => n.textContent),
        bad: [...el.querySelectorAll('[data-label],button,.strip-selector,.strip-actions')]
          .filter((n) => n.scrollWidth > n.clientWidth + 1)
          .map((n) => n.textContent),
      }))
      assert.deepEqual(report.bad, [])
      console.log(name, report.text.slice(4).join(' '))
    }
    const destination = (way) =>
      wait((w) => document.querySelector('[data-strip="next"]')?.dataset.other === String(w), way)
    const arrive = async (system, way, glide) => {
      await wait(
        ([s, w]) =>
          messages.scene.sector.id === s &&
          messages.scene.sector.orbit === w &&
          messages.self.action === 'idle' &&
          document.querySelector('[data-strip=next]')?.dataset.orbit === String(w),
        [system, way],
        90000,
      )
      const result = await p.evaluate(() => {
        const all = messages.scene.entities
        const gate = all.find((e) => e.kind === 'gate'),
          me = all.find((e) => e.id === messages.self.id)
        return [
          all.filter((e) => e.kind === 'gate').length,
          all.filter((e) => e.kind === 'station').length,
          gate.id,
          window.testGap(me, gate), messages.scene.frame, messages.self.speed,
        ]
      })
      assert.deepEqual(result.slice(0, 3), [1, 0, gateKey(system, gateDest(stars[system], way))])
      const residual = glide?.(result[4])
      if (residual) assert.equal(result[5], residual.speed)
      assert.ok(Math.abs(result[3] - (system ? 12 : 7.8 - residual.km)) < 0.016)
      assert.equal(await root.locator('[aria-pressed=true]').getAttribute('data-strip'), 'ports')
    }
    const fold = async (from, to, code) => {
      await destination(to)
      assert.equal(await label('main'), separation(leg(0, from, to).au))
      assert.equal(await label('sub'), from ? '两门间距' : '站门间距')
      assert.equal(await root.locator('[data-strip=link]').count(), 0)
      await go('next')
      await off()
      await wait(() => messages.self.action === 'spool')
      await key('ArrowLeft')
      await wait((w) => messages.self.action === 'cross' && messages.self.target === 'way-' + w, to)
      const glide = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
      await wait(() => messages.self.phase > 0.33)
      await shot(code + '-cruise', 310)
      await arrive(0, to, glide)
      await shot(code + '-port', 2030)
      assert.equal(await root.locator('[data-strip=link]').count(), 1)
      return label('main')
    }
    await key('Shift+h')
    await destination(34)
    await p.waitForTimeout(730)
    const tour = async (mark) => {
      mark('曙光 III · 岚港外的七座远程星门')
      await shot('port', 1560)
      await key('ArrowDown')
      await destination(18)
      assert.equal(await label('sub'), '两站间距')
      assert.match(await label('main'), /179,311 km/)
      await shot('moon', 1650)
      await key('ArrowUp')
      await destination(34)
      await rest(980)
      mark('双弧 · 岚港至信风门　11.55 AU')
      assert.equal(await fold(0, 34, 'local'), '9.50 AU')
      await rest(1240)
      await go('gates')
      await destination(33)
      mark('六翼 · 信风门至烬海门　24.23 AU')
      await shot('twoways', 1790)
      assert.equal(await fold(34, 33, 'vane'), '18.22 AU')
      await rest(1130)
      mark('深空门 · 从烬海门按距离比较六个出口')
      await key('ArrowUp')
      await destination(34)
      for (const w of [38, 37, 32]) {
        await rest(815)
        await key('ArrowRight')
        await destination(w)
      }
      assert.equal(await root.locator('[data-strip=gates]').innerText(), '星门 4/6')
      await shot('deep', 1760)
      mark('双层 · 烬海门至白鹿径门　37.59 AU')
      assert.equal(await fold(33, 32, 'spine'), '41.75 AU')
      assert.match(await root.locator('[data-strip=link]').innerText(), /白鹿径.*低安/)
      await rest(1480)
      mark('跨星域 · 从曙光到白鹿径')
      await go('link')
      await off()
      await wait(() => messages.self.action === 'jump')
      await shot('switch', 1340)
      assert.equal(await label('main'), '12.427 光年')
      await arrive(1, gateWay(1, 0))
      mark('白鹿径 · 接收门到最近港　38.89 AU')
      await shot('beyond', 2470)
      assert.equal(await label('main'), '38.89 AU')
      await rest(1410)
      await key('h')
      await rest(1600)
      await snapshot('span-far')
    }
    if (folder) await record(p, resolve(folder), tour)
    else await tour(() => {})
    console.log(
      'PASS alternative station, three shapes and one regional handoff on a single flight',
    )
  },
  { prepare: folder ? prepare : undefined, states: [{}], pilotIds: ['u00000000000005e4'] },
)
if (folder) {
  const raw = resolve(folder, 'bridges.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/threelights.mp4', '星潮 · 三座门　从曙光到白鹿径')
}
