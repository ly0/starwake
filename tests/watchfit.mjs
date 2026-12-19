import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { patterns, holdKey } from '../web/watchplan.js'

const sizes = [
  [1480, 920],
  [900, 540],
  [1920, 1080],
  [840, 610],
  [899, 540],
  [1180, 720],
  [1120, 664],
  [1024, 576],
  [1704, 944],
  [320, 568],
  [360, 640],
  [390, 844],
  [412, 896],
  [568, 320],
  [775, 345],
  [844, 390],
  [720, 405],
  [625, 535],
]
const plans = patterns.map((p, i) => ({
  ...p,
  name: p.name + '通用监测方案',
  fields: [...['driveSpeed', 'speedChange', 'angular', 'radial'].slice(0, 4 - i)],
  sort: 'distance',
  destination: i === 1 ? 'belts' : 'ports',
}))
const failures = []
let count = 0
const check = async (p, label, modal) => {
  const { errors, n } = await p.evaluate((modal) => {
    const root = document.querySelector(modal ? '#watch-editor' : '#overview')
    const errors = []
    let n = 0
    const rect = (e) => e.getBoundingClientRect()
    const f = rect(root)
    const report = (kind, e) => {
      errors.push([
        kind,
        e.id || e.className || e.textContent?.slice(0, 18),
        Math.round(e.scrollWidth - e.clientWidth),
      ])
    }
    if (f.left < -0.1 || f.right > innerWidth + 0.5 || f.top < -0.1 || f.bottom > innerHeight + 0.5)
      report('outside', root)
    const visible = (e) => e.checkVisibility() && e.offsetHeight > 0 && e.offsetWidth > 0
    const hit = (e) => {
      if (!visible(e) || e.disabled) return
      const r = rect(e),
        x = r.x + r.width / 2,
        y = r.y + r.height / 2
      if (!e.contains(document.elementFromPoint(x, y))) report('blocked', e)
      n++
    }
    if (modal) {
      root
        .querySelectorAll(
          '.watch-top button,footer button,#watch-pages button,.watch-name button,.watch-name input',
        )
        .forEach(hit)
    } else {
      root
        .querySelectorAll(
          '#open-watch,#watch-tabs button,#watch-fields button,#tabs button,.heading button,#commands button',
        )
        .forEach(hit)
      const unlock = root.querySelector('#locks [data-unlock]')
      if (unlock) hit(unlock)
      const tray = rect(root.querySelector('#rows'))
      // Check actual event delivery at icon, name, range and last reading.
      // The bottom contact can be partially visible while the list scrolls.
      for (const row of root.querySelectorAll('#rows [data-select],#rows [data-hop],#rows [data-scope]')) {
        const edge = root.querySelector('[data-resize="s"]')
        // The outer desktop resize grip is not part of the clickable table.
        const limit = edge && visible(edge) ? rect(edge).top : f.bottom
        const b = rect(row),
          top = Math.max(b.top, tray.top),
          bottom = Math.min(b.bottom, tray.bottom, limit)
        if (bottom - top < 8) continue
        for (const ratio of [0.055, 0.24, 0.52, 0.78, 0.94]) {
          const x = b.left + b.width * ratio
          for (const y of [top + 4, (top + bottom) * 0.5, bottom - 4]) {
            const target = document.elementFromPoint(x, y)
            if (!row.contains(target)) {
              report(
                'obstructed ' +
                  (target?.id ||
                    target?.dataset?.resize ||
                    target?.parentElement?.id ||
                    target?.tagName ||
                    'frame'),
                row,
              )
              break
            }
            n++
          }
        }
      }
      const first = root.querySelector('#rows [data-select]')
      if (first && rect(first).bottom > Math.min(f.bottom, rect(root.querySelector('#rows')).bottom) + 1)
        report('first row clipped', first)
    }
    const selectors = modal
      ? 'button,#watch-editor,.watch-main,#watch-body,#watch-shelf,#watch-preview,#watch-toggles,#watch-samples,#watch-samples [data-reading],.watch-name,#watch-pages,.watch-switch'
      : '#overview,#rows,#watch-tabs,#watch-fields,#watch-fields button,#commands,.heading button,#tabs button,.row.watch-grid,.row [data-reading],.row .range'
    for (const e of [root, ...root.querySelectorAll(selectors)]) {
      if (!visible(e) || e.matches('[data-stored],[data-plan]')) continue
      if (e.scrollWidth > e.clientWidth + 1) report('horizontal', e)
      if (e.matches('button,.watch-grid .range,.watch-grid [data-reading]') && e.scrollHeight > e.clientHeight + 2)
        report('vertical', e)
      n++
    }
    return { errors, n }
  }, modal)
  count += n
  if (errors.length) {
    console.log(label, JSON.stringify(errors.slice(0, 5)))
    failures.push(label)
  }
  return errors.length
}
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1490, 950, 0)
    await wait(() => document.querySelector('#rows [data-select=port]'))
    await p.locator('#rows [data-select=port]').click({ modifiers: ['Control'] })
    await wait(() => document.querySelector('#locks [data-locked]'))
    await p.mouse.move(35, 39)
    for (const [width, height] of sizes) {
      const label = width + '-' + height
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(220)
      if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
      const narrow = width < 840
      for (let i = 0; i < 4; i++) {
        await p.keyboard.press('Alt+' + (i + 1))
        await wait((i) => document.querySelector('#watch-tabs [aria-pressed=true]')?.dataset.plan === String(i), i)
        await p.waitForTimeout(74)
        const bad = await check(p, label + '-view-' + i, false)
        if (bad || ([320, 568, 900, 1920].includes(width) && !i))
          await snapshot('watch-fit-list-' + label + '-' + i)
      }
      await click('#open-watch')
      if (narrow) await check(p, label + '-shelf', true)
      for (const key of ['types', 'fields', 'marks', ...(narrow ? ['preview'] : [])]) {
        await click('#watch-pages [data-section=' + key + ']')
        await p.waitForTimeout(32)
        const broken = await check(p, label + '-' + key, true)
        if (broken || ([320, 568, 840, 1480].includes(width) && key === 'types'))
          await snapshot('watch-fit-' + label + '-' + key)
      }
      await p.keyboard.press('Escape')
      await wait(() => !document.querySelector('#watch-editor[open]'))
    }
    assert.deepEqual(errors, [])
    console.log('checked', count, 'across', sizes.length, 'viewport sizes')
    assert.deepEqual(failures, [])
  },
  {
    states: [{}],
    touch: true,
    prepare: (p) =>
      p.addInitScript(
        ({ holdKey, plans }) => localStorage.setItem(holdKey, JSON.stringify({ active: -1, plans })),
        { holdKey, plans },
      ),
  },
)
