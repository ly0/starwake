import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(900, 720, 0)
    const key = (k) => p.keyboard.press(k)
    const port = p.locator('[data-entity=port]')
    const cut = async (label) => {
      await p.mouse.move(3, 4)
      await p.waitForTimeout(450)
      await snapshot('bracket-' + label)
      const data = await port.evaluate((n) => {
        const rect = (e) => e.getBoundingClientRect()
        const point = rect(n),
          tag = n.querySelector('.tag'),
          b = rect(tag)
        const obstacles = [
          '#mission',
          '#overview',
          '#radio',
          '.vitals',
          '.viewtools',
          '.radar',
          '#equipment',
          '#incident',
          '#gateWatch',
        ]
        const collisions = obstacles.filter((s) => {
          const r = rect(document.querySelector(s))
          return (
            r.width &&
            r.height &&
            r.left < b.right &&
            r.right > b.left &&
            r.top < b.bottom &&
            r.bottom > b.top
          )
        })
        return {
          xy: [point.x, point.y],
          offset: [b.x - point.x, b.y - point.y],
          x: b.x,
          y: b.y,
          level: n.hasAttribute('data-mask'),
          collisions,
          visible: tag.checkVisibility({ visibilityProperty: true }) && b.width > 0,
          pick: tag.contains(document.elementFromPoint(b.x + b.width * 0.5, b.y + b.height * 0.5)),
          text: tag.innerText,
        }
      })
      console.log(label, JSON.stringify(data))
      assert(data.visible)
      assert.match(data.text, /岚港/)
      assert.deepEqual(data.collisions, [])
      assert(data.pick)
      return data
    }
    await port.waitFor({ state: 'visible' })
    const near = await cut('small')
    await p.setViewportSize({ width: 1500, height: 920 })
    await p.waitForTimeout(590)
    const initial = await cut('wide')
    const bar = p.locator('#overview > .heading')
    const box = await bar.boundingBox()
    await p.mouse.move(box.x + 90, box.y + 13)
    await p.mouse.down()
    await p.mouse.move(initial.xy[0] + 76, box.y + 54, { steps: 8 })
    await p.mouse.up()
    await p.waitForTimeout(350)
    const moved = await cut('shift')
    assert(moved.level)
    assert.deepEqual(initial.xy, moved.xy)
    assert.notDeepEqual(initial.offset, moved.offset)
    await port.locator('.tag').click()
    await wait(() => document.querySelector('[data-entity=port].selected'))
    await cut('selected')
    await bar.dblclick({ modifiers: ['Shift'], position: { x: 87, y: 14 } })
    await p.waitForTimeout(380)
    await cut('return')
    // Fly through clear space. A moving label at the start point is a
    // selectable target and handles a different gesture from the canvas.
    await p.mouse.move(756, 422)
    await wait(() => document.elementFromPoint(756, 422) === document.querySelector('#world'))
    await p.mouse.down()
    await p.mouse.move(821, 441, { steps: 9 })
    await p.mouse.up()
    await wait(
      (a) => Math.abs(document.querySelector('[data-entity=port]').getBoundingClientRect().x - a) > 40,
      initial.xy[0],
    )
    const looking = await cut('pan')
    assert.notDeepEqual(looking.xy, initial.xy)
    await key('r')
    await wait(
      (a) => Math.abs(document.querySelector('[data-entity=port]').getBoundingClientRect().x - a) < 4,
      initial.xy[0],
    )
    await cut('restored')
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
    console.log('PASS displaced contact still clickable, fixed projected origin, camera pan and reset')
  },
  { states: [{ Sector: 0 }] },
)
