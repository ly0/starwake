// Flight between the three apparent neighbours at Trifolium. Only the
// starting port comes from a fixture. All travel is through cockpit controls.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { leg } from '../web/astrometry.js'
import { portAt } from '../web/galaxy.js'

const dir = process.env.SW_GLASS_FILM
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, close } = await pilot(1920, 1080, 0)
    p.on('pageerror', (e) => console.error(e.stack))
    const key = (k) => p.keyboard.press(k)
    const root = p.locator('#way-glass'),
      pair = p.locator('.wg-compare')
    const go = (k) => click('[data-glass=' + k + ']')
    const pause = async (ms, name) => {
      await p.mouse.move(104, 746)
      await p.waitForTimeout(dir ? ms : Math.min(ms, 440))
      if (!dir && name) await snapshot('parade-' + name)
    }
    const chart = (i) => click('[data-glass=pair][data-glass-peer="' + i + '"]')
    const ready = (grid, i) =>
      wait(
        ([grid, i]) => {
          const r = document.querySelector('#way-glass:not([hidden])')
          return r?.dataset.origin === '986/' + grid && r.dataset.way === String(i)
        },
        [grid, i],
      )
    const aim = async (n) => {
      await go('center')
      await p.mouse.move(104, 746)
      await wait(
        (n) =>
          document.querySelector(
            '#way-glass[data-pin=sky] .wg-active[data-wg-way="' + n + '"] strong:not(:empty)',
          ) && !document.querySelector('.wg-link').hidden,
        n,
      )
      await p.waitForTimeout(1220)
    }
    const canRead = async () => {
      const overlay = await root.evaluate((r) => {
        const rect = r.querySelector('.wg-shelf').getBoundingClientRect()
        const overlap = (q) => {
          const b = q.getBoundingClientRect()
          return (
            b.width > 0 &&
            b.height > 0 &&
            b.bottom > rect.y &&
            b.top < rect.bottom &&
            b.x < rect.right &&
            b.right > rect.x
          )
        }
        return [...document.querySelectorAll('#toasts>div,#banner:not(:empty),#locks>*,#gateWatch')]
          .filter(overlap)
          .map((x) => x.id || x.textContent)
      })
      assert.deepEqual(overlay, [])
    }
    const arrive = async (i, docked) => {
      await wait(() => messages.self.action === 'cross')
      await root.waitFor({ state: 'hidden' })
      await wait(
        ([i, docked]) =>
          messages.scene.sector.id === 986 &&
          messages.scene.sector.orbit === i &&
          !!messages.self.docked === docked &&
          messages.self.action === (docked ? 'docked' : 'idle'),
        [i, docked],
        35000,
      )
      const local = await p.evaluate(() => messages.scene.entities.map((e) => e.kind))
      assert.equal(local.includes('gate'), !docked)
      assert.equal(local.includes('station'), docked)
    }
    async function flight(mark) {
      mark('三叶流域 · 从中心港看云雀湖门')
      await pause(1040, 'dawn')
      await click('#overview [data-act=wayGlass]')
      await ready(0, 20)
      await go('all')
      await pause(1350, 'bearing')
      await aim(20)
      await pause(1450, 'sight')
      mark('同向三处 · 2.33 AU 与 7.15 AU')
      await go('together')
      assert.match(await pair.innerText(), /4\.82 AU/)
      await pause(2810, 'comparison')
      mark('把门和空间站放到同一张轨道图上')
      await chart(16)
      await wait(() => document.querySelector('.orbit-separation')?.innerText.includes('4.82 AU'))
      await pause(2990, 'chart')
      await close()
      await ready(0, 20)
      await go('back')
      await pause(1280, 'home')
      assert.equal(!!(await p.evaluate(() => messages.brief.career.travel)), false)
      mark('折航 2.33 AU · 停在门外')
      await go('warp')
      await p.mouse.move(104, 746)
      await arrive(20, false)
      await ready(20, 0)
      await canRead()
      mark('从门前看 IV 行星和卫星')
      await pause(2440, 'gate')
      assert.match(await root.locator('[data-glass=list]').innerText(), /2\.33 AU/)
      await go('next')
      await ready(20, 14)
      await pause(770)
      await go('next')
      await ready(20, 16)
      await aim(16)
      await pause(1480, 'fromgate')
      mark('同向的两座站相隔 539,679 公里')
      await go('together')
      assert.match(await pair.innerText(), /539,679 km/)
      await pause(2500, 'newpair')
      await go('back')
      await pause(970)
      mark('离门 4.82 AU · 前往凝霜冰库')
      await go('warp')
      await p.mouse.move(104, 746)
      await arrive(16, true)
      await pause(1920, 'ice')
      mark('核对两次折航 · 没有过门')
      await key('Alt+m')
      await p.locator('.travel-book').waitFor({ state: 'visible' })
      await pause(3480, 'trail')
      const t = await p.evaluate(() => messages.brief.career.travel)
      assert(t)
      console.log('travel', t.folds, t.jumps, t.au, t.ly)
      assert.equal(t.folds, 2)
      assert.equal(t.jumps, 0)
      assert.equal(t.ly, 0)
      assert(Math.abs(t.au - leg(986, 0, 20).au - leg(986, 20, 16).au) < 1e-10)
      assert.deepEqual(
        t.legs.map((r) => [r.from, r.to]),
        [
          [portAt(986, 20), portAt(986, 16)],
          [986, portAt(986, 20)],
        ],
      )
      await close()
      await pause(870)
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(3900)
    if (dir) await record(p, resolve(dir), flight)
    else await flight(() => {})
    assert.deepEqual(errors, [])
    console.log(
      'PASS three apparent neighbours, gate stop, separate journey to a moon station, two folds, zero jumps',
    )
  },
  { states: [{ Sector: 986 }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'master.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/parade.mp4', '星潮 · 同向三处')
}
