import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const widths = [
  [900, 610],
  [900, 720],
  [1024, 768],
  [1061, 740],
  [1160, 720],
  [1300, 800],
  [1450, 870],
  [1720, 950],
  [810, 650],
  [660, 740],
  [390, 844],
  [320, 650],
]
const states = [{ Sector: 0 }, { Sector: 986, Orbit: 20, X: -3.12, Y: 4.16 }]
await game(
  async (pilot, errors) => {
    let misses = [],
      tests = 0
    for (let j = 0; j < states.length; j++) {
      const { p, click, wait, snapshot } = await pilot(900, 720, j)
      p.on('pageerror', (e) => console.error(e.stack))
      const key = (k) => p.keyboard.press(k)
      const toggle = () => click('#overview [data-act=collapseList]')
      const narrow = () => p.locator('#overview').evaluate((n) => n.classList.contains('collapsed'))
      const all = '[data-filter=all]'
      const check = async (mode, width, height) => {
        const data = await p.evaluate(() => {
          const q = (s) => document.querySelector(s)
          const list = [...document.querySelectorAll('#rows .outbound,#rows .remote')]
          const cut = []
          const rect = (n) => n.getBoundingClientRect()
          for (const n of list) {
            const size = rect(n)
            for (const e of n.children) {
              const { left, right } = rect(e)
              if (
                right > size.right + 1 ||
                e.scrollWidth > e.clientWidth + 1 ||
                left < size.left - 1
              )
                cut.push([e.className, e.textContent, Math.ceil(e.scrollWidth - e.clientWidth)])
            }
          }
          const panel = q('#overview'),
            frame = rect(panel)
          const hit = [
            ...panel.querySelectorAll(
              '.heading button, #commands button,#tabs button,#directory-tabs button',
            ),
          ]
            .filter(
              (n) =>
                n.checkVisibility() &&
                rect(n).width &&
                getComputedStyle(n).pointerEvents !== 'none',
            )
            .flatMap((n) => {
              const a = rect(n),
                x = a.x + a.width * 0.5,
                y = a.y + a.height * 0.5
              if (x > innerWidth || y > innerHeight || !n.contains(document.elementFromPoint(x, y)))
                return [n.dataset.act || n.title || n.innerText]
              return []
            })
          return {
            cut,
            hit,
            count: list.length,
            outside: Math.max(0, frame.bottom - innerHeight, frame.right - innerWidth),
          }
        })
        const label = [j, mode, width, height].join('-')
        if (data.cut.length || data.hit.length || data.outside > 1)
          console.log(label, JSON.stringify(data))
        tests += data.count
        if (data.cut.length || data.hit.length || !data.count || data.outside > 1)
          misses.push(label)
        if ([900, 1061, 390, 320].includes(width) || data.cut.length)
          await snapshot('operation-' + label)
      }
      await wait(() => document.querySelector('#rows [data-scope=local]'))
      await click('#rows [data-scope=local]')
      for (const [width, height] of widths) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(315)
        if (await narrow()) await toggle()
        await check('contacts', width, height)
        await click('[data-filter=system]')
        await click('[data-directory="0"]')
        await check('gates', width, height)
        await click('[data-directory="1"]')
        await check('ports', width, height)
        await click(all)
      }
      await p.setViewportSize({ width: 1720, height: 920 })
      await p.waitForTimeout(530)
      if (await narrow()) await toggle()
      const edge = await p.locator('#overview [data-resize=w]').boundingBox()
      await p.mouse.move(edge.x + 2, edge.y + 130)
      await p.mouse.down()
      await p.mouse.move(edge.x + 147, edge.y + 130, { steps: 9 })
      await p.mouse.up()
      await p.waitForTimeout(420)
      assert.equal(Math.round((await p.locator('#overview').boundingBox()).width), 244)
      await check('custom', 1720, 920)
      await click('[data-display=density]')
      await p.waitForTimeout(270)
      await check('dense', 1720, 920)
      await snapshot('operation-custom-' + j)
      await click('[data-display=density]')
      await p
        .locator('#overview > .heading')
        .dblclick({ modifiers: ['Shift'], position: { x: 87, y: 13 } })
      await p.waitForTimeout(280)
      assert((await p.locator('#overview').boundingBox()).width > 300)
      await p.setViewportSize({ width: 900, height: 720 })
      await p.waitForTimeout(500)
      if (await narrow()) await toggle()
      await toggle()
      assert(await narrow())
      await key('t')
      await wait(() => document.body.classList.contains('tactical'))
      await snapshot('operation-tactical-' + j)
      for (const k of ['dock', 'boost', 'scanPulse', 'mine', 'repair', 'attack']) {
        await p.locator('#modules [data-act=' + k + ']').click({ trial: true, timeout: 2300 })
      }
      await key('Alt+n')
      await wait(
        () =>
          !document.body.classList.contains('tactical') &&
          !document.querySelector('#way-glass').hidden,
      )
      await key('ArrowDown')
      await p.waitForTimeout(1730)
      await snapshot('operation-align-' + j)
      await key('Escape')
      await toggle()
      await wait(() => !document.querySelector('#overview').classList.contains('collapsed'))
      assert.deepEqual(
        await p.evaluate(() => [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          messages.self.action,
          !!messages.brief.career.travel,
        ]),
        [states[j].Sector, states[j].Orbit || 0, 'idle', false],
      )
      await p.close()
    }
    console.log(
      'failed',
      misses.length,
      'of',
      states.length * (widths.length * 3 + 2),
      'samples',
      tests,
    )
    assert.deepEqual(errors, [])
    assert.deepEqual(misses, [])
    console.log('PASS station and gate overview, collapsed, tactical and remote markers')
  },
  { states },
)
