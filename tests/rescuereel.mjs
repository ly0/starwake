// Private three-ship session. All actions after joining use the same
// controls and public commands as the packaged game. Record native audio.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const folder = process.env.SW_RESCUE_FILM
const states = [3, 4, 6].map((active) => ({ Docked: true, Career: { active, owned: 254, chapter: 3 } }))
const pilotIds = states.map((v, i) => 'u000000000000004' + (i + 1))
const pilotNames = ['长风', '晚星', '澄海']
await game(
  async (pilot, errors, companion) => {
    const wing = [await companion(1), await companion(2)]
    const { p, wait, snapshot, click } = await pilot(1760, 1000, 0)
    const press = (k) => p.keyboard.press(k)
    const hold = (m) => p.waitForTimeout(m)
    const act = async (name) => {
      await click('#rescue [data-rx="' + name + '"]')
      await clear()
    }
    const take = async (n) => {
      await click('#rescue [data-slot="' + n + '"]')
      await clear()
    }
    const clear = () => p.mouse.move(1388, 815)
    const shot = async (key) => {
      await snapshot('whalelight-' + key)
      console.log(
        key,
        ...(await p.evaluate(() => [
          messages.scene.frame,
          messages.self.speed,
          messages.self.action,
          messages.scene.rescue?.pods.map((a) => a.time ?? (a.done ? 'ok' : (a.back ?? '-'))),
        ])),
      )
    }
    const within = async (test, ms = 40000) => {
      const end = Date.now() + ms
      while (!test()) {
        assert(Date.now() < end, 'missing companion state ' + test)
        await hold(45)
      }
    }
    await clear()
    await hold(2300)
    async function show(mark) {
      mark('港务中心 · 接听鲸灯')
      await hold(1280)
      await press('Alt+k')
      await hold(1300)
      await act('brief')
      await wait(() => document.querySelector('.rx-brief'))
      await hold(2100)
      await shot('brief')
      await hold(1900)
      await click('.rescue-office [data-action=rescueDesk]')
      await hold(800)
      await act('answer')
      await wait(() => messages.scene.rescue)
      const target = await p.evaluate(() => messages.scene.rescue.id)
      await within(() => wing.every((a) => a.scene.rescue?.id === target))
      const order = (a, mode, item = 0) => a.send('rescue', { origin: 1, slot: 0, target, mode, item })
      await hold(1700)
      mark('三船离港 · 并航减速')
      for (const a of wing) order(a, 'depart')
      await hold(320)
      await act('follow')
      await wait(() => messages.self.action === 'hold')
      await hold(2300)
      await shot('approach')
      await wait(() => document.querySelector('#rescue [data-slot="2"]:enabled'), null, 47000)
      await within(() => wing.every((a) => a.self.action === 'hold' && a.self.speed < 390))
      await wait(() => document.querySelector('.local-pair strong')?.textContent?.includes('3 艘接应'))
      await hold(1350)
      await act('group')
      await hold(1050)
      await shot('steady')
      await hold(680)
      mark('气闸校准 · 中途撤回')
      await take(1)
      await wait(() => messages.scene.rescue.pods[1].point)
      await hold(2350)
      await shot('side')
      await hold(630)
      await take(1)
      await wait(() => messages.scene.rescue.pods[1].back > 0)
      await hold(1060)
      await shot('recall')
      await wait(() => document.querySelector('#rescue [data-slot="1"]:enabled'))
      await act('group')
      await hold(1550)
      mark('三条航迹 · 十二名船员')
      order(wing[0], 'take', 0)
      order(wing[1], 'take', 1)
      await take(2)
      await wait(
        () => document.querySelector('[data-lifeboats="7"]') && messages.scene.rescue.pods.every((q) => q.point),
      )
      await hold(980)
      await shot('three')
      await hold(390)
      await press('h')
      await hold(1060)
      await shot('lights')
      await hold(3460)
      await press('h')
      await wait(() => messages.scene.rescue?.finished && messages.brief.career.rescue?.mask === 4)
      await hold(1490)
      await shot('aboard')
      mark('返港 · 交给医疗队')
      await hold(760)
      for (const a of wing) a.send('dock', { target: 'port' })
      await act('dock')
      await hold(4700)
      await shot('home')
      await wait(() => messages.self.docked, null, 42000)
      await within(() => wing.every((a) => a.self.docked))
      await hold(1290)
      for (const [i, a] of wing.entries())
        a.send('rescue', { mode: 'deliver', target, origin: 1, slot: 0, value: 1 << i })
      await act('deliver')
      await wait(() => messages.brief.career.rescue?.saved === 2)
      await hold(1430)
      await shot('receipt')
      const credits = await p.evaluate(() => messages.self.credits)
      assert.equal(credits + wing[0].self.credits + wing[1].self.credits - 85500, 6550)
      await hold(2150)
    }
    if (folder) await record(p, resolve(folder), show)
    else await show(console.log)
    assert.deepEqual(errors, [])
    for (const a of wing) a.close()
  },
  { prepare, states, pilotIds, pilotNames },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/whalelight.mp4', '星潮 · 鲸灯最后一班值更')
}
