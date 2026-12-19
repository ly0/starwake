import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const simple = process.argv.includes('--slim')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(simple ? 390 : 1784, simple ? 844 : 1002, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    if (simple) await p.emulateMedia({ reducedMotion: 'reduce' })
    const field = p.locator('.route-sky')
    const state = () => p.locator('#planner').evaluate((s) => s._routeState())
    const step = (op) => click('[data-solar="' + op + '"]')
    const act = (op) => click('[data-atlas-action="' + op + '"]')
    const snap = async (tag) => {
      await p.mouse.move(18, 79)
      await p.waitForTimeout(186)
      await snapshot((simple ? 'touch' : 'far') + '-' + tag)
    }
    const shown = async (id, i, base, phase) => {
      await wait(
        ([id, i, base, phase]) => {
          const s = document.querySelector('.route-sky')?.dataset
          return (
            s?.atlasId === String(id) &&
            s.atlasWay === String(i) &&
            s.atlasFrom === String(base) &&
            s.atlasPhase === phase &&
            s.atlasSpan
          )
        },
        [id, i, base, phase],
        6600,
      )
      const q = (await state()).atlas
      console.log('framed', id, i, base, phase, q?.min, q?.k)
    }
    const card = p.locator('.solar-inspector')
    const details = () => card.innerText()
    await p.keyboard.press('m')
    await click('[data-nav=scope][data-id=detail]')
    await shown(0, 34, 0, 'disc')
    const first = await details()
    assert.match(
      first,
      /曙光星系　IV-1 凝霜冰库[^]*9\.50 AU[^]*0\.894 光年[^]*信风　IV-1 凝霜冰库[^]*30\.29 AU/,
    )
    await snap('start')
    await step('pair')
    await shown(0, 34, 0, 'chord')
    await snap('both')
    if (!simple) {
      await act('peer')
      await p.waitForTimeout(125)
      const rect = await field.locator('canvas').boundingBox()
      await p.mouse.click(rect.x + 0.41 * rect.width, rect.y + 0.47 * rect.height)
      await shown(0, 34, 0, 'chord')
      assert.equal((await state()).destination, null)
      await step('pair')
      await shown(0, 34, 0, 'chord')
    }
    const old = await state()
    assert.equal(old.destination, null)
    await act('peer')
    if (!simple) {
      await p.waitForTimeout(1160)
      await snapshot('far-passage')
    }
    await shown(16, 18, 28, 'chord')
    if (simple) await field.locator('.atlas-steps').scrollIntoViewIfNeeded()
    await snap('ice')
    assert.match(await card.locator('.atlas-preview').innerText(), /预览　信风[^]*航线未变/)
    assert.equal(await p.locator('.atlas-inspector').getAttribute('data-atlas-role'), '本舰位置')
    if (!simple) {
      await p.setViewportSize({ width: 1140, height: 775 })
      await p.waitForTimeout(125)
      await shown(16, 18, 28, 'chord')
      const small = (await state()).atlas
      await p.setViewportSize({ width: 1784, height: 1002 })
      await p.waitForTimeout(160)
      await shown(16, 18, 28, 'chord')
      const large = (await state()).atlas
      assert.ok(small.k < large.k)
    }
    const beforeLane = await state()
    await click('#planner [data-nav=corridor][data-id="16"]')
    await wait(
      () =>
        !document.querySelector('.atlas-depth') &&
        document.querySelector('.link-inspect:not([hidden])'),
    )
    await click('.link-inspect [data-link=close]')
    await shown(16, 18, 28, 'chord')
    const afterLane = await state()
    for (const k of ['k', 'x', 'y', 'angle', 'tilt', 'pinned'])
      assert.ok(Math.abs(afterLane.atlas[k] - beforeLane.atlas[k]) < 1e-6, k + ' after corridor')
    assert.equal(afterLane.atlas.returning.way, 34)
    assert.match(await card.locator('.atlas-preview').innerText(), /信风/)
    assert.equal((await state()).destination, null)
    assert.equal((await state()).arrival, null)
    assert.match(await details(), /信风[^]*凝霜冰库/)
    await act('return')
    await shown(0, 34, 0, 'chord')
    const restored = await state()
    for (const k of ['angle', 'tilt', 'k', 'x', 'y'])
      assert(Math.abs(restored.atlas[k] - old.atlas[k]) < 1e-6, k)
    await act('near')
    await shown(0, 20, 34, 'chord')
    await snap('near')
    assert.match(await field.locator('.solar-name').innerText(), /9\.50 AU/)
    await act('reset')
    await shown(0, 20, 0, 'chord')
    await act('pin')
    await shown(0, 20, 20, 'disc')
    await step('list')
    await click('[data-solar-choose="34"]')
    await shown(0, 34, 20, 'disc')
    await step('pair')
    await shown(0, 34, 20, 'chord')
    await act('peer')
    await shown(16, 18, 28, 'chord')
    await step('plan')
    await shown(16, 18, 28, 'chord')
    const final = await state()
    assert.equal(final.destination, 16)
    assert.equal(final.arrival, 18)
    assert.equal(final.atlas.pinned, null)
    assert.equal(await card.locator('.atlas-preview').count(), 0)
    await snap('plan')
    assert.equal(
      await p.evaluate(() => messages.self.docked && messages.scene.sector.id === 0),
      true,
    )
    assert.deepEqual(errors, [])
    console.log('PASS selected origin, preview and return, no unintended navigation')
  },
  { states: [{ Docked: true }], gpu: !simple },
)
