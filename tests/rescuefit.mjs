// Check hit testing and keyboard/touch paths while the real scene is live.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const views = [
  [320, 568],
  [360, 640],
  [393, 844],
  [428, 926],
  [568, 320],
  [667, 375],
  [844, 390],
  [915, 412],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
]
const token = ['u0000000000000041', 'u0000000000000042']
const button = (name) => '#rescue [data-rx="' + name + '"]'
await game(
  async (pilot, errors, companion) => {
    const guest = await companion(1)
    const { p, wait, snapshot } = await pilot(393, 844, 0)
    const tap = (s) => p.locator(s).first().tap({ timeout: 5000 })
    const act = (name) => tap(button(name))
    let checks = 0
    async function fit(stage, all = views) {
      for (const [width, height] of all) {
        await p.setViewportSize({ width, height })
        await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
        await p.waitForTimeout(stage === 'team' && [320, 393, 667, 915].includes(width) ? 560 : 86)
        const issues = await p.evaluate(() => {
          const errs = []
          const panel = document.querySelector('#rescue')
          const b = panel.getBoundingClientRect()
          if (
            !b.width ||
            b.top < -0.01 ||
            b.left < -0.01 ||
            b.bottom > innerHeight + 0.01 ||
            b.right > innerWidth + 0.01 ||
            panel.scrollWidth - panel.clientWidth > 1
          )
            errs.push(['bounds', b.toJSON(), panel.scrollWidth, panel.clientWidth])
          const head = panel.querySelector('header').getBoundingClientRect()
          if (b.height < head.height + 2) errs.push('small')
          for (const n of panel.querySelectorAll('button,strong,[data-cabin] em,.rx-state b')) {
            const r = n.getBoundingClientRect()
            if (!r.width) continue
            const key = n.getAttribute('data-rx') || n.textContent
            if (r.left < b.left - 1 || r.right > b.right + 1 || n.scrollWidth - n.clientWidth > 1)
              errs.push(['overflow', key, r.width, n.scrollWidth, n.clientWidth])
            if (!n.matches('button:enabled')) continue
            if (r.bottom > b.bottom + 0.1 || (!n.closest('header') && r.top < head.bottom - 0.1)) continue
            const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
            if (!n.contains(top)) errs.push(['covered', key, top?.outerHTML.slice(0, 80)])
          }
          return errs
        })
        if (issues.length || (stage === 'team' && [320, 393, 667, 915].includes(width)))
          await snapshot('rescue-fit-' + stage + '-' + width)
        if (issues.length) console.log(stage, width, height, JSON.stringify(issues))
        failures += issues.length
        checks++
      }
    }
    let failures = 0
    await tap('nav [data-page=tasks]')
    await tap('.paneTabs [data-tab=rescue]')
    await tap('.rescue-office [data-action=rescueDesk]')
    await fit('call')
    await act('answer')
    await wait(() => messages.scene.rescue?.id && document.querySelector('#rescue').dataset.target)
    const target = await p.evaluate(() => messages.scene.rescue.id)
    await act('follow')
    guest.send('rescue', { origin: 1, slot: 0, target, mode: 'follow' })
    await fit('approach')
    await wait(
      () =>
        document.querySelector('[data-rx=group][aria-pressed=true]') &&
        document.querySelector('#rescue [data-slot="2"]:enabled'),
      null,
      48000,
    )
    await fit('team')
    await p.setViewportSize({ width: 320, height: 568 })
    await act('fold')
    await wait(() => document.querySelector('#rescue.rx-mini'))
    await act('fold')
    await wait(() => !document.querySelector('#rescue.rx-mini'))
    await act('group')
    await wait(() => document.querySelector('[data-rx=group][aria-pressed=false]'))
    await act('group')
    await tap('#rescue [data-slot="2"]')
    await wait(() => messages.scene.rescue.pods[2].point)
    await p.setViewportSize({ width: 667, height: 375 })
    await fit('transfer', [
      [667, 375],
      [320, 568],
      [393, 844],
      [568, 320],
    ])
    await tap('#rescue [data-slot="2"]')
    await wait(() => messages.scene.rescue.pods[2].back > 0)
    await p.setViewportSize({ width: 320, height: 568 })
    await tap('#rescue [data-slot="0"]')
    await wait(() => messages.brief.career.rescue?.mask === 1)
    await fit('return')
    await p.setViewportSize({ width: 568, height: 320 })
    await act('dock')
    await wait(() => messages.self.docked, null, 45000)
    await fit('desk')
    await p.setViewportSize({ width: 320, height: 568 })
    await act('deliver')
    await wait(() => messages.brief.career.rescue?.saved === 4)
    await fit('paid', views.slice(0, 8))
    await act('close')
    assert.deepEqual(errors, [])
    assert.equal(failures, 0)
    console.log('PASS', checks, 'rescue layouts, touch, recall and handoff')
  },
  { pilotIds: token, states: [{}, {}], touch: true, pilotNames: ['澄海', '星河漫游者'] },
)
