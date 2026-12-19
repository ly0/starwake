// Drive both stock locations through visible controls on a disposable server.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const touch = process.argv.includes('--touch')
const flat = process.argv.includes('--flat')
const items = [0, 8, 24, 6, 12, 0, 9, 0, 0, 1, 0, 0, 4, 0, 3, 0, 2, 1]
const state = { Docked: true, Cargo: 18, Career: { items } }

await game(
  async (pilot, errors) => {
    const { open, p, snapshot, wait, close, tab } = await pilot(touch ? 390 : 1640, touch ? 844 : 938, 0)
    const name = touch ? 'touch' : flat ? 'canvas' : 'main'
    const q = (sel) => p.locator(sel)
    const use = async (sel, options) => (touch ? q(sel).tap(options) : q(sel).click(options))
    const tool = (s) => use('[data-store=' + s + ']')
    const base = '#holdConfirm'
    const tile = (i, side = 'ship') => `[data-bin=${side}] [data-item="${i}"]`
    const key = (k) => p.keyboard.press(k)
    const photo = (id) => snapshot('hold-' + name + '-' + id)
    const confirm = async () => use(base + ' [type=submit]')
    async function check(i, ship, vault) {
      await wait(
        ([i, ship, vault]) =>
          messages.stores?.ship[i] === ship &&
          messages.stores.vault[i] === vault &&
          (i ? messages.brief.career.items[i] : messages.self.cargo) === ship &&
          messages.exchange?.vault[i] === vault,
        [i, ship, vault],
      )
      assert.deepEqual(errors, [])
    }
    async function drag(i, { side = 'ship', shift = false, abort = false, shot = false } = {}) {
      const a = q(tile(i, side)),
        b = q('[data-bin=' + (side === 'ship' ? 'vault' : 'ship') + '] .hold-rack')
      await a.scrollIntoViewIfNeeded()
      const start = await a.boundingBox(),
        end = await b.boundingBox()
      await p.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
      if (shift) await p.keyboard.down('Shift')
      await p.mouse.down()
      await p.mouse.move(end.x + end.width * 0.6, end.y + end.height * 0.48, { steps: 12 })
      await q('.hold-over').waitFor()
      if (shot) await photo('drag')
      if (abort) await key('Escape')
      await p.mouse.up()
      if (shift) await p.keyboard.up('Shift')
      await q('#holdGhost').waitFor({ state: 'hidden' })
    }
    if (touch) await use('nav [data-page=cargo]')
    else await key('Alt+c')
    await wait(() => messages.stores && document.querySelectorAll('.hold-bin').length === 2)
    assert.equal(await q('#moveQty').inputValue(), '18')
    assert.equal(await q('.hold-stack.chosen').getAttribute('data-item'), '0')
    await photo('open')
    if (touch) {
      await q('#moveQty').fill('19')
      assert.ok(await q('[data-store=move]').isDisabled())
      await q('#moveQty').fill('5')
      await tool('move')
    } else {
      await drag(0, { abort: true })
      assert.equal(await q('#dialog').getAttribute('data-tab'), 'hold')
      assert.equal(await p.evaluate(() => messages.stores.vault[0]), 0)
      await drag(0, { shift: true, shot: true })
      await q(base + '[open]').waitFor()
      await q('#splitUnits').fill('0')
      assert.ok(await q(base + ' [type=submit]').isDisabled())
      await q('#splitUnits').fill('5')
      await photo('split')
      await key('Enter')
    }
    await check(0, 13, 5)
    if (touch) await tool('multi')
    await use(tile(1))
    await use(tile(2), touch ? {} : { modifiers: ['Control'] })
    assert.equal(await q('.hold-stack.chosen').count(), 2)
    if (touch) await tool('move')
    else {
      // The same Control press can produce both contextmenu and click.
      // A real second press on the same item must still toggle it off.
      const selected = async () => q('.hold-stack.chosen').evaluateAll(a => a.map(t => +t.dataset.item).sort())
      await use(tile(2), { modifiers: ['Control'] })
      assert.deepEqual(await selected(), [1])
      await use(tile(2), { modifiers: ['Meta'] })
      assert.deepEqual(await selected(), [1, 2])
      await use(tile(2), { modifiers: ['Meta'] })
      assert.deepEqual(await selected(), [1])
      await use(tile(2), { modifiers: ['Control'] })
      assert.deepEqual(await selected(), [1, 2])
      await drag(1)
    }
    await q(base + '[open]').waitFor()
    await photo('multiple')
    await confirm()
    await check(1, 0, 8)
    await check(2, 0, 24)
    await tool('list')
    await q('#holdSearch').fill('蓝冰')
    assert.equal(await q('.hold-stack').count(), 1)
    await use(tile(2, 'vault'))
    assert.equal(await q('#dialog').getAttribute('data-tab'), 'vault')
    await q('#moveQty').fill('7')
    await tool('move')
    await check(2, 7, 17)
    await q('#holdSearch').fill('')
    await q('#holdSort').selectOption('units')
    await photo('rows')
    if (!touch) {
      await q(tile(2, 'vault')).focus()
      await key('Shift+Enter')
      await q(base + '[open]').waitFor()
      await key('Escape')
      await q(base).waitFor({ state: 'hidden' })
      assert.equal(await q('#dialog').getAttribute('data-tab'), 'vault')
      await q(tile(2, 'vault')).focus()
      await key('Control+a')
      assert.equal(await q('.hold-stack.chosen').count(), 3)
    }
    await tool('list')
    await tab('hold')
    await photo('two')
    await close()
    await p.reload()
    await wait(() => messages.self?.docked && messages.brief)
    await open('cargo')
    await check(2, 7, 17)
    assert.equal(await q('#holdSort').inputValue(), 'units')
    assert.equal(await q('.hold-rack.hold-table').count(), 0)
    const totals = await p.evaluate(() =>
      messages.stores.ship.map((x, i) => x + messages.stores.vault[i]),
    )
    assert.deepEqual(totals, [18, ...items.slice(1)])
    console.log(
      'PASS',
      name,
      'split, cancel, multi, search, capacity, reload and total stock',
      totals.join(' '),
    )
  },
  { states: [state], gpu: !flat, touch },
)
