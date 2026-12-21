import assert from 'node:assert/strict'

// A functional WebGL check. The tactical renderer is a valid deployment
// fallback, but must not silently satisfy the 3D integration suite.
export async function display(p) {
  const marker = '[data-entity=port]'
  await p.waitForSelector(marker, { state: 'visible' })
  const graphics = await p.evaluate(async () => {
    const { createShip } = await import('/ship.js')
    const ship = createShip()
    const detail = await ship.userData.detail
    const gl = document.querySelector('#world').getContext('webgl2')
    return [
      detail,
      ship.children.length,
      !!gl && !gl.isContextLost(),
      document.body.classList.contains('tactical'),
    ]
  })
  assert.deepEqual(graphics, [true, 5, true, false])
  const coords = () => p.locator(marker).boundingBox()
  // The opening shot frames the harbour. R recentres on the ship, so
  // compare two settled ship views rather than the arrival composition.
  await p.keyboard.press('r')
  await p.waitForFunction((selector) => new Promise((resolve) => {
    let last, since
    function frame(now) {
      const x = document.querySelector(selector).getBoundingClientRect().x
      if (x !== last) { last = x; since = now }
      if (now - since > 350) return resolve(true)
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }), marker)
  const port = await coords()
  await p.keyboard.press('Control+F9')
  assert.equal(await p.locator('body.cinema').count(), 1)
  assert.equal(await p.locator('.viewtools').isVisible(), false)
  await p.keyboard.press('h')
  assert.equal(await p.locator('body.clean-view').count(), 0)
  await p.mouse.move(645, 438)
  await p.mouse.down()
  await p.mouse.move(695, 456, { steps: 4 })
  await p.mouse.up()
  await p.waitForFunction(
    ({ marker, x }) => {
      const r = document.querySelector(marker).getBoundingClientRect()
      return Math.abs(r.x - x) > 45
    },
    { marker, x: port.x },
  )
  await p.keyboard.press('r')
  await p.waitForFunction(
    ({ marker, x }) => Math.abs(document.querySelector(marker).getBoundingClientRect().x - x) < 3,
    { marker, x: port.x },
  )
  await p.locator('[data-display=density]').click()
  assert.equal(await p.locator('body.dense').count(), 1)
  const header = p.locator('#overview > .heading')
  const rect = await header.boundingBox()
  await p.mouse.move(rect.x + 116, rect.y + 13)
  await p.mouse.down()
  await p.mouse.move(rect.x + 46, rect.y + 51, { steps: 5 })
  await p.mouse.up()
  const moved = await header.boundingBox()
  assert.ok(Math.abs(moved.x - rect.x + 70) < 2)
  await p.reload()
  await p.waitForSelector(marker, { state: 'visible' })
  assert.equal(await p.locator('body.dense').count(), 1)
  assert.ok(Math.abs((await header.boundingBox()).x - moved.x) < 2)
  await header.dblclick({ position: { x: 116, y: 13 }, modifiers: ['Shift'] })
  assert.ok(Math.abs((await header.boundingBox()).x - rect.x) < 2)
  await p.locator('[data-display=density]').click()
  console.log('PASS WebGL, Blender mesh, HUD toggle, 3D camera, custom panel layout, compact mode and persistence')
}
