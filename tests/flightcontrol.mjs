import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1440, 900)
    const { p, wait, click, close, stable, snapshot } = a
    const found = (cmd, i) =>
      '#flight-tubes [data-flight="' + cmd + '"]' + (i ? '[data-flight-id="' + i + '"]' : '')
    const probe = async (label) => {
      const m = await p.evaluate(() => {
        const r = (id) => document.querySelector(id).getBoundingClientRect()
        const area = document.querySelector('#flight-tubes')
        return {
          top: r('#flight-tubes').top,
          bottom: r('#flight-tubes').bottom,
          begin: r('#mission').bottom,
          end: r('#radio').top,
          width: r('#flight-tubes').width,
          excess: [area, ...area.querySelectorAll('div,button')]
            .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
            .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
        }
      })
      console.log(label, m)
      if (m.width) {
        assert(m.top >= m.begin + 2 && m.bottom < m.end && m.bottom <= (await p.evaluate(() => innerHeight)))
        assert.deepEqual(m.excess, [])
      }
    }
    await wait(() => messages.self?.class === 189 && !messages.self.docked)
    await wait(
      () => document.querySelectorAll('#flight-tubes:not([hidden]) [data-flight="launch"]').length === 5,
    )
    // Verify that the real pilot material receives the private signal
    // array. No application hooks or second pilot connection are used.
    await p.evaluate(() => {
      const proto = WebGL2RenderingContext.prototype
      const send = proto.uniform1fv
      window.logsOfFlight = new Set()
      proto.uniform1fv = function (location, array, ...rest) {
        if (array.length === 5 && !logsOfFlight.has(String(array))) {
          const program = this.getParameter(this.CURRENT_PROGRAM)
          if (program && this.getUniformLocation(program, 'swStatus[0]')) logsOfFlight.add(String(array))
        }
        return send.call(this, location, array, ...rest)
      }
    })
    await snapshot('ready')
    await probe('ready')
    for (let i = 1; i <= 5; i++) {
      await click(found('launch', i))
      await wait((n) => messages.wingStatus.load.tubes === n, i)
      await wait((n) => Array.from(logsOfFlight).some((v) => v.split(',')[n - 1] === '1'), i, 4000)
    }
    await wait(
      () =>
        messages.scene.entities.filter((e) => e.kind === 'drone' && e.principal === messages.self.id).length ===
        5,
    )
    const report = await p.evaluate(() => messages.wingStatus)
    assert.deepEqual(
      report.crew.map((x) => x.tube),
      [1, 2, 3, 4, 5],
    )
    assert.deepEqual(
      report.crew.map((x) => x.count),
      [6, 6, 6, 12, 6],
    )
    assert(report.crew.every((x) => x.platform === report.crew[0].platform && x.gap > 0.5))
    await p.mouse.move(8, 3)
    await p.waitForTimeout(1300)
    await wait(() => logsOfFlight.has('0.25,0.25,0.25,0.25,0.25'), null, 6000)
    await snapshot('sortie')
    await probe('sortie')
    await click(found('watch', 4))
    await wait(() => document.querySelector('canvas[data-squadron="12"]'))
    await p.waitForTimeout(2200)
    await snapshot('follow')
    const threats = await p.evaluate(async () => {
      const { contactPressure } = await import('/mandate.js')
      const state = { id: messages.self.id, features: { justice: true }, scene: messages.scene }
      const active = messages.scene.entities.filter((e) => e.kind === 'drone' && e.principal === state.id)
      const hostile = {
        ...active[0],
        id: 'other-drone',
        principal: 'other',
        target: state.id,
        action: 'attack',
      }
      return [
        active.length,
        active.filter((e) => contactPressure(state, e)).length,
        contactPressure(state, hostile),
      ]
    })
    assert.deepEqual(threats, [5, 0, 'chase'])
    await click(found('fold'))
    await wait(() => !document.querySelector('.sqctrl-row'))
    await click(found('fold'))
    await wait(() => document.querySelectorAll('.sqctrl-row').length === 5)
    await click(found('orders', 2))
    await wait(() => document.querySelectorAll('.ct-tubes button').length === 5)
    await wait(() => document.querySelector('[data-key="sortie-2"][aria-pressed="true"]'))
    await stable('deck')
    for (const width of [1024, 805, 390, 320]) {
      await p.setViewportSize({ width, height: 820 })
      await p.waitForTimeout(290)
      await stable('deck-' + width)
    }
    await p.setViewportSize({ width: 1440, height: 900 })
    await p.waitForTimeout(450)
    await close()
    await wait(() => document.querySelectorAll('#flight-tubes:not([hidden]) .sqctrl-row').length === 5)
    await click(found('recall', 5))
    await wait(() => messages.wingStatus?.crew[4].order === 'recall')
    await click(found('all'))
    await wait(() => messages.wingStatus?.crew.some((u) => u.returnStage === 'approach'))
    await wait(() => Array.from(logsOfFlight).some((v) => v.includes('-1')), null, 4500)
    await snapshot('recover')
    await wait(() => messages.wingStatus?.load.tubes === 0, null, 66000)
    await wait(() =>
      messages.scene.entities.every((e) => e.kind !== 'drone' || e.principal !== messages.self.id),
    )
    await wait(() => logsOfFlight.has('0,0,0,0,0'), null, 5000)
    console.log('Private launch signals', await p.evaluate(() => [...logsOfFlight]))
    await snapshot('landed')
    assert(await p.evaluate(() => messages.wingStatus.crew.some((u) => u.rest > messages.wingStatus.at)))
    assert.deepEqual(errors, [])
    console.log('PASS SC-74 all five galleries, 36 members, 12 in view, command and recovery')
  },
  await chartworld('galleries'),
)
