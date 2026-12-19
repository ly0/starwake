import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const state = {
  Credits: 14000,
  Docked: true,
  Career: {
    equipment: { order: 1, ships: [pack(starter({ catalog }))], loyalty: [120, 0, 160, 16, 1000000000, 810] },
  },
}
const dims = [
  [320, 568],
  [356, 640],
  [390, 844],
  [412, 812],
  [568, 320],
  [768, 514],
  [808, 625],
  [870, 600],
  [915, 780],
  [932, 610],
  [971, 720],
  [1024, 768],
  [1098, 780],
  [1160, 845],
  [1188, 834],
  [1216, 930],
  [1280, 720],
  [1366, 768],
  [1456, 890],
  [1920, 1080],
]
const issues = []
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, click } = await pilot(1440, 860, 0)
    await p.keyboard.press('Alt+w')
    await p.locator('.lp-board').waitFor()
    await wait(() => messages.parts?.asks)
    for (const [width, height] of dims) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(135)
      const bad = await p.evaluate(async () => {
        const $ = (s) => document.querySelector(s)
        const board = $('.lp-board'),
          grid = $('.lp-grid'),
          firms = $('.lp-firms')
        const bad = []
        const next = () =>
          new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        for (const el of document.querySelectorAll(
          '.lp-board,.lp-catalog,.lp-inspect,.lp-job,.lp-filters,.lp-agency,.lp-links,.lp-eligibility,.lp-head-sort,.lp-title b,.lp-issuer b,.lp-issuer,.lp-switch,.lp-seal,.lp-inspect h3,.lp-board button,.lp-basis,.lp-columns',
        )) {
          if (!el.offsetWidth || (el.closest('.lp-grid') && el.matches('.lp-row,.lp-columns'))) continue
          const name = el.className || el.textContent.slice(0, 18)
          if (el.scrollWidth > el.clientWidth + 2) bad.push(['width', name, el.scrollWidth, el.clientWidth])
          if (getComputedStyle(el).overflowY !== 'auto' && el.scrollHeight > el.clientHeight + 4)
            bad.push(['height', name, el.scrollHeight, el.clientHeight])
        }
        if (grid.clientHeight < 103 || grid.clientWidth < 240)
          bad.push(['grid', grid.clientWidth, grid.clientHeight])
        const rect = (k) => k.getBoundingClientRect()
        const hit = (el, reason) => {
          const r = rect(el)
          const target = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          if (!el.contains(target)) bad.push(['obstructed', reason, target?.className])
        }
        const move = async (el) => {
          el.scrollIntoView({ block: 'center', inline: 'nearest' })
          await next()
        }
        const high = $('.lp-head-sort')
        const last = $('.lp-row:last-child .lp-title')
        const contact = $('.lp-job .lp-visit')
        const one = $('.lp-member:last-of-type')
        await move(one)
        hit(one, 'last corporation')
        await move(high)
        grid.scrollLeft = grid.scrollWidth
        grid.scrollTop = grid.scrollHeight
        board.scrollTop = grid.offsetTop - board.offsetTop - 4
        await next()
        hit(high, 'sticky heading')
        hit($('.lp-head-sort:last-child'), 'far column')
        if (
          rect(last).top < window.innerHeight &&
          rect(last).bottom >= rect(grid).top &&
          rect(last).bottom <= window.innerHeight
        )
          hit(last, 'last equipment')
        if (Math.abs(rect(high).left - rect(grid).left) > 3 || Math.abs(rect(high).top - rect(grid).top) > 3)
          bad.push(['detached headings', rect(high).left - rect(grid).left, rect(high).top - rect(grid).top])
        await move(contact)
        hit(contact, 'agent')
        for (const node of [firms, grid, board, $('.lp-inspect')]) node.scrollTop = node.scrollLeft = 0
        return bad
      })
      if (bad.length) issues.push([width, height, bad])
      if (bad.length || [390, 932, 1280, 1920].includes(width)) await snapshot('size-' + width)
    }
    await click('.lp-filter:text-is("余额足够")')
    await p.locator('.lp-empty').first().waitFor()
    assert.deepEqual(errors, [])
    console.log('layout', dims.length, 'issues', JSON.stringify(issues))
    assert.deepEqual(issues, [])
    console.log('PASS wallet, anchored headers, columns, issuer and contact buttons')
  },
  { gpu: false, states: [state] },
)
