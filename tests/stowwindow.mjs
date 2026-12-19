// Resize by dragging real pointer handles. Verify focus and detached
// geometry survive polling, other windows, a full reload and a resize.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const state = { Docked: true, Cargo: 18, Career: { items: [0, 6, 8, ...Array(15).fill(0)] } }
await game(
  async (pilot, errors) => {
    const { p, open, close, wait, snapshot, click } = await pilot(1640, 970, 0)
    const q = (s) => p.locator(s)
    const frame = '#holdWindow'
    const select = (k) => click(frame + ' [data-frame=' + k + ']')
    const box = () => q(frame).boundingBox()
    async function drag(selector, dx, dy) {
      const b = await q(frame + ' ' + selector).boundingBox()
      assert.ok(b, selector)
      const x = b.x + b.width / 2,
        y = b.y + b.height / 2
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + dx, y + dy, { steps: 8 })
      await p.mouse.up()
    }
    async function ensure(f) {
      await p.evaluate(
        () =>
          new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      )
      const rect = await box()
      assert.ok(rect && f(rect), JSON.stringify(rect))
    }
    await p.keyboard.press('Alt+Shift+c')
    await wait(() => messages.stores?.ship[0] === 18)
    const initial = await box()
    await drag('#holdName', -600, -15)
    await ensure((r) => r.x === initial.x - 600 && r.y === initial.y - 15)
    for (const edge of ['w', 'e', 'n', 's', 'sw', 'se', 'ne', 'nw']) {
      const b = await box()
      const dx = edge.includes('w') ? -24 : edge.includes('e') ? 24 : 0
      const dy = edge.includes('n') ? -16 : edge.includes('s') ? 16 : 0
      await drag('[data-edge=' + edge + ']', dx, dy)
      await ensure(
        (r) =>
          r.x === b.x + Math.min(dx, 0) &&
          r.y === b.y + Math.min(dy, 0) &&
          r.width === b.width + Math.abs(dx) &&
          r.height === b.height + Math.abs(dy),
      )
    }
    const set = await box()
    await select('fold')
    await ensure((r) => r.height === 36)
    await select('fold')
    await ensure((r) => r.height === set.height)
    await open('market')
    await wait(() => !!document.querySelector('#quantity'))
    await p.fill('#quantity', '7')
    await ensure((r) => r.x === set.x)
    await close()
    await p.setViewportSize({ width: 390, height: 844 })
    await ensure((r) => r.width <= 390 && r.height < 844 && r.y >= 50)
    await p.setViewportSize({ width: 1640, height: 970 })
    await ensure(
      (r) => r.width === set.width && r.x === set.x && r.height === set.height && r.y === set.y,
    )
    await snapshot('geometry')
    await p.reload()
    await wait(() => messages.self?.docked && messages.brief)
    await p.keyboard.press('Alt+Shift+c')
    await wait(() => messages.stores?.ship[0] === 18)
    await ensure((r) => r.x === set.x && r.width === set.width && r.y === set.y)
    await select('reset')
    await ensure((r) => r.x === initial.x && r.width === initial.width && r.height === initial.height)
    await p.fill('#holdSearch', '蓝冰')
    await click('.hold-stack[data-item="2"]')
    await click('[data-store=move]')
    await wait(() => messages.stores.vault[2] === 8)
    await click('[data-store=reload]')
    await wait(() => messages.stores.ship[2] === 0)
    assert.equal(await q('.hold-stack.chosen').count(), 0)
    assert.ok(await q('[data-store=move]').isDisabled())
    await p.locator('#holdSearch').focus()
    await p.keyboard.press('Escape')
    assert.equal(await q('#holdSearch').inputValue(), '')
    assert.ok(await q(frame).isVisible())
    await select('close')
    assert.deepEqual(errors, [])
    console.log(
      'PASS 8 resize directions, drag, collapse, viewport and session recovery, home, no hidden transfers',
    )
  },
  { states: [state], gpu: false },
)
