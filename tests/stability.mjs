import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { show, selectUnit, check } from './systempilot.mjs'
import { coreAdvice, fieldSettings } from '../web/fieldguard.js'
import { counterInstall } from '../web/systemrack.js'
import { usableBand } from '../web/fitdata.js'
import registry from '../internal/sim/territory.json' with { type: 'json' }

const spec = { device: 8128, slot: 16, steps: 90, cool: 750, draw: 80 }
const m = { class: 0, energy: 100 }
const state = (overrides = {}) => coreAdvice({ ...m, ...overrides }, spec, 400, registry)
const r = { slot: 16, id: 8128, left: 45, cool: 750 }
assert.equal(state().mode, 'ready')
assert.equal(state({ energy: 19, cellFraction: 0.99 }).mode, 'low')
assert.equal(state({ energy: 20, action: 'align' }).mode, 'ready')
assert.equal(state({ action: 'spool' }).mode, 'late')
assert.equal(state({ systems: { runs: [r] } }).pct, 0.5)
assert.equal(state({ systems: { runs: [{ ...r, id: 8122, slot: 17 }] } }).mode, 'wait')
assert.equal(state({ systems: { runs: [{ ...r, id: 8118, slot: 1 }] } }).mode, 'ready')
assert.equal(state({ systems: { runs: [{ ...r, left: 0, cool: 375, cold: true }] } }).pct, 0.5)
assert.equal(state({ waves: { scram: true, points: 2, core: 2 } }).held, false)
assert.equal(state({ waves: { scram: true, points: 3, core: 2 } }).held, true)
const rack = Array(24).fill(0)
const hull = 23
const s = {
  products: registry,
  brief: { career: { equipment: { instruments: { [hull]: rack } } } },
  catalog: { frames: { [hull]: { bandwidth: 25 } } },
}
rack[0] = 8117
rack[16] = 8128
assert.equal(usableBand(s, hull), 6.25)
rack[16] = -8128
assert.equal(usableBand(s, hull), 12.5)
const bill = { hull, slots: rack, cpu: 29, usedCPU: 0, pg: 1, usedPG: 0 }
const part = registry.articles[3121]
assert.match(counterInstall(s, bill, part, 17, {}).physical, /低槽 1/)
assert.match(counterInstall(s, bill, part, 16, {}).electrical, /1 tf CPU/)
assert.deepEqual(counterInstall(s, { ...bill, cpu: 30 }, part, 16, {}), {})
assert.match(counterInstall(s, { ...bill, cpu: 30, pg: 0 }, part, 16, {}).electrical, /1 MW/)
assert.equal(state({ slingMS: 1 }).mode, 'late')
assert.equal(Object.keys(registry.systems.stability).length, 18)
const config = async (name) => ({
  ...(await chartworld(name)),
  serverBinary: process.env.SW_SYSTEM_SERVER,
  pilotNames: ['绘星', '追光'],
})
async function frame(a, label, ms = 310) {
  await a.p.mouse.move(8, 8)
  await a.p.waitForTimeout(ms)
  await a.snapshot(label)
}
async function stage(a, v, timeout = 15000) {
  await a.wait(
    (v) => document.querySelector('#core-stabilizer:not([hidden])')?.dataset.phase === v,
    v,
    timeout,
  )
  const b = a.p.locator('#core-stabilizer')
  assert(await b.isVisible())
  assert(
    await b.evaluate(
      (n) => n.disabled === (n.dataset.phase !== 'ready') && n.scrollWidth <= n.clientWidth + 1,
    ),
  )
  assert.equal(await b.getAttribute('aria-keyshortcuts'), 'Control+F1')
  console.log('Core', v, (await b.innerText()).replaceAll('\n', ' '))
}
async function diagnose(a, stage) {
  await a.snapshot(stage)
  console.log(
    await a.read(() => ({
      mode: messages.self.action,
      h: messages.self.class,
      e: messages.self.energy,
      w: messages.self.waves?.points,
      core: messages.self.waves?.core,
      b: messages.brief?.batteries,
      r: messages.self.systems?.runs,
      n: messages.notice,
      tip: document.querySelector('#content')?.innerText.slice(-600),
      key: document.querySelector('#core-stabilizer')?.innerText,
    })),
  )
}
if (!process.env.SW_CORE_FIGHT)
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot, 0, 1600, 1000)
      const { p } = a
      p.on('console', (e) => {
        if (e.type() === 'error' && /WebGL|THREE|shader/i.test(e.text()))
          errors.push(e.text().slice(-280))
      })
      try {
        await a.wait(() => messages.self?.docked && (messages.self.class || 0) === 0)
        await show(a)
        await a.pick('sysKind', 'stabilizer')
        await a.wait(() => document.querySelectorAll('.ss-entry').length === 8)
        for (const id of [8122, 8123, 8124, 8125, 8126, 8127, 8128, 8121]) {
          await selectUnit(a, id)
          await a.wait(
            (id) => document.querySelector('.ss-cast [data-equipment="' + (id + 10000) + '"] canvas'),
            id,
          )
          const t = await p.locator('.ss-spec').innerText()
          const filter = fieldSettings(registry.articles[id - 5000], 0)
          assert(
            t.includes('锁距 ' + filter.range + '%') && t.includes('扫描分辨率 ' + filter.scan + '%'),
            t,
          )
          assert.match(t, /无人机带宽 -50%/)
          assert.match(t, /低槽限装 1 件/)
          assert.match(t, /启动后稳定 \+2 点/)
          if (id === 8128) {
            await a.set('拆解')
            await a.wait(() => document.querySelector('.ss-cast [data-explode="1"] canvas'))
            await frame(a, 'cartridge', 1680)
            await a.set('合拢')
          }
        }
        await p.waitForTimeout(1100)
        await check(a, 'catalog')
        assert.match(await a.qFor('rackMount').innerText(), /购入/)
        await a.trade('rackMount')
        await a.wait(() => messages.brief?.batteries?.stabilizer?.device === 8121)
        const unit = await a.read(() => messages.brief.batteries.stabilizer)
        console.log('Installed', unit)
        assert.equal(unit.slot, 16)
        assert.equal(unit.steps, 50)
        assert.equal(unit.cool, 750)
        assert.equal(unit.draw, 80)
        await check(a, 'installed')
        await a.trade('rackOff')
        await a.wait(
          () =>
            messages.workshop.pages.instruments.slots[16] === -8121 &&
            !messages.brief?.batteries?.stabilizer,
        )
        await a.trade('rackOn')
        await a.wait(
          () =>
            messages.workshop.pages.instruments.slots[16] === 8121 &&
            messages.brief?.batteries?.stabilizer,
        )
        await p.setViewportSize({ width: 1010, height: 710 })
        await check(a, 'compact')
        await p.setViewportSize({ width: 1600, height: 1000 })
        await a.close()
        await p.keyboard.press('Alt+f')
        const stat = p.locator('.ft-stat[data-key="target"]')
        await stat.waitFor()
        if (!(await stat.getByText('稳芯有效期').isVisible()))
          await stat.locator('[data-do=ftFold]').click()
        await stat.getByText('稳芯有效期').waitFor({ state: 'visible' })
        const numbers = await stat.innerText()
        console.log('Fit', numbers.replaceAll('\n', ' '))
        assert(numbers.includes(unit.resolution + ' mm'))
        assert(numbers.includes('150 s'))
        await stat.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await frame(a, 'sensors')
        assert(
          await stat.getByText('稳芯有效期').evaluate((n) => {
            const r = n.getBoundingClientRect()
            return n.contains(document.elementFromPoint(r.x + 4, r.y + r.height / 2))
          }),
        )
        await a.close()
        assert(!(await p.locator('#core-stabilizer').isVisible()))
        await a.click('#services [data-act=undock]')
        await stage(a, 'ready')
        await p.keyboard.press('Control+F1')
        await stage(a, 'on')
        assert.equal(await a.read(() => messages.self.waves.core), 2)
        await frame(a, 'takeoff')
        await stage(a, 'wait')
        assert.equal(await a.read(() => messages.self.waves?.core || 0), 0)
        assert.deepEqual(errors, [])
        console.log(
          'PASS 8 low-slot stabilizers / market / installed / offline / re-enable / live hotkey / 10s then cooldown',
        )
      } catch (e) {
        await diagnose(a, 'dock-issue')
        console.log(errors.slice(-4))
        throw e
      }
    },
    await config('stabilityDock'),
  )

if (!process.env.SW_CORE_DOCK)
  await game(
    async (pilot, errors) => {
      const [a, b] = await Promise.all([charter(pilot, 0, 1600, 1000), charter(pilot, 1, 1280, 800)])
      const { p } = a
      try {
        const one = await a.read(() => messages.self.id)
        await stage(a, 'ready')
        await b.click('#rows [data-select="' + one + '"]')
        await b.click('[data-flight="9"]')
        await b.wait(() => messages.self.waves?.out?.[0]?.state === 'acquire')
        await a.wait(() => messages.self.waves?.points === 2 && messages.self.waves.held)
        await p.bringToFront()
        await a.click('#ew-summary')
        await a.wait(() => document.querySelector('#ew-report')?.innerText.includes('还差 2 点'))
        await frame(a, 'held')
        await a.click('#core-stabilizer')
        await stage(a, 'on')
        await a.wait(
          () => messages.self.waves.core === 2 && !messages.self.waves.held && messages.self.waves.scram,
        )
        await a.wait(() => document.querySelector('#ew-report')?.innerText.includes('已抵消'))
        await frame(a, 'equal')
        await b.click('[data-flight="8"]')
        await a.wait(
          () =>
            messages.self.waves?.points === 3 &&
            messages.self.waves.held &&
            messages.self.waves.core === 2,
        )
        await a.wait(
          () =>
            document.querySelector('#core-stabilizer[data-held]') &&
            document.querySelector('#ew-report')?.innerText.includes('还差 1 点'),
        )
        await frame(a, 'third')
        await a.click('#ew-summary')
        for (const width of [1920, 1280, 1010, 800, 390, 320, 1600]) {
          await p.setViewportSize({ width, height: width < 800 ? 740 : width < 1400 ? 810 : 1000 })
          await p.waitForTimeout(140)
          if (await p.locator('#overview.collapsed').count()) await a.click('[data-act=collapseList]')
          await stage(a, 'on', 1800)
          assert(
            await p.locator('#core-stabilizer').evaluate((n) => {
              const r = n.getBoundingClientRect()
              const t = n.querySelector('small')
              return (
                r.x >= 0 &&
                r.right <= innerWidth + 0.5 &&
                r.top >= 0 &&
                r.bottom <= innerHeight + 0.5 &&
                t.scrollWidth <= t.clientWidth + 1
              )
            }),
            'Clipped stabilizer at ' + width,
          )
          if (width === 390 || width === 1280) await frame(a, 'narrow-' + width, 120)
        }
        await stage(a, 'wait', 23000)
        await a.wait(
          () =>
            messages.self.waves?.points === 3 && !messages.self.waves.core && messages.self.waves.held,
        )
        await frame(a, 'recovery')
        assert.deepEqual(errors, [])
        console.log(
          'PASS Two live clients, targeted scrambler 2 / core 0 to 2; a further point holds while active, 18s expiry',
        )
      } catch (e) {
        await diagnose(a, 'pilot-issue')
        await diagnose(b, 'attacker-issue')
        console.log(errors.slice(-4))
        throw e
      }
    },
    await config('stability'),
  )
