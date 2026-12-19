import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey } from '../web/galaxy.js'
async function inspect(pilot, errors) {
  const { p, click, wait, snapshot } = await pilot(1460, 860, 0)
  const key = (k) => p.keyboard.press(k)
  const menu = p.locator('#context')
  const scope = p.locator('#observatory')
  const prepare = async (selector, available) => {
    await p.locator('#rows ' + selector).click({ button: 'right' })
    await menu.waitFor({ state: 'visible' })
    const op = menu.locator('[data-flyto=observe]')
    assert.equal(await op.isVisible(), available)
    if (!available) {
      await p.mouse.click(577, 459)
      return
    }
    await op.scrollIntoViewIfNeeded()
    const box = await menu.boundingBox()
    const view = p.viewportSize()
    assert(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width < view.width &&
        box.y + box.height < view.height,
    )
    return op
  }
  const observe = async (selector, i, name) => {
    const b = await prepare(selector, true)
    if (name === 'gate') await snapshot('beacon-menu')
    await b.click()
    await wait(
      (i) =>
        document.querySelector(
          '#observatory[open]:not([data-focusing]) .ob-acquire[data-focus=normal]',
        ) && document.querySelector('#observatory').dataset.object === 'w' + i,
      i,
    )
    await p.waitForTimeout(390)
    const status = await scope.evaluate((e) => [
      e.dataset.observer,
      e.dataset.system,
      e.dataset.way,
      e.dataset.object,
      e.querySelector('.ob-id h3').textContent,
      e.querySelector('.ob-status').textContent,
    ])
    console.log(name, status)
    assert.deepEqual(status, [
      'ship',
      '0',
      '0',
      'w' + i,
      i === 34 ? '11.55 AU' : '179,316 km',
      i === 34 ? '视线通畅' : '完全遮挡',
    ])
    assert.equal(await menu.isVisible(), false)
    await snapshot('beacon-' + name)
    await key('Escape')
    await scope.waitFor({ state: 'hidden' })
  }
  await observe('[data-hop="' + gateKey(0, 16) + '"]', 34, 'gate')
  await click('#tabs [data-filter=system]')
  await click('[data-directory="1"]')
  await observe('[data-address="18"]', 18, 'hidden')
  await prepare('[data-address="0"]', false)
  await click('[data-directory="2"]')
  await prepare('[data-address="18"]', false)
  await p.setViewportSize({ width: 640, height: 414 })
  // The media query change is delivered after setViewportSize. Let the
  // narrow HUD fold its trays before expanding this one for selection.
  await wait(() => document.querySelector('#overview')?.classList.contains('collapsed'))
  await click('[data-act=collapseList]')
  await click('[data-directory="0"]')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await observe('[data-address="16"]', 34, 'compact')
  assert.deepEqual(
    await p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
      messages.self.action,
      !!messages.brief.career.travel,
    ]),
    [0, 0, 'idle', false],
  )
  assert.deepEqual(errors, [])
}
await game(inspect, { gpu: !process.argv.includes('--flat'), states: [{ Sector: 0 }] })
console.log('PASS overview menu, station, gate, moon distinction, no travel')
