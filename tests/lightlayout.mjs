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
await game(
  async (pilot, errors) => {
    const { p, wait, click } = await pilot(1100, 760)
    const findings = []
    const mark = async (page, view = p) => {
      for (const [width, height] of sizes) {
        await view.setViewportSize({ width, height })
        const bad = await view.evaluate(async (phase) => {
          await new Promise(requestAnimationFrame)
          const root = document.querySelector('#light-desk')
          if (phase === 'graph' && !root.querySelector('.lc-log')) return ['missing graph']
          if (!['helm', 'graph', 'station'].includes(phase) && root.dataset.page !== phase)
            return ['phase ' + root.dataset.page]
          const box = (e) => e.getBoundingClientRect()
          const one = (sel) => document.querySelector(sel)
          const group =
            phase === 'station' ? one('#services .portbuttons') : phase === 'helm' ? one('#drive-console') : root
          let problems = []
          function text(e) {
            return e.dataset.lamp || e.getAttribute('data-ll') || e.className || e.textContent.slice(0, 12)
          }
          for (const e of group.querySelectorAll(
            'button,header,.lc-title,.lc-lamp,.lc-helm,.lc-steps,.lc-legend,.lc-firstrow,.lc-start,.lc-debrief,.lc-startbar,.lc-table>div,.lc-score,.lc-badges,.lc-lessons,.lc-facts,.lc-pay,.lc-again,.lc-record,.lc-record span,.lc-readings,.lc-notes,.lc-seek,.lc-log article,.lc-log canvas,.lc-readings b,.lc-notes strong',
          )) {
            const q = box(e)
            if (!q.width) continue
            if (e.scrollWidth > e.clientWidth + 1)
              problems.push('width ' + text(e) + ' ' + e.scrollWidth + '/' + e.clientWidth)
            if (!e.closest('.lc-start,.lc-debrief,.lc-log article') && e.scrollHeight > e.clientHeight + 1)
              problems.push('height ' + text(e))
            if (q.left < -0.5 || q.right > innerWidth + 0.5) problems.push('side ' + text(e))
            if (e !== group && e.parentElement.closest('.lc-start,.lc-debrief,.lc-log article')) continue
            if (q.top < -0.5 || q.bottom > innerHeight + 0.5) problems.push('y ' + text(e))
            if (e.matches('button') && !e.disabled) {
              const focus = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)
              if (!e.contains(focus)) problems.push('hit ' + text(e) + ' ' + (focus && text(focus)))
            }
          }
          const panels = [
            ...group.querySelectorAll(
              'header,.lc-title,.lc-lamps,.lc-helm,.lc-debrief,.lc-start,.lc-energy,.lc-log canvas,.lc-log input,.lc-readings,.lc-notes,.lc-log p,.lc-seek,.lc-layers',
            ),
          ].filter((e) => box(e).width)
          for (let i = 0; i < panels.length; i++) {
            const a = box(panels[i])
            for (let j = i + 1; j < panels.length; j++) {
              const b = box(panels[j])
              if (
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5 &&
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5
              )
                problems.push('overlap ' + text(panels[i]) + ' & ' + text(panels[j]))
            }
          }
          return [...new Set(problems)]
        }, page)
        if (bad.length) findings.push([page, width, height, bad])
      }
    }
    await p.keyboard.press('Alt+a')
    await mark('helm')
    await p.setViewportSize({ width: 1280, height: 800 })
    await click('[data-lights]')
    await click('[data-lamp=course1]')
    await mark('intro')
    await p.setViewportSize({ width: 1180, height: 820 })
    await click('[data-lamp=go]')
    await click('[data-lamp=trim25]')
    await mark('flight')
    await click('[data-lamp=cut]')
    await wait(() => document.querySelector('#light-desk').dataset.page === 'finish', null, 30000)
    await mark('finish')
    await click('[data-lamp=trace]')
    await mark('graph')
    await p.close()
    const other = await pilot(1100, 740, 0)
    await other.wait(() => document.querySelector('#services [data-act=lightDesk]'))
    await mark('station', other.p)
    if (findings.length) console.log(JSON.stringify(findings))
    assert.equal(findings.length, 0)
    assert.deepEqual(errors, [])
    console.log('PASS', flat ? 'tactical' : '3D', sizes.length, 'x 6 helm, course, cut, results, trace, station')
  },
  { gpu: !flat, states: [{ Docked: true }] },
)
