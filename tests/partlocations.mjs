// Exercise real inventory and the UI counters separately from the plans they fund.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, copyFit, pack, bill, counts, localUnits } from '../web/fitdata.js'
import { libraryIDs, inspect } from '../web/fitlibrary.js'
import { herePort } from '../web/galaxy.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

function checkSources() {
  const active = starter({ catalog })
  active.slots[17] = 36 + 128
  active.slots[24] = 47
  const other = starter({ catalog }, 4)
  other.slots[17] = 36
  other.slots[18] = 112
  const equipment = {
    ships: [pack(active), '', '', '', pack(other)],
    paid: [1 << 17, 0, 0, 0, (1 << 17) | (1 << 18)],
    cargo: [],
  }
  equipment.cargo[36] = 3
  const ranks = catalog.skills.map(() => 5)
  const s = {
    catalog,
    scene: { sector: { id: 0 } },
    features: { equipment: true, equipmentMarket: true },
    self: { fit: 0, docked: true, cargo: 0, blueprints: 1, credits: 90000 },
    brief: {
      career: {
        ranks,
        active: 0,
        owned: 17,
        installed: catalog.hulls.map(() => Array(6).fill(0)),
        devices: 1 << 5,
        equipment,
      },
    },
  }
  s.brief.partsPort = herePort(s) + 1
  const test = (plan) => {
    const q = bill(s, plan, { issues: [], hold: 120 })
    const w = { plan, q, fig: { counts: counts(plan) }, rank: ranks }
    const v = { find: '', band: -1, focus: 0, sim: true }
    const cell = (part) => inspect(s, { ...v, part }, w, true)
    const ids = (filter) => libraryIDs(s, { ...v, ...filter }, w).sort((a, b) => a - b)
    return { q, cell, ids }
  }
  const draft = copyFit(active)
  draft.slots[18] = 36
  const atHome = test(draft)
  assert.deepEqual(atHome.ids({ mounted: true }), [21, 27, 32, 33, 36, 47])
  assert.deepEqual(atHome.ids({ hangar: true }), [])
  assert.equal(atHome.q.hangar.length, 0)
  assert.equal(atHome.q.stock[36], 1)
  assert.equal(atHome.q.stock[112], 0)
  assert.equal(atHome.q.stock[47], 1)
  assert.equal(atHome.q.stock[21], Infinity)
  assert.equal(atHome.q.total, 2350)
  assert.match(atHome.cell(36), /已装 1 · 机库 0/)
  assert.match(atHome.cell(36), /试装 2 · 缺 1/)
  assert.match(atHome.cell(5), /旧许可 1/)
  assert.match(atHome.cell(21), /标配/)
  assert.match(atHome.cell(47), /拆卸时摧毁/)
  assert.doesNotMatch(atHome.cell(112), /已装 1/)
  assert.match(test(other).cell(112), /望潮 · 已装 1 · 机库 0/)
  assert.equal(test(other).q.stock[36], 1)
  assert.equal(test(other).q.stock[112], 1)
  s.brief.parts = []
  s.brief.parts[36] = 1
  s.brief.parts[112] = 3
  const funded = test(draft)
  assert.deepEqual(funded.ids({ hangar: true }), [36, 112])
  assert.deepEqual(funded.ids({ hangar: true, mounted: true }), [36])
  assert.equal(funded.q.total, 0)
  assert.match(funded.cell(36), /试装 2 · 已备齐/)
  assert.match(funded.cell(36), /已装 1 · 机库 1/)
  const unowned = test(starter({ catalog }, 1))
  assert.deepEqual(unowned.ids({ mounted: true }), [])
  assert.equal(unowned.q.stock[36], 1)
  s.brief.parts[36] = 9
  s.brief.partsPort++
  assert.deepEqual(localUnits(s), [])
  assert.equal(test(draft).q.hangar, null)
  assert.match(test(draft).cell(36), /正在同步本港机库/)
  s.brief.partsPort--
  s.self.docked = false
  const sailing = test(draft)
  assert.deepEqual(sailing.ids({ hangar: true }), [])
  assert.match(sailing.cell(36), /已装 1 · 机库 —/)
  assert.match(sailing.cell(36), /停靠后核对本港机库/)
  assert.match(sailing.cell(36), /试装 2 · 待核对/)
  assert.equal(sailing.q.stock[36], 1)
  console.log(
    'PASS offline, rigs, older rights, civilian fit, cargo, other hulls, missing snapshot and in-flight',
  )
}
checkSources()

const touch = process.env.SW_TOUCH === '1'
const plan = starter({ catalog })
const states = [{ Docked: true, Career: { equipment: { order: 1, ships: [pack(plan)] } } }]
await game(
  async (pilot, errors) => {
    const { p, click, tab, wait, close, snapshot } = await pilot(touch ? 390 : 1512, touch ? 844 : 936, 0)
    const hit = (q) => (touch ? p.locator(q).first().tap() : click(q))
    const select = '.ft-products [data-do=ftSelect][data-part="36"]'
    const add = '.ft-products [data-do=ftAdd][data-id="36"]'
    const pane = (name) => (touch ? hit('.ft-mobile [data-name=' + name + ']') : undefined)
    const yes = () => hit('#checkAction [data-do=yes]')
    const filter = (key) => hit('[data-do=ftFilter][data-name=' + key + ']')
    const shown = async (amount) => {
      const item = p.locator('.ft-library .ft-info[data-selected="36"]')
      assert.equal(await item.locator('.ft-price b').innerText(), amount)
      assert((await p.locator(select).getAttribute('title')).includes(amount))
      assert(!(await item.innerText()).includes('库存 '))
    }
    const start = await p.evaluate(() => messages.self.credits)
    const stock = async (n, bought) =>
      wait(
        ([n, money, code]) =>
          messages?.brief?.career?.equipment?.ships?.[0] === code &&
          (messages.brief.parts?.[36] || 0) === n &&
          messages.self?.credits === money,
        [n, start - 2350 * bought, pack(plan)],
      )
    const mount = async (n) => {
      await hit('.ft-submit')
      if (n === 2) assert.match(await p.locator('#checkAction').innerText(), /并行协处理器 ×1/)
      await yes()
      plan.slots[16 + n] = 36
      await stock(0, n)
      await wait(() => document.querySelector('.outfit')?.dataset.live === '1')
    }
    console.log('Buying one unit')
    await p.keyboard.press('b')
    await tab('parts')
    await wait(() => messages.parts?.item === 77)
    if (touch) await hit('.pm-mobile [data-key=catalog]')
    await hit('.pm-part[data-id="101"]')
    await wait(() => messages.parts?.item === 101)
    await hit('.pm-tabs [data-key=trial]')
    const hardpoint = (i) => hit('.pm-seat [data-i="' + i + '"]')
    const defaultSlot = async () => {
      assert.equal(await p.locator('.pm-seat .active').innerText(), '高槽 2')
      const details = await p.locator('.pm-body').innerText()
      assert.match(details, /替换 民用采矿激光器/)
      assert.doesNotMatch(details, /炮台挂点不足/)
    }
    await defaultSlot()
    await snapshot('replacement')
    await hardpoint(2)
    assert.match(await p.locator('.pm-body').innerText(), /炮台挂点不足/)
    await snapshot('blocked-mount')
    await hardpoint(1)
    await defaultSlot()
    await hit('.pm-body [data-do=pmFit]')
    const substitute = copyFit(plan)
    substitute.slots[1] = 101
    await wait((code) => document.querySelector('.outfit')?.dataset.code === code, pack(substitute))
    assert(await p.locator('.ft-submit').isDisabled())
    await stock(0, 0)
    if (await p.locator('.ft-dismiss').isVisible()) await hit('.ft-dismiss')
    await hit('#window [data-do=back]')
    await wait(() => messages.parts?.item === 101 && document.querySelector('.pm-seat'))
    if (touch) await hit('.pm-mobile [data-key=catalog]')
    console.log('PASS constrained turret suggestion, explicit empty slot, same draft, no purchase')
    await hit('.pm-part[data-id="36"]')
    await wait(() => messages.parts?.item === 36)
    if (touch) await hit('.pm-mobile [data-key=trade]')
    await hit('.pm-terminal [data-mode=buy]')
    await yes()
    await stock(1, 1)
    await close()
    await p.keyboard.press('Alt+f')
    await pane('browser')
    await hit('[data-do=ftAdvanced]')
    await filter('hangar')
    await hit(select)
    await shown('已装 0 · 机库 1')
    await filter('mounted')
    assert.equal(await p.locator(select).count(), 0)
    await hit('[data-do=ftClear]')
    await hit(add)
    await pane('browser')
    await shown('已装 0 · 机库 1')
    assert.match(await p.locator('.ft-one').innerText(), /试装 1 · 已备齐/)
    await pane('desk')
    await mount(1)
    console.log('Using existing unit with no additional charge')
    await pane('browser')
    await filter('mounted')
    await hit(select)
    await shown('已装 1 · 机库 0')
    await snapshot('installed')
    await hit(add)
    await pane('browser')
    await shown('已装 1 · 机库 0')
    assert.match(await p.locator('.ft-one').innerText(), /试装 2 · 缺 1/)
    assert(!(await p.locator(select + ' .ft-source').evaluate((el) => el.classList.contains('owned'))))
    // Verify the visible shortage and action row even with advanced filters expanded.
    for (const [width, height] of touch
      ? [
          [320, 568],
          [568, 320],
          [667, 375],
          [844, 390],
          [390, 844],
        ]
      : [
          [1220, 778],
          [1512, 936],
        ]) {
      await p.setViewportSize({ width, height })
      await p.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      )
      const issues = await p.evaluate(() => {
        const failures = []
        for (const selector of [
          '.ft-info .ft-price b',
          '.ft-info .ft-one strong',
          '.ft-library [data-do=ftMarket]',
          '[data-do=ftFilter][data-name=mounted]',
        ]) {
          const e = document.querySelector(selector)
          const b = e.getBoundingClientRect()
          if (
            !b.width ||
            !b.height ||
            !e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))
          )
            failures.push(selector)
        }
        for (const e of document.querySelectorAll(
          '.ft-library,.ft-filters,.ft-info .ft-line,.ft-price,.ft-footer',
        )) {
          if (e.scrollWidth > e.clientWidth + 1) failures.push(e.className)
        }
        return failures
      })
      assert.deepEqual(issues, [], width + 'x' + height)
      if (width === 667 || width === 320 || width === 1512) await snapshot('draft-' + width)
    }
    await hit('.ft-library .ft-name')
    const detail = await p.locator('.ft-pop .ft-supply').innerText()
    assert.match(detail, /已装 1 · 机库 0/)
    assert.match(detail, /试装 2 · 缺 1/)
    assert.equal(await p.locator('.ft-pop .ft-price b').innerText(), '2,350 CR')
    await stock(0, 1)
    await snapshot('shortage')
    await hit('.ft-pop [data-do=ftDismiss]')
    await pane('desk')
    await mount(2)
    console.log('Buying exactly one more unit')
    const slot = p.locator('.ft-socket[data-pos="18"]')
    if (touch) await slot.tap()
    else await slot.click({ button: 'right' })
    await hit('.ft-pop [data-do=ftRemove]')
    await hit('.ft-submit')
    await yes()
    plan.slots[18] = 0
    await stock(1, 2)
    await p.reload()
    await wait(() => !!window.messages?.self && !!window.messages?.brief?.career?.equipment)
    await stock(1, 2)
    await p.keyboard.press('Alt+f')
    await pane('browser')
    await hit('[data-do=ftAdvanced]')
    await filter('mounted')
    await filter('hangar')
    assert.equal(await p.locator('.ft-products .ft-part').count(), 1)
    await hit(select)
    await shown('已装 1 · 机库 1')
    await snapshot('both')
    assert.deepEqual(errors, [])
    console.log(
      'PASS market purchase → mount → second unit → unmount → reload, both source filters and balances',
    )
  },
  { states, touch, gpu: process.env.SW_GPU === '1' },
)
