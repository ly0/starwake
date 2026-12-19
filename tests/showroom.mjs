// Real local game server and Chrome. The exhibit must work even if all
// game WebSockets are unavailable. Do not open or seed any live profiles.
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const tmp = await mkdtemp(join(tmpdir(), 'exhibit-'))
const dest = process.env.SW_TEST_ARTIFACTS
const full = process.argv.includes('--all')
if (dest) await mkdir(dest, { recursive: true })
let browser, child
try {
  const executable = join(tmp, 'server')
  execFileSync('go', ['build', '-trimpath', '-o', executable, './cmd/server'])
  child = spawn(executable, ['-data', join(tmp, 'data'), '-addr', '127.0.0.1:0'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const [message] = await once(child.stderr, 'data')
  const base = message.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
  assert.ok(base)
  child.stderr.resume()
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1520, height: 922 } })
  const p = await context.newPage()
  const bad = []
  const sockets = []
  p.on('pageerror', (e) => {
    bad.push(e.message)
    console.log('JS', e.stack)
  })
  p.on('response', (res) => {
    if (res.status() >= 400) bad.push([res.status(), res.url()])
  })
  p.on('request', (req) => {
    if (req.method() !== 'GET' || !req.url().startsWith(base)) bad.push([req.method(), req.url().slice(0, 100)])
  })
  p.on('console', (m) => {
    if (m.type() === 'error') bad.push(['console', m.text().slice(0, 200)])
  })
  p.on('websocket', (ws) => sockets.push(ws.url()))
  const health = async () => assert.equal((await (await fetch(base + 'health')).json()).online, 0)
  const screenshot = async (id) => {
    if (!dest) return
    await p.waitForTimeout(400)
    await p.screenshot({ path: join(dest, id + '.jpg'), quality: 96 })
  }
  const climb = async (token) => {
    await p.waitForFunction(
      (token) =>
        document.getElementById('space')?.dataset?.ready === token ||
        !!document.querySelector('#wait:not([hidden]) #retry:not([hidden])'),
      token,
      { timeout: 20000 },
    )
    assert.equal(await p.locator('#space').getAttribute('data-ready'), token)
  }
  const width = async (width, height) => {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(140)
  }
  const go = async (href) => p.goto(base + 'showroom.html' + href)
  async function wholeFleet() {
    await width(1620, 966)
    const highlights = [
      'KF-11',
      'RE-11',
      'PX-74',
      'FT-11',
      'JF-32',
      'CI-11',
      'DN-11',
      'ND-11',
      'XD-11',
      'LC-11',
      'CV-11',
      'CC-11',
      'FA-11',
      'FX-11',
      'SC-11',
      'SC-74',
      'XC-52',
      'TT-11',
      'TT-32',
      'TT-53',
      'TT-74',
      'XT-11',
      'XT-32',
      'XT-53',
      'XT-74',
      'SH-11',
      'HF-51',
      'AR-71',
      'SP-01',
    ]
    const seen = new Set()
    for (const [kind, limit] of [
      ['ship', 215],
      ['port', 15],
    ]) {
      await p.click('[data-library=' + kind + ']')
      // Each tab retains its own search. A preceding tour ends with a class filter.
      await p.fill('#search', '')
      await p.selectOption('#family', '')
      await p.waitForSelector('#space[data-ready]')
      const n = await p.locator('[data-pick]').count()
      assert.equal(n, limit)
      for (let i = 0; i < n; i++) {
        const id = await p.evaluate(
          ([i, kind]) => {
            document.querySelector('[data-pick="' + i + '"]').click()
            return location.hash.slice(1).split('/')[kind === 'ship' ? 0 : 1]
          },
          [i, kind],
        )
        await climb(id)
        const model = await p.locator('#space').getAttribute('data-model')
        assert(!seen.has(model), [model, id])
        seen.add(model)
        const state = await p.evaluate(() => {
          const canvas = document.querySelector('#model')
          const gl = canvas.getContext('webgl2')
          return [
            gl.isContextLost(),
            gl.getError(),
            document.querySelector('#fallback').hidden,
            document.querySelector('#wait').hidden,
          ]
        })
        assert.deepEqual(state, [false, 0, true, true], id)
        if (kind === 'port' || highlights.includes(id)) await screenshot('view-' + id)
        if ((i + 1) % 25 === 0 || i + 1 === limit) console.log('Rendered', kind, i + 1, limit, id)
      }
    }
    assert.equal(seen.size, 230)
    console.log('PASS 215 flyable models and 15 ports, no WebGL errors')
  }
  try {
    await go('')
    await climb('SC-74')
    await screenshot('carrier')
    await p.selectOption('#view', 'bow')
    await screenshot('bow')
    await p.selectOption('#view', 'plan')
    await screenshot('plan')
    await p.selectOption('#view', 'side')
    await screenshot('side')
    await p.selectOption('#view', 'stern')
    await screenshot('stern')
    await p.keyboard.press('Tab')
    await p.keyboard.press('v')
    assert.equal(await p.inputValue('#view'), 'plan')
    await p.click('#reset')
    assert.equal(await p.inputValue('#view'), 'home')
    await p.mouse.move(972, 398)
    await p.mouse.wheel(0, -665)
    await p.mouse.down({ button: 'right' })
    await p.mouse.move(586, 381, { steps: 10 })
    await p.mouse.up({ button: 'right' })
    await screenshot('detail')
    await p.dblclick('#model')
    console.log('Found', await p.locator('[data-pick]').count(), await p.title())
    await p.click('#compare')
    await p.waitForFunction(() => document.querySelector('.loft')?.dataset.ready === 's203 y5334')
    await screenshot('scale')
    await p.keyboard.press('Escape')
    await p.waitForFunction(() => !document.querySelector('.loft'))
    await p.click('#pickPort')
    await climb('5334')
    await screenshot('fort')
    await p.click('#sun')
    await p.click('#spin')
    await p.waitForTimeout(320)
    await p.click('#spin')
    await screenshot('fort-amber')
    await p.click('#pickShip')
    await climb('SC-74')
    await p.click('#drive')
    await screenshot('engines')
    await p.selectOption('#coat', '3')
    await p.click('#sun')
    await screenshot('paint')
    await p.click('#full')
    await screenshot('panorama')
    await p.keyboard.press('Escape')
    await p.fill('#search', 'TT-11')
    await p.locator('[data-pick]').first().click()
    await climb('TT-11')
    await screenshot('titan')
    await p.click('#sun')
    await p.selectOption('#coat', '0')
    await p.click('#drive')
    await p.fill('#search', '')
    for (const [w, h] of [
      [1024, 768],
      [1001, 672],
      [980, 712],
      [790, 800],
      [668, 376],
      [390, 844],
      [320, 568],
      [1440, 900],
    ]) {
      await width(w, h)
      await screenshot('show-' + w)
    }
    await go('?scale=1&pilots=discard#SC-74/NPC/ship/2/0/bow')
    await p.waitForFunction(() => document.querySelector('.loft')?.dataset.ready === 's203 p0')
    await screenshot('hospital')
    await p.keyboard.press('Escape')
    await climb('SC-74')
    await p.waitForFunction(() => !document.querySelector('.loft'))
    assert.equal(await p.inputValue('#view'), 'bow')
    assert.ok(!p.url().includes('discard'))
    assert.equal(await p.textContent('#verdict'), '舰型不符')
    await screenshot('hospital-after')
    await p.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text) => {
            window.testCopied = text
          },
        },
      }),
    )
    await p.click('#share')
    assert.equal(await p.evaluate(() => window.testCopied), base + 'showroom.html#SC-74/NPC/ship/2/0/bow')
    await p.click('#reset')
    await p.click('#sun')
    await p.fill('#search', '不存在的型号')
    assert.ok(await p.isVisible('[data-clear]'))
    await p.click('[data-clear]')
    assert.equal(await p.locator('[data-pick]').count(), 215)
    assert.ok(
      await p.locator('#entries [aria-current=true]').evaluate((el) => {
        const r = el.getBoundingClientRect(),
          b = el.parentNode.getBoundingClientRect()
        return r.top >= b.top - 1 && r.bottom <= b.bottom + 1
      }),
    )
    if (process.argv.includes('--tour')) {
      const { inspectTour } = await import('./titantour.mjs')
      await inspectTour({ p, go, climb, width, screenshot })
    }
    if (['--siege','--triage','--industry'].some(flag=>process.argv.includes(flag))) {
      const { inspectSiege } = await import('./siegetour.mjs')
      await inspectSiege({ p, go, climb, width, screenshot })
    }
    if (process.argv.includes('--terminal')) {
      const { inspectTerminal } = await import('./yardshow.mjs')
      await inspectTerminal({p, go, climb, width, screenshot})
    }
    if (full) await wholeFleet()
    assert.deepEqual(sockets, [])
    assert.deepEqual(bad, [])
    await health()
    console.log('PASS showroom on Chrome', browser.version())
  } catch (err) {
    await screenshot('problem')
    console.log('Issues', bad.slice(0, 4), sockets)
    throw err
  }
} finally {
  await browser?.close()
  if (child && child.exitCode === null && child.signalCode === null) {
    const gone = once(child, 'exit')
    child.kill('SIGTERM')
    await gone
  }
  await rm(tmp, { recursive: true })
}
