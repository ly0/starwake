import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { gateWay } from '../web/galaxy.js'
const tests = [
  [320, 650],
  [350, 780],
  [375, 850],
  [390, 840],
  [412, 915],
  [540, 760],
  [624, 820],
  [680, 940],
  [740, 500],
  [767, 950],
  [820, 768],
  [828, 850],
  [896, 670],
  [920, 720],
  [984, 760],
  [1024, 690],
  [1200, 780],
  [1280, 844],
  [1366, 768],
  [1536, 890],
  [1760, 947],
]
const clips = () => {
  const c = document.querySelector('.local-sky'),
    r = c.getBoundingClientRect()
  const on = (el) => el && el.getBoundingClientRect().width && el.getBoundingClientRect().height
  const children = Array.from(
    c.querySelectorAll('.near-address,.near-info,.near-baseline,.sky-tools,.sky-note'),
  ).filter(on)
  const issues = []
  const groups = children.map((el) => ({ el, box: el.getBoundingClientRect() }))
  for (const [i, { el, box }] of groups.entries()) {
    if (
      box.left < r.left - 1 ||
      box.top < r.top - 1 ||
      box.right > r.right + 1 ||
      box.bottom > r.bottom + 1
    )
      issues.push([
        'crop',
        el.className,
        Math.round(box.left - r.left),
        Math.round(box.bottom - r.bottom),
        Math.round(box.right - r.right),
      ])
    for (const { el: other, box: b } of groups.slice(i + 1)) {
      const dx = Math.min(box.right, b.right) - Math.max(box.left, b.left),
        dy = Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top)
      if (dx > 2 && dy > 2)
        issues.push([el.className, other.className, Math.round(dx), Math.round(dy)])
    }
  }
  const g = document.querySelector('.orbit-legend')
  if (g.scrollWidth > g.clientWidth + 2) issues.push(['legend', g.scrollWidth, g.clientWidth])
  const footer = c.querySelector('.near-info')
  for (const b of footer.querySelectorAll('button')) {
    const a = footer.getBoundingClientRect(),
      box = b.getBoundingClientRect()
    if (box.right > a.right + 0.5) issues.push(['button', b.innerText])
  }
  if (!on(footer)) issues.push(['no near controls'])
  return issues
}
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1480, 904, 0)
    await p.keyboard.press('.')
    await click('[data-scale=near]')
    await wait(() => document.querySelector('.local-sky[data-near] .near-info[data-id]'))
    await p.waitForTimeout(590)
    await click('.sky-tools [data-lens=range]')
    await click('.near-info [data-near="1"]')
    await wait(() => document.querySelector('.near-info').dataset.id === messages.self.id)
    await click('.near-info [data-near="1"]')
    await wait(() => document.querySelector('.near-info').dataset.id !== messages.self.id)
    const issues = []
    for (const [width, height] of tests) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(165)
      const list = await p.evaluate(clips)
      if (list.length) issues.push([width, height, list])
      if ([320, 390, 624, 740, 820, 828, 920, 1280].includes(width))
        await snapshot('near-view-' + width)
    }
    console.log('layout', JSON.stringify(issues))
    assert.deepEqual(issues, [])
    console.log('PASS near tracking deck and two-target measure at', tests.length, 'sizes')
  },
  { states: [{ Orbit: gateWay(0, 224) }] },
)
