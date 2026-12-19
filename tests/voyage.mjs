import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { doorway, constellation, location } from '../web/lightyear.js'
import { viewingBox, getFrame, screenSpace } from '../web/voyageframe.js'
const trace = doorway(0, 34)
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1720, 980, 0)
    p.on('pageerror', (e) => console.log(e.stack?.slice(0, 460)))
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 330))
    })
    if (process.env.SW_SHORT) await p.emulateMedia({ reducedMotion: 'reduce' })
    const panel = p.locator('dialog.voyage')
    const control = (name) => click('[data-tour=' + name + ']')
    const ready = (i) =>
      wait((n) => {
        const d = document.querySelector('dialog.voyage')
        return d?.open && !d.dataset.moving && d.dataset.render && d.dataset.step === String(n)
      }, i)
    const shot = async (i) => {
      if (i !== 0) await click('[data-stage="' + i + '"]')
      await ready(i)
      await p.mouse.move(22, 17)
      await p.waitForTimeout(400)
      const log = await panel.evaluate((d) => [
        d.dataset.step,
        d.dataset.render,
        d.querySelector('h2')?.textContent,
        d.querySelector('.voyage-meter')?.innerText,
      ])
      console.log(log.join(' ').replaceAll('\n', ' / '))
      assert.equal(log[2], trace.shots[i].caption)
      assert.equal(await panel.getAttribute('data-type'), trace.shots[i].type)
      assert.equal(log[1], { site: 'mesh', orbit: 'disc' }[trace.shots[i].type] ?? 'map')
      await snapshot('voyage-' + i)
    }
    const state = () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.docked,
      ])
    await p.keyboard.press('m')
    const find = async (term) => {
      const search = p.locator('.route-find input')
      await search.fill(term)
      await search.press('Enter')
    }
    await find('信风')
    await click('[data-nav=voyage]')
    await panel.waitFor()
    assert.equal(await p.locator('[data-stage]').count(), 11)
    await panel.evaluate((d) => {
      window.lostViews = []
      const sample = () => {
        if (!d.open) return
        if (d.dataset.moving && +d.dataset.visible === 0)
          window.lostViews.push([d.dataset.step, d.querySelector('.voyage-meter').innerText])
        requestAnimationFrame(sample)
      }
      sample()
    })
    for (let i = 0; i < 11; i++) await shot(i)
    await control('cluster')
    await wait(
      () =>
        document.querySelector('dialog.voyage')?.dataset.type === 'cluster' &&
        !document.querySelector('dialog.voyage')?.dataset.moving,
    )
    await p.waitForTimeout(350)
    await snapshot('voyage-cluster-in')
    assert.equal(await panel.getAttribute('data-extent'), '48-160')
    const hitMember = async (shot, id) => {
      const b = await panel.locator('canvas').boundingBox()
      const box = viewingBox(b.width, b.height)
      const frame = screenSpace(getFrame(constellation(shot), box), box)
      const q = frame.project(location(id))
      await p.mouse.click(q.x + b.x, q.y + b.y)
    }
    await hitMember(trace.shots[10], 0)
    await wait(() => document.querySelector('dialog.voyage').dataset.extent === '16-0')
    assert.match(await panel.locator('.voyage-record').innerText(), /0\.894 光年[\s\S]*有直达门/)
    await p.mouse.move(5, 12)
    await p.waitForTimeout(350)
    await snapshot('voyage-select')
    await p.keyboard.press('c')
    await ready(10)
    await click('[data-stage="2"]')
    await ready(2)
    await control('cluster')
    await wait(
      () =>
        document.querySelector('dialog.voyage')?.dataset.type === 'cluster' &&
        !document.querySelector('dialog.voyage')?.dataset.moving,
    )
    for (const [width, height] of [
      [1720, 980],
      [390, 854],
      [320, 687],
      [740, 390],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(375)
      const overflow = await panel.evaluate((root) =>
        [
          ...root.querySelectorAll(
            '.voyage-head,.voyage-transport,.voyage-layout,.voyage-value,.voyage-record h2,.voyage-setting',
          ),
        ]
          .map((d) => [d.className, d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight])
          .filter((r) => r[1] > 1 || r[2] > 1),
      )
      assert.deepEqual(overflow, [])
      await snapshot('voyage-cluster-' + width)
    }
    await p.keyboard.press('c')
    await ready(2)
    await p.waitForTimeout(370)
    await snapshot('voyage-warp-740')
    await p.setViewportSize({ width: 390, height: 854 })
    await p.waitForTimeout(360)
    await snapshot('voyage-warp-390')
    assert.deepEqual(await state(), [0, 0, true])
    await control('exit')
    await panel.waitFor({ state: 'hidden' })
    const lost = await p.evaluate(() => window.lostViews)
    console.log('out of sight', lost.length, lost.slice(0, 3))
    assert.deepEqual(lost.slice(0, 1), [])
    console.log('PASS continuous route survey renders every stage and never leaves station')
  },
  { states: [{ Docked: true }] },
)
