import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const list = [
  [900, 400],
  [900, 610],
  [900, 675],
  [900, 720],
  [900, 900],
  [912, 540],
  [960, 640],
  [960, 720],
  [1024, 576],
  [1024, 768],
  [1060, 610],
  [1061, 690],
  [1120, 768],
  [1121, 610],
  [1130, 850],
  [1161, 540],
  [1161, 1010],
  [1161, 1200],
  [1180, 650],
  [1199, 720],
  [1200, 800],
  [1230, 610],
  [1231, 690],
  [1270, 800],
  [1280, 720],
  [1280, 800],
  [1290, 860],
  [1330, 740],
  [1366, 768],
  [1391, 1200],
  [1440, 810],
  [1440, 900],
  [1536, 810],
  [1600, 900],
  [1920, 1080],
  [2160, 1170],
  [2560, 1440],
  [899, 720],
  [861, 620],
  [860, 651],
  [800, 600],
  [720, 541],
  [661, 541],
  [660, 541],
  [601, 575],
  [600, 565],
  [560, 495],
  [485, 415],
  [844, 390],
  [720, 405],
  [680, 540],
  [660, 630],
  [568, 320],
  [430, 932],
  [396, 541],
  [390, 844],
  [360, 758],
  [320, 568],
]
const packed = {
  chapter: 3,
  owned: 255,
  active: 4,
  devices: 14336,
  installed: [[], [], [], [], [11, 12, 13]],
  items: Array.from({ length: 18 }, (_, i) => ([14, 15].includes(i) ? 1 : 0)),
}
const profiles = [{ Sector: 0 }, { Sector: 0, Orbit: 34, X: -3.12, Y: 4.16, Career: packed }]
const inspect = () => {
  const $ = (q) => document.querySelector(q)
  const rect = (q) => q?.getBoundingClientRect()
  const round = (r) => [r.x, r.y, r.width, r.height].map(Math.round)
  const sources = [
    '#radio',
    '#overview',
    '.vitals',
    '.vitals .stats',
    '.vitals .speed',
    '#modules',
    '#equipment',
    '#equipment .aux',
    '.radar',
    '.viewtools',
    '#gateWatch',
    '#mission',
    '#itinerary',
    '#bearing',
    '#incident',
    '#near-route',
  ]
  const deck = sources
    .map((q) => [q, $(q)])
    .filter(([_, e]) => e?.checkVisibility() && rect(e).width)
    .map(([q, e]) => [q, rect(e)])
  const groups = [
    ...document.querySelectorAll(
      '.vitals button,.viewtools button:not([hidden]),#overview>.heading button:not([hidden]), #gateWatch button:not([hidden]),#near-route',
    ),
  ].filter(
    (e) => e.checkVisibility() && rect(e).width && getComputedStyle(e).pointerEvents !== 'none',
  )
  const lost = [],
    covered = [],
    outside = [],
    clipped = []
  for (const b of groups) {
    const a = rect(b)
    const name = b.dataset.act || b.id || b.title || b.className
    const x = a.x + a.width / 2,
      y = a.y + a.height / 2
    const blocked = (x, y) => !b.contains(document.elementFromPoint(x, y))
    const top = document.elementFromPoint(x, y)
    const hit =
      top?.closest(
        '#overview,#radio,.vitals,#gateWatch,.viewtools,.radar,#mission,#itinerary,#equipment',
      )?.id ||
      top?.className ||
      '?'
    const reason = name + '/' + hit
    if (blocked(x, y)) lost.push(reason)
    else if (
      [
        [0.24, 0.5],
        [0.76, 0.5],
        [0.5, 0.22],
        [0.5, 0.78],
      ].some(([u, v]) => blocked(a.x + a.width * u, a.y + a.height * v))
    )
      covered.push(reason)
    if (a.x < -0.5 || a.right > innerWidth + 0.5 || a.y < -0.5 || a.bottom > innerHeight + 0.5)
      outside.push(name)
    if (b.clientWidth + 3 < b.scrollWidth && !b.matches('.module,.aux,.speed')) clipped.push(name)
  }
  const overlap = []
  for (const [k, r] of deck)
    for (const [l, t] of deck) {
      if (
        !['#radio', '#overview', '.radar', '#gateWatch', '#mission'].includes(k) ||
        !['.vitals', '#equipment', '.viewtools', '.radar', '#gateWatch'].includes(l) ||
        k === l
      )
        continue
      const dx = Math.min(r.right, t.right) - Math.max(r.x, t.x),
        dy = Math.min(r.bottom, t.bottom) - Math.max(r.y, t.y)
      if (dx > 3 && dy > 3) overlap.push(k + '+' + l + ' ' + Math.round(dx) + 'x' + Math.round(dy))
    }
  return {
    lost,
    covered,
    outside,
    clipped,
    overlap,
    population: groups.length,
    inventory: document.querySelectorAll('.vitals .aux').length,
    rects: Object.fromEntries(deck.map(([q, r]) => [q, round(r)])),
  }
}
await game(
  async (pilot, errors) => {
    const failed = []
    const verbose = process.argv.includes('--verbose')
    for (const j of [0, 1]) {
      const { p, wait, click, snapshot } = await pilot(1560, 870, j)
      p.on('pageerror', (e) => console.error(e.stack))
      await p.mouse.move(2, 2)
      await p.waitForTimeout(740)
      for (const [width, height] of list) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(200)
        await p.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        )
        const { rects, ...data } = await p.evaluate(inspect)
        const label = [j, width, height].join('-')
        const issues = [
          ...data.lost,
          ...data.outside,
          ...data.covered,
          ...data.clipped,
          ...data.overlap,
        ]
        if (issues.length || verbose)
          console.log(label, JSON.stringify(data), JSON.stringify(rects))
        if (issues.length) failed.push([label, issues])
        assert.equal(data.inventory, j === 1 ? 5 : 0)
        assert(data.population >= 8)
        assert(await p.locator('.viewtools [data-act=helmSeat]').isVisible(), label)
        if ([900, 1024, 1120, 1121, 1280, 1366, 1440, 1920, 844, 390].includes(width))
          await snapshot('bridge-' + label)
      }
      if (j === 1) {
        await p.setViewportSize({ width: 912, height: 540 })
        await p.waitForTimeout(600)
        await click('#equipment [data-act="module-2"]')
        await wait(() => messages.self.barrier && messages.self.energy < 100)
        await click('#equipment [data-act="supply-14"]')
        await wait(() => messages.self.energy === 100 && messages.brief.career.items[14] === 0)
        await wait(() => document.querySelectorAll('.vitals .aux').length === 4)
        assert(await p.locator('#equipment .aux.active').isVisible())
        await snapshot('bridge-used')
        console.log('PASS actual barrier activation, consumption and loss of one slot at 912x540')
      }
      await p.close()
    }
    console.log('failed', failed.length)
    assert.deepEqual(failed, [])
    assert.deepEqual(errors, [])
    console.log('PASS layouts scanned', profiles.length * list.length)
  },
  { states: profiles },
)
