import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
const shot = async (a, label, pause = 200) => {
  await a.p.mouse.move(2, 4)
  await a.p.waitForTimeout(pause)
  await a.snapshot(label)
}
const fire = async (a, mode) => a.click('[data-bp="' + mode + '"]')
const board = async (a) => {
  await a.click('#services [data-act="gunPost"]')
  await a.wait(
    () =>
      messages.self?.defenseDeck?.session &&
      document.querySelector('.bp-bay [data-item]') &&
      document.querySelector('#world').dataset.watchPost,
  )
}
const report = async (u) =>
  u.read(() => ({
    dialog: document.querySelector('#dialog[open]')?.innerText.slice(-400),
    screen: document.querySelector('#gunpost')?.innerText.slice(0, 960),
    seat: messages.self.defenseDeck,
    notice: messages.notice,
    current: messages.scene?.hazards,
    canvas: document.querySelector('#world')?.dataset,
    name: messages.scene?.entities?.map((e) => [e.name, e.kind, e.rimM]).slice(-9),
  }))
async function scenario(name, run) {
  if (process.env.SW_WALL_CASE && process.env.SW_WALL_CASE !== name) return
  const data = await chartworld(name)
  await game(
    async (pilot, errors) => {
      const [a, b] = await Promise.all([charter(pilot, 0, 1600, 1000), charter(pilot, 1, 1366, 900)])
      for (const u of [a, b])
        u.p.on('console', (msg) => {
          if (/THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(msg.text()))
            errors.push(msg.text().slice(-720))
        })
      try {
        await run(a, b, data)
        assert.deepEqual(errors, [])
        console.log('PASS', name)
      } catch (e) {
        for (const [i, u] of [a, b].entries()) {
          await u.snapshot('issue-' + name + i)
          console.error(i, JSON.stringify(await report(u)), errors.slice(-2))
        }
        throw e
      }
    },
    { ...data, serverBinary: process.env.SW_SYSTEM_SERVER, pilotNames: ['北屿', '聆潮'] },
  )
}
const release = async (a) => {
  await fire(a, 'release')
  await a.wait(() => !messages.self.defenseDeck?.session && document.querySelector('#gunpost').hidden)
}
await scenario('wall', async (a, b) => {
  await shot(a, 'port', 550)
  await board(a)
  await shot(a, 'station', 1700)
  assert.equal(await a.read(() => messages.self.defenseDeck.racks.length), 3)
  await a.p.locator('.bp-list button').filter({ hasText: '聆潮' }).click()
  await fire(a, 'lock')
  await a.wait(() => messages.self.defenseDeck.contacts.some((c) => c.left > 0))
  await shot(a, 'locking', 680)
  await a.wait(() => messages.self.defenseDeck.contacts.some((c) => c.left === 0), null, 55000)
  await shot(a, 'fixed')
  await fire(a, 'track')
  await shot(a, 'tracking', 800)
  await fire(a, 'track')
  await a.p.locator('[data-bp="rack"]').nth(1).click()
  await fire(a, 'repeat')
  await b.wait(() => !document.querySelector('#battery-warning').hidden)
  await Promise.all([shot(a, 'firing', 900), shot(b, 'incoming', 900)])
  await fire(a, 'salvo')
  await a.wait(() => document.querySelector('#world').dataset.missile === '8329', null, 3600)
  await shot(a, 'salvo', 163)
  await fire(a, 'halt')
  await a.wait(() => document.querySelector('.bp-feed').textContent.includes('HP'))
  await shot(a, 'hit', 100)
  await release(a)
})
await scenario('wallAccess', async (a, b) => {
  assert.ok(!(await b.read(() => messages.self.defenseDeck)))
  const yes = () => a.click('#checkAction [data-do=yes]')
  const turn = async (k) => {
    await a.click('.seal-board [data-do=gateTab][data-slot="' + k + '"]')
    await a.wait((k) => messages.social?.permits?.slot === k && document.querySelector('.seal-board'), k)
  }
  const submit = async (form) => {
    await a.click('.seal-board form[data-form="' + form + '"] [type=submit]')
    await yes()
  }
  const add = async (key, n) => {
    await a.click('[data-do=gateService][data-key="' + key + '"]')
    await a.p.locator('form[data-form=gateGrant] select').selectOption({ label: '港区卫队' })
    await submit('gateGrant')
    await a.wait(
      ([key, n]) => messages.social.permits?.services?.find((x) => x.key === key)?.matches?.length === n,
      [key, n],
    )
  }
  await a.open('guild')
  await a.tab('access')
  await a.wait(() => messages.social?.origin === 4 && document.querySelector('.seal-board'))
  await a.p.fill('[data-form=gateNew] input', '港区卫队')
  await submit('gateNew')
  await a.wait(() => messages.social.permits?.selected?.count === 1)
  await turn(2)
  await a.p.fill('form[data-form=gateSearch] input', '聆潮')
  await a.click('[data-form=gateSearch] [type=submit]')
  await a.wait(() => messages.social.query === '聆潮' && messages.social.permits?.entries?.length)
  await submit('gateRole')
  await a.wait(() => messages.social.permits?.selected?.count === 2)
  await turn(4)
  await a.p.fill('[data-form=gateNew] input', '舰队要港')
  await submit('gateNew')
  await a.wait(() => messages.social.permits?.selected?.count === 17)
  assert.equal(
    await a.read(
      () => messages.social.permits.services.find((x) => x.key === 'gunnery').matches?.length || 0,
    ),
    0,
  )
  await add('dock', 2)
  await add('gunnery', 1)
  await shot(a, 'grant', 650)
  await turn(5)
  await a.p.check('.seal-batch input[name=selected]')
  await submit('gateAssign')
  await a.wait(() => messages.social.permits?.selected?.uses === 1)
  await a.close()
  await b.wait(() => messages.self.defenseDeck?.post)
  await board(b)
  await a.wait(() => messages.self.defenseDeck?.watch)
  await a.click('#services [data-act=gunPost]')
  await a.wait(() => document.querySelector('#gun-relief[open]'))
  await shot(a, 'handover')
  await fire(a, 'cancel')
  assert.ok(await b.read(() => messages.self.defenseDeck.session))
  await a.click('#services [data-act=gunPost]')
  await fire(a, 'relieve')
  await a.wait(() => messages.self.defenseDeck?.session)
  await b.wait(() => !messages.self.defenseDeck?.session && document.querySelector('#gunpost').hidden)
  assert.equal(await b.read(() => messages.self.defenseDeck.stock), undefined)
  await release(a)
})
async function fit(a, label) {
  const overflow = await a.read(() =>
    [
      ...document.querySelectorAll(
        '#gunpost .bp-left,#gunpost .bp-top,#gunpost .bp-right,#gunpost .bp-buttons,#gunpost .bp-bottom,#gunpost .bp-fire,#gunpost .bp-list,#gunpost h3,#gunpost .bp-facts,#gunpost .bp-bay,#gunpost .bp-clip',
      ),
    ]
      .filter((n) => n.offsetWidth && n.scrollWidth > n.clientWidth + 2)
      .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
  )
  assert.deepEqual(overflow, [], label)
}
await scenario('wallStore', async (a, b) => {
  await a.click('#services [data-act=citadelVisit]')
  await a.wait(() => document.querySelector('#content [data-do=gunPost]'))
  await a.click('#content [data-do=gunPost]')
  await a.wait(() => messages.self.defenseDeck?.session && document.querySelector('.bp-bay [data-item]'))
  assert.equal(await b.p.locator('[data-act=gunPost]').count(), 0)
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  await a.click('.bp-bay [data-item="8326"]')
  await shot(a, 'stock')
  await fire(a, 'load')
  await a.wait(() => messages.self.defenseDeck.racks[0].loading > 0)
  assert.equal(await a.read(() => messages.self.defenseDeck.stock[8326]), 59)
  await shot(a, 'reload')
  for (const [width, height] of [
    [1366, 768],
    [1050, 764],
    [832, 700],
    [390, 844],
    [684, 397],
  ]) {
    await a.p.setViewportSize({ width, height })
    if (width === 832) await fire(a, 'mag')
    if (width === 390) {
      await shot(a, 'cargo390')
      await fit(a, 'cargo390')
      await fire(a, 'list')
    }
    await shot(a, 'width' + width)
    await fit(a, 'width' + width)
  }
  await a.p.setViewportSize({ width: 1440, height: 900 })
  await a.wait(() => !messages.self.defenseDeck.racks[0].loading)
  await fire(a, 'unload')
  await a.wait(() => messages.self.defenseDeck.stock[8326] === 125)
  await a.p.locator('[data-bp=rack]').nth(1).click()
  await a.click('.bp-bay [data-item="8330"]')
  await a.p.keyboard.press('r')
  await a.wait(() => messages.self.defenseDeck.racks[1].loading > 50000)
  await shot(a, 'bombs')
  await release(a)
  await board(a)
  assert.ok(await a.read(() => messages.self.defenseDeck.racks[1].loading > 40000))
  await release(a)
})
await scenario('wallGuard', async (a) => {
  await board(a)
  await a.p.locator('.bp-list button').filter({ hasText: '聆潮' }).click()
  await a.wait(() => document.querySelector('.bp-permit'))
  await a.p.locator('[data-bp=rack]').nth(1).click()
  await a.wait(() => document.querySelector('.bp-clip').textContent.includes('高安'))
  assert.ok(await a.p.locator('[data-bp=load]').isDisabled())
  await shot(a, 'restricted')
  await a.p.locator('[data-bp=rack]').first().click()
  await a.p.keyboard.press('l')
  await a.wait(() => messages.self.defenseDeck.contacts.some((c) => c.left > 0))
  await a.wait(() => messages.self.defenseDeck.contacts.some((c) => c.left === 0), null, 58000)
  await a.wait(() => document.querySelector('.bp-permit').textContent.includes('完全保护'))
  await shot(a, 'safety')
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  assert.ok(await a.p.locator('[data-bp=repeat]').isDisabled())
  await a.p.keyboard.press('F1')
  await a.p.waitForTimeout(640)
  assert.equal(await a.read(() => messages.self.defenseDeck.racks[0].clip.units), 9)
  await a.p.keyboard.press('Escape')
  await a.wait(() => !messages.self.defenseDeck.session)
})
if (!process.env.SW_WALL_CASE || process.env.SW_WALL_CASE === 'market')
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot, 0, 1500, 940)
      await a.shortcut('market', 'r')
      await a.input('match', '驻港火控')
      await a.wait(() => document.querySelector('.ct-lot[data-id="8330"]'))
      assert.equal(await a.p.locator('.ct-lot').count(), 13)
      await a.click('.ct-lot[data-id="8330"]')
      await a.wait(() => messages.workshop.item === 8330 && !!document.querySelector('.ct-orders'))
      await a.input('units', 3)
      await a.trade('dealer')
      await a.wait(() => messages.workshop.stock?.[8330] === 3)
      await a.set('属性')
      await a.wait(() => document.querySelector('#content').innerText.includes('波及半径'))
      await shot(a, 'market', 3200)
      const label = await a.p.locator('#content').innerText()
      assert.ok(label.includes('20,000 m') && label.includes('2,500 m/s'))
      await a.click('.ct-lot[data-id="5395"]')
      await a.wait(() => messages.workshop.item === 5395)
      await a.set('属性')
      await a.wait(() => document.querySelector('#content').innerText.includes('弹仓容积'))
      await shot(a, 'market-rack', 720)
      assert.deepEqual(errors, [])
      console.log('PASS ammunition dealer, magazine and reference cards')
    },
    { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true, Credits: 1000000000 }] },
  )
