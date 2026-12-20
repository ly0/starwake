import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { board, scenario, shot, fire, release, fit } from './watchbench.mjs'
const fix = '#gun-relief.ripple-fix'
const rack = (a, index) => a.p.locator('[data-bp=rack]').nth(index).click()
const open = async (a) => {
  await fire(a, 'once')
  await a.wait(() => !!document.querySelector('#gun-relief.ripple-fix[open]'))
}
const count = async (a, n) =>
  a.wait((k) => messages.scene?.hazards?.filter((x) => x.shape === 'ripple').length === k, n)
const confirm = async (a, n = 1) => {
  await fire(a, 'authorize')
  await count(a, n)
  assert.ok(!(await a.read(() => messages.self.defenseDeck.contacts.some((q) => q.left >= 0))))
}
const verify = async (a) => {
  const spills = await a.read(() =>
    [
      ...document.querySelectorAll(
        '#gun-relief, .rip-layout, .rip-axes, .rip-sky,.rip-proceed,.rip-head',
      ),
    ]
      .filter((n) => n.offsetWidth > 0 && n.scrollWidth > n.clientWidth + 2)
      .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
  )
  assert.deepEqual(spills, [])
}
const affected = async (b, name) =>
  b.wait((k) => messages.self.waves?.in?.some((r) => r.effect === k), name, 34000)

await scenario('rippleWeb', async (a, b) => {
  await board(a)
  await fit(a, 'open')
  await shot(a, 'station')
  await open(a)
  const p = a.p
  const coords = p.locator('[data-coordinate]')
  const values = async () => coords.evaluateAll((es) => es.map((e) => Number(e.value)))
  const home = await values()
  assert.ok(Math.abs(home[2]) > 2)
  assert.ok((await p.locator('[data-risks]').innerText()).includes('聆潮'))
  await verify(a)
  await p.locator('[data-zoom]').click()
  await shot(a, 'mark')
  for (let i = 0; i < 2; i++) {
    const view = p.locator('svg[data-plane]').nth(i)
    await view.click({ position: { x: 96, y: 52 } })
    assert.notEqual((await values())[i + 1], home[i + 1])
  }
  await coords.first().fill('800')
  assert.ok(await p.locator(fix + ' [data-bp=authorize]').isDisabled())
  await shot(a, 'outside')
  await coords.first().fill('')
  assert.ok(await p.locator(fix + ' [data-bp=authorize]').isDisabled())
  await p.locator('[data-home]').click()
  assert.deepEqual(await values(), home)
  await p.keyboard.press('Escape')
  assert.equal(await p.locator(fix).count(), 0)
  assert.ok(!(await a.read(() => messages.scene.hazards?.length)))
  await open(a)
  await confirm(a)
  await b.wait(() =>
    document.querySelector('#battery-warning:not([hidden])')?.textContent.includes('停滞网幕'),
  )
  const h = await b.read(() => messages.scene.hazards.find((x) => x.shape === 'ripple'))
  assert.ok(h.fuseMS > 0 && h.fuseMS <= 20000 && !h.mark && h.radius === 10000)
  await Promise.all([shot(a, 'charging'), shot(b, 'alert')])
  await rack(a, 1)
  await open(a)
  await confirm(a, 2)
  await rack(a, 2)
  await open(a)
  await confirm(a, 3)
  await shot(a, 'triad')
  await affected(b, 'rippleWeb')
  assert.equal(await b.read(() => messages.self.waves.web), 55)
  await shot(b, 'impact', 60)
  await affected(b, 'rippleDistort')
  await affected(b, 'rippleIlluminate')
  await b.click('#ew-summary')
  await b.wait(() => document.querySelectorAll('#ew-report .ew-row[data-source]').length >= 3)
  assert.match(await b.p.locator('#ew-report').innerText(), /停滞网幕/)
  await shot(b, 'readout')
  await release(a)
  await board(a)
  assert.ok((await a.read(() => messages.self.defenseDeck.racks)).every((r) => r.next > 0))
  await fit(a, 'cooldown')
})
await scenario('rippleBubble', async (a, b) => {
  await board(a)
  await open(a)
  await confirm(a)
  await shot(a, 'bubble')
  await release(a)
  await b.wait(
    () =>
      messages.self.interdiction?.depth === 1 && document.querySelector('#field-contact:not([hidden])'),
    null,
    32000,
  )
  assert.match(await b.p.locator('#field-contact').innerText(), /10 km.*s/)
  assert.ok(await b.p.locator('[data-act=fieldSource]').isDisabled())
  const wake = await b.read(() => messages.scene.hazards.find((h) => h.shape === 'rippleField'))
  assert.ok(wake.remain > 240 && wake.remain <= 300)
  await shot(b, 'field')
  await b.click('[data-act=leaveField]')
  await b.wait(() => messages.self.action !== 'idle')
  await shot(b, 'escape')
})
await scenario('rippleDamp', async (a, b) => {
  await board(a)
  await open(a)
  for (const [width, height] of [
    [1366, 768],
    [948, 743],
    [850, 646],
    [390, 844],
    [684, 397],
  ]) {
    await a.p.setViewportSize({ width, height })
    await verify(a)
    await shot(a, 'viewport' + width)
  }
  await a.p.setViewportSize({ width: 1440, height: 920 })
  await confirm(a)
  await shot(a, 'damp')
  await affected(b, 'rippleDampen')
  await b.click('#ew-summary')
  await b.wait(() => document.querySelector('#ew-report')?.innerText.includes('遥感压制'))
  await shot(b, 'dampened')
})
await scenario('rippleDrain', async (a, b) => {
  await board(a)
  await open(a)
  await confirm(a)
  const before = await b.read(() => messages.self.energy)
  await b.wait((n) => messages.self.energy < n, before, 33000)
  await shot(b, 'drain')
})
await scenario('rippleBlind', async (a, b) => {
  await board(a)
  await open(a)
  await confirm(a)
  await affected(b, 'rippleJammer')
  assert.ok(await b.read(() => messages.self.waves.blind && messages.self.waves.jammed))
  await b.click('#ew-summary')
  await b.wait(() => document.querySelector('#ew-report')?.innerText.includes('范围阻塞期间'))
  assert.doesNotMatch(await b.p.locator('#ew-report').innerText(), /可锁定干扰源|Ctrl 锁定/)
  await shot(b, 'jammed', 1400)
})
await scenario('rippleGuard', async (a) => {
  await board(a)
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  await a.p.keyboard.press('F1')
  assert.equal(await a.p.locator(fix).count(), 0)
  await fit(a, 'protected')
  await shot(a, 'protected')
})

if (!process.env.SW_WALL_CASE || process.env.SW_WALL_CASE === 'market') {
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot, 0, 1500, 940)
      await a.shortcut('market', 'r')
      await a.input('match', '涟波投射器')
      await a.wait(() => document.querySelector('.ct-lot[data-id="5363"]'))
      assert.equal(await a.p.locator('.ct-lot').count(), 7)
      for (const [idx, hint] of [
        '全效信号半径',
        '零安与虫洞',
        '信号半径',
        '最高速度',
        '导弹飞行时间',
        '扫描分辨率',
        '各频段干扰强度',
      ].entries()) {
        const id = 5363 + idx
        await a.click('.ct-lot[data-id="' + id + '"]')
        await a.wait((n) => messages.workshop.item === n, id)
        await a.set('属性')
        const content = await a.p.locator('#content').innerText()
        assert.ok(content.includes(hint), content.slice(-940))
        assert.doesNotMatch(
          content,
          /NaN|undefined|jamPower|scramReachPct|flightPct|recastMS|single|effectMS|warningMS|secMax|filterM|neutralGJ/,
        )
        await shot(a, 'model' + id, id === 5364 ? 2450 : 1050)
      }
      await a.set('买卖')
      await a.wait(() => !!document.querySelector('.ct-orders'))
      await a.input('units', 1)
      await a.trade('dealer')
      await a.wait(() => messages.workshop.stock?.[5369] === 1)
      assert.deepEqual(errors, [])
      console.log('PASS deck projectors and dealer')
    },
    { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true, Credits: 100000000000 }] },
  )
}
