import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const layouts = [
  [1920, 1080],
  [1728, 1117],
  [1600, 900],
  [1512, 982],
  [1490, 740],
  [1440, 900],
  [1366, 768],
  [1280, 800],
  [1280, 720],
  [1180, 744],
  [1096, 663],
  [1024, 768],
  [960, 650],
  [900, 600],
  [899, 800],
  [897, 685],
  [884, 376],
  [844, 390],
  [810, 900],
  [768, 1024],
  [720, 375],
  [701, 412],
  [700, 412],
  [680, 768],
  [667, 375],
  [660, 740],
  [640, 360],
  [601, 360],
  [600, 400],
  [568, 320],
  [540, 540],
  [500, 350],
  [480, 375],
  [430, 932],
  [393, 852],
  [390, 844],
  [375, 720],
  [375, 667],
  [360, 640],
]
const seed = await chartworld('ship-system/plotDuel')
const inspect = () => {
  const main = document.querySelector('#range-console')
  const rect = (x) => x.getBoundingClientRect()
  const bounds = rect(main)
  const issues = []
  const area = (a, b) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  const inspect = [
    ...main.querySelectorAll('select,button,[data-rf],[data-rd]'),
    document.querySelector('#flight-grid'),
  ]
  if (
    !main.checkVisibility() ||
    !bounds.width ||
    !bounds.height ||
    bounds.top < 0 ||
    bounds.left < 0 ||
    bounds.right > innerWidth ||
    bounds.bottom > innerHeight
  )
    issues.push('desk hidden')
  for (const el of inspect) {
    const b = rect(el)
    if (!b.width || !b.height) continue
    const center = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
    const label = el.dataset.rf || el.dataset.rd || el.id || el.ariaLabel || el.textContent
    if (el.matches('select, button') && !el.contains(center))
      issues.push([label, 'under', center?.id || center?.className])
    if (el.matches('[data-rf],[data-rd]') && el.clientWidth && el.clientWidth + 2 < el.scrollWidth)
      issues.push([label, 'clip', el.clientWidth, el.scrollWidth])
  }
  for (const el of document.querySelectorAll(
    '#radio,#mission,#overview,.viewtools,#modules,.vitals .speed,.vitals .stats,#safety-button,#dc-open,#drive-tab,#receivers,#equipment,#locks,#bearing,#flightStrip,#banner,.radar .network',
  )) {
    const b = rect(el)
    if (!b.width || !b.height || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      continue
    if (
      el.id === 'safety-button' &&
      !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
    )
      issues.push('safety hidden')
    const overlap = area(bounds, b)
    if (overlap > 12) issues.push([el.id || el.className, Math.round(overlap)])
    const icon = rect(document.querySelector('#flight-grid'))
    if (area(icon, b) > 9) issues.push(['icon', el.className, area(icon, b)])
  }
  return {
    width: innerWidth,
    height: innerHeight,
    box: [bounds.left, bounds.top, bounds.width, bounds.height].map(Math.round),
    issues,
  }
}
await game(
  async (pilot, errors, companion) => {
    const peer = await companion(1)
    const { p, click, wait, snapshot } = await pilot(1536, 940, 0)
    const results = []
    try {
      await click('#rows [data-select="' + seed.pilotIds[1] + '"]')
      await p.keyboard.press('Control+d')
      await wait(
        () =>
          !!messages.fireBands?.bands?.length &&
          document.querySelector('#range-console').dataset.fire === 'show',
      )
      await p.waitForTimeout(1000)
      for (const [width, height] of layouts) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(335)
        const report = await p.evaluate(inspect)
        results.push(report)
        console.log(JSON.stringify(report))
        if (report.issues.length || [1536, 1512, 1280, 375, 390, 640, 884, 900, 960].includes(width))
          await snapshot('size-' + width + 'x' + height)
      }
      assert.deepEqual(errors, [])
      assert(!results.some((x) => x.issues.length))
      console.log('PASS range controls at', results.length, 'Chrome sizes')
    } finally {
      peer.close()
    }
  },
  { ...seed, pilotNames: ['高桥', '百川'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
