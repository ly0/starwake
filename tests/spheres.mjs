import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import { show, selectUnit, check } from './systempilot.mjs'
import { launchState } from '../web/probes.js'
import { battery, capacity, chamberDevice, fitsCharge, probeDescription } from '../web/gunstock.js'
import { counterInstall } from '../web/systemrack.js'
import registry from '../internal/sim/territory.json' with { type: 'json' }

const bay = registry.articles[3129],
  seeds = registry.articles.slice(3130, 3133)
assert(!battery(bay) && chamberDevice(bay))
assert.deepEqual(
  registry.articles.filter((q) => fitsCharge(bay, q)),
  seeds,
)
assert.deepEqual(
  seeds.map((q) => capacity(bay, q)),
  [3, 3, 5],
)
assert.deepEqual(
  seeds.map((q) => q.stats.radiusM),
  [20000, 10000, 15000],
)
assert.match(probeDescription(seeds[2]), /15 km.*2 秒.*-20%.*30 秒/)
const rack = [8129],
  pack = { id: 8131, units: 3 }
const src = {
  self: { class: 52 },
  products: registry,
  scene: { sector: { id: 1090, orbit: 0 } },
  brief: {
    batteries: { hull: 52 },
    career: { equipment: { order: 51, instruments: { 52: rack } }, magazines: { 52: [pack] } },
  },
}
const key = launchState(src).key
pack.units--
assert.notEqual(launchState(src).key, key)
pack.units++
pack.id = 8130
assert.notEqual(launchState(src).key, key)
const m = { hull: 52, slots: rack, cpu: 100, usedCPU: 0, pg: 1, usedPG: 0 }
assert.match(counterInstall(src, m, bay, 1, {}).physical, /高槽 1/)
rack[0] = -8129
assert.equal(launchState(src), undefined)
assert.match(counterInstall(src, m, bay, 1, {}).physical, /高槽 1/)
rack[0] = 0
assert.match(counterInstall(src, { ...m, cpu: 99 }, bay, 0, {}).electrical, /1 tf CPU/)
assert.deepEqual(counterInstall(src, m, bay, 0, {}), {})

const filled = (a, id, n) =>
  a.wait(
    ([id, n]) => {
      const g = messages.systemReadings?.slots?.find((x) => x.slot === 0)?.gun
      const shown = document.querySelector('.sw-chamber')?.dataset
      return g?.id === id && g.units === n && Number(shown?.filled) === id && Number(shown?.units) === n
    },
    [id, n],
  )
const choose = async (a, id) => {
  await a.p.locator('select[aria-label=匹配弹药]').selectOption(String(id))
  await a.wait((num) => document.querySelector('.sw-chamber')?.dataset.ord === String(num), id)
}
const phase = (a, mode, ms = 16000) =>
  a.wait(
    (expected) => document.querySelector('#probe-bank:not([hidden])')?.dataset.phase === expected,
    mode,
    ms,
  )
const shot = '[data-act=probeShot]'
async function photo(a, label, t = 250) {
  await a.p.mouse.move(7, 8)
  await a.p.waitForTimeout(t)
  await a.snapshot(label)
}
async function flight(name, run, single = false) {
  if (process.env.SW_SPHERE_CASE && process.env.SW_SPHERE_CASE !== name) return
  const seed = await chartworld(name === 'sphereTrade' ? 'sphereDock' : name)
  await game(
    async (pilot, errors) => {
      const [a, b] = await Promise.all([
        charter(pilot, 0, 1600, 1000),
        single ? null : charter(pilot, 1, 1280, 800),
      ])
      for (const face of [a, b].filter(Boolean))
        face.p.on('console', (e) => {
          if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(e.text()))
            errors.push(e.text().slice(-240))
        })
      try {
        await run(a, b)
        assert.deepEqual(errors, [])
        console.log('PASS', name)
      } catch (err) {
        for (const [i, face] of [a, b].entries())
          if (face) {
            await face.snapshot('issue-' + name + i)
            console.error(
              name,
              i,
              await face.read(() => ({
                h: messages.self.class,
                mode: messages.self.action,
                s: messages.scene?.sector?.security,
                fit: messages.brief?.career?.equipment?.instruments?.[52]?.[0],
                pack: messages.brief?.career?.magazines?.[52]?.[0],
                w: messages.self.waves?.wash,
                units: messages.systemReadings?.slots?.[0]?.gun,
                runs: messages.self.systems?.runs,
                depth: messages.self.interdiction?.depth,
                notice: messages.notice,
                work: messages.workshop?.message,
                text: document.querySelector('#content')?.innerText?.slice(-310),
                strip: document.querySelector('#probe-bank')?.innerText,
                wave: document.querySelector('#probe-wave')?.innerText,
                fields: messages.scene?.fields?.slice(-2),
              })),
              errors.slice(0, 2),
            )
          }
        throw err
      }
    },
    { ...seed, serverBinary: process.env.SW_SYSTEM_SERVER, pilotNames: ['绘星', '追光'] },
  )
}

await flight('sphere', async (a, b) => {
  await phase(a, 'dragSeed')
  const { p } = a
  const bar = p.locator(shot)
  assert.equal(await bar.getAttribute('aria-keyshortcuts'), 'F1')
  assert.match(await bar.innerText(), /牵滞 20 km/)
  assert.equal(await bar.locator('i [data-loaded]').count(), 3)
  await p.bringToFront()
  await photo(a, 'ready')
  await p.keyboard.press('F1')
  await phase(a, 'busy')
  await Promise.all(
    [a, b].map((face) =>
      face.wait(
        () =>
          messages.self.interdiction?.depth === 1 &&
          document.querySelector('#field-contact:not([hidden])'),
      ),
    ),
  )
  const field = await b.read(() => messages.scene.fields.find((f) => f.kind === 'interdiction'))
  assert.equal(field.radius, 20000)
  assert(field.left <= 600 && field.left >= 550)
  assert.match(field.ship, /^buoy-/)
  await a.wait(() => document.querySelectorAll('#probe-bank i [data-loaded]').length === 2)
  assert.equal(await bar.locator('i [data-loaded]').count(), 2)
  await b.click('[data-act=fieldSource]')
  await b.wait(() => document.querySelector('[data-act=fieldSource][aria-pressed=true]'))
  assert.match(await b.p.locator('#field-contact').innerText(), /20 km.*s/)
  await photo(b, 'inside')
  await b.click('[data-act=leaveField]')
  await b.wait(() => messages.self.action !== 'idle')
  await phase(a, 'dragSeed')
  await a.click('[data-act=probeLoad]')
  await filled(a, 8130, 2)
  await choose(a, 8131)
  await check(a, 'narrow')
  await a.hit('gunFeed', '换弹')
  await a.wait(() => messages.self.systems?.runs?.some((r) => r.id === 8129 && r.reloading))
  const start = Date.now()
  const length = await a.read(() => messages.self.systems.runs.find((r) => r.id === 8129).length)
  assert.equal(length, 300)
  await photo(a, 'reload')
  await a.close()
  await phase(a, 'busy')
  for (const [width, height] of [
    [1920, 1080],
    [1280, 800],
    [1010, 710],
    [790, 670],
    [390, 820],
    [320, 640],
    [1600, 1000],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(175)
    if (await p.locator('#overview.collapsed').count()) await a.click('[data-act=collapseList]')
    await p.waitForTimeout(125)
    const overflow = await a.read(() =>
      Array.from(
        document.querySelectorAll('#probe-bank,#probe-bank button,#field-contact:not([hidden])'),
      )
        .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1)
        .map((e) => [e.id || e.dataset.act, e.clientWidth, e.scrollWidth]),
    )
    assert.deepEqual(overflow, [], String(width))
  }
  await phase(a, 'pinSeed', 72500)
  const elapsed = Date.now() - start
  assert(elapsed >= 56000 && elapsed < 73000, String(elapsed))
  await a.click(shot)
  await a.wait(() => messages.self.interdiction?.depth === 2)
  const fields = await a.read(() => messages.scene.fields.filter((f) => f.kind === 'interdiction'))
  assert.deepEqual(
    fields.map((f) => f.radius).sort((x, y) => x - y),
    [10000, 20000],
  )
  assert(fields.find((f) => f.radius === 10000).left >= 860)
  await photo(a, 'overlap')
  await a.wait(
    () =>
      messages.self.interdiction?.depth === 1 && messages.scene.fields?.every((f) => f.radius !== 20000),
    null,
    73500,
  )
  const left = await a.read(() => messages.scene.fields.find((f) => f.radius === 10000)?.left)
  assert(left > 480 && left < 720)
  await photo(a, 'narrowOnly')
  await b.wait(() => !messages.self.interdiction?.depth)
  console.log(
    'reload ms',
    elapsed,
    'remaining',
    left,
    'exit',
    await b.read(() => messages.self.interdiction?.margin),
  )
})

await flight(
  'sphereDock',
  async (a) => {
    await a.wait(() => messages.self.docked && messages.self.class === 52)
    await show(a)
    await a.pick('sysKind', 'sphereBay')
    await a.wait(() => document.querySelectorAll('.ss-entry').length === 1)
    await selectUnit(a, 8129)
    await a.wait(() => document.querySelector('.ss-cast [data-equipment="18129"] canvas'))
    const facts = await a.p.locator('.ss-spec').innerText()
    assert.match(facts, /高槽限装 1 件/)
    assert.match(facts, /无需武器挂点/)
    assert.match(facts, /装填 60 秒/)
    await a.set('拆解')
    await a.wait(() => document.querySelector('.ss-cast [data-explode="1"] canvas'))
    await photo(a, 'inductor', 1640)
    await a.set('合拢')
    await a.trade('rackMount')
    await a.wait(
      () =>
        messages.workshop.pages?.instruments?.slots?.includes(8129) &&
        messages.systemReadings?.slots?.some((x) => x.unit === 8129) &&
        document.querySelector('.sw-chamber'),
    )
    for (const q of seeds) {
      await choose(a, q.id)
      const size = capacity(bay, q)
      const description = await a.p.locator('.sw-ammo').innerText()
      assert.match(description, new RegExp(q.stats.radiusM / 1000 + ' km'))
      assert.doesNotMatch(description, /0 HP/)
      await a.trade('dealer')
      await a.wait(([q, n]) => messages.workshop.stock?.[q] === n, [q.id, size])
      await a.trade('load')
      await a.wait(([q, n]) => messages.systemReadings.stock?.[q] === n, [q.id, size])
      await a.hit('gunFeed', '装填')
      await filled(a, q.id, size)
      assert.equal((await a.read(() => messages.self.systems?.runs?.length)) || 0, 0)
      assert.equal(await a.qFor('rackLeave').isDisabled(), true)
      await a.p.locator('.sw-chamber').scrollIntoViewIfNeeded()
      assert.equal(
        await a.p.locator('.probe-plot [aria-current=true]').getAttribute('data-probe'),
        q.role,
      )
      assert.equal(await a.p.locator('.sw-plot').count(), 0)
      await check(a, q.role)
      await a.hit('gunFeed', '卸回货舱')
      await filled(a, 0, 0)
      await a.wait(([q, n]) => messages.systemReadings.stock?.[q] === n, [q.id, size])
    }
    await a.trade('rackLeave')
    await a.wait(() => !messages.workshop.pages.instruments.slots[0])
    assert.equal(await a.p.locator('#probe-bank').isVisible(), false)
  },
  true,
)

await flight(
  'sphereBanned',
  async (a) => {
    await phase(a, 'barred')
    const bar = a.p.locator(shot)
    assert(await bar.isDisabled())
    await a.p.keyboard.press('F1')
    await a.wait(() => messages.notice?.text?.includes('零安'))
    await a.click('[data-act=probeLoad]')
    await filled(a, 8130, 3)
    await a.wait(() => document.querySelector('.ss-control')?.innerText.includes('虫洞航区'))
    assert(await a.cmd('fire').isDisabled())
    await photo(a, 'denied')
    assert.equal(
      await a.read(() => messages.scene.fields?.some((f) => f.kind === 'interdiction') || false),
      false,
    )
  },
  true,
)

await flight('sphereWeb', async (a, b) => {
  await phase(a, 'webSeed')
  await a.click('[data-act=probeLoad]')
  await filled(a, 8132, 5)
  const control = a.p.locator('.ss-control')
  assert.match(await control.innerText(), /友军也受影响/)
  assert.match(await control.innerText(), /2 秒后命中/)
  const hit = () =>
    Promise.all(
      [a, b].map((face) =>
        face.wait(
          () =>
            messages.self.waves?.wash > 0 &&
            messages.self.waves?.web === 20 &&
            !messages.self.interdiction?.depth &&
            document.querySelector('#probe-wave[hidden]'),
        ),
      ),
    )
  await b.p.bringToFront()
  await a.hit('fire', '发射探针')
  await b.wait(() => document.querySelector('#probe-wave:not([hidden])[data-inside=yes]'))
  const countdown = await b.read(() => messages.scene.fields.find((f) => f.kind === 'stasisWave'))
  assert.equal(countdown.radius, 15000)
  assert(countdown.left > 0 && countdown.left <= 10)
  await photo(b, 'warning', 40)
  await hit()
  await b.click('#ew-summary')
  await b.wait(() => document.querySelector('#ew-report')?.innerText.includes('同类刷新'))
  await photo(b, 'pulse')
  await a.close()
  await phase(a, 'webSeed')
  const before = await b.read(() => messages.self.waves.wash)
  assert(before < 148)
  await a.click(shot)
  await b.wait(
    () => messages.self.waves?.wash > 0 && document.querySelector('#probe-wave:not([hidden])'),
  )
  await hit()
  const after = await b.read(() => messages.self.waves.wash)
  assert(after > before && after <= 150)
  assert.equal(await b.read(() => messages.self.waves.web), 20)
  await a.wait(() => document.querySelectorAll('#probe-bank i [data-loaded]').length === 3)
  await b.wait(
    () => !messages.self.waves?.wash && document.querySelector('#probe-wave[hidden]'),
    null,
    40000,
  )
  assert(!(await b.read(() => messages.self.waves?.web)))
  console.log('pulse refresh', before, after, 'cleared')
})

await flight('sphereTrade', async (a, b) => {
  for (const face of [a, b]) {
    await face.p.keyboard.press('b')
    await face.tab('desk')
    await face.p.locator('#findGoods').fill('减速探针')
    await face.p.locator('.shelf-item').filter({ hasText: '浅湾 · 减速探针' }).first().click()
    await face.arrive('market')
    await face.wait(() => messages.workshop?.item === 8132 && document.querySelector('.ct-orders'))
  }
  await a.set('属性')
  await a.wait(() => document.querySelector('.ct-market')?.innerText.includes('作用半径'))
  const print = await a.p.locator('.ct-market').innerText()
  assert.match(print, /15 km/)
  assert.match(print, /-20%/)
  await a.stable('listing')
  await a.set('买卖')
  await a.input('units', 5)
  await a.trade('dealer')
  await a.input('unitPrice', 38500)
  await a.pick('life', '90')
  await a.trade('ask')
  await a.wait(() => messages.workshop?.open?.[0]?.units === 5)
  await b.hit('refresh')
  await b.wait(() => messages.workshop.orders?.some((o) => o.price === 38500 && !o.mine))
  const start = (await b.peek()).balance
  await b.input('units', 4)
  await b.stable('ask')
  await b.trade('takeAsk')
  assert.equal((await b.peek()).stock[8132], 4)
  assert.equal((await b.peek()).balance, start - 4 * 38500)
  await a.hit('refresh')
  await a.wait(
    () => messages.workshop?.open?.[0]?.units === 1 && messages.workshop?.proceeds === 4 * 38500,
  )
  await a.trade('cancel')
  await a.trade('settle')
  assert.equal((await a.peek()).stock[8132], 1)
  await b.input('units', 4)
  await b.trade('load')
  await b.wait(() => messages.workshop.cargo?.[8132] === 4)
})
