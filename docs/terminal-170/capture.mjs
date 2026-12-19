// Record only the Chrome tab of a private server. The geometry inspector
// never sends a navigation or ship-switch request. No live pilots are read.
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { game } from '../../tests/harness.mjs'
import { chartworld } from '../../tests/chartworld.mjs'
import { record, prepare, encodeMemory, chapters } from '../../tests/capture.mjs'
import catalog from '../../internal/sim/catalog.json' with { type: 'json' }
import { shipModel } from '../../web/shipkeys.js'

assert(process.argv.length === 3, 'node docs/terminal-170/capture.mjs <new-destination>')
const dest = resolve(process.argv[2])
await mkdir(dest)
const first = await chartworld('stationDread')
const buffers = []
const dread = catalog.hulls.findIndex((h) => h.code === 'XD-53')
const giant = catalog.hulls.findIndex((h) => h.code === 'TT-11')
const code = (index) => 's' + shipModel(index)
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const hold = async (n, name) => {
      await p.mouse.move(18, 12)
      await p.waitForTimeout(n)
      if (name) await snapshot(name)
    }
    const hover = async (s, n = 550) => {
      await p.locator(s).hover()
      await p.waitForTimeout(n)
      await click(s)
    }
    const row = '#rows [data-select=port]'
    const door = '.loft [data-bench=section]'
    const axis = '.lf-station-section [data-section-op=axis]'
    const ready = async (id, allow) => {
      await wait(
        ([pair, permit]) => {
          const w = document.querySelector('.loft')
          return !w?.dataset.transition && w?.dataset.ready === pair && w.dataset.berth === permit
        },
        [code(id) + ' p0', allow ? 'yes' : 'no'],
        12500,
      )
    }
    await wait(
      (id) => messages.self.docked && messages.self.class === id && messages.scene.sector.id === 1,
      dread,
    )
    // Warm the same anonymous models and cutaway shaders before recording.
    await click('#services [data-act=stationSection]')
    await wait(() => document.querySelector('.loft')?.dataset.section === 'long')
    await hold(860)
    await click(axis)
    await hold(350)
    await click(door)
    await p.selectOption('.lf-slot[data-row="0"] select', code(giant))
    await ready(giant, false)
    await click('.loft [data-bench=close]')
    await wait(() => !document.querySelector('.loft'))
    await hold(2640)
    await record(
      p,
      dest,
      async (mark) => {
        mark('白鹿径 · 白鹿庭医研院')
        await hold(2500)
        await key('d')
        await wait(() => !messages.self.docked && !!document.querySelector('#rows [data-select=port]'))
        mark('荆棘花 · 远征无畏舰出港')
        await hold(2840, '01-door')
        await click(row)
        await hold(1100)
        await p.locator(row).click({ button: 'right' })
        await wait(() => !document.querySelector('#context').hidden)
        assert(!(await p.locator('#context [data-context=dock]').isDisabled()))
        await hover('#context [data-context=portScale]', 1240)
        await ready(dread, true)
        mark('同尺对照 · 舰长 3,970 米，站体最大跨度 65,072 米')
        await hold(4300, '02-common-scale')
        await hover(door)
        await wait(() => document.querySelector('.loft')?.dataset.section === 'long')
        mark('坞口纵剖面 · 等比例进坞演示')
        await hold(4900, '03-cutaway')
        await wait(() => document.querySelector('.loft')?.dataset.bayStep === '1000', null, 16000)
        assert.equal(await p.locator('.loft').getAttribute('data-bay-x'), '4100')
        await hold(750)
        await hover(axis)
        mark('正视坞口 · 居中后单侧余量 1,158 米')
        await hold(3400, '04-end-on')
        await hover(door)
        await hold(600)
        const first = '.lf-slot[data-row="0"] select'
        await p.locator(first).hover()
        await p.waitForTimeout(490)
        await p.selectOption(first, code(giant))
        await ready(giant, false)
        mark('泰坦模型 · 同一座坞门无法接纳')
        await hold(2450)
        await hover(door, 380)
        await hold(2480, '05-refused')
        await hover(axis, 320)
        await hold(2100, '06-gauge')
        assert(+(await p.locator('.loft').getAttribute('data-bay-x')) < -catalog.hulls[giant].radiusMM / 1000)
        await hover(door, 330)
        await p.selectOption(first, code(dread))
        await ready(dread, true)
        await hold(1020)
        await click('.loft [data-bench=close]')
        await wait(() => !document.querySelector('.loft'))
        assert.equal(await p.evaluate(() => messages.self.class), dread)
        mark('返回实飞 · 观察站体')
        await click(row)
        await key('v')
        await hold(3400, '07-outside')
        await p.locator(row).click({ button: 'right' })
        mark('实际停靠 · 港务接管与牵引')
        await hover('#context [data-context=dock]', 860)
        await wait(() => messages.self.docked, null, 48000)
        await hold(5520, '08-berth')
        assert.equal(await p.evaluate(() => messages.self.class), dread)
      },
      buffers,
    )
    assert.deepEqual(errors, [])
  },
  { ...first, prepare, serverBinary: process.env.SW_SYSTEM_SERVER },
)
const raw = join(dest, 'raw.mp4')
await encodeMemory(dest, raw, buffers)
chapters(dest, raw, join(dest, 'harbor.mp4'), '星潮 · 荆棘花与白鹿庭医研院')
console.log('PASS', dest)
