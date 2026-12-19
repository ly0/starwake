import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { departure, tickText } from '../web/timetable.js'
import { arrivalLabel } from '../web/yardboard.js'
// Observe the contents submitted to the display texture, not the
// independent HTML packet button, which quotes a bookable sailing.
async function prepare(p) {
  await p.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype
    const original = proto.fillText
    window.departureScreens = []
    proto.fillText = function (...args) {
      if (this.canvas.width === 1024 && this.canvas.height === 432) {
        if (args[0] === '离港班次') {
          const sample = window.messages?.scene
          if (sample?.lines)
            window.departureScreens.push({
              tick: Math.floor(sample.sampled / 200),
              lines: sample.lines,
              text: [],
            })
        }
        window.departureScreens.at(-1)?.text.push(args[0])
      }
      return original.apply(this, args)
    }
  })
}
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1470, 871, 0)
    await wait(() => messages.self.docked && window.departureScreens.length > 0)
    await click('[data-act=bay-works]')
    await p.waitForTimeout(1320)
    await snapshot('terminal-start')
    await wait(
      () =>
        window.departureScreens.some((f) => f.text.includes('封舱')) &&
        window.departureScreens.some((f) => f.text.includes('进港')) &&
        window.departureScreens.some((f) => f.text.includes('装卸')) &&
        window.departureScreens.length > 8,
      null,
      63000,
    )
    const frames = await p.evaluate(() => window.departureScreens)
    const seen = new Set()
    for (const f of frames) {
      const expected = f.lines
        .filter((l) => l.a === 0 || l.b === 0)
        .map((l) => {
          const b = l.b === 0
          const phase =
            (((f.tick - l.epoch - (b ? l.duration : 0)) % (2 * l.duration)) + l.duration * 2) %
            (l.duration * 2)
          const next = f.tick + l.span[0] - phase + (phase >= l.span[0] ? 2 * l.duration : 0)
          const remaining = next - f.tick
          const state =
            phase < l.span[0]
              ? remaining < 5
                ? '封舱'
                : '装卸'
              : phase < l.span[0] + l.span[1]
                ? '离港'
                : phase >= 2 * l.duration - l.span[6]
                  ? '进港'
                  : '在途'
          const bookable = departure(l, 0, f.tick)
          assert.equal(bookable, next + (state === '封舱' ? 2 * l.duration : 0))
          return {
            when: next,
            row: [l.code, arrivalLabel(0, b ? l.a : l.b), state, tickText(remaining)],
          }
        })
        .sort((u, v) => u.when - v.when || u.row[0].localeCompare(v.row[0]))
        .slice(0, 3)
      assert.deepEqual(
        f.text.slice(2),
        expected.flatMap((v) => v.row),
      )
      for (const x of expected) seen.add(x.row[2])
    }
    console.log(
      'PASS',
      frames.length,
      'actual departure sheets for',
      frames.at(-1).lines.length,
      'lines',
      Array.from(seen),
    )
    await snapshot('terminal-end')
  },
  { prepare, states: [{ Docked: true }] },
)
