import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { game } from './harness.mjs'
import { placeNumbers } from '../web/wingbrackets.js'
import { wingOffset, wingTraining, relativeSeat, relativeJoinHint, wingDots } from '../web/wingpatterns.js'
import { stars } from '../web/galaxy.js'

const flat = process.argv.includes('--flat')
const small = process.argv.includes('--small')
const relative = process.argv.includes('--relative')
const sample = process.argv.includes('--sample')
const course = JSON.parse(
  await readFile(new URL('../internal/sim/territory.json', import.meta.url), 'utf8'),
).courses
const ranks = course.map((c, i) => ([84, 299, 300].includes(i) ? 5 : c.initial || 0))
const institute = {
  last: Math.floor(Date.now() / 1000),
  injected: ranks.map((n) => n > 0),
  points: ranks.map((n, i) => (n ? Math.ceil(250 * course[i].factor * 2 ** (2.5 * (n - 1))) * 120 : 0)),
}
const states = [
  { X: -3.2, Y: 7.1, Z: 2, Career: { chapter: 3, owned: 254, active: 1, institute } },
  { X: 0.2, Y: 4.3, Z: 0.4, Career: { chapter: 3, owned: 254, active: 2 } },
  { X: 5.2, Y: 5.7, Z: -0.3 },
  { X: -9.5, Y: 2.9, Z: 3.6 },
]
const code = '星原巡航'
const names = ['霜羽', '穹灯', '潮痕', '微岚']
const close = (v, w, tolerance = 1e-7) =>
  assert.ok(
    v.every((x, i) => Math.abs(x - w[i]) < tolerance),
    JSON.stringify({ v, w, tolerance }),
  )

function preflight() {
  const lead = { id: 'lead', x: 0, y: 0, z: 0 }
  const own = { id: 'me', x: 0, y: 0, z: 200 }
  const s = {
    id: own.id,
    self: {},
    fleet: { members: [] },
    scene: { sector: { id: 0 }, entities: [lead, own] },
  }
  const leg = {
    ref: 33,
    system: 0,
    from: 0,
    to: 35,
    members: [
      { pilot: lead.id, number: 1 },
      { pilot: 'third', number: 3 },
    ],
    formation: { shape: 5 },
  }
  assert.equal(relativeJoinHint(s, leg), '')
  own.z += 0.001
  assert.match(relativeJoinHint(s, leg), /200 km/)
  const pending = wingDots(s, stars[0], leg, leg.formation).find((d) => d.self)
  assert.equal(pending.i, 1)
  assert.ok(pending.far && pending.pending)
  leg.members.push({ pilot: own.id, number: 2 })
  assert.equal(relativeJoinHint(s, leg), '')
  const fleet = Array.from({ length: 12 }, (_, i) => ({
    number: i + 1,
    x: 15 + (i % 4) * 40,
    y: 12 + Math.floor(i / 4) * 50,
    r: 9,
    space: 83,
    me: i === 0,
  }))
  for (const width of [162, 390, 1920]) {
    placeNumbers(fleet, width, 720)
    const visible = fleet.filter((f) => f.side)
    assert.ok(visible.length > 3)
    for (const [i, mark] of visible.entries()) {
      const b = mark.box
      assert.ok(b.x >= 0 && b.x + b.w <= width && b.y >= 0 && b.y + b.h <= 720)
      const clear = (r) => b.x >= r.x + r.w || b.x + b.w <= r.x || b.y >= r.y + r.h || b.y + b.h <= r.y
      assert.ok(visible.slice(0, i).every((m) => clear(m.box)))
      assert.ok(fleet.every((m) => clear({ x: m.x - m.r, y: m.y - m.r, w: m.r * 2, h: m.r * 2 })))
    }
  }
}
async function compare() {
  preflight()
  const dir = await mkdtemp(join(tmpdir(), 'starwake-formation-'))
  const file = join(dir, 'positions')
  try {
    execFileSync('go', ['test', './internal/sim', '-run', '^TestWingChart$', '-count=1'], {
      env: { ...process.env, STARWAKE_WING_CHART: file },
    })
    const source = (await readFile(file, 'utf8')).trim().split('\n')
    assert.equal(source.length, 114)
    for (const row of source) {
      const [plan, points] = JSON.parse(row)
      assert.equal(wingTraining(plan, [5, 5]), '')
      assert.match(wingTraining(plan, [0, 0]), /阵型领航/)
      for (const [i, pt] of points.entries()) close(wingOffset(plan, i), pt)
    }
    console.log('PASS 114 preset combinations, 1368 seats matched authority')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
if (process.argv.includes('--geometry')) await compare()
else
  await game(
    async (pilot, errors, companion) => {
      const a = await pilot(small ? 390 : 1560, small ? 844 : 950, 0)
      const shot = async (u, k) => {
        await u.p.mouse.move(12, 40)
        await u.p.waitForTimeout(220)
        if (errors.length) throw Error(errors[0])
        const issue = await u.p.evaluate(() =>
          Array.from(
            document.querySelectorAll(
              '.wing-cover,.wing-room,.wp-board,.wp-info,.wp-tools,.wp-set,.wp-stage,.wp-scale,.wp-instrument,.wing-foot,.wp-lessons,.wp-axis,.wp-crew,.wing-people,.wing-note',
            ),
          )
            .filter((n) => n.scrollWidth > n.clientWidth + 2)
            .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
        )
        await u.snapshot(k)
        assert.deepEqual(issue, [], k)
        console.log('checked', k)
      }
      const open = async (u) => {
        await u.p.keyboard.press('f')
        await u.tab('wing')
      }
      const joinFleet = async (u, i) => {
        await u.p.keyboard.press('f')
        await u.p.fill('#fleetName', code)
        await u.p.locator('#fleetName').press('Enter')
        await u.wait((n) => messages.fleet?.members.length === n, i)
        await u.tab('wing')
      }
      const op = (u, k) => u.click('button[data-do="sail"][data-mode="' + k + '"]')
      const ready = (u, n) => u.wait((k) => messages.fleet.wing?.members.length === k, n)
      const shape = (u, n) => u.p.locator('.wp-shape').nth(n).click()
      const canvas = a.p.locator('.wp-viewport canvas')
      await open(a)
      await a.wait(() => messages.brief?.wingRanks?.[0] === 5)
      for (const kind of [0, 1, 2, 3, 4, 5]) {
        await shape(a, kind)
        await shot(a, 'layout-' + kind)
      }
      await shape(a, 3)
      await a.click('[data-wp-view=front]')
      await a.click('[data-wp-step="1"]')
      assert.match(await a.p.locator('.wp-name').textContent(), /^02/)
      const r = await canvas.boundingBox()
      assert.ok(r.width > 195 && r.height >= 128)
      await a.p.mouse.move(r.x + 47, r.y + 76)
      await a.p.mouse.down()
      await a.p.mouse.move(r.x + 170, r.y + 123, { steps: 5 })
      await a.p.mouse.up()
      await a.p.mouse.wheel(0, -170)
      await canvas.press('ArrowRight')
      assert.match(await a.p.locator('.wp-name').textContent(), /^03/)
      await canvas.press('Home')
      await a.close()
      const b = await pilot(1280, 820, 1)
      await open(b)
      await shape(b, 4)
      await shot(b, 'training')
      await b.click('.wp-lessons button')
      await b.wait(() =>
        document
          .querySelector('#dialog[data-page=skills][data-tab=specialty] .ct-course')
          ?.textContent.includes('阵型领航'),
      )
      await shot(b, 'course')
      await b.close()
      if (sample) return
      await joinFleet(a, 1)
      await joinFleet(b, 2)
      const c = await companion(2),
        z = await companion(3)
      c.send('fleet', { text: code })
      z.send('fleet', { text: code })
      await a.wait(() => messages.fleet?.members.length === 4)
      await a.p.locator('.wing-ports .wing-port').filter({ hasText: '长夜之冠' }).first().click()
      await a.click('.wp-switch')
      await shape(a, relative ? 5 : 4)
      if (!relative) {
        await a.p.locator('.wp-scale').nth(0).getByText('30', { exact: true }).click()
        await a.p.locator('.wp-scale').nth(1).getByText('3', { exact: true }).click()
      }
      const plan = relative ? { shape: 5 } : { shape: 4, size: 30, gap: 3 }
      await shot(a, 'prepare')
      await op(a, 'offer')
      await ready(b, 1)
      const q = await b.p.evaluate(() => messages.fleet.wing)
      assert.deepEqual(q.formation, plan)
      assert.equal(q.to, 35)
      assert.equal(await b.p.evaluate(() => messages.fleet.wingPlot), undefined)
      await shot(b, 'invite')
      assert.match(await b.p.locator('.wp-name').textContent(), /02.*我/)
      await op(b, 'join')
      await ready(a, 2)
      const edition = await a.p.evaluate(() => messages.fleet.wing.edition)
      c.send('wing', {
        mode: 'join',
        note: code,
        ref: q.ref,
        origin: 1,
        item: q.from,
        value: q.to,
        slot: edition,
        formation: plan,
      })
      await ready(a, 3)
      await a.wait(() => messages.fleet.wing?.members.every((x) => x.ready))
      assert.equal(Boolean(z.fleet.wingPlot), false)
      await shot(a, 'ready')
      await shot(b, 'crew')
      await op(a, 'fire')
      await b.wait(() => messages.fleet.wing?.countdown > 0)
      await shot(b, 'depart')
      await a.wait(() => messages.self.action === 'cross' && messages.self.wing)
      const info = await a.p.evaluate(() => messages.self)
      assert.deepEqual(info.wing.formation, plan)
      assert.equal(info.wing.seats.length, 3)
      const seats = info.wing.seats
      for (const [i, seat] of seats.entries()) {
        const p = relativeSeat(stars[0], q, seats[0], seat)
        const wanted = relative ? info.wing.plot.offsets[i].map((n) => n / 1000) : wingOffset(plan, i)
        close(p, wanted, 0.001)
      }
      await a.snapshot('cross')
      await open(a)
      await shot(a, 'inbound')
      await a.close()
      await a.wait(() => messages.self.action === 'idle' && messages.scene.sector.orbit === 35, null, 45000)
      assert.equal(z.self.action, 'idle')
      const grid = await a.p.evaluate(() => messages.scene.entities.map((e) => [e.id, e.x, e.y, e.z]))
      for (const { pilot, x, y, z } of seats) {
        const actual = grid.find((e) => e[0] === pilot)
        assert.ok(actual)
        close(actual.slice(1), [x, y, z], 0.3)
      }
      await shot(a, 'arrival')
      console.log('PASS arrival, crew consent, no movement for observer', plan)
    },
    { states, pilotNames: names, gpu: !flat },
  )
