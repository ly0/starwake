// One continuous take. Navigation and the log come from the normal client.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const dir = process.env.SW_NEARTRIP
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, action } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const hold = (ms) => p.waitForTimeout(dir ? ms : Math.min(ms, 710))
    const out = () => p.mouse.move(6, 3)
    const ship = async (id) => wait((id) => messages.scene.sector.id === id, id, 53000)
    const at = async (i) => wait((i) => messages.scene.sector.orbit === i, i, 40000)
    const read = () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
      ])
    const still = async (name, ms) => {
      await out()
      await hold(ms)
      if (!dir) await snapshot(name)
    }
    const field = async () => {
      await key('Shift+v')
      await wait(() => document.querySelector('#world')?.dataset.pair)
    }
    const hover = async (b) => {
      await p.locator('#' + b).hover()
      await p.locator('#territory-preview').waitFor()
    }
    await field()
    await out()
    await p.waitForTimeout(1980)
    await key('h')
    await p.waitForTimeout(1020)
    const start = async (mark) => {
      mark('岚港 · 曙光 III')
      await hold(3200)
      await key('h')
      await hold(2200)
      await key('Shift+v')
      await hold(1140)
      mark('风筝座 · 9 个星系，跨度 2.59 光年')
      await hover('constellation')
      await hold(3450)
      mark('曙光环区 · 直距 0.69 光年的邻星')
      await hover('region')
      await hold(4050)
      await click('#region')
      await still('cluster', 2750)
      mark('到蜜蜡群礁 · 最少 4 跳')
      await click('.territory-nearest')
      await still('cruise', 4720)
      assert.match(await p.locator('.route-aside').innerText(), /115.07 AU/)
      mark('岚港至烬海门 · 18.22 AU')
      await click('.route-summary .btn')
      await out()
      await at(33)
      assert.equal((await read())[0], 0)
      await ship(64)
      mark('烬海 · 在两座门之间飞 17.56 AU')
      await key('m')
      await click('[data-nav=ships]')
      await out()
      await wait(() => document.querySelector('.route-sky')?.dataset.watchKey === 'me')
      await at(29)
      await hold(1240)
      await click('#dialog [data-do=close]')
      await wait(() => !document.querySelector('#dialog').open)
      await out()
      await ship(32)
      mark('织女河 · 折航 25.10 AU')
      await out()
      await at(33)
      await ship(208)
      mark('黄铜灯 · 最长一段 54.20 AU')
      await out()
      await at(34)
      await ship(240)
      await wait(() => messages.self.action === 'idle' && messages.brief.career.travel?.jumps === 4)
      assert.deepEqual(await read(), [240, 30, 'idle'])
      mark('蜜蜡群礁 · 接收门上空')
      await field()
      await still('last-gate', 3750)
      await key('Shift+v')
      mark('实飞记录 · 系内 115.07 AU，星际 5.54 光年')
      await key('Alt+m')
      await p.locator('[data-do=tReview]').waitFor()
      await still('docket', 1710)
      await action('tReview')
      await still('journey', 4570)
      assert.deepEqual(await p.locator('.tr-summary b').allInnerTexts(), [
        '115.07 AU',
        '5.5405 光年',
        '5.5412 光年',
        '0.6905 光年',
      ])
      mark('系内测量 · 两座星门的间距')
      await p.locator('[data-do=tReviewLeg]').nth(6).click()
      await action('tReviewDetail')
      await still('54au', 3820)
      await action('tReviewRun')
      await action('tReviewSide')
      await still('three', 3150)
      await action('tReviewRecent')
      await still('end', 2300)
      await click('#dialog [data-do=close]')
      await wait(() => !document.querySelector('#dialog').open)
      await field()
      await out()
      await hold(1190)
      await key('h')
      await hold(3800)
    }
    if (dir) await record(p, dir, start)
    else await start(() => {})
    assert.deepEqual(errors, [])
    console.log('PASS single take from departure to log comparison')
  },
  { prepare: dir ? prepare : undefined },
)
if (dir) {
  const file = resolve(dir, 'journey.mp4')
  encode(dir, file, true)
  chapters(dir, file, 'docs/shortway.mp4', '星潮 · 远行至近邻')
}
