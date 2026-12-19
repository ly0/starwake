// One uncut local sortie. All movement, inventory changes, targeting and
// the return to the berth are real game actions on a disposable server.
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { writeFileSync } from 'node:fs'
import { game } from './harness.mjs'
import { prepare, record, encodeMemory, chapters } from './capture.mjs'

const folder = process.env.SW_CAST_FILM
const buffers = []
const states = [{ Docked: true, Career: { chapter: 3 } }]
async function watch(p) {
  await prepare(p)
  await p.addInitScript(() => {
    window.legSamples = []
    window.testOnSnapshot = (m) => {
      const a = m.owner
      if (m.type !== 'scene' || !a) return
      const row = {
        frame: m.frame,
        received: (performance.timeOrigin + performance.now()) / 1000,
        action: a.action,
        speed: a.speed,
        position: a.helm?.position,
        motion: a.helm?.motion,
        command: a.helm?.command,
        extracting: !!a.sensors?.extracting,
        departure: a.helm?.departure,
        berth: a.helm?.berth,
        left: a.sensors?.tracks?.find((t) => t.id === 'o14-a3')?.left,
        locked: a.sensors?.tracks?.some((t) => t.id === 'o14-a3' && !t.left && !t.waiting),
        cargo: a.cargo || 0,
      }
      window.legSamples.push(row)
      requestAnimationFrame(() => {
        if (window.legSamples.at(-1) !== row) return
        row.paint = (performance.timeOrigin + performance.now()) / 1000
        row.dial = Number(document.querySelector('#speed')?.textContent)
      })
    }
  })
}
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1760, 1000, 0)
    const press = (k) => p.keyboard.press(k)
    const clear = () => p.mouse.move(1647, 941)
    const pause = (n) => p.waitForTimeout(n)
    const photo = async (name, n = 170) => {
      await clear()
      await pause(n)
      await snapshot('cast-' + name)
    }
    const arrive = async () => wait(() => messages.self.docked, null, 28000)
    const camera = async (name) => {
      await press('Shift+E')
      if (name) await wait((n) => document.querySelector('#world').dataset.exitLens === n, name)
    }
    await clear()
    await p.locator('#services [data-act=castoff]').waitFor()
    await pause(1650)
    const story = async (mark) => {
      mark('岚港 · 预计出港时间')
      await photo('berth', 1880)
      await camera('port')
      mark('松开泊位 · 缓慢起步')
      await photo('castoff', 1420)
      await press('Control+F9')
      await photo('hull', 1280)
      await pause(1120)
      await press('Control+F9')
      await pause(320)
      await camera('forward')
      mark('灯带 · 前向视角')
      await photo('lights', 1420)
      await pause(1310)
      await camera(null)
      await pause(250)
      await camera('port')
      await wait(() => messages.self.helm?.departure?.phase === 'brake')
      mark('等候位 · 渐进制动')
      await photo('brake', 1130)
      await wait(() => messages.self.action === 'idle' && messages.self.speed === 0)
      await photo('hold', 950)
      await pause(670)
      await click('#tabs [data-filter=asteroid]')
      await click('#rows [data-hop=way-14]')
      await press('s')
      await wait(() => messages.scene.sector.orbit === 14 && messages.self.action === 'idle', null, 32000)
      await click('#rows [data-select=o14-a3]')
      await pause(390)
      await click('#commands [data-act=mine]')
      await clear()
      await wait(() => messages.self.action === 'mine' && document.querySelector('#locks [data-acquiring]'))
      mark('星砂矿 · 锁定计时')
      await photo('lock', 430)
      await wait(() => messages.self.sensors?.extracting, null, 45000)
      mark('矿脉作业 · 第一舱星砂')
      await photo('ore', 1360)
      await wait(() => messages.self.cargo > 0, null, 18000)
      await photo('load', 890)
      await press('F5')
      await wait(() => messages.self.action === 'dock' && document.querySelector('.berth-bar'), null, 45000)
      await click('[data-act=berthCamera]')
      mark('返航 · 进港灯列')
      await photo('return', 1470)
      await wait(() => messages.self.helm?.berth?.phase === 'brake')
      await photo('moor', 475)
      await arrive()
      await photo('home', 2140)
      const trace = await p.evaluate(() => window.legSamples)
      const exit = trace.filter((m) => m.action === 'castoff')
      const locks = trace.filter((m) => m.left > 0)
      const end = trace.at(-1)
      assert(exit.length > 50 && exit[0].speed < 10 && exit.at(-1).speed < 10)
      assert(locks.length >= 3 && trace.some((m) => m.locked))
      const dials = trace.filter((m) => m.paint && ['castoff', 'mine', 'dock'].includes(m.action))
      assert(dials.length >= 110 && dials.every((d) => d.speed === d.dial))
      assert(end.action === 'docked' && end.cargo > 0 && !end.speed)
      assert.deepEqual(errors, [])
      if (folder) writeFileSync(resolve(folder, 'flight.json'), JSON.stringify(trace))
      console.log(
        'PASS',
        exit.length,
        'outbound samples, peak',
        Math.max(...exit.map((t) => t.speed)),
        'm/s,',
        locks.length,
        'lock samples, return cargo',
        end.cargo,
      )
    }
    if (folder) await record(p, resolve(folder), story, buffers)
    else await story(console.log)
  },
  { states, pilotIds: ['u000000000000132a'], pilotNames: ['江澜'], prepare: watch },
)
if (folder) {
  const raw = resolve(folder, 'capture.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, resolve(folder, 'Starwake-132.mp4'), '星潮 · 出港灯带')
}
