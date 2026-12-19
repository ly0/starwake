import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
const scene = await chartworld('substation')
scene.pilotNames = ['秦望']
await game(async (pilot, errors) => {
  const a = await charter(pilot, 0, 1600, 1000)
  const { p, peek, wait, snapshot, input, pick, hit, quote, sign, trade } = a
  const dispatch = async () => (await peek()).pages.stead
  const inspect = async (name) => {
    await p.waitForFunction(() => !document.querySelector('#panelNotice > div'))
    await p.waitForTimeout(350)
    await snapshot(name)
    const failures = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.ct-window,.ct-sheet,.ct-top,.dispatch,.dispatch-grid,.dispatch-grid .ct-card,.dispatch-console .ct-choice,.dispatch-row,.dispatch-meter,.dispatch-state,.dispatch-store,.dispatch-refill',
        ),
      ]
        .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 3)
        .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
    )
    assert.deepEqual(failures, [], name)
  }
  await a.shortcut('stead', 'o')
  const site = (await dispatch()).list.find((d) => d.item === 5129)
  assert(site?.admin)
  await p.click('[data-cmd=choosePost][data-site="' + site.id + '"]')
  await wait((q) => messages.workshop.pages.stead.current?.id === q, site.id)
  await hit('postTab', '供能调度')
  await p.waitForSelector('[data-service="5128"]')
  const x = await dispatch()
  assert.equal(x.budget.active, 1)
  assert(x.budget.installed > x.budget.potential)
  assert.equal(x.locker[7084], 1155)
  assert.equal(await p.locator('[data-upgrade]').count(), 11)
  await inspect('01-substation')
  for (const width of [1024, 768, 390]) {
    await p.setViewportSize({ width, height: 852 })
    await inspect('width-' + width)
  }
  await p.click('[data-upgrade="5109"]')
  await p.waitForSelector('[data-service="5109"]')
  await wait(
    () => document.querySelector('[data-service="5109"]').getBoundingClientRect().bottom < innerHeight,
  )
  await inspect('mobile-controls')
  await hit('dispatchBack')
  await wait(
    () => document.querySelector('[data-upgrade="5109"]').getBoundingClientRect().bottom < innerHeight,
  )
  await p.setViewportSize({ width: 1600, height: 1000 })
  await p.locator('.ct-window').evaluate((e) => e.scrollTo(0, 0))
  const choose = async (id) => {
    await p.click('[data-upgrade="' + id + '"]')
    await p.waitForSelector('[data-service="' + id + '"]')
  }
  await choose(5082)
  await trade('yardPrioritize', '上移')
  assert.equal((await dispatch()).settings.parts[0].item, 5082)
  const approve = await quote('yardEnable')
  assert(approve.key && !approve.blocked)
  assert.match(approve.warning, /重工网/)
  await inspect('02-displacement')
  await sign('yardEnable')
  let y = await dispatch()
  assert.equal(y.settings.parts[0].on, true)
  assert.equal(y.settings.parts[1].cut, 'priority')
  assert.equal(y.locker[7084], 1155)
  await choose(5128)
  await inspect('03-cut')
  await choose(5082)
  const removal = await quote('yardRemove')
  assert(removal.key)
  assert.match(removal.warning, /不返还/)
  await inspect('04-destruction')
  await sign('yardRemove')
  assert.equal((await peek()).stock?.[5082] || 0, 0)
  await hit('postTab', '管理储罐')
  await input('storeLots', 3500)
  await trade('yardKeep')
  assert.equal((await dispatch()).locker[7084], 4655)
  // Top up with the remaining stock. The heavy upgrade is still 610 short.
  await input('storeLots', 40)
  await trade('yardKeep')
  assert.equal((await dispatch()).locker[7084], 4695)
  await hit('postTab', '装配与供能')
  await choose(5128)
  const short = await quote('yardEnable')
  assert.match(short.blocked, /610/)
  await hit('abort')
  await choose(5128)
  await pick('part:select', 5066)
  await wait(() => messages.workshop?.item === 5066)
  await inspect('05-install')
  await trade('yardFit')
  await p.waitForSelector('[data-service="5066"]')
  await trade('yardPrioritize', '置顶')
  const charge = await quote('yardEnable')
  assert.match(charge.warning, /1770/)
  await sign('yardEnable')
  y = await dispatch()
  assert.equal(y.budget.active, 1)
  assert.equal(y.locker[7084], 2925)
  assert.equal(y.budget.burn[7084], 8)
  assert.equal(y.budget.labor - y.budget.local, 5000)
  await inspect('06-people')
  await pick('part:select', 5063)
  await wait(() => messages.workshop?.item === 5063)
  assert(await a.qFor('yardFit').isDisabled())
  await choose(5066)
  await trade('yardDisable')
  await trade('yardPrioritize', '置底')
  assert.equal((await dispatch()).settings.parts.at(-1).item, 5066)
  await trade('yardPrioritize', '上移')
  assert.equal((await dispatch()).settings.parts.at(-2).item, 5066)
  await trade('yardPrioritize', '下移')
  assert.equal((await dispatch()).settings.parts.at(-1).item, 5066)
  assert.deepEqual(errors, [])
  console.log(
    'PASS 11 upgrades, shared reagents, priority, four directions, dispatch, activation, conflict, no refund, 4 viewport sizes',
    x.budget.power,
    x.budget.labor,
  )
}, scene)
