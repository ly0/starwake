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
    const { p, click, wait, open, close } = await pilot(1280, 900)
    const issues = []
    async function audit(key) {
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        const findings = await p.evaluate(async (phase) => {
          const $ = (q) => document.querySelector(q)
          await new Promise(requestAnimationFrame)
          if ($('#mission.collapsed') && phase === 'open' && innerHeight>540) $('[data-act=collapseMission]').click()
          const miss = []
          const root = phase === 'book' ? $('.air-story') : $('#mission')
          if (phase === 'open' && innerHeight <= 540) {
            if (root?.getClientRects().length) return ['tray active before opt-in']
            return []
          }
          if (!root?.getClientRects().length) return ['missing']
          const line = (e) => e.className + ' ' + e.textContent.trim().slice(0, 11)
          if (root.scrollWidth - root.clientWidth > 1) miss.push('wide ' + (root.scrollWidth - root.clientWidth))
          const children =
            phase === 'book'
              ? 'button'
              : phase === 'open'
                ? '#air-call, #dossier button'
                : '#air-call, #air-live button'
          for (const e of root.querySelectorAll(children)) {
            if (!e.getClientRects().length) {
              if (
                innerHeight <= 540 &&
                (e.matches('.air-signal') || (innerHeight <= 381 && e.matches('.air-plot')))
              )
                continue
              miss.push('hidden ' + line(e))
              continue
            }
            if (e.scrollWidth - e.clientWidth > 1)
              miss.push('clip ' + line(e) + ' ' + (e.scrollWidth - e.clientWidth))
            e.scrollIntoView({ block: 'nearest', behavior: 'instant' })
            const r = e.getBoundingClientRect()
            const px = r.left + r.width / 2,
              py = r.top + r.height / 2,
              box = document.elementFromPoint(px, py)
            if (!e.contains(box))
              miss.push('covered ' + line(e) + ' by ' + (box?.id || box?.className || box?.tagName || '-'))
          }
          root.scrollTop = 0
          return miss
        }, key)
        if (findings.length) issues.push([key, width, height, ...findings])
      }
      console.log('audited', key, issues.length, JSON.stringify(issues.filter((a) => a[0] === key).slice(0, 12)))
      await p.setViewportSize({ width: 1280, height: 900 })
    }
    await p.setViewportSize({ width: 640, height: 360 })
    await p.keyboard.press('Alt+x')
    await wait(() => document.querySelector('#air-live .air-mini')?.getClientRects().length)
    await click('#air-live .air-id')
    await wait(() => document.querySelector('#content .air-story [data-air]'))
    await click('#content .air-story-call')
    await close()
    await audit('open')
    await click('#air-call')
    await wait(() => document.querySelector('#air-live [data-air]'))
    await audit('guide')
    await open('tasks')
    await audit('book')
    await close()
    await p.keyboard.press('F2')
    await wait(() => document.querySelector('#rows [data-hop="way-30"].active'))
    await p.keyboard.press('s')
    await wait(() => messages.scene.sector.orbit === 30 && messages.self.action === 'idle', null, 45000)
    await p.keyboard.press('F2')
    await wait(() => messages.brief.career.achieved >= 20, null, 35000)
    await p.keyboard.press('Space')
    await audit('claim')
    assert.deepEqual(issues, [])
    assert.deepEqual(errors, [])
    console.log('PASS', flat ? 'tactical' : '3D', sizes.length, 'x 4 airwaves tray, actions, story, receipt')
  },
  { gpu: !flat, touch: true },
)
