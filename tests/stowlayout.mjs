import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const sizes = [
  [320, 568],
  [360, 640],
  [375, 667],
  [390, 844],
  [412, 915],
  [430, 932],
  [540, 720],
  [680, 640],
  [720, 420],
  [844, 390],
  [899, 710],
  [900, 600],
  [1024, 720],
  [1030, 680],
  [1180, 710],
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1600, 900],
  [1920, 1080],
  [2560, 1440],
]
const state = {
  Docked: true,
  Cargo: 12,
  Career: { items: [0, 1, 10, 2, 0, 3, 4, 1, 0, 0, 0, 9, 12, 5, 3, 7, 0, 0] },
}
const problems = []
await game(
  async (pilot, faults) => {
    const { p, open, wait, click, snapshot } = await pilot(1640, 930, 0)
    async function check(name) {
      await p.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      )
      const errors = await p.evaluate(() => {
        const tests = []
        const dialog = document.getElementById('dialog')
        const w = document.getElementById('holdWindow')
        const b = (a) => a?.getBoundingClientRect()
        const show = (n) =>
          n?.nodeName +
          '#' +
          n?.id +
          '.' +
          n?.className +
          ' ' +
          Object.values(n?.dataset || {})
            .join(',')
            .slice(0, 40)
        for (const a of document.querySelectorAll(
          '.hold-board,.hold-head,.hold-command,.hold-info,.hold-stack,.hold-caption,.hold-tools,.hold-rack,.hold-next,.hold-amount,.hold-pair,.hold-grip,#holdWindow[open],#holdWindow .hold-seat,#dialog[open],#dialog[open] #content,#cargoDesk,.broker,.exchange-room,.tradebar,.bidask,.slipStores,.slipCargo,.lift-heading,.lift-caption,.lift-track',
        )) {
          const r = b(a)
          if (r?.width && r?.height && a.scrollWidth > a.clientWidth + 2)
            tests.push([show(a), a.scrollWidth - a.clientWidth])
        }
        if (w.open && dialog.open) {
          const m = b(w),
            n = b(dialog)
          if (
            Math.min(m.right, n.right) > Math.max(m.left, n.left) + 1 &&
            Math.min(m.bottom, n.bottom) > Math.max(m.top, n.top) + 1
          )
            tests.push(['overlap', m.top, m.bottom, n.top, n.bottom])
        }
        const seat = document.querySelector('.hold-seat')
        if (
          w.open &&
          b(seat).height > 0 &&
          seat.scrollHeight > seat.clientHeight + 2 &&
          getComputedStyle(seat).overflow === 'visible'
        )
          tests.push(['cut bottom', seat.scrollHeight - seat.clientHeight])
        if (w.open && (b(w).bottom > innerHeight || b(w).right > innerWidth || b(w).y < 0 || b(w).x < 0))
          tests.push(['window off screen'])
        const lift = document.querySelector('#liftDesk:not([hidden])')
        if (lift && !dialog.open) {
          for (const button of lift.querySelectorAll('button,input')) {
            const r = b(button)
            if (!r.width || !r.height) continue
            for (const y of [r.top + 4, r.top + r.height / 2, r.bottom - 4]) {
              const target = document.elementFromPoint(r.x + r.width / 2, y)
              if (!button.contains(target)) tests.push(['covered', show(button), show(target)])
            }
          }
        }
        return tests
      })
      if (errors.length) problems.push([name, ...errors])
    }
    await open('cargo')
    await wait(() => messages.stores && document.querySelector('.hold-stack'))
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await check('cargo-' + width)
      if ([320, 720, 900].includes(width)) await snapshot('full' + width)
    }
    await click('[data-store=detach]')
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await check('mini-' + width)
      if ([320, 720, 900].includes(width)) await snapshot('floating' + width)
    }
    await open('market')
    await wait(() => document.querySelector('#quantity'))
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await check('pair-' + width)
      if ([320, 1030].includes(width)) await snapshot('pair' + width)
    }
    await click('#dialog [data-do=close]')
    if (!process.argv.includes('--flat')) {
      await click('[data-store=lift]')
      await wait(() => document.body.classList.contains('lift-view'))
      await click('[data-store=move]')
      await wait(() => messages.stores?.vault[0] === 12)
      await p.locator('#liftDesk input').waitFor()
      await click('#holdWindow [data-frame=fold]')
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        await check('lift-' + width)
        if ([320, 720, 900].includes(width)) await snapshot('lift' + width)
      }
      await click('[data-hoist=close]')
      await click('#holdWindow [data-frame=fold]')
    }
    console.log(JSON.stringify(problems))
    assert.deepEqual(problems, [])
    assert.deepEqual(faults, [])
    console.log('PASS cargo, detached, market and replay at', sizes.length, 'viewport sizes')
  },
  { states: [state], gpu: !process.argv.includes('--flat') },
)
