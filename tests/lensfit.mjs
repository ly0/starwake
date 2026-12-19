// Inspect screen bounds, touch targets, modal isolation, keyboard
// navigation and the read-only instrument in both rendering backends.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const gpu = !process.argv.includes('--flat')
const views = [
  [320, 568],
  [360, 640],
  [390, 844],
  [430, 932],
  [480, 750],
  [540, 720],
  [550, 320],
  [568, 320],
  [600, 400],
  [667, 375],
  [699, 532],
  [701, 550],
  [768, 1024],
  [820, 490],
  [844, 390],
  [915, 412],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1600, 900],
  [1920, 1080],
  [2560, 1080],
]
await game(
  async (pilot) => {
    const { p, wait, snapshot } = await pilot(390, 844, 0)
    const lens = p.locator('#lens-desk')
    const tap = (sel) => p.locator(sel).first().tap({ timeout: 4500 })
    const choose = (id) => tap('#lens-desk [data-bh=' + id + ']')
    const delay = () =>
      p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
    const key = (s) => p.keyboard.press(s)
    const sample = () => lens.locator('[data-bh-read=impact]').innerText()
    const shot = (tag) => snapshot('horizon-' + (gpu ? 'gl' : 'cpu') + '-' + tag)
    const fail = []
    let checks = 0
    async function fit(set, phase) {
      for (const [width, height] of set) {
        await p.setViewportSize({ width, height })
        await delay()
        await p.waitForTimeout(90)
        const issues = await lens.evaluate((root, phase) => {
          const errs = []
          if (/NaN|undefined|Infinity/.test(root.innerText)) errs.push('text')
          const bounds = root.getBoundingClientRect()
          if (bounds.width !== innerWidth || bounds.height !== innerHeight) errs.push('coverage')
          for (const n of root.querySelectorAll(
            'main,.bh-bar,.bh-dials,.bh-science,.bh-catalog,.bh-guide,button,dd,.bh-target span,.bh-zoom,output',
          )) {
            if (n.closest('.bh-catalog') && !n.matches('.bh-catalog')) continue
            const r = n.getBoundingClientRect()
            if (!r.width) continue
            const id = n.dataset.bh || n.className || n.nodeName
            if (r.x < -1 || r.right > innerWidth + 1 || n.scrollWidth > n.clientWidth + 1)
              errs.push([id, 'overflow', r.x, r.width, n.clientWidth, n.scrollWidth])
            if (n.matches('button:enabled') && phase === 'main' && r.bottom <= innerHeight + 0.01 && r.top >= 0) {
              if (n.closest('main') && r.top < root.querySelector('header').getBoundingClientRect().bottom)
                continue
              const top = document.elementFromPoint(r.x + r.width * 0.5, r.y + r.height * 0.5)
              if (!n.contains(top)) errs.push([id, 'blocked', top?.className])
            }
          }
          const boundsOf = (sel) => root.querySelector(sel).getBoundingClientRect()
          const a = boundsOf('.bh-target'),
            b = boundsOf('.bh-colour')
          if (a.width && a.right > b.left + 0.01) errs.push(['overlay', a.right, b.left])
          const m = boundsOf('.bh-picture')
          if (m.width < 280 || m.height < 180) errs.push(['image', m.width, m.height])
          if (phase === 'clean' && (Math.abs(m.width - innerWidth) > 1 || Math.abs(m.height - innerHeight) > 1))
            errs.push('not clean')
          return errs
        }, phase)
        checks++
        if (issues.length) fail.push([phase, width, height, issues.slice(0, 7)])
        if (phase === 'main' && [320, 390, 568, 768, 844, 1280, 1920].includes(width)) await shot(width)
      }
    }
    await key('Alt+b')
    await lens.waitFor()
    const canvas = lens.locator('.bh-picture')
    assert.equal(await canvas.getAttribute('data-backend'), gpu ? 'gl' : 'canvas')
    if (gpu) await choose('pause')
    await fit(views, 'main')
    console.log('bounds', JSON.stringify(fail.slice(0, 9)))
    const subset = views.filter((_, i) => i % 3 === 0)
    await choose('guide')
    await fit(subset, 'guide')
    await key('Escape')
    await choose('list')
    await fit(subset, 'catalogue')
    const input = lens.locator('input[type=search]')
    await input.fill('zxy不存在')
    assert.equal(await lens.locator('.bh-catalog button').count(), 0)
    await input.fill('0064')
    assert.equal(await lens.locator('.bh-catalog button').count(), 1)
    await key('Enter')
    assert.equal(await lens.locator('[data-bh=list] b').innerText(), '烬海')
    await key('h')
    await fit(subset, 'clean')
    await key('Escape')
    await p.setViewportSize({ width: 390, height: 844 })
    await delay()
    await tap('button[data-band="2"]')
    assert.match(await lens.locator('.bh-probe .bh-cap strong').innerText(), /回返/)
    await choose('plus')
    await choose('zoom')
    await tap('button[data-band="0"]')
    const bounds = await canvas.boundingBox()
    await p.touchscreen.tap(Math.round(bounds.x + bounds.width * 0.5), Math.round(bounds.y + bounds.height * 0.5))
    assert(parseFloat(await sample()) < 1.2)
    await canvas.focus()
    const start = await sample()
    await key('ArrowRight')
    assert.notEqual(await sample(), start)
    await key('Space')
    await key('j')
    await key('Alt+k')
    assert(await lens.isVisible())
    assert(!(await p.locator('#dialog').isVisible()))
    await lens.locator('#bh-lat').focus()
    await key('End')
    assert.match(await lens.locator('.bh-target span').innerText(), /模拟视角/)
    await choose('reset')
    assert.match(await lens.locator('.bh-target span').innerText(), /本舰星位/)
    for (const spot of ['blue', 'red', 'shadow', 'return']) await tap('button[data-spot=' + spot + ']')
    const wave = lens.locator('.bh-wave')
    await wave.scrollIntoViewIfNeeded()
    await wave.tap()
    await wave.focus()
    const ratio = async () => Number(await wave.getAttribute('aria-valuenow'))
    const mid = await ratio()
    await key('ArrowRight')
    assert((await ratio()) > mid)
    await key('End')
    const right = await ratio()
    await key('Home')
    assert((await ratio()) < mid && right > mid)
    assert(
      Math.abs((await ratio()) - parseFloat(await lens.locator('[data-bh-read=ratio]').innerText())) < 0.00011,
    )
    assert(await lens.locator('.bh-pin').isVisible())
    await choose('measure')
    await wait(() => document.querySelector('.ps-office')?.dataset.star === '64')
    await tap('button[data-do=psHorizon]')
    await lens.waitFor()
    await choose('close')
    assert(!(await lens.isVisible()))
    await wait(() => document.querySelector('.ps-office')?.dataset.star === '64')
    const before = await p.evaluate(() => [
      messages.self.action,
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
      messages.self.credits,
      !!messages.brief.career.exposure,
    ])
    assert.deepEqual(before, ['idle', 0, 0, 28500, false])
    console.log(checks, 'sizes and states', JSON.stringify(fail.slice(0, 15)))
    assert.deepEqual(fail, [])
    console.log('PASS', gpu ? 'WebGL2' : 'Canvas', checks, 'touch, keyboard, search and sheet')
  },
  { gpu, touch: true, states: [{ Sector: 0, Orbit: 0 }] },
)
