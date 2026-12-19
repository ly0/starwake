import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const dir = process.env.SW_SUN_FILM
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const hold = (ms) => p.waitForTimeout(dir ? ms : Math.min(525, ms))
    const out = () => p.mouse.move(9, 1047)
    const still = async (tag, ms) => {
      await out()
      await hold(ms)
      if (tag) await snapshot('sunwalk-' + tag)
    }
    const observe = async (id, way) => {
      await click(`.orbit-target [data-sunview="${id}"][data-station="${way}"]`)
      await wait(
        ([id, way]) => {
          const d = document.querySelector('#observatory')
          return (
            d.open &&
            +d.dataset.way === way &&
            +d.dataset.system === id &&
            d.dataset.object === 'sun'
          )
        },
        [id, way],
      )
      const text = await p.locator('#observatory [data-sunlit]').innerText()
      console.log('sun', id, way, text)
      return text
    }
    const leave = () => key('Escape')
    const here = async (i) =>
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), i)
    const ports = () => click('.sky-filter [data-changes*="ports"]')
    const select = (i) => click(`.orbital-row[data-way="${i}"]`)
    async function fly(mark, to, title) {
      mark(title)
      await click('.orbit-target [data-do=setOrbit]')
      await out()
      await wait(() => messages.self.action === 'cross')
      await wait(
        (i) => messages.scene.sector.orbit === i && messages.self.action === 'idle',
        to,
        27500,
      )
      await here(to)
      await still('here-' + to, 1650)
      const kinds = await p.evaluate(() => messages.scene.entities.map((e) => e.kind))
      assert.equal(kinds.includes('gate'), to === 34)
      assert.equal(kinds.includes('station'), to === 5)
    }
    await key('h')
    await key('h')
    await still('', 1400)
    async function tour(mark) {
      mark('岚港 · 日面无遮挡')
      await still('start', 1350)
      await key('.')
      await ports()
      await select(0)
      await still('', 1210)
      assert.equal(await observe(0, 0), '100%')
      await still('lan', 2160)
      await leave()
      await select(5)
      await still('choice', 1640)
      await fly(mark, 5, '折航 1.22 AU · 前往近日能源站')
      mark('曙光 I · 偏食')
      await key('h')
      await still('half', 2230)
      await key('h')
      await key('.')
      await ports()
      await select(5)
      await still('', 1320)
      assert.equal(await observe(0, 5), '5.61%')
      await still('partial', 2550)
      await key('p')
      await wait(() => document.querySelector('#observatory')?.dataset.observer === 'ship')
      await still('ship', 1670)
      await leave()
      await click('.sky-filter [data-changes*="gates"]')
      await select(34)
      await still('route', 1790)
      await fly(mark, 34, '再折航 10.80 AU · 前往信风门')
      mark('曙光 VI · 日面重现')
      await key('h')
      await still('high', 1980)
      await key('h')
      await key('.')
      assert.equal(await observe(0, 34), '100%')
      await still('gate', 2320)
      await click('[data-switch-sun="12"]')
      mark('从远洋船坞看主星 · 全遮')
      await still('black', 2260)
      assert.equal(await p.locator('[data-sunlit]').innerText(), '0%')
      await leave()
      await leave()
      await here(34)
      await key('m')
      await p.locator('.route-controls select').selectOption('daylight')
      mark('天象图 · 跨星系查看')
      await still('world', 2540)
      for (const [term, id, way, text, label] of [
        ['雪原礁偏食', 1718, 21, '11.44%', '雪原礁 · 在雷鸣亭门看到偏食'],
        ['执灯凌日', 31, 16, '88.34%', '执灯 I-2 · 卫星凌日'],
      ]) {
        const find = p.locator('.route-find input')
        await find.fill(term)
        mark(label)
        await still('query-' + id, 1260)
        await find.press('Enter')
        await p.locator('.orbit-target [data-sunview]').waitFor()
        await still('orbit-' + id, 1420)
        assert.equal(await observe(id, way), text)
        await still('lens-' + id, 2900)
        await leave()
        await click('#dialog [data-do=back]')
      }
      await leave()
      await here(34)
      assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
      mark('结束观测 · 本舰仍在信风门')
      await still('end', 1850)
      console.log('PASS real sunlight, remote views, two separate gridded folds')
    }
    if (dir) await record(p, resolve(dir), tour)
    else await tour(() => {})
  },
  { prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'sun.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/sunrise.mp4', '星潮 · 门影与晨光')
}
