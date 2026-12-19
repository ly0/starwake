import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { deskKey } from '../web/watchlayout.js'

const pilotIds = ['u0000000000000061', 'u0000000000000062', 'u0000000000000063']
const sizes = [
  [1580, 978],
  [1440, 900],
  [1280, 800],
  [1152, 720],
  [1061, 740],
  [960, 720],
  [900, 540],
  [1920, 1080],
  [1580, 978],
]
await game(
  async (pilot, errors, companion) => {
    await companion(1)
    await companion(2)
    const { p, wait, snapshot, click } = await pilot(...sizes[0], 0)
    const op = (name) => click('#overview-menu [data-window-op="' + name + '"]')
    const at = (q) => p.locator(q).first()
    const rect = (q) => at(q).boundingBox()
    const one = '#overview-1',
      two = '#overview-2'
    const drag = async (q, x, y, mod) => {
      const b = await rect(q)
      assert(b, q)
      const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
      if (mod) await p.keyboard.down(mod)
      await p.mouse.move(from.x, from.y)
      await p.mouse.down()
      await p.mouse.move(from.x + x, from.y + y, { steps: 6 })
      await p.mouse.up()
      if (mod) await p.keyboard.up(mod)
    }
    const read = (key) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
    await wait(() => document.querySelector('#rows [data-select=port]'))
    await click('#overview-add')
    await p.keyboard.press('End')
    await p.keyboard.press('Home')
    await p.keyboard.press('Escape')
    assert(!(await at('#overview-menu').isVisible()))
    await click('#overview-add')
    await op('open-other')
    await click('#overview-add')
    await op('open-system')
    for (const id of pilotIds.slice(1))
      await at(one + ' [data-select="' + id + '"]').click({ modifiers: ['Meta'] })
    await wait(() => document.querySelectorAll('#locks [data-channel-slot]').length === 2)
    let checked = 0
    const diagnostics = []
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(230)
      const r = await p.evaluate(() => {
        const issues = []
        let checked = 0
        for (const panel of document.querySelectorAll('.aux-overview,#overview')) {
          const b = panel.getBoundingClientRect()
          if (
            b.left < 0 ||
            b.top < 0 ||
            b.right > innerWidth + 1 ||
            b.bottom > innerHeight + 1 ||
            !b.width ||
            !b.height
          )
            issues.push(['outside', panel.id, ...[b.left, b.top, b.right, b.bottom].map(Math.round)])
          for (const e of panel.querySelectorAll(
            '.heading button,.pane-tabs button,#tabs button,.columns button,.aux-directory button',
          )) {
            if (!e.offsetWidth || e.disabled) continue
            const r = e.getBoundingClientRect()
            const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
            if (!e.contains(top))
              issues.push(['blocked', panel.id, e.title || e.textContent, top?.parentElement?.className])
            checked++
          }
          const rows = panel.querySelector('.rows')
          if (rows.scrollWidth > rows.clientWidth + 1)
            issues.push(['overflow rows', panel.id, rows.scrollWidth - rows.clientWidth])
        }
        for (const b of document.querySelectorAll('#locks [data-channel-slot]')) {
          const r = b.getBoundingClientRect()
          if (!r.width) continue
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          if (!b.contains(hit)) issues.push(['lost lock', hit?.closest('section')?.id])
          for (const panel of document.querySelectorAll('.aux-overview')) {
            const box = panel.getBoundingClientRect()
            if (r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top)
              issues.push(['occluded dial', panel.id])
          }
          checked++
        }
        const kit = document.querySelector('#modules').getBoundingClientRect()
        for (const panel of document.querySelectorAll('.aux-overview')) {
          const box = panel.getBoundingClientRect()
          if (kit.left < box.right && kit.right > box.left && kit.top < box.bottom && kit.bottom > box.top)
            issues.push(['occluded modules', panel.id])
        }
        return { issues, checked }
      })
      checked += r.checked
      if ([900, 1280, 1580].includes(width) || r.issues.length) await snapshot('overview-' + width)
      if (r.issues.length) diagnostics.push({ width, height, issues: r.issues })
    }
    console.log('controls', checked, JSON.stringify(diagnostics))
    const title = one + ' .pane-title'
    const before = await rect(one),
      partner = await rect(two)
    await click(one + ' [data-pane-action=lock]')
    await drag(title, -90, 22)
    assert.deepEqual(await rect(one), before)
    await click(one + ' [data-pane-action=lock]')
    await click('#overview-add')
    await op('lock')
    const mainBefore = await rect('#overview')
    await drag(title, -59, 24, 'Shift')
    const moved = await rect(one),
      joined = await rect(two)
    assert.equal(Math.round(moved.x - before.x), -59)
    assert.equal(Math.round(joined.x - partner.x), -59)
    assert.equal(Math.round(joined.y - partner.y), 24)
    assert.equal((await rect('#overview')).x, mainBefore.x)
    await drag(one + ' [data-resize=s]', 0, 45, 'Shift')
    assert.equal(Math.round((await rect(one)).height - moved.height), 45)
    assert.equal(Math.round(joined.height - (await rect(two)).height), 45)
    const box = await rect(one)
    await p.reload()
    await wait(
      () =>
        document.querySelector('#overview-1 [data-select]') &&
        document.querySelector('#overview-2 [data-address]'),
    )
    assert.deepEqual(await rect(one), box)
    assert((await read(deskKey)).main.locked)
    await at(title).dblclick({ modifiers: ['Shift'] })
    assert.equal(await read('swPanel.overview-1'), null)
    await click('#overview-add')
    await op('merge')
    assert.equal(await read('swPanel.overview-2'), null)
    const trace = []
    p.on('console', (msg) => {
      if (msg.text().startsWith('tab-drag ')) trace.push(msg.text())
    })
    await p.evaluate(() => {
      for (const key of ['dragstart', 'dragover', 'drop', 'dragend'])
        document.addEventListener(
          key,
          (e) => {
            const target = e.target.closest('[id]')
            console.log('tab-drag ' + [key, target?.id, e.clientX, e.clientY, e.defaultPrevented].join(' '))
          },
          true,
        )
    })
    await at('#tabs [data-filter=base]').dragTo(at('#viewport'), { targetPosition: { x: 720, y: 410 } })
    console.log(trace)
    await wait(() => document.querySelector('#overview-1 [data-hop]'))
    const drop = await rect(one)
    assert(Math.abs(drop.x - (720 - 78)) < 2, JSON.stringify(drop))
    assert(Math.abs(drop.y - (410 - 14)) < 2, JSON.stringify(drop))
    await p.reload()
    await wait(() => document.querySelector('#overview-1 [data-hop]'))
    assert.deepEqual(await rect(one), drop)
    await snapshot('overview-freestanding')
    assert.deepEqual(diagnostics, [])
    assert.deepEqual(errors, [])
    console.log(
      'PASS desktop layouts, visible target locks, lock position, grouped move and resize, reset and drag restore',
    )
  },
  { states: [{}, { X: 3 }, { Y: 6 }], pilotIds },
)
