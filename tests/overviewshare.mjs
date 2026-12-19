import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { game } from './harness.mjs'
import { holdKey, patterns, securityPattern } from '../web/watchplan.js'
import { deskKey, planKey } from '../web/watchlayout.js'
import { historyKey, backupKey, readOverviewFile, decodeOverview } from '../web/overviewlink.js'

const ids = ['u0000000000000091', 'u0000000000000092']
const alice = {
  plans: [...patterns, { ...securityPattern, name: '<港&"' }],
  active: -1,
}
const bob = { plans: [patterns[1]], active: 0 }
const desk = {
  main: { locked: true },
  windows: [
    { id: 2, tabs: ['system', 'base'], active: 'system', rate: 'radial', directory: 2 },
    { id: 5, tabs: [planKey(patterns[0])], active: planKey(patterns[0]), compact: true, locked: true },
  ],
}
const gameOpts = {
  states: [{}, { X: 6 }],
  pilotIds: ids,
  async prepare(p) {
    const first = gameOpts.first !== false
    gameOpts.first = false
    await p.addInitScript(
      ({ holdKey, deskKey, lib, desk }) => {
        if (localStorage.getItem(holdKey)) return
        localStorage.setItem(holdKey, JSON.stringify(lib))
        if (desk) localStorage.setItem(deskKey, JSON.stringify(desk))
      },
      { holdKey, deskKey, lib: first ? alice : bob, desk: first ? desk : null },
    )
  },
}
const modal = '#overview-share'
const op = (name) => modal + ' [data-share-op="' + name + '"]'
const data = (p, k) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), k)
const store = (p) => data(p, holdKey)
const noLink = async (p) => assert.equal(await p.locator('#radio .overview-link').count(), 0)
const vis = (p, q) => p.locator(q).first().isVisible()
const shots = []
async function check(p) {
  const result = await p.evaluate(() => {
    const node = document.querySelector('#overview-share')
    const problem = []
    for (const n of [
      node,
      ...node.querySelectorAll(
        ':scope>header,:scope>main,.os-actions,.os-plan,.os-picker,.os-preview,.os-tabs',
      ),
    ]) {
      if (n.scrollWidth > n.clientWidth + 1)
        problem.push([n.id || n.className, 'width', n.scrollWidth, n.clientWidth])
    }
    const b = node.getBoundingClientRect()
    if (b.left < 0 || b.top < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1)
      problem.push('outside')
    for (const el of node.querySelectorAll('header button,.os-tabs button,footer button,footer select')) {
      const r = el.getBoundingClientRect()
      if (!el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
        problem.push(['blocked', el.textContent])
    }
    return [innerWidth, innerHeight, problem]
  })
  shots.push(result)
}
await game(async (pilot, errors) => {
  const a = await pilot(1580, 978, 0)
  const b = await pilot(1400, 856, 1)
  const sent = []
  for (const p of [a.p, b.p]) {
    p.on('websocket', (ws) =>
      ws.on('framesent', ({ payload }) => {
        const m = JSON.parse(payload)
        if (['chat', 'team', 'union', 'attack', 'stop', 'jump', 'slip'].includes(m.op)) sent.push(m.op)
      }),
    )
  }
  await a.p.reload()
  await a.wait(() => window.messages.self && document.querySelector('#overview-2 [data-address]'))
  await b.wait(() => window.messages.self && document.querySelector('#watch-fields button'))
  await a.p.locator('#overview-add').dragTo(a.p.locator('#say input'))
  assert(await vis(a.p, modal + '[open]'))
  assert(await a.p.locator('[data-with-windows]').isChecked())
  assert.equal(await a.p.locator('.os-plan').count(), 5)
  assert(await a.p.locator('[data-recipient] option[value=team]').isDisabled())
  assert(await a.p.locator('[data-recipient] option[value=union]').isDisabled())
  await a.click('[data-inspect-plan="4"]')
  await a.snapshot('01-share')
  await check(a.p)
  await noLink(b.p)
  assert.deepEqual(sent, [])
  const file = a.p.waitForEvent('download')
  await a.click(op('save'))
  const bytes = await readFile(await (await file).path())
  const json = bytes.toString()
  assert(!json.includes(ids[0]) && !json.includes('swPilot') && !json.includes('positions'))
  const parsed = decodeOverview(readOverviewFile(json))
  assert.equal(parsed.library.plans.length, 5)
  assert.equal(parsed.layout.windows.length, 2)
  assert(parsed.layout.windows.every((w) => !w.locked))
  assert(!parsed.layout.main.locked)
  assert.equal(await data(b.p, historyKey), null)
  await a.click(op('send'))
  await b.wait(() => document.querySelector('#radio .overview-link'))
  await b.snapshot('02-chat')
  assert.deepEqual(sent, ['chat'])
  assert.deepEqual(await store(b.p), bob)
  assert.equal(await data(b.p, historyKey), null)
  await b.click('#radio .overview-link')
  await b.snapshot('03-preview')
  await check(b.p)
  assert.deepEqual(await store(b.p), bob)
  assert.equal((await data(b.p, historyKey)).length, 1)
  assert.equal(await b.p.locator('.os-plan').count(), 5)
  assert.equal(await b.p.locator('.os-plan b').last().textContent(), alice.plans[4].name)
  await b.click(op('replace'))
  assert(await vis(b.p, op('apply')))
  await b.p.keyboard.press('Escape')
  assert(await vis(b.p, op('replace')))
  assert.deepEqual(await store(b.p), bob)
  await b.click(op('replace'))
  await b.click(op('apply'))
  assert.deepEqual(await store(b.p), parsed.library)
  assert.deepEqual((await data(b.p, backupKey)).library, bob)
  assert.equal(await b.p.locator('.aux-overview').count(), 2)
  assert(await vis(b.p, '#overview-1 [data-sheet="2"].current'))
  assert(await vis(b.p, '#overview-2.compact-list'))
  await b.snapshot('04-applied')
  await b.p.reload()
  await b.wait(() => window.messages.self && document.querySelector('#overview-1 [data-sheet="2"].current'))
  await b.click('#overview-add')
  await b.click('[data-window-op=archive]')
  await b.click(op('backup'))
  await b.click(op('replace'))
  await b.click(op('apply'))
  assert.equal(await b.p.locator('.aux-overview').count(), 0)
  assert.deepEqual(await store(b.p), bob)
  assert(await vis(b.p, '#watch-tabs [data-plan="0"][aria-pressed=true]'))
  await b.p.keyboard.press('Alt+o')
  await b.click('#watch-editor [data-edit=share]')
  await b.click(op('recent'))
  assert.equal(await b.p.locator('button[data-recent]').count(), 1)
  await b.click('[data-recent="0"]')
  await b.click('[data-tick-all]')
  await b.click('[data-tick="1"]')
  assert(await b.p.locator(op('replace')).isDisabled())
  await b.click(op('append'))
  assert.equal((await store(b.p)).plans[1].name, '采矿2')
  assert.equal((await store(b.p)).active, 0)
  assert(!(await vis(b.p, '#watch-editor[open]')))
  await b.click('#overview-add')
  await b.click('[data-window-op=archive]')
  const upload = (content) =>
    b.p
      .locator('#os-file')
      .setInputFiles({ name: 'watch.json', mimeType: 'application/json', buffer: content })
  await upload(Buffer.from('{"format":"starwake-overview/2","library":{"plans":[{}]}}'))
  await b.wait(() => document.querySelector('#overview-share output')?.textContent.includes('无法读取'))
  await upload(bytes)
  await b.wait(() => document.querySelectorAll('.os-plan').length === 5)
  assert.equal((await store(b.p)).plans.length, 2)
  for (const [width, height] of [
    [844, 390],
    [720, 405],
    [615, 608],
    [568, 320],
    [390, 844],
    [320, 568],
  ]) {
    await b.p.setViewportSize({ width, height })
    await b.p.waitForTimeout(120)
    await check(b.p)
    if ([390, 568, 320].includes(width)) await b.snapshot('05-fit-' + width)
  }
  await b.p.keyboard.press('Escape')
  await b.p.setViewportSize({ width: 1410, height: 880 })
  await a.p.locator('#watch-tabs [data-plan="1"]').dragTo(a.p.locator('#say input'))
  assert.equal(await a.p.locator('.os-plan input:checked').count(), 1)
  assert(!(await a.p.locator('[data-with-windows]').isChecked()))
  await a.click(op('send'))
  await b.wait(() => document.querySelector('#radio .overview-link'))
  await b.click('#radio .overview-link')
  assert.equal(await b.p.locator('.os-plan').count(), 1)
  assert.equal(await b.p.locator('.os-plan b').textContent(), '采矿')
  assert.equal((await data(b.p, historyKey)).length, 2)
  await b.p.keyboard.press('Escape')
  assert.deepEqual(sent, ['chat', 'chat'])
  assert.deepEqual(errors, [])
  console.log(JSON.stringify(shots))
  assert(shots.every(([, , errors]) => errors.length === 0))
  console.log(
    'PASS two pilots, preview before sending or applying, files, history, restore, duplicate merge and layout',
  )
}, gameOpts)
