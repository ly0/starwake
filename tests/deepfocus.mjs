// Real camera, simulated epoch. The pilot never leaves the home beacon.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
const folder = process.env.SW_FOCUS_RECORDING
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const cursor = () => p.mouse.move(4, 3)
    const delay = (t) => p.waitForTimeout(folder ? t : Math.min(t, 230))
    const op = (action) => click('#observatory [data-opt="' + action + '"]')
    const observe = async (i, target = i) => {
      await click('.ob-specimens [data-object=w' + i + ']')
      await wait((t) => document.querySelector('#observatory').dataset.object === 'w' + t, target)
      await cursor()
      await delay(220)
    }
    async function check(way, i, mode) {
      await wait(
        ([way, i, mode]) => {
          const e = document.querySelector('#observatory')
          const a = e.querySelector('.ob-acquire')
          return (
            e.open &&
            +e.dataset.way === way &&
            e.dataset.object === 'w' + i &&
            a.dataset.stage === mode &&
            a.dataset.focus !== 'moving'
          )
        },
        [way, i, mode],
      )
      await cursor()
      assert.deepEqual(
        await p.evaluate(() => [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          messages.self.action,
          messages.scene.entities.filter((e) => e.kind === 'gate').length,
        ]),
        [0, 0, 'idle', 0],
      )
      const msg = await p.locator('.ob-id').innerText()
      console.log(way, i, mode, msg.replaceAll('\n', '  '))
      await delay(330)
      if (!folder) await snapshot('resolve-' + way + '-' + i + '-' + mode)
    }
    if (!folder) await p.emulateMedia({ reducedMotion: 'reduce' })
    await key('h')
    await key('h')
    await p.waitForTimeout(1150)
    async function tour(mark) {
      mark('曙光 III · 岚港的本地空间')
      await click('#rows [data-select="port"]')
      await key('v')
      await cursor()
      await delay(3570)
      await key('r')
      await delay(1340)
      mark('岚港航标 · 近处的行星')
      await key('/')
      await wait(() => document.querySelector('#observatory')?.open)
      await delay(2710)
      mark('曙光 VI · 11.55 AU 外的门址')
      await observe(34)
      await check(0, 34, 'marker')
      await delay(2940)
      mark('从 31 角秒到 451 微角秒 · 星表重建')
      await key('b')
      await check(0, 34, 'model')
      await delay(1890)
      await key('h')
      await delay(1850)
      await key('h')
      await delay(1180)
      mark('回到原来的天空')
      await click('.ob-context')
      await cursor()
      await check(0, 34, 'marker')
      await delay(980)
      mark('长夜之冠 · 39.71 AU 外的深空门')
      await observe(35)
      await check(0, 35, 'marker')
      await delay(1580)
      await key('b')
      await check(0, 35, 'model')
      await delay(1700)
      mark('曙光 II · 轨道学宫')
      await observe(6)
      await delay(1630)
      await key('b')
      await check(0, 6, 'model')
      await delay(2010)
      mark('曙光 III-1 · 卫星遮住了精炼所')
      await observe(18)
      await check(0, 18, 'blocked')
      await delay(3050)
      mark('更换观测点 · 查看精炼所外壳')
      await click('.ob-acquire button')
      await cursor()
      await wait(() => Number(document.querySelector('#observatory').dataset.way) > 0)
      const way = Number(await p.locator('#observatory').getAttribute('data-way'))
      await delay(1910)
      await key('b')
      await check(way, 18, 'model')
      await delay(1960)
      mark('从信风门回望岚港 · 同一段距离')
      await op('origin')
      await observe(34)
      await delay(1270)
      await op('visit')
      // The larger port is already resolvable at the initial focal length.
      await check(34, 0, 'model')
      await wait(()=>document.querySelector('.ob-acquire').dataset.focus==='normal')
      await delay(1870)
      await key('b')
      await wait(()=>document.querySelector('.ob-acquire').dataset.focus==='close')
      await check(34, 0, 'model')
      await delay(2100)
      mark('轨道图上的 11.55 AU')
      await op('chart')
      await cursor()
      await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('11.55'))
      await delay(3030)
      mark('返回本舰 · 观测全程未离港')
      await key('Escape')
      await delay(2640)
      assert.deepEqual(
        await p.evaluate(() => [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          messages.self.action,
        ]),
        [0, 0, 'idle'],
      )
      console.log(
        'PASS optical survey across six objects and three viewpoints, identical helm state',
      )
    }
    if (folder) await record(p, resolve(folder), tour)
    else await tour(() => {})
  },
  { prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'pass.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/parallax.mp4', '星潮 · 从岚港望向信风门')
}
