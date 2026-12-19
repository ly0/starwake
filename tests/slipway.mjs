import { coastFrame } from './coastframe.mjs'
// Isolated in-game journey. The recorded clicks are available to a new pilot.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { record, prepare, encode, chapters } from './capture.mjs'
import { gateKey } from '../web/galaxy.js'
import { range3 } from '../web/spatial.js'
const folder = process.env.SW_SLIPWAY
await game(
  async (pilot, errors) => {
    const { p, click, open, wait, snapshot } = await pilot(1920, 1080, 0)
    const key = (code) => p.keyboard.press(code)
    const press = (op) => click('[data-bench=' + op + ']')
    const ready = (ids) =>
      wait((s) => document.querySelector('dialog.loft')?.dataset.ready === s, ids)
    const pause = async (d, name) => {
      await p.mouse.move(25, 19)
      await p.waitForTimeout(folder ? d : Math.min(d, 540))
      if (name) await snapshot('loft-film-' + name)
      assert.deepEqual(errors, [])
    }
    const checkpoint = async (kind, glide) => {
      const { scene, self } = await p.evaluate(() => ({
        scene: messages.scene,
        self: messages.self,
      }))
      const body = scene.entities.filter((e) => e.kind === 'station' || e.kind === 'gate')
      assert.equal(body.length, 1)
      assert.equal(body[0].kind, kind)
      const drift = glide?.(scene.frame)
      if (drift) assert.equal(self.speed, drift.speed)
      return (drift?.km || 0) + range3(
        body[0],
        scene.entities.find((e) => e.id === self.id),
      )
    }
    await open('ship')
    await wait(() => document.querySelector('.model-holder canvas'))
    await pause(1093)
    assert((await checkpoint('station')) > 0)
    const fly = async (mark) => {
      mark('岚港 · 舰船整备')
      await pause(1490)
      await click('.open-loft')
      await ready('s0 s7')
      mark('同尺对照 · 164 m 与 694 m')
      await pause(2170)
      await press('solo1')
      await ready('s7')
      await press('angled')
      mark('焚星 · 推进器')
      await pause(1850)
      await press('stern')
      await pause(1630)
      await press('power')
      await pause(1580)
      await press('power')
      await pause(690)
      await press('bow')
      await pause(1530)
      await press('fit')
      await pause(610)
      await press('port')
      await ready('p0 p34')
      mark('岚港与信风门 · 尺寸与航标间距')
      await pause(3260, 'port')
      await press('chart')
      await wait(
        () =>
          document.querySelector('.orbital-row.chosen')?.dataset.way === '34' &&
          document.querySelector('[data-observe="0"]')?.dataset.station === '0',
      )
      assert.match(await p.innerText('.orbit-separation'), /11\.55 AU/)
      mark('曙光 III 与曙光 VI · 实际轨道')
      await pause(3250, 'chart')
      await click('.orbit-actions [data-do=setOrbit]')
      mark('只到门前 · 11.55 AU')
      await wait(() => messages.self.action !== 'idle')
      await pause(1270, 'away')
      await wait(() => messages.self.action === 'cross' && messages.self.inbound)
      const glide = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
      await wait(
        () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
        null,
        90000,
      )
      mark('星门前 · 7.8 km 退出并滑行')
      assert(Math.abs((await checkpoint('gate', glide)) - 7.8) < 0.015)
      await pause(2240, 'gate')
      await click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await key('d')
      mark('接近门心 · 过门')
      await wait(
        () => messages.scene.sector.id === 16 && messages.self.action === 'idle',
        null,
        18000,
      )
      assert(Math.abs((await checkpoint('gate')) - 12) < 0.015)
      await pause(1520, 'receiver')
      await key('Alt+g')
      await click('[data-gw-angle=berths]')
      await wait(() => document.querySelector('.gb-picked'))
      await click('[data-gw-ruler]')
      mark('信风 IX · 距接收门 12 km')
      await pause(4000, 'ruler')
    }
    if (folder) await record(p, resolve(folder), fly)
    else await fly(console.log)
  },
  { states: [{}], prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'passage.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/lengths.mp4', '星潮 · 一把尺')
}
console.log('PASS workshop to chart to departure gate to opposite gate')
