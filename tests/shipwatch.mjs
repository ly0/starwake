import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const small = process.argv.includes('--phone'),
  dry = process.argv.includes('--dry')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(small ? 390 : 1760, small ? 844 : 1020, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    if (small) await p.emulateMedia({ reducedMotion: 'reduce' })
    const sky = p.locator('.route-sky')
    const data = () => sky.evaluate((s) => ({ ...s.dataset }))
    const state = () => p.locator('#planner').evaluate((n) => n._routeState())
    const shown = (k) =>
      wait((k) => document.querySelector('.route-sky')?.dataset.watchKey === k, k, 7000)
    const op = (k) => click('[data-ship-action="' + k + '"]')
    const code = (k) => click('.watch-nav [data-ship-code="' + k + '"]')
    const mode = (k) => click('[data-watch-mode="' + k + '"]')
    const shot = async (tag) => {
      await p.mouse.move(10, 60)
      if (small) await sky.scrollIntoViewIfNeeded()
      await p.waitForTimeout(small ? 190 : 780)
      const v = await data()
      console.log(
        tag,
        v.watchKey,
        v.watchId,
        v.watchWay,
        v.watchKind,
        v.watchStage,
        v.watchSource,
        v.watchX,
        v.watchY,
      )
      await snapshot((small ? 'foot-' : 'watch-') + tag)
    }
    await p.keyboard.press('m')
    await click('[data-nav=scope][data-id=detail]')
    await wait(() => document.querySelector('.route-sky')?.dataset.atlasSpan)
    await click('[data-solar=pair]')
    await wait(() => document.querySelector('.route-sky')?.dataset.atlasSpan)
    if (!small) await p.waitForTimeout(940)
    const prev = await state()
    await click('[data-nav=ships]')
    await shown('me')
    await shot('harbour')
    assert(Math.abs(+(await data()).watchRange - Math.sqrt(74)) < 0.001)
    const rows = await p.locator('.ship-roster [data-ship-code]').count()
    assert.equal(rows, 13)
    await mode('leg')
    await shot('leg')
    await mode('ship')
    await wait(
      (small) => {
        const kind = document.querySelector('.route-sky')?.dataset.watchDrawing
        return small ? kind === 'outline' || kind === 'mesh' : kind === 'mesh'
      },
      small,
      11000,
    )
    await shot('hull')
    console.log('resolved', (await data()).watchDrawing)
    await op('list')
    await shot('list')
    const line = await p.evaluate(() => messages.scene.lines.find((q) => q.b === 16).code)
    await code(line)
    await shown(line)
    await mode('auto')
    await shot('liner')
    if (!dry) {
      const first = await data()
      await wait(
        (id) => document.querySelector('.route-sky')?.dataset.watchId !== id,
        first.watchId,
        75000,
      )
      await shot('passage')
      const after = await data()
      assert.equal(after.watchKey, line)
      assert.equal(first.watchId === '0' ? 16 : 0, +after.watchId)
      assert.equal(+after.watchWay, after.watchId === '0' ? 34 : 28)
      assert.equal(after.watchStage, '4')
      await wait(
        () => document.querySelector('.route-sky')?.dataset.watchStage === '5',
        null,
        10400,
      )
      await shot('flight')
    }
    await mode('disc')
    await click('[data-nav=orient]')
    await wait(() => document.querySelector('#planner')._routeState().watch.tilt > 0.6)
    const bounds = await sky.locator('canvas').boundingBox()
    await p.mouse.move(bounds.x + bounds.width * 0.45, bounds.y + bounds.height * 0.52)
    await p.mouse.wheel(0, -162)
    await wait(() => document.querySelector('#planner')._routeState().watch.camera.zoom > 1.12)
    const view = await state()
    await op('orders')
    await p.locator('.packet-desk[data-focused="' + line + '"]').waitFor()
    await shotPacket()
    async function shotPacket() {
      await p.waitForTimeout(325)
      await snapshot((small ? 'foot-' : 'watch-') + 'schedule')
    }
    await click('[data-do=back]')
    await shown(line)
    const again = await state()
    assert.equal(again.watch.angle, view.watch.angle)
    assert.equal(again.watch.tilt, view.watch.tilt)
    if (view.watch.camera.renderKey === again.watch.camera.renderKey)
      assert.deepEqual(again.watch.camera, view.watch.camera)
    await op('back')
    await wait(() => document.querySelector('.route-sky')?.dataset.atlasSpan)
    const q = await state()
    for (const k of ['way', 'id', 'pinned', 'x', 'y', 'k', 'tilt', 'angle', 'paired'])
      assert.equal(prev.atlas[k], q.atlas[k], k)
    assert.equal(q.destination, null)
    assert.deepEqual(
      await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
      ]),
      [0, 0, 'idle'],
    )
    assert.deepEqual(errors, [])
    console.log('PASS overlay, public schedules, cargo link and return')
  },
  { states: [{ Sector: 0, Orbit: 0, X: 0, Y: 0 }], gpu: !small },
)
