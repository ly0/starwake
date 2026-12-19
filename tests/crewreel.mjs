// Observe only. This ship is an autonomous merchant in the first grid.
// The pilot never controls the freighter, nor do we drive the game clock.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const folder = process.env.SW_CREW_FILM
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const row = '#rows [data-select="t1"]'
    const key = (k) => p.keyboard.press(k),
      clear = () => p.mouse.move(1400, 957)
    const at = (n) => wait((f) => messages.scene.frame >= f, n, 18000)
    await click(row)
    await key('v')
    await click('#rate-select')
    await click('[data-rate="driveSpeed"]')
    await clear()
    await p.evaluate(() => {
      const track = (window.merchantTrack = [])
      let frame = -1
      function read() {
        const scene = messages.scene
        const a = scene.entities.find((m) => m.id === 't1')
        if (a && scene.frame !== frame) {
          frame = scene.frame
          const [x, y, z, jet] = a.wake || [0, 0, 0, 0]
          const thrust = (shift) => {
            const n = (jet >> shift) & 31
            return Math.sign(n > 15 ? n - 32 : n) * ((n > 15 ? n - 32 : n) / 15) ** 2
          }
          track.push({
            frame,
            speed: Math.hypot(x, y, z) / 10,
            target: a.target,
            height: a.z ?? 0,
            impact: !!(jet & 65536),
            brake: x * thrust(0) + y * thrust(5) + z * thrust(10) < -1000,
            camera: document.querySelector('#world').dataset.boom,
          })
        }
        requestAnimationFrame(read)
      }
      read()
    })
    const shot = async (name) => {
      const log = await p.evaluate(() => merchantTrack.at(-1))
      console.log(name, log?.frame, log?.target, log?.speed, log?.camera)
      if (!folder) await snapshot('helm-crew-' + name)
    }
    async function pan(dx, dy, steps = 46) {
      await p.mouse.move(871, 475)
      await p.mouse.down()
      await p.mouse.move(871 + dx, 475 + dy, { steps })
      await p.mouse.up()
      await clear()
    }
    async function fly(mark) {
      mark('岚港 · 商船带载进场')
      await at(23)
      await shot('arrival')
      await at(31)
      await key('h')
      await at(42)
      await shot('beam')
      mark('绕开栈桥 · 带速过弯')
      await at(48)
      await pan(325, -367, 35)
      await at(55)
      await shot('turn')
      mark('舰首反推 · 停稳交货')
      await wait(() =>
        merchantTrack.some((r) => r.frame > 42 && r.target === 'port' && r.brake && r.speed < 850),
      )
      await shot('brake')
      await wait(() => merchantTrack.at(-1)?.target === 'beacon')
      await shot('exchange')
      await at(90)
      mark('调头 · 返回引航标')
      await key('h')
      await click('#rate-select')
      await p.waitForTimeout(750)
      await click('[data-rate="speedChange"]')
      await clear()
      await at(102)
      await shot('rate')
      await at(110)
      await key('h')
      await pan(-578, -151, 93)
      await at(130)
      await shot('outbound')
      mark('接近引航标 · 反推减速')
      await p.mouse.move(931, 546)
      await p.mouse.wheel(0, -131)
      await clear()
      await wait(() => merchantTrack.some((r) => r.target === 'beacon' && r.brake && r.speed < 1000))
      await shot('return')
      await wait(() => merchantTrack.at(-1)?.target === 'port')
      mark('返港 · 新航次')
      await pan(292, 130, 72)
      await at(197)
      await shot('depart')
      await at(213)
    }
    if (folder) await record(p, resolve(folder), fly)
    else await fly(console.log)
    const track = await p.evaluate(() => merchantTrack)
    assert(track.length > 65)
    assert(!track.some((r) => r.impact))
    assert(track.some((r) => r.camera))
    // This handcrafted berth now has an unobstructed approach in the
    // equatorial plane. Also verify the inclined route at a civic harbour.
    assert(track.every((r)=>Math.abs(r.height)<.01))
    if(!folder){
      const side=await pilot(1360,870,1)
      await side.wait(()=>{
        const craft=messages.scene.entities.find(e=>e.id==='t1')
        return craft?.z<-.9 && craft.wake && Math.hypot(...craft.wake.slice(0,3))>6200
      })
      await side.snapshot('helm-crew-inclined')
    }
    assert(track.some((r) => r.speed > 1100))
    assert(track.some((r) => r.frame < 83 && r.brake))
    assert(track.some((r) => r.target === 'beacon' && r.speed > 500))
    const change=track.findIndex(r=>r.target==='beacon')
    const back=track.findIndex((r,i)=>i>change&&r.target==='port')
    assert(change>0 && back>change)
    for(const leg of [track.slice(0,change),track.slice(change,back)]){
      const moving=leg.findIndex(r=>r.speed>900&&!r.brake)
      const braking=leg.findIndex((r,i)=>i>moving&&r.brake&&r.speed<850)
      assert(moving>=0&&braking>moving, JSON.stringify(leg.slice(-6)))
    }
    assert(track.some((r,i) => i>=back && r.frame>180 && r.target === 'port'))
    assert.deepEqual(errors, [])
    console.log('PASS merchant in motion, clear framing, counterthrust, and two service calls', track.length)
  },
  { states: [{ X: -9, Y: 5, Z: 2, Face: [7100, 550] }, { Sector: 1, Docked:false, X:-9, Y:5, Z:2 }], prepare },
)
if (folder) {
  const raw = resolve(folder, 'raw.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/helm-crew.mp4', '星潮 · 岚港的货班')
}
