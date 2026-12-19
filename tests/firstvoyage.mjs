// Launch an isolated copy of the verified game with an entirely new pilot.
// Capture only its own scene stream and WebAudio. Controls and replies come from the unmodified client and server.
import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encodeMemory, chapters } from './capture.mjs'
const folder = process.env.SW_TEST_ARTIFACTS
const buffers = []
const buttons = []
const encode = process.argv.includes('--film')
if (encode && !folder) throw new Error('Set SW_TEST_ARTIFACTS to a new recording directory for --film')
const file = (name, a) => folder && writeFileSync(resolve(folder, name + '.json'), JSON.stringify(a))
async function watch(p) {
  await prepare(p)
  await p.addInitScript(() => {
    window.firstTrip = []
    window.testOnSnapshot = (m) => {
      if (m.type !== 'scene' || !m.owner) return
      const a = m.owner
      const rec = {
        n: m.frame,
        action: a.action,
        s: a.speed,
        c: a.cargo || 0,
        phase: a.helm?.departure?.phase || a.helm?.berth?.phase,
        scan: a.sensors?.tracks?.find((e) => e.id === 'o30-a9')?.left,
        extracting: !!a.sensors?.extracting,
      }
      window.firstTrip.push(rec)
      requestAnimationFrame(() => {
        if (window.firstTrip.at(-1) !== rec) return
        rec.time = (performance.timeOrigin + performance.now()) / 1000
        rec.display = Number(document.querySelector('#speed').textContent)
      })
    }
  })
}
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1760, 1000)
    const pause = (n) => p.waitForTimeout(n)
    const quiet = () => p.mouse.move(1647, 940)
    const key = (k) => p.keyboard.press(k)
    const q = (s) => p.locator(s).first()
    const visible = (s, timeout = 22000) => q(s).waitFor({ state: 'visible', timeout })
    const port = '#services [data-act=castoff]'
    const ship = '[data-bin=ship] [data-item="0"]'
    const store = '[data-bin=vault] [data-item="0"]'
    const read = async (q1) => (await q(q1).innerText()).replace(/\s+/g, ' ').trim()
    const item = async (selector) => Number((await read(selector + ' b')).replaceAll(',', ''))
    const story = async (mark) => {
      async function prompt(id, title, selector, keycode, delay = 1600, active = true) {
        await quiet()
        await visible(selector)
        await pause(delay)
        const btn = q(selector)
        const box = await btn.boundingBox()
        assert(box?.width > 0 && box?.height > 0 && box.x >= 0 && box.y >= 0, selector)
        assert(await btn.isEnabled(), selector)
        const txt = await read(selector)
        const raw = await p.evaluate(() => ({
          speed: messages.self.speed,
          action: messages.self.action,
          n: window.firstTrip.at(-1).n,
        }))
        const stamp = Date.now() / 1000
        mark(title)
        console.log(id, txt.slice(0, 66), keycode, raw, JSON.stringify(box))
        buttons.push({ id, title, box, keycode, stamp, raw })
        if (!active) return
        if (keycode) await key(keycode)
        else await click(selector)
        await quiet()
      }
      await prompt('home', '归港 · 在岚港停靠', '#modules [data-act=dock]', '5', 1920)
      await wait(() => messages.self.action === 'dock')
      await visible(port, 60000)
      await prompt('launch', '出港 · 跟随引导灯带', port, 'Shift+E', 2640)
      await visible('#world[data-exit-lens=port]')
      await prompt('view', '灯带 · 前向视角', '[data-act=castoffCamera]', 'Shift+E', 4760)
      await visible('#world[data-exit-lens=forward]')
      await wait(
        () => messages.self.action === 'idle' && messages.self.speed === 0 && !messages.self.helm?.departure,
      )
      await prompt('field', '资源 · 定位星砂矿带', '#modules [data-act=mine]', 'F2', 1750)
      await visible('#rows [data-hop="way-30"].active')
      await prompt('depart', '折航 · 前往 37.57 AU 外的矿带', '[data-flyto=depart]', 's', 2250)
      await wait(() => messages.self.action === 'cross', null, 22000)
      await pause(2860)
      await snapshot('cross')
      await wait(() => messages.scene.sector.orbit === 30 && messages.self.action === 'idle', null, 46000)
      await prompt('choose', '总览 · 选择星砂矿', '#rows [data-select=o30-a9]', null, 2300)
      await prompt('mine', '矿脉 · 锁定与自动接近', '#commands [data-act=mine]', '2', 1530)
      await wait(() => messages.self.action === 'mine' && document.querySelector('#locks [data-acquiring]'))
      await wait(() => messages.self.sensors?.extracting && messages.self.cargo >= 25, null, 50000)
      await prompt('back', '返程 · 带矿石进港', '#modules [data-act=dock]', '5', 670)
      await visible(port, 60000)
      const ore = await p.evaluate(() => messages.self.cargo)
      assert(ore >= 25)
      await prompt('cargo', '卸货 · 随舰货舱', 'nav [data-page=cargo]', 'Alt+c', 2360)
      assert.equal(await item(ship), ore)
      await prompt('select', '选货 · 舰上的星砂矿', ship, null, 1900)
      await prompt('amount', '分装 · 数量改为三', '#moveQty', null, 1360, false)
      await q('#moveQty').fill('3')
      await prompt('store', '寄存 · 存入本港', '[data-store=move]', null, 1370)
      await visible(store)
      assert.equal(await item(store), 3)
      assert.equal(await item(ship), ore - 3)
      await prompt('lift', '货梯 · 从舰腹到仓库', '[data-store=lift]', null, 2030)
      await visible('#liftDesk[data-phase=done]', 25000)
      await pause(1580)
      const trace = await p.evaluate(() => window.firstTrip)
      const fly = trace.filter((t) => t.action === 'castoff')
      const lock = trace.filter((t) => t.action === 'mine' && t.scan > 0)
      const dials = trace.filter((t) => t.time && ['castoff', 'mine', 'dock'].includes(t.action))
      assert(
        fly.length >= 60 && fly[0].s < 10 && fly.at(-1).s < 10 && Math.max(...fly.map((t) => t.s)) === 444,
      )
      const ticks = [...new Set(lock.map((t) => t.scan))]
      console.log('lock', ticks)
      assert(ticks.length >= 3 && ticks.at(-1) === 1 && ticks.every((v, i) => v === ticks.length - i))
      assert(lock.every((t) => !t.extracting))
      assert(trace.some((t) => t.extracting))
      assert(dials.length > 125 && dials.every((t) => t.s === t.display))
      assert.deepEqual(errors, [])
      file('controls', { buttons, trace, ore, stored: 3 })
      console.log(
        'PASS new character, 5, Shift+E twice, F2, S, select and 2, countdown, 5, Alt+C, cargo',
        ore,
        'stored',
        3,
        'lift complete',
        dials.length,
        'gauge checks',
      )
    }
    try {
      await quiet()
      await visible('#rows [data-select=port]')
      await pause(2160)
      await snapshot('open')
      if (encode) await record(p, folder, story, buffers)
      else await story(() => {})
    } catch (e) {
      await snapshot('error')
      throw e
    }
  },
  { prepare: watch },
)
if (encode) {
  const raw = resolve(folder, 'capture.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, resolve(folder, 'Starwake-134-start.mp4'), '星潮 · 岚港初航')
}
