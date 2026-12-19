import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const sizes = [
  [320, 548],
  [340, 870],
  [360, 754],
  [375, 810],
  [390, 844],
  [414, 896],
  [450, 720],
  [485, 702],
  [498, 738],
  [502, 706],
  [538, 735],
  [543, 660],
  [559, 845],
  [616, 834],
  [640, 964],
  [759, 1000],
  [820, 1180],
  [980, 1180],
  [1080, 1250],
  [2560, 1330],
  [2260, 1410],
  [1800, 1036],
  [1670, 840],
  [1490, 830],
  [1380, 816],
  [1320, 738],
  [1280, 710],
  [1120, 670],
  [1081, 624],
  [1078, 685],
  [1030, 674],
  [990, 654],
  [965, 682],
  [944, 679],
  [902, 651],
  [900, 683],
  [881, 652],
  [853, 443],
  [816, 404],
  [760, 403],
  [740, 349],
  [696, 340],
  [681, 363],
  [680, 351],
  [654, 382],
  [621, 368],
  [580, 305],
  [562, 292],
  [522, 326],
  [491, 311],
  [450, 318],
  [398, 342],
]
await game(async (pilot, errors) => {
  const { p, wait, click, snapshot } = await pilot(1398, 786)
  const flags = []
  const survey = async (phase) => {
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h })
      await p.waitForTimeout(phase === 'arc' ? 160 : 85)
      const problems = await p.evaluate((mode) => {
        const res = []
        const inner = document.querySelector(mode === 'arc' ? '#starArc' : '#finder')
        if (!inner || inner.hidden) return ['absent']
        const items =
          mode === 'arc'
            ? 'header,.rb-mode,.rb-select,.rb-stage,.rb-images,.rb-cursor,footer,.rb-gap,button,button span,button i,small,strong'
            : 'aside,.finder-info,.finder-title,.angles,.finder-legend,.finder-options,.sight-pair,aside button'
        for (const q of [inner, ...inner.querySelectorAll(items)]) {
          if (!q.offsetWidth) continue
          const b = q.getBoundingClientRect(),
            key = q.className || q.tagName
          if (q.scrollWidth > q.clientWidth + 2 && !q.matches('#finder,.finder-group'))
            res.push([key, 'x', q.scrollWidth, q.clientWidth])
          if (mode === 'arc' && q.scrollHeight > q.clientHeight + 2)
            res.push([key, 'y', q.scrollHeight, q.clientHeight])
          if (!q.closest('.finder-group') && (b.x < -1 || b.right > innerWidth + 1))
            res.push([key, 'edges', b.x, b.right])
          if (mode === 'arc' && (b.y < -1 || b.bottom > innerHeight + 1))
            res.push([key, 'height', b.y, b.bottom])
        }
        if (mode === 'arc') {
          const b = inner.querySelector('.rb-images').getBoundingClientRect()
          if (Math.min(b.width, b.height) < 89) res.push(['image', b.width, b.height])
          const top = inner.querySelector('header').getBoundingClientRect()
          const rows = inner.querySelector('.rb-cursor').getBoundingClientRect()
          if (top.bottom > b.y + 0.8 || rows.top < b.bottom - 0.8)
            res.push(['stack', top.bottom, b.y, rows.top, b.bottom])
        }
        return res
      }, phase)
      if (problems.length) {
        console.log(phase, w, h, JSON.stringify(problems).slice(0, 240))
        flags.push([phase, w, h])
      }
      if ([320, 538, 816, 900, 1081, 1280].includes(w) || (problems.length && flags.length < 11))
        await snapshot('direction-' + phase + '-' + w)
    }
  }
  await p.keyboard.press(',')
  await click('.finder-group [data-star="224"]')
  await click('[data-find=doorRay]')
  await survey('finder')
  await p.setViewportSize({ width: 1280, height: 800 })
  await click('[data-find=horizon]')
  await wait(() => document.querySelector('#starArc')?.dataset.live === 'sky')
  await op('wide')
  await survey('arc')
  async function op(k) {
    await click('[data-rb=' + k + ']')
  }
  await op('close')
  await p.keyboard.press('Escape')
  assert.deepEqual(errors, [])
  assert.deepEqual(flags, [])
  console.log('PASS finder and sky arc across screen sizes', sizes.length)
})
