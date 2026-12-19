// A real trip to the gate, then two magnified sections of that trip.
// The moon chord at the start is selected in preview, without changing
// the pilot's position or anchor.
import { game } from './harness.mjs'
import { record, prepare, encode, chapters } from './capture.mjs'
import { gateKey } from '../web/galaxy.js'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
const folder = process.env.SW_COURSE_RECORDING
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const silent = () => p.mouse.move(4, 4)
    const stop = (t) => p.waitForTimeout(folder ? t : Math.min(t, 200))
    const inspect = async (k, delay = 150) => {
      await click('.courser [data-ahead="' + k + '"]')
      await silent()
      await stop(delay)
    }
    const source = (mode) =>
      wait((mode) => document.querySelector('.courser')?.dataset.source === mode, mode)
    const far = (id) => p.locator('#rows [data-hop="' + id + '"]')
    const at = (t) =>
      wait((t) => Math.abs(+document.querySelector('.courser')?.dataset.fraction - t) < 0.00002, t)
    const state = async (title, way = 0) => {
      await silent()
      const [id, z, n] = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.scene.entities.filter((e) => e.kind === 'gate').length,
      ])
      assert.deepEqual([id, z, n], [0, way, way ? 1 : 0])
      const read = (await p.locator('.cs-angle').count())
        ? await p.locator('.cs-angle').innerText()
        : null
      console.log(title, id, z, n, read?.replaceAll('\n', ' '))
      if (!folder) await snapshot('film-leg-' + title)
    }
    async function timed() {
      if (!folder) await p.selectOption('.cs-pad select', '4')
      await inspect('play')
      await wait(
        () => document.querySelector('[data-ahead=play]').innerText === '重播',
        null,
        15000,
      )
    }
    const gate = gateKey(0, 16)
    await key('h')
    await key('h')
    await p.waitForTimeout(1510)
    async function tour(mark) {
      mark('岚港 · 近场没有星门')
      await state('start')
      await stop(2470)
      mark('从总览预览月面精炼所')
      await far('o18-port').click({ button: 'right' })
      await stop(650)
      await click('#context [data-flyto=course]')
      await source('preview')
      await silent()
      await stop(2100)
      await inspect('enter', 1450)
      mark('进场慢放 · 穿过卫星的几何投影')
      // Check the short crossing while playback is running, before any
      // screenshot pause. Keep the same playback rate as the recording.
      if (folder) await inspect('play')
      else await click('.courser [data-ahead="play"]')
      await wait(() => document.querySelector('.courser')?.dataset.sky === 'bridged')
      if (!folder) await silent()
      await state('shadow')
      await at(1)
      await stop(1560)
      await inspect('close', 580)
      mark('信风门 · 只到门前')
      await far(gate).click()
      await silent()
      await stop(2220)
      await click('#commands [data-flyto=warp]')
      await wait(() => messages.self.action === 'spool')
      await silent()
      await state('spool')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.3)
      mark('跨越 11.55 AU · 切换等比与示意')
      await state('passage')
      await click('#passage button[data-lane=chart]')
      await silent()
      await stop(1360)
      await click('#passage button[data-lane=chord]')
      await silent()
      await wait(() => messages.scene.sector.orbit === 34)
      mark('抵达曙光 VI 上空的星门')
      await p.waitForTimeout(1210)
      await click('#rows [data-select="' + gate + '"]')
      await key('v')
      await state('gate', 34)
      await stop(2950)
      await click('[data-channel=log]')
      await silent()
      await stop(1590)
      mark('从航行日志回看刚才的折航')
      await click('#messages [data-replay]')
      await source('log')
      await at(0)
      await silent()
      await stop(1810)
      await inspect('leave', 1170)
      await inspect('wide', 1150)
      mark('离场 · 回望曙光 III')
      await timed()
      await state('out', 34)
      await stop(1530)
      mark('完整航程 · 里程与时间')
      await inspect('entire')
      await inspect('start')
      await inspect('arrive')
      await inspect('fit', 1470)
      await timed()
      await stop(1300)
      mark('进场 · 放大最后 100 万公里')
      await inspect('enter', 1530)
      await inspect('wide', 1160)
      await timed()
      await state('end', 34)
      await stop(980)
      mark('离行星最近的位置')
      await inspect('closeby', 1340)
      await inspect('fit', 2200)
      assert.match(await p.locator('[data-scale-read=distance]').innerText(), /126,845/)
      await state('nearest', 34)
      await inspect('end', 1350)
      mark('门址 · 距行星球心 201,128 公里')
      await inspect('chart', 1420)
      await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('11.55'))
      await stop(1900)
      await key('Escape')
      await silent()
      await stop(2700)
      await state('finish', 34)
      console.log('PASS flight log observation across real server-confirmed leg, station to gate')
    }
    if (folder) await record(p, resolve(folder), tour)
    else await tour(() => {})
  },
  { prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'pass.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/course.mp4', '星潮 · 从岚港到信风门的最后一百万公里')
}
