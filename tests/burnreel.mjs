// A flight with two approaches from the same bearing. The only fixture
// is the initial parking spot. Every burn and camera move is a user input.
import { inbound } from './apronfix.mjs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { coastEnd } from '../web/coast.js'
const folder = process.env.SW_BURN_FILM
const states = [inbound(7)]

await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1760, 1000, 0)
    const pause = (ms) => p.waitForTimeout(ms)
    const key = (k) => p.keyboard.press(k)
    const clear = () => p.mouse.move(1332, 905)
    const pan = async (dx, dy, steps) => {
      await p.mouse.move(815, 370)
      await p.mouse.down()
      await p.mouse.move(815 + dx, 370 + dy, { steps })
      await p.mouse.up()
      await clear()
    }
    const zoom = async (amount, n) => {
      await p.mouse.move(824, 399)
      for (let i = 0; i < n; i++) await p.mouse.wheel(0, amount / n)
      await clear()
    }
    const read = async (name) => {
      const s = await p.evaluate(() => {
        const { scene, self } = messages
        const e = scene.entities.find((e) => e.id === self.id)
        const word = (k) => document.querySelector('[data-helm=' + k + ']').textContent
        return {
          frame: scene.frame,
          speed: self.speed,
          mode: self.action,
          velocity: self.helm?.motion,
          position: self.helm?.position,
          at: [e.x, e.y, e.z || 0],
          draft: word('forecast'),
          advice: word('advice'),
          meters: word('distance'),
          seconds: word('time'),
          cut: self.helm?.strike?.until,
          touch: self.helm?.contact,
          bar: document.querySelector('.d-reaction').getAttribute('d'),
        }
      })
      console.log(name, JSON.stringify(s))
      if (!folder) await snapshot('burn-pass-' + name)
      return s
    }
    const drive = await p.evaluate(() => messages.brief.stats.drive)
    await pause(1640)
    await key('Alt+a')
    await click('[data-forecast]')
    await clear()
    await pause(590)
    async function show(mark) {
      mark('岚港外侧 · 拉远观察进港方向')
      await pause(1480)
      await pan(-400, 20, folder ? 68 : 8)
      await zoom(2300, folder ? 105 : 1)
      await pause(1090)
      mark('试调全推力 · 青线是预计收油余量')
      const r = await p.locator('#drive-slider').boundingBox()
      await p.mouse.move(r.x + 7, r.y + r.height / 2)
      await p.mouse.down()
      await p.mouse.move(r.x + r.width - 1, r.y + r.height / 2, { steps: folder ? 70 : 13 })
      await wait(() => document.querySelector('#drive-console').classList.contains('burn-strike'))
      await pause(1270)
      const start = await read('trial')
      assert.equal(start.speed, 0)
      assert.match(start.draft, /5\.8 s 擦碰/)
      assert.match(start.advice, /3\.8 s 内断推/)
      assert(start.bar.includes('H'))
      await pause(1070)
      mark('松开推力杆 · 持续加速')
      await p.mouse.up()
      await clear()
      await wait(() => messages.self.speed >= 930)
      const underway = await read('pressure')
      assert(underway.speed > 0 && !underway.cut)
      await wait(() => messages.self.speed >= 1200)
      mark('提前断推 · 观察惯性滑行')
      await key('Control+Space')
      await wait(() => messages.self.action === 'idle' && messages.self.speed > 0)
      const coast = await read('safe')
      assert(!coast.touch && !coast.cut && !coast.bar)
      const [x, y, z] = coast.position.map((n) => n * 1e-6)
      const prediction = coastEnd(drive, { x, y, z }, coast.velocity)
      assert.equal(coast.seconds, prediction.time.toFixed(1) + ' s')
      assert(prediction.metres > 1300)
      await pause(1590)
      await zoom(-1630, folder ? 82 : 1)
      await pan(405, -16, folder ? 81 : 10)
      await pause(630)
      const approach = await read('slowing')
      assert(approach.speed < coast.speed && !approach.cut && !approach.touch)
      mark('滑行末段 · 观察余速和停点')
      await zoom(-666, folder ? 50 : 1)
      await wait(() => messages.self.speed === 0, null, 23000)
      const rest = await read('rest')
      assert(!rest.touch && !rest.cut)
      const err = Math.hypot(
        ...[prediction.end.x, prediction.end.y, prediction.end.z].map((n, i) => (n - rest.at[i]) * 1e6),
      )
      console.log('clean stop error mm', err, 'time error ticks', rest.frame - coast.frame - prediction.time * 5)
      assert(err < 4 && Math.abs(rest.frame - coast.frame - prediction.time * 5) <= 1)
      await pause(920)
      mark('同一航向再起步 · 保持全推力')
      await pan(87, 20, folder ? 41 : 9)
      await zoom(945, folder ? 45 : 1)
      await pause(710)
      await click('[data-thrust="100"]')
      await clear()
      await wait(
        () =>
          messages.self.action === 'cruise' &&
          document.querySelector('#drive-console').classList.contains('burn-strike'),
      )
      const returnTrip = await read('again')
      const at = returnTrip.frame + Math.round(parseFloat(returnTrip.draft) * 5)
      await wait(() => !!messages.self.helm?.strike && messages.self.action === 'cruise')
      mark('惯性过大 · 断推仍会碰到外壁')
      const late = await read('late')
      assert(late.advice.includes('仍可能'))
      assert.equal(late.frame + Math.round(parseFloat(late.draft) * 5), at)
      await wait(() => messages.self.action === 'idle' && !!messages.self.helm?.contact)
      const touch = await read('touch')
      assert.equal(touch.frame, at)
      mark('接触站壁 · 服务器断推')
      await pause(2080)
      await key('Alt+a')
      await zoom(-949, folder ? 48 : 1)
      await pause(1660)
      await read('outside')
    }
    if (folder) await record(p, resolve(folder), show)
    else await show(console.log)
    assert.deepEqual(errors, [])
    console.log('PASS powered coast margin, unpowered stop, held burn and contact')
  },
  { states, prepare },
)
if (folder) {
  const raw = resolve(folder, 'raw.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/helm-burn.mp4', '星潮 · 岚港前的两次收油选择')
}
