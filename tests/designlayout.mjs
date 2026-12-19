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

await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, open, tab } = await pilot(1190, 830, 0)
    await open('ship')
    await tab('bluefit')
    await p.locator('.bf-library .bf-segs button').nth(1).click()
    await p.locator('[data-code^="SW1-62"]').click()
    const check = async (zone) => {
      const list = await p.evaluate(async (zone) => {
        const bad = [],
          $ = (q) => document.querySelector(q)
        const sw = $('.bf-mobile')
        if (sw.clientHeight) {
          const k = zone === 'library' ? 1 : zone === 'report' ? 2 : 0
          if (sw.children[k].clientHeight) sw.children[k].click()
        }
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
        const body = $('#dialog'),
          middle = $('.bf-space'),
          d = body.getBoundingClientRect()
        if (d.left < -1 || d.right > innerWidth + 1 || d.top < -1 || d.bottom > innerHeight + 1)
          bad.push('window off screen')
        if (middle.clientHeight < 88) bad.push('space ' + middle.clientHeight)
        for (const n of document.querySelectorAll(
          '.bf,.bf-controls,.bf-mobile,.bf-space,.bf-library,.bf-segs,.bf-shelf,.bf-bench,.bf-report,.bf-rows,.bf-fine,.bf-bill,.bf-bay,.bf-number,.bf-energy,.bf-sockets,.bf-footer,.bf button,.bf-sockets b',
        )) {
          if (!n.getBoundingClientRect().width) continue
          const label = n.className || n.textContent.trim().slice(0, 14)
          if (n.scrollWidth > n.clientWidth + 2)
            bad.push('width ' + label + ' ' + n.scrollWidth + '>' + n.clientWidth)
          if (
            ['bf', 'bf-space', 'bf-controls', 'bf-footer'].includes(label) &&
            n.scrollHeight > n.clientHeight + 2
          )
            bad.push('height ' + label + ' ' + n.scrollHeight + '>' + n.clientHeight)
        }
        if (!$('.bf-library').clientHeight && !$('.bf-bench').clientHeight && !$('.bf-report').clientHeight)
          bad.push('empty')
        for (const n of document.querySelectorAll(
          '.bf-controls button,.bf-footer button,.bf-mobile button,.bf-controls select',
        )) {
          const r = n.getBoundingClientRect()
          if (!r.width) continue
          if (r.left < d.left || r.right > d.right || r.top < d.top || r.bottom > d.bottom)
            bad.push('not reachable ' + n.innerText.slice(0, 12))
        }
        return bad
      }, zone)
      return list
    }
    const issues = []
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      for (const part of ['bench', 'report', 'library']) {
        const bad = await check(part)
        if (bad.length) issues.push({ width, height, part, bad })
        if (
          (bad.length && issues.length < 6) ||
          ([320, 390, 536, 805, 1100, 1440].includes(width) && part === 'bench')
        )
          await snapshot('drydock-' + (flat ? 'flat-' : '') + width + '-' + part)
      }
    }
    for (const issue of issues) console.log(JSON.stringify(issue))
    assert.equal(issues.length, 0)
    assert.deepEqual(errors, [])
    console.log('PASS', sizes.length, 'viewports x 3 regions with six mounted,', flat ? 'low graphics' : '3D')
  },
  { states: [{ Docked: true }], gpu: !flat, touch: true },
)
