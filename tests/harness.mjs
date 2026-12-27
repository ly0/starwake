import { fixtures } from './fixtures.mjs'
import { sceneDecoder } from '../web/stream.js'
import { positionLimitKM, positionEnvelope } from '../web/positionlimit.js'
import { readWakes } from '../web/waketrack.js'
import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { readFile, mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Always run against a fresh server with isolated player profiles.
export async function game(
  test,
  { gpu = true, states, prepare, enroll, pilotIds, pilotNames, universe, serverBinary, touch = false, school = false } = {},
) {
  const dir = await mkdtemp(join(tmpdir(), 'starwake-check-'))
  let server, browser, base, tokens
  const errors = []
  const artifact = process.env.SW_TEST_ARTIFACTS
  if (artifact) await mkdir(artifact, { recursive: true })
  async function run() {
    server = spawn(
      serverBinary || join(dir, 'server'),
      ['-data', join(dir, 'profiles'), '-addr', '127.0.0.1:0'],
      {
        stdio: ['ignore', 'ignore', 'pipe'],
      },
    )
    const [chunk] = await once(server.stderr, 'data')
    base = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
    assert.ok(base, chunk.toString())
    server.stderr.on('data', (msg) => {
      if (/panic|error|failed/i.test(msg)) errors.push(msg.toString())
    })
  }
  async function stop() {
    if (server && server.exitCode === null && server.signalCode === null) {
      const done = once(server, 'exit')
      server.kill('SIGINT')
      await done
    }
  }
  const connections = new Set()
  // For a migration test, drain only the isolated old instance, then
  // boot the workspace server on its signed temporary checkpoint. Keep
  // player keys inside the harness. Return only the synthetic game states.
  async function upgrade() {
    assert.ok(serverBinary, 'an earlier executable must be provided')
    for (const seat of connections) seat.close()
    await stop()
    const saved = (await readFile(join(dir, 'profiles', 'pilots.jsonl'), 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    assert.ok(saved[0]?.seal)
    serverBinary = join(dir, 'server')
    execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
    await run()
    return saved.map((row) => row.state)
  }
  // Optional additional seats for formations. These are ordinary game
  // sockets on this disposable server, driven only by public commands.
  async function companion(index, mode = 's3') {
    const w = new WebSocket(new URL('ws', base.replace('http:', 'ws:')))
    connections.add(w)
    const decode = sceneDecoder()
    const seat = {
      send: (op, q = {}) => w.send(JSON.stringify({ op, ...q })),
      close: () => w.close(),
    }
    w.binaryType = 'arraybuffer'
    w.onmessage = ({ data }) => {
      try {
        const q = decode(data)
        if (!q || q.type === 'welcome') return
        if (q.type === 'error') errors.push(q.text)
        seat[q.type] = q
        if (q.owner) seat.self = q.owner
        seat.onSnapshot?.(q)
      } catch (e) {
        errors.push(e.message)
      }
    }
    await once(w, 'open')
    seat.send('join', { mode, token: tokens[index], name: '同行' + index })
    const deadline = Date.now() + 11000
    while (!seat.self || !seat.scene) {
      if (Date.now() > deadline || errors.length) throw Error(errors[0] || 'missing companion')
      await new Promise((resolve) => setTimeout(resolve, 24))
    }
    return seat
  }
  async function pilot(width = 1440, height = 888, index, deviceScaleFactor = 1, keepProfile = false) {
    const options = { viewport: { width, height }, deviceScaleFactor, hasTouch: touch }
    // An explicit context can outlive its first tab. A replacement tab in
    // that context gets Chrome's saved credentials but no fixture script.
    const p = keepProfile
      ? await (await browser.newContext(options)).newPage()
      : await browser.newPage(options)
    p.setDefaultTimeout(10000)
    p.on('pageerror', (e) => errors.push(e.stack || e.message))
    p.on('console', (m) => {
      if (
        m.type() === 'error' ||
        /Using stock frigate/.test(m.text()) ||
        (gpu && /3D renderer unavailable/.test(m.text()))
      )
        errors.push(m.text())
    })
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
    })
    await p.addInitScript({
      content: `(() => { const positionLimitKM = ${positionLimitKM}; ${positionEnvelope.toString()}\n${readWakes.toString()}\nwindow.testSceneDecoder = ${sceneDecoder.toString()} })()`,
    })
    await p.addInitScript(() => {
      // WebGL sessions can load more than the default 250 resources before
      // the last hull is inspected. Preserve the timings for asset tests.
      performance.setResourceTimingBufferSize(2048)
      // An independent reading from the wire. Do not import the client's
      // display or geometry code here: errors there must fail the test.
      window.testGap = (a, b) => {
        const radius = (e) => {
          if (window.testRim && e.kind === 'gate' && !(e.rimM > 0)) throw Error('missing rim')
          return (e.rimM || 0) / 1000
        }
        return Math.max(0, Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)) - radius(a) - radius(b))
      }
      const Socket = window.WebSocket
      window.WebSocket = class extends Socket {
        constructor(...args) {
          super(...args)
          const decode = window.testSceneDecoder({ privateFix: true })
          window.messages = {}
          window.completedStep = undefined
          this.addEventListener('message', (e) => {
            const m = decode(e.data)
            if (!m) return
            // Do not expose the welcome bearer token to test reports.
            if (m.type === 'welcome') {
              window.testPanelFeatures = {
                equipment: !!m.features?.equipment,
                equipmentMarket:!!m.features?.equipmentMarket,
                stationQuotes:!!m.features?.stationQuotes,
                skillbooks: !!m.features?.skillbooks,
                studyPlans: !!m.features?.studyPlans,
              }
              window.testRim = !!m.features?.gateRim
              window.testGateCenter = m.features?.gateCenter === true
              window.testKeel = m.features?.keel === true && Array.isArray(m.keelRadii)
              return
            }
            // Keep the actual command receipt. A requested refresh can arrive
            // before Playwright inspects the last survey update.
            if (m.type === 'survey' && m.done === 'step') window.completedStep = m
            window.messages[m.type] = m
            if (m.owner) window.messages.self = m.owner
            window.testOnSnapshot?.(m)
          })
        }
      }
    })
    if (index !== undefined)
      await p.addInitScript((token) => {
        localStorage.swPilot = token
      }, tokens[index])
    if (prepare) await prepare(p)
    await p.goto(new URL(enroll ? '/' : '/?quick=1',base).href)
    if(enroll)await enroll(p)
    const wait = async (fn, arg = null, timeout = 15000) => p.waitForFunction(fn, arg, { timeout })
    await wait(() => messages.self && messages.brief && document.querySelector('#dossier button'))
    const click = (q) => p.locator(q).first().click()
    const open = (page) => click('nav [data-page=' + page + ']')
    const tab = (name) => click('.paneTabs [data-tab=' + name + ']')
    const close = () => click('#dialog [data-do=close]')
    const action = (name) => click('#content [data-do=' + name + ']')
    const dock = async () => {
      await click('#modules [data-act=dock]')
      await click('#modules [data-act=boost]')
      // A gate grid requires an inter-orbit leg plus the decelerating
      // approach inside the destination grid before services are usable.
      await wait(() => messages.self.docked && document.querySelector('#services button'), null, 40000)
    }
    const snapshot = async (id) => {
      if (!artifact) return
      await p.screenshot({ path: join(artifact, id + '.jpg'), quality: 94 })
    }
    return { p, wait, click, open, tab, close, action, dock, snapshot }
  }
  try {
    if (!serverBinary) execFileSync('go', ['build', '-o', join(dir, 'server'), './cmd/server'])
    tokens = await fixtures(join(dir, 'profiles'), states, pilotIds, pilotNames, universe, school)
    await run()
    browser = await chromium.launch({
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
      headless: true,
      args: gpu
        ? [
            '--enable-gpu',
            '--enable-unsafe-swiftshader',
            ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
          ]
        : ['--disable-webgl'],
    })
    await test(pilot, errors, companion, upgrade)
    assert.deepEqual(errors, [])
  } catch (e) {
    for (const p of browser?.contexts().flatMap((c) => c.pages()) || []) {
      console.warn(
        (
          await p
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-900),
      )
      if (artifact) await p.screenshot({ path: join(artifact, 'failure.jpg'), quality: 95 }).catch(() => {})
    }
    if (errors.length) console.warn(errors)
    throw e
  } finally {
    for (const c of connections) c.close()
    await browser?.close()
    await stop()
    await rm(dir, { recursive: true, force: true })
  }
}
