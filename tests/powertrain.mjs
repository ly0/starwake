import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { board, scenario, shot, fire, release, fit } from './watchbench.mjs'

const clean =
  /NaN|Infinity|undefined|cpuFactor|flightSpeedPct|flightTimePct|applicationPct|cloudPct|cellTime/
const see = async (a) => {
  const issues = await a.read(() =>
    Array.from(
      document.querySelectorAll(
        '.pw-review,.pw-review table,.pw-active,.pw-installed,.pw-summary,.pw-device,.pw-limit,.optic-preview,.optic-console,.ct-sheet',
      ),
    )
      .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
  )
  assert.deepEqual(issues, [])
}

await scenario('trimDock', async (a) => {
  await a.shortcut('stead', 'o')
  await a.wait(() => messages.workshop?.pages?.stead?.current?.admin)
  await a.hit('postTab', '装配')
  const pick = async (id) => {
    await a.pick('part:select', id)
    await a.p.waitForSelector('[data-engineering="' + id + '"]')
    const read = await a.p.locator('[data-engineering]').innerText()
    assert.doesNotMatch(read, clean)
    return read
  }
  const projected = async (action = 'yardFit') => {
    const q = await a.quote(action, action === 'yardFit' ? '装配' : 0)
    assert.ok(q.key && !q.blocked, q.blocked)
    assert.ok(q.plant?.before && q.plant?.after)
    await a.p.waitForSelector('.pw-review table')
    await see(a)
    assert.doesNotMatch(await a.p.locator('.pw-review').innerText(), clean)
    return q.plant
  }
  const sign = async (x, k = 'yardFit') => {
    const { pages } = await a.sign(k)
    const live = pages.stead.stats
    assert.deepEqual(live.fire, x.after.fire)
    assert.deepEqual(
      live.plant,
      Object.fromEntries(Object.entries(x.after).filter(([k]) => k !== 'fire')),
    )
  }
  await a.hit('postSlot', '低槽')
  assert.match(await pick(5370), /CPU 输出[\s\S]*\+10%/)
  let terms = await projected()
  assert.equal(terms.after.cap, 60500)
  assert.equal(terms.before.cap, 55000)
  await a.stable('silicon')
  await sign(terms)
  await pick(5387)
  terms = await projected()
  assert.equal(terms.after.armor, 31050000)
  await sign(terms)
  await pick(5390)
  terms = await projected()
  assert.equal(terms.after.fire.trim.velocity, 1.06)
  assert.equal(terms.after.fire.trim.cloud, 0.94)
  await sign(terms)
  await pick(5392)
  terms = await projected()
  assert.ok(terms.after.fire.trim.velocity > 1.1 && terms.after.fire.trim.velocity < 1.106)
  for (const [width, height] of [
    [1600, 1000],
    [1366, 768],
    [1010, 704],
    [818, 670],
    [580, 510],
    [390, 844],
  ]) {
    await a.p.setViewportSize({ width, height })
    await a.p.waitForTimeout(155)
    await see(a)
    if (width === 1600 || width === 390) await shot(a, 'preview' + width)
  }
  await a.p.setViewportSize({ width: 1600, height: 1000 })
  await sign(terms)
  await a.hit('postSlot', '中槽')
  await pick(5374)
  terms = await projected()
  assert.equal(terms.after.charge - terms.before.charge, 62500)
  await a.stable('reserve')
  await sign(terms)
  await a.hit('postSlot', '低槽')
  await pick(5389)
  await sign(await projected())
  await a.stable('fitted')
  const changeCPU = async (action) => {
    const where = await a
      .qFor(action)
      .evaluateAll((nodes) =>
        nodes.findIndex((e) => e.closest('.ct-postline')?.dataset.key === 'part-1-5370'),
      )
    assert.ok(where >= 0, action)
    await a.trade(action, where)
  }
  await changeCPU('yardDisable')
  assert.equal((await a.peek()).pages.stead.stats.cap, 55000)
  await changeCPU('yardEnable')
  assert.equal((await a.peek()).pages.stead.stats.cap, 60500)
  await changeCPU('yardRemove')
  assert.equal((await a.peek()).pages.stead.stats.cap, 55000)
  await pick(5372)
  await sign(await projected())
  assert.equal((await a.peek()).pages.stead.stats.fire.distance, 460000)
  // Remote barge, then an offline install and a cross-shelf handoff.
  // Moving the part inside the fort must neither bill another trip nor
  // consume our spare at the NPC dock.
  const anchor = await a.peek()
  const switchBin = async (key, label) => {
    await a.hit('pickFitStore', label)
    await a.p.waitForSelector('.ct-fit-store[data-bin="' + key + '"]')
  }
  const unbolt = async (id, name) => {
    const where = await a
      .qFor('yardRemove')
      .evaluateAll(
        (nodes, id) => nodes.findIndex((e) => e.closest('.ct-postline')?.dataset.key.endsWith('-' + id)),
        id,
      )
    assert.ok(where >= 0)
    const q = await a.quote('yardRemove', where)
    assert.equal(q.fitting.name, name)
    assert.equal(q.fitting.delta, 1)
    assert.equal(q.charge, 0)
    assert.equal(q.changes, undefined)
    await a.sign('yardRemove')
  }
  await switchBin('private', '个人保管仓')
  await unbolt(5390, '个人保管仓')
  await pick(5390)
  const afterReturn = await a.peek()
  assert.equal(afterReturn.pages.stead.private[5390], 1)
  assert.equal(afterReturn.stock[5390], anchor.stock[5390])
  const order = await a.quote('yardFit', '离线安装')
  assert.equal(order.charge, 0)
  assert.equal(order.fitting.after, 0)
  assert.equal(order.fitting.delta, -1)
  await a.stable('offline-order')
  await a.sign('yardFit')
  assert.equal((await a.peek()).pages.stead.settings.parts.at(-1).on, false)
  await switchBin('shared', '公共储罐')
  await unbolt(5390, '公共储罐')
  assert.equal((await a.peek()).pages.stead.locker[5390], 1)
  const bolt = await a.trade('yardFit', '装配')
  assert.equal(bolt.balance, anchor.balance)
  assert.equal(bolt.stock[5390], anchor.stock[5390])
  assert.equal(bolt.pages.stead.locker?.[5390] || 0, 0)
  assert.equal(bolt.pages.stead.private?.[5390] || 0, 0)
  await switchBin('local', '空间站驳运')
  const remove = await a.quote('yardRemove', (await a.qFor('yardRemove').count()) - 1)
  assert.equal(remove.charge, 1000)
  assert.equal(remove.changes[5390], 1)
  await a.p.locator('#panelNotice > :visible').first().waitFor({ state: 'hidden' })
  await a.stable('dray')
  const receipt = await a.sign('yardRemove')
  assert.equal(receipt.balance, anchor.balance - 1000)
  assert.equal(receipt.stock[5390], anchor.stock[5390] + 1)
})

await scenario('trimLive', async (a) => {
  await board(a)
  const v = await a.read(() => messages.self.defenseDeck)
  const spec = v.spec
  assert.equal(spec.trim.rawRange, 507975)
  assert.equal(spec.distance, 490000)
  assert.equal(spec.trim.panels.length, 5)
  assert.equal(v.racks[1].delay, 33600)
  assert.equal(v.racks[1].volley, 3080)
  const left = () => a.p.locator('.bp-left').innerText()
  const pick = async (i) => a.p.locator('[data-bp=rack]').nth(i).click()
  await fire(a, 'optics')
  await a.p.waitForSelector('[data-trim="5390"]')
  assert.match(await left(), /490 km 上限/)
  assert.match(await left(), /507\.975 km/)
  assert.match(await left(), /爆炸半径/)
  for (const [width, height] of [
    [1600, 1000],
    [1366, 768],
    [960, 680],
    [836, 700],
    [684, 397],
    [390, 844],
  ]) {
    await a.p.setViewportSize({ width, height })
    await a.p.waitForTimeout(140)
    await fit(a, 'fit' + width)
    await see(a)
    if (width === 1600 || width === 390) await shot(a, 'devices' + width)
  }
  await a.p.setViewportSize({ width: 1600, height: 1000 })
  await a.p.keyboard.press('Escape')
  await fire(a, 'lock')
  await a.wait(() => messages.self.defenseDeck.contacts.some((e) => e.left === 0), null, 29000)
  await pick(0)
  const visor = await left()
  assert.doesNotMatch(visor, clean)
  for (const [n, d] of [
    [10500 * spec.trim.velocity, 2],
    [Math.round(105000 * spec.trim.duration) / 1000, 3],
    [100 * spec.trim.expansion, 2],
  ]) {
    const digits = n.toLocaleString('en-US', { maximumFractionDigits: d })
    assert.ok(visor.includes(digits), digits + ' ' + visor)
  }
  await shot(a, 'guidance')
  await pick(1)
  assert.match(await left(), /3,080/)
  await shot(a, 'bomb')
  await release(a)
})

if (!process.env.SW_WALL_CASE || process.env.SW_WALL_CASE === 'market')
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot, 0, 1580, 986)
      await a.shortcut('market', 'r')
      await a.input('match', '建筑工程')
      const ids = [
        5371, 5370, 5373, 5372, 5375, 5374, 5382, 5381, 5384, 5383, 5388, 5387, 5391, 5389, 5392, 5390,
      ]
      const seen = new Set()
      a.p.on('response', (r) => {
        const key = /\/art\/mill\/(53\d\d)\.bin$/.exec(r.url())
        if (key && r.ok()) seen.add(+key[1])
      })
      for (const id of ids) {
        await a.click('.ct-lot[data-id="' + id + '"]')
        await a.wait((n) => messages.workshop?.item === n, id)
        await a.set('属性')
        const attrs = await a.p.locator('#content').innerText()
        assert.doesNotMatch(attrs, clean)
        if (id === 5392) {
          assert.match(attrs, /4\.4%/)
          assert.match(attrs, /4\.5%/)
        }
        if (id === 5371) assert.match(attrs, /\+8%/)
        if (id === 5390 || id === 5387) await shot(a, 'market' + id, 680)
        await a.hit('inspectArt')
        await a.wait(
          (i) =>
            +document.querySelector('.ct-casting')?.dataset.equipment === 10000 + i &&
            document.querySelector('.ct-inspect')?.textContent.includes('拆分组件'),
          id,
        )
        const segments = a.p.locator('.ct-inspect .ct-segments .btn')
        assert.ok((await segments.count()) >= 3)
        if ([5370, 5372, 5383, 5387, 5389, 5390].includes(id)) await shot(a, 'mounted' + id, 540)
        await a.set('拆分组件')
        await a.wait(() => document.querySelector('.ct-casting')?.dataset.explode === '1')
        await segments.last().click()
        await a.set('单独显示')
        await a.wait(() => document.querySelector('.ct-casting')?.dataset.solo === '1')
        if (id === 5390) await shot(a, 'scope', 400)
        assert.ok(seen.has(id), 'missing ' + id)
        await a.set('返回商品')
      }
      await a.set('买卖')
      await a.input('units', 1)
      await a.trade('dealer')
      await a.wait(() => messages.workshop.stock?.[5390] === 1)
      assert.deepEqual(errors, [])
      console.log('PASS 16 independent engineering casts and station purchase')
    },
    { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true, Credits: 1000000 }] },
  )
