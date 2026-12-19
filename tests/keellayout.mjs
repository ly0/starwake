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

sizes.push(
  [320, 520],
  [340, 665],
  [401, 670],
  [715, 688],
  [715, 516],
  [716, 740],
  [720, 530],
  [960, 621],
  [980, 628],
  [1580, 536],
  [513, 300],
  [360, 545],
)
sizes.push(
  [360, 780],
  [393, 852],
  [1152, 673],
  [1280, 548],
  [799, 452],
  [812, 455],
  [875, 330],
  [1012, 410],
  [1000, 492],
  [1108, 584],
  [1240, 709],
  [1320, 720],
  [1450, 844],
  [1500, 720],
  [1680, 945],
  [1760, 1000],
)

await game(
  async (pilot, errors) => {
    const { p, snapshot } = await pilot()
    await p.evaluate(async () => {
      const { keelPanel } = await import('/keelpanel.js')
      const state = { id: 'local', entities: [{ id: 'target', name: '临风山谷星际贸易联合会 · 山海' }] }
      const panel = keelPanel(state, () => {})
      window.checkImpulse = (frame) => {
        panel.sample({
          id: 'local',
          helm: {
            keel: {
              frame,
              peer: 'target',
              count: 2,
              mass: 1000000,
              before: [39949000, 0, 0],
              after: [-35150000, 0, -15180000],
            },
          },
        })
        const node = document.querySelector('#keel-readout')
        const r = node.getBoundingClientRect()
        const overlap = []
        const box = (b) => [b.x, b.y, b.width, b.height].map(Math.round)
        if (!r.width || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)
          overlap.push('viewport')
        for (const e of document.querySelectorAll(
          '.vitals .stats,.speed,.modules,#equipment,.viewtools,#radio.collapsed,#bearing',
        )) {
          const t = e.getBoundingClientRect()
          if (
            t.width &&
            t.height &&
            Math.min(t.right, r.right) > Math.max(t.left, r.left) + 0.5 &&
            Math.min(t.bottom, r.bottom) > Math.max(t.top, r.top) + 0.5
          )
            overlap.push([e.id || e.className, box(t)])
        }
        const row = node.querySelector('.keel-values'),
          word = row.querySelector('span').getBoundingClientRect()
        const d = row.getBoundingClientRect()
        if (word.bottom > d.bottom + 0.6 || row.scrollWidth > row.clientWidth + 1)
          overlap.push(['values', box(d), box(word)])
        return overlap.length ? [box(r), overlap] : null
      }
    })
    const bad = []
    for (const [i, [width, height]] of sizes.entries()) {
      await p.setViewportSize({ width, height })
      await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
      const issues = await p.evaluate((j) => window.checkImpulse(j), (i + 1) * 10)
      if (issues) {
        bad.push([width, height, ...issues])
        if (bad.length <= 2) await snapshot('keel-wrap-' + width + '-' + height)
      }
    }
    console.log(
      'keel readout',
      flat ? 'chart' : '3D',
      sizes.length,
      'issues',
      bad.length,
      JSON.stringify(bad.slice(0, 10)),
    )
    assert.equal(bad.length, 0)
    assert.deepEqual(errors, [])
    console.log('PASS', flat ? 'chart' : '3D', sizes.length, 'helm layouts, high-speed deflection')
  },
  { gpu: !flat },
)
