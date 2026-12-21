// Run against a disposable process with an empty profile directory.
// CHROME_PATH can point to a Chromium executable on machines without Chrome.
import { chromium } from 'playwright'
import { gateKey } from '../web/galaxy.js'
import { display } from './display.mjs'
import { strict as assert } from 'node:assert'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'starwake-ui-'))
let server, browser, base
const errors = []
const commands = new WeakMap()
const waitFor = async (page, sel, pattern, timeout = 18000) => {
  try {
    await page.waitForFunction(
      ([q, re]) => new RegExp(re).test(document.querySelector(q)?.textContent || ''),
      [sel, pattern],
      { timeout },
    )
  } catch (e) {
    throw Error(
      'Expected ' +
        sel +
        ' to match ' +
        pattern +
        '\n' +
        (await page.locator('body').innerText()).slice(-1200),
      { cause: e },
    )
  }
}
const click = (page, q) => page.locator(q).first().click({ timeout: 6000 })
const close = (page) => click(page, '#dialog [data-do=close]')
async function pilot(name) {
  const p = await browser.newPage({ viewport: { width: 1366, height: 810 } })
  const operations = []
  commands.set(p, operations)
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      const { op, target } = JSON.parse(payload)
      if (!['ping', 'join', 'brief'].includes(op)) operations.push([op, target])
    }),
  )
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || /Using stock frigate|3D renderer unavailable/.test(m.text()))
      errors.push(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
  })
  await p.goto(new URL('/?quick=1',base).href)
  await waitFor(p, '#credits', '28,500')
  await click(p, '#pilot')
  await p.fill('#newName', name)
  await click(p, '[data-form=rename] button')
  await waitFor(p, '#toasts', name)
  return p
}
async function flightShortcuts(p) {
  const sent = commands.get(p)
  const row = (id) => p.locator('#rows [data-select="' + id + '"]')
  await p.keyboard.press('Alt+c')
  await waitFor(p, '#dialog h2', '舰船货舱')
  await close(p)
  await row('beacon').click({ modifiers: ['Control'] })
  await waitFor(p, '#locks', '出港引航标')
  await row('beacon').click({ modifiers: ['Control', 'Shift'] })
  await p.waitForFunction(() => !document.querySelector('#locks>div'))
  assert.equal(await p.locator('#locks>div').count(), 0)
  assert.equal(await p.locator('#rows .asteroid[data-select]').count(),0)
  await row('port').click()
  assert.equal(await p.locator('#commands button').count(), 7)
  assert.equal(await p.locator('#commands [data-act=portScale]').innerText(), '同尺')
  await p.keyboard.press('v')
  await p.keyboard.press('r')
  for (const [key, id, op, status] of [
    ['q', 'port', 'approach', '接近中'],
    ['w', 'beacon', 'orbit', '环绕中'],
  ]) {
    const index = sent.length
    await p.keyboard.down(key)
    await row(id).click()
    await p.keyboard.up(key)
    await waitFor(p, '#motion', status)
    assert.deepEqual(sent.slice(index), [[op, id]])
    await p.keyboard.press('Control+Space')
    await waitFor(p, '#motion', '待机')
  }
  const before = sent.length
  await p.keyboard.down('s')
  await row('beacon').click()
  await p.keyboard.up('s')
  await waitFor(p, '#toasts', '150 km')
  assert.ok(await p.locator('#commands [data-act=slip]').isDisabled())
  assert.deepEqual(sent.slice(before), [])
  const exit = gateKey(0, 1)
  await click(p, '#rows [data-hop="' + exit + '"]')
  await p.keyboard.press('d')
  await waitFor(p, '#motion', '折航校准')
  assert.deepEqual(sent.at(-1), ['jump', exit])
  await p.keyboard.press('Control+Space')
  await waitFor(p, '#motion', '待机')
  await p.keyboard.press('m')
  await waitFor(p, '#dialog h2', '星图')
  await close(p)
  await row('beacon').dblclick()
  await waitFor(p, '#motion', '接近中')
  await p.keyboard.press('Space')
  await waitFor(p, '#motion', '待机')
  await p.keyboard.press('s')
  await waitFor(p, '#toasts', '150 km')
  assert.equal(sent.some(([op]) => op === 'slip'), false)
  assert.ok(await p.locator('#commands [data-act=slip]').isDisabled())
  await waitFor(p, '#motion', '待机')
  await waitFor(p, '#rows [data-select=beacon] .velocity', '^[0-9]+$')
  console.log(
    'PASS cargo, Ctrl click, Q/W/S hold and tap, Ctrl+Space, D gate, double-click approach, short slip refusal and sampled velocity',
  )
}
async function fleet(p) {
  await click(p, 'nav [data-page=fleet]')
  await p.fill('#fleetName', '星潮测试队')
  await click(p, '[data-form=fleet] button')
  await waitFor(p, '#content', '离开舰队')
  await close(p)
}
async function dock(p) {
  await click(p, '#modules [data-act=dock]')
  await click(p, '#modules [data-act=boost]')
  await waitFor(p, '#motion', '已停靠', 53000)
}
try {
  execFileSync('go', ['build', '-o', join(dir, 'server'), './cmd/server'])
  server = spawn(join(dir, 'server'), ['-data', join(dir, 'profiles'), '-addr', '127.0.0.1:0'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const [chunk] = await once(server.stderr, 'data')
  base = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
  assert.ok(base, chunk.toString())
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'chrome' }),
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  })
  const a = await pilot('飞行员甲'),
    b = await pilot('飞行员乙')
  await waitFor(a, '#rows', '飞行员乙')
  await display(a)
  await flightShortcuts(b)
  await a.fill('#say input', '已就位 <test>')
  await a.press('#say input', 'Enter')
  await waitFor(b, '#messages', '已就位 <test>')
  assert.equal(await b.locator('#messages test').count(), 0)
  await fleet(a)
  await fleet(b)
  await click(a, '#rows [data-select=g1]')
  await click(a, 'nav [data-page=fleet]')
  await waitFor(a, '#content', '飞行员乙')
  const active = await b.locator('#rows .active').getAttribute('data-select')
  assert.ok(active && active !== 'g1')
  await click(a, '[data-do=broadcast]')
  await waitFor(b, '#fleet-bar [data-call=pick]', '巡防')
  await click(b, '#fleet-bar [data-call=answer]')
  await waitFor(a, '#fleet-bar [data-call=answer]', '撤回 1')
  assert.equal(await b.locator('#rows .active').getAttribute('data-select'), active)
  await click(b, '#fleet-bar [data-call=pick]')
  await waitFor(b, '#rows .active', '巡防')
  console.log('PASS two browsers, chat, fleet, broadcast')
  await click(a, '#tabs [data-filter=asteroid]')
  await click(a, '#rows [data-hop=way-14]')
  await a.keyboard.press('s')
  await waitFor(a,'#rows [data-select=o14-a3]', '星砂',38000)
  await a.locator('#rows [data-select=o14-a1]').click({button:'right'})
  await click(a,'[data-context=lock]')
  await waitFor(a,'#locks','矿|钛辉石|蓝冰|夜铱')
  await click(a,'#rows [data-select=o14-a3]')
  await click(a, '#commands [data-act=mine]')
  await waitFor(a, '#motion', '锁定矿脉|接近矿脉')
  await a.keyboard.press('3')
  await waitFor(a, '#motion', '采集中',42000)
  await waitFor(a, '#locks', '星砂')
  assert.equal(await a.locator('#locks>div').count(), 2)
  await dock(b)
  await waitFor(a, '#objective', '领取报酬')
  await click(a, '#objective button')
  await waitFor(a, '#credits', '30,900')
  await click(a, '#objective button')
  await waitFor(a, '#objective', '肃清')
  await dock(a)
  await click(a, 'nav [data-page=market]')
  await click(a, '.paneTabs [data-tab=quay]')
  await a.fill('#price', '150')
  await a.fill('#units', '5')
  await click(a, '[data-do=offer]')
  await waitFor(a, '#content', '我的挂单')
  await click(b, 'nav [data-page=market]')
  await click(b, '.paneTabs [data-tab=quay]')
  await waitFor(b, '#content', '飞行员甲')
  await b.fill('input[id^=amt]', '2')
  await click(b, '[data-do=trade]')
  await waitFor(b, '#credits', '28,200')
  await waitFor(a, '#credits', '31,200')
  await click(a, '[data-do=cancel]')
  await waitFor(a, '#content', '发布挂单')
  await click(a, '.paneTabs [data-tab=desk]')
  await click(a, '[data-do=all]')
  await waitFor(a, '#panelNotice', '售出')
  await a.fill('#quantity', '60')
  await click(a, '[data-do=buy]')
  await waitFor(a, '#panelNotice', '购入')
  await close(a)
  await close(b)
  await click(a, 'nav [data-page=ship]')
  await click(a, '.paneTabs [data-tab=core]')
  await click(a, '[data-do=upgrade]')
  await waitFor(a, '#tier', 'II')
  await click(a, '[data-do=fabricate][data-fit="2"]')
  await click(a, '[data-do=fit][data-fit="2"]')
  await waitFor(a, '#content .in-use', '凝光护盾')
  await close(a)
  const saved = await a.locator('#credits').textContent()
  await a.reload()
  await waitFor(a, '#tier', 'II')
  assert.equal(await a.locator('#credits').textContent(), saved)
  await click(a, 'nav [data-page=ship]')
  await click(a, '.paneTabs [data-tab=core]')
  await waitFor(a, '#content .in-use', '凝光护盾')
  await close(a)
  console.log('PASS right click, multi-target lock, manufacture, fitting and module persistence')
  console.log(
    'PASS mining, claim, docking, player listing, partial fill, NPC sale, upgrade, reconnect',
  )
  await a.waitForSelector('#mooring-seal .mooring-hold', { state: 'detached' })
  await click(a, '#modules [data-act=undock]')
  await waitFor(a, '#motion', '待机')
  await a.keyboard.press('6')
  await waitFor(a,'#rows .breach[data-select]','裂隙')
  await click(a,'#rows .breach[data-select]')
  await a.keyboard.press('a')
  await click(a,'#dialog [data-do=launch]')
  await waitFor(a,'#motion','裂隙')
  await a.keyboard.press('3')
  await click(a, '#tabs [data-filter=pirate]')
  await waitFor(a,'#rows .raider[data-select]','空鸣',49000)
  await click(a,'#rows .raider[data-select]')
  await click(a, '#commands [data-act=attack]')
  await waitFor(a, '#motion', '交战中')
  await a.keyboard.press('3')
  await waitFor(a, '#objective', '领取报酬', 30000)
  await click(a, '#objective button')
  await waitFor(a, '#objective', '下一份')
  await click(a, '#objective button')
  await waitFor(a, '#objective', '穿越')
  await a.keyboard.press('t')
  assert.equal(await a.locator('body.tactical').count(), 1)
  await a.keyboard.press('t')
  await click(a, 'nav [data-page=map]')
  await click(a, '[data-dest="64"]')
  await click(a, '[data-do=jump]')
  await waitFor(a, '#motion', '折航校准')
  // A direct transfer can go through in a single server step after
  // arrival. There may be no separately published approach frame.
  await waitFor(a, '#zone', '0064', 56000)
  await waitFor(a, '#objective', '领取报酬')
  assert.equal(await a.locator('#locals').textContent(), '1')
  console.log('PASS NPC combat, bounty, tactical display, gate transit and sector isolation')
  await click(a, 'nav [data-page=map]')
  await click(a, '[data-do=planner]')
  await a.fill('.route-find input', '16')
  await a.press('.route-find input', 'Enter')
  await waitFor(a, '.route-summary', '2 跳')
  await click(a, '.route-summary .btn')
  await waitFor(a, '#zone', '0016', 85000)
  await waitFor(a, '#motion', '待机')
  console.log('PASS galaxy search and two-hop server-confirmed autopilot')
  await b.setViewportSize({ width: 390, height: 844 })
  await b.reload()
  await waitFor(b, '#motion', '已停靠')
  await click(b, '#services [data-act=exterior]')
  await click(b, '[data-act=collapseList]')
  await b.waitForSelector('#mooring-seal .mooring-hold', { state: 'detached' })
  await click(b, '#commands [data-act=undock]')
  await waitFor(b, '#motion', '待机')
  assert.deepEqual(errors, [])
  console.log('PASS mobile controls, no uncaught page errors or failed assets')
} finally {
  await browser?.close()
  if (server && server.exitCode === null) {
    const done = once(server, 'exit')
    server.kill('SIGINT')
    await done
  }
  await rm(dir, { recursive: true, force: true })
}
