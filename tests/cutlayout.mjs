import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const flat = process.argv.includes('--flat')
const sizes = [
  [320, 568],
  [344, 756],
  [360, 640],
  [375, 812],
  [390, 844],
  [412, 915],
  [430, 932],
  [480, 750],
  [540, 720],
  [536, 300],
  [550, 320],
  [568, 320],
  [600, 400],
  [620, 375],
  [621, 373],
  [640, 360],
  [667, 375],
  [699, 532],
  [701, 550],
  [720, 405],
  [768, 1024],
  [780, 360],
  [805, 420],
  [806, 380],
  [812, 375],
  [820, 490],
  [844, 390],
  [896, 414],
  [899, 540],
  [900, 540],
  [915, 412],
  [932, 430],
  [940, 530],
  [941, 710],
  [980, 550],
  [1024, 576],
  [1024, 768],
  [1100, 640],
  [1180, 720],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1600, 900],
  [1920, 1080],
  [2440, 1380],
  [2560, 1080],
]

sizes.push([796, 370], [796, 680], [796, 681], [810, 484], [1101, 739], [1271, 800], [1440, 695])
await game(
  async (pilot, errors) => {
    const { p, open, click, snapshot, wait } = await pilot(1210, 731, 0)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await open('ship')
    await p.locator('.paneTabs [data-tab=fitting]').click()
    await p.locator('#content [data-changes]').filter({ hasText: '惯性调节鳍' }).first().click()
    await click('.inspect-drive')
    await wait(() => document.querySelector('.cutaway[data-ready="17"]'))
    await click('[data-dv="apart"]')
    const issues = []
    const read = async (k, w, h) => {
      const result = await p.evaluate(async (phase) => {
        const pane = document.querySelector('.cutaway')
        const one = (sel) => pane.querySelector(sel)
        if (innerWidth <= 795) one('[data-dv="' + phase + '"]').click()
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const bad = []
        const model = one('.dv-pane').getBoundingClientRect()
        if (phase === 'model' && (model.width < 224 || model.height < 82))
          bad.push('small ' + Math.round(model.width) + 'x' + Math.round(model.height))
        for (const el of pane.querySelectorAll(
          '.dv-head,.dv-foot,.dv-top,.dv-model,.dv-list,.dv-cuts,.dv-tools,.dv-read,.dv-flow,.dv-line,.dv-watch b,.dv-tools label, .dv-ctrl,.dv-note,.dv-cuts span,.dv-line span,button',
        )) {
          const r = el.getBoundingClientRect()
          if (!r.width) continue
          const label = el.dataset.dv || el.className || el.innerText.slice(0, 9)
          if (el.clientWidth + 1 < el.scrollWidth)
            bad.push('width ' + label + ' ' + el.clientWidth + '/' + el.scrollWidth)
          if (!el.matches('.dv-read,.dv-list,.dv-flow') && el.clientHeight + 1 < el.scrollHeight)
            bad.push('height ' + label + ' ' + el.clientHeight + '/' + el.scrollHeight)
          if (!el.matches('button') || el.closest('.dv-list,.dv-read')) continue
          if (r.left < -0.2 || r.right > innerWidth + 0.2 || r.top < -0.2 || r.bottom > innerHeight + 0.2)
            bad.push('edge ' + label)
          const impact = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          if (!el.contains(impact))
            bad.push('covered ' + label + ' by ' + (impact?.className || impact?.outerHTML.slice(0, 62)))
        }
        return bad
      }, k)
      if (result.length) {
        issues.push([w, h, k, result])
        if (issues.length <= 3) await snapshot('components-over-' + w + '-' + h + '-' + k + (flat ? '-flat' : ''))
      }
    }
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h })
      await read('model', w, h)
      if (w <= 795) await read('stats', w, h)
    }
    console.log(JSON.stringify(issues))
    assert.equal(issues.length, 0)
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      flat ? 'still' : '3D',
      sizes.length,
      'equipment breakpoints, projections and unobstructed controls',
    )
  },
  { touch: true, gpu: !flat, states: [{ Docked: true }] },
)
