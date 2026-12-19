// Exercise a real same-port release using isolated storage and two unmodified
// running browser tabs. Never touch the user's service or save directory.
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { fixtures } from './fixtures.mjs'
const previous = process.env.SW_EARLIER_DRIVE,
  client = process.env.SW_EARLIER_WEB
if (!previous || !client) throw Error('Please specify SW_EARLIER_DRIVE and SW_EARLIER_WEB')
const folder = await mkdtemp(join(tmpdir(), 'starwake-drive-migration-'))
const data = join(folder, 'profiles'),
  fresh = join(folder, 'tested')
const errors = []
let server, browser, endpoint
async function run(path, web) {
  server = spawn(resolve(path), ['-web', resolve(web), '-data', data, '-addr', endpoint?.host || '127.0.0.1:0'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const [header] = await once(server.stderr, 'data')
  const url = new URL(header.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0])
  if (endpoint) assert.equal(url.href, endpoint.href)
  endpoint = url
  server.stderr.on('data', (chunk) => {
    if (/panic|failed|error/i.test(chunk)) errors.push('server error')
  })
}
async function drain() {
  if (server && server.exitCode === null && !server.signalCode) {
    const done = once(server, 'exit')
    server.kill('SIGTERM')
    const [code] = await done
    assert.equal(code, 0)
  }
}
try {
  execFileSync('go', ['build', '-o', fresh, './cmd/server'])
  const tokens = await fixtures(data, [{ Credits: 34791 }, { Credits: 52826 }])
  await run(previous, client)
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-webgl'] })
  const tabs = await Promise.all(
    tokens.map(async (token, i) => {
      const p = await browser.newPage({ viewport: { width: 1380, height: 820 } })
      p.on('pageerror', (e) => errors.push(e.message))
      let n = 0
      p.on('websocket', (w) => {
        if (w.url().endsWith('/ws')) n++
      })
      await p.addInitScript((token) => {
        localStorage.swPilot = token
      }, token)
      await p.goto(endpoint.href)
      await p.locator('#dossier button').first().waitFor()
      await p.waitForFunction(() => !document.querySelector('#disconnected')?.offsetWidth)
      await p.waitForTimeout(330)
      assert.equal(n, 1)
      return { p, i, connections: () => n }
    }),
  )
  const health = () => fetch(new URL('health', endpoint)).then((r) => r.json())
  assert.equal((await health()).online, 2)
  await drain()
  const record = async () =>
    (await readFile(join(data, 'pilots.jsonl'), 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
  const a = await record()
  assert(a[0].seal)
  const clock = performance.now()
  await run(fresh, 'web')
  const by = performance.now() + 14000
  while ((await health()).online !== 2 || tabs.some((p) => p.connections() < 2)) {
    assert(performance.now() < by)
    await new Promise((r) => setTimeout(r, 50))
  }
  const elapsed = performance.now() - clock
  await Promise.all(
    tabs.map(async ({ p, i }) => {
      await p.waitForFunction(() => document.querySelector('#disconnected')?.hidden)
      await p.keyboard.press('i')
      await p.locator('.yard').waitFor({ timeout: 5000 })
      await p.keyboard.press('Escape')
      await p.keyboard.press('5')
      await p.waitForFunction(() => +document.querySelector('#speed').textContent >= 200)
      const speed = +(await p.locator('#speed').innerText())
      await p.keyboard.press('Space')
      assert(speed > 0 && speed < 1800)
      assert(await p.evaluate((t) => localStorage.swPilot === t, tokens[i]))
      console.log('previous client', i, 'rejoined and moving', speed)
      await p.reload()
      await p.locator('#drive-tab').waitFor()
      await p.keyboard.press('Alt+a')
      await p.locator('#drive-console').waitFor()
      assert(await p.evaluate((t) => localStorage.swPilot === t, tokens[i]))
    }),
  )
  assert.equal((await health()).saveErrors, 0)
  await drain()
  const b = await record()
  assert(b[0].seal)
  assert.deepEqual(
    b.map((row) => [row.id, row.state.Credits]).sort(),
    a.map((row) => [row.id, row.state.Credits]).sort(),
  )
  assert.equal(b.length, 2)
  assert.deepEqual(errors, [])
  console.log(
    'PASS both existing sessions reconnected without a refresh in',
    Math.round(elapsed),
    'ms, new controls after reload, sealed identities and balances unchanged',
  )
  if (process.env.SW_TEST_AIR) {
    assert.ok(!process.env.SW_TEST_LIGHTRUN)
    await run(fresh, 'web')
    const one = tabs[0].p,
      two = tabs[1].p
    const rejoin = async () => {
      const started = performance.now()
      do {
        assert.ok(performance.now() - started < 18500)
        await new Promise((r) => setTimeout(r, 64))
      } while ((await health()).online !== 2)
      for (const p of [one, two]) await p.waitForFunction(() => document.querySelector('#disconnected')?.hidden)
    }
    await rejoin()
    for (const p of [one, two]) {
      if (await p.locator('#drive-console').isVisible()) await p.keyboard.press('Escape')
      assert.equal(await p.getAttribute('#air-call', 'aria-pressed'), 'false')
    }
    await one.keyboard.press('Alt+x')
    const first = one.locator('#air-live [data-air="0"]')
    if ((await first.innerText()).includes('离港')) {
      await first.click()
      await one.waitForTimeout(750)
    }
    // The first contact leads to the ore field. Arrival alone must not start extraction.
    await one.waitForFunction(() =>
      document.querySelector('#air-live [data-air="0"]')?.innerText.includes('折航至星砂矿带'),
    )
    await first.click()
    await one.waitForFunction(() => document.querySelector('#air-live')?.innerText.includes('保持航向'))
    await one.waitForFunction(
      () => document.querySelector('#air-live [data-air="0"]')?.innerText.includes('采集'),
      null,
      { timeout: 45000 },
    )
    await first.click()
    await one.waitForFunction(() => document.querySelector('#air-live')?.innerText.includes('接近矿脉'))
    await one.waitForFunction(() => document.querySelector('#air-live')?.dataset.stage === 'ready', null, {
      timeout: 45000,
    })
    await one.keyboard.press('Space')
    await one.waitForTimeout(630)
    await drain()
    await one.waitForFunction(() => document.querySelector('#air-live .air-link'))
    await first.evaluate((b) => b.click())
    const before = await record()
    assert.equal(before.find((r) => r.state.Credits === 34791).state.Career?.chapter || 0, 0)
    await run(fresh, 'web')
    await rejoin()
    await one.waitForFunction(
      () =>
        !document.querySelector('#air-live .air-link') &&
        document.querySelector('#air-live')?.dataset.stage === 'ready',
    )
    assert.equal(await two.getAttribute('#air-call', 'aria-pressed'), 'false')
    await first.evaluate((b) => {
      b.click()
      b.click()
    })
    await one.waitForFunction(() => document.querySelector('#air-live')?.dataset.stage === 'dock')
    assert.equal((await health()).saveErrors, 0)
    await drain()
    const saved = await record()
    assert.equal(saved.length, 2)
    // A checkpoint stores one digest on row zero for the entire file.
    const verified = execFileSync('go', ['run', './cmd/vault', '-file', join(data, 'pilots.jsonl')], {
      encoding: 'utf8',
    })
    assert.match(verified, /VERIFIED pilots=2 .*sealed=true/)
    assert.equal(saved.find((r) => r.state.Career?.chapter === 1)?.state.Credits, 34791 + 2600)
    assert.ok(saved.find((r) => r.state.Credits === 52826))
    assert.deepEqual(errors, [])
    console.log(
      'PASS airwaves, active private preference, offline receipt ignored, two returning pilots, one 2600 credit reward',
    )
  }
  // Optional second restart. Keep one record open while the other pilot
  // is still under power. No refresh and no profile edits between boots.
  if (process.env.SW_TEST_LIGHTRUN) {
    await run(fresh, 'web')
    const active = async () => {
      const by = performance.now() + 15000
      while ((await health()).online !== 2) {
        assert(performance.now() < by)
        await new Promise((r) => setTimeout(r, 50))
      }
      for (const { p } of tabs) await p.waitForFunction(() => document.querySelector('#disconnected')?.hidden)
    }
    await active()
    const launch = async (p) => {
      await p.keyboard.press('Alt+u')
      await p.waitForFunction(() => document.querySelector('[data-lamp=go]')?.innerText === '全推力出发')
      await p.locator('[data-lamp=go]').click()
      await p
        .locator('#light-desk[data-page=flight]')
        .waitFor({ timeout: 2200 })
        .catch(async (e) => {
          console.log('unexpected launch state', await p.locator('#light-desk').innerText())
          throw e
        })
    }
    const [one, two] = tabs.map((tab) => tab.p)
    await launch(one)
    await one.waitForFunction(() => document.querySelector('[data-ll=seconds]')?.innerText === '收油')
    await one.keyboard.press('Space')
    await one.locator('#light-desk[data-page=finish]').waitFor({ timeout: 27000 })
    const badge = await one.locator('.lc-score span').innerText()
    assert.match(badge, /^\+[\d,]+ CR/)
    await one.locator('[data-lamp=trace]').click()
    await launch(two)
    await two.waitForFunction(
      () => parseInt(document.querySelector('[data-ll=speed]')?.innerText.replaceAll(',', '')) > 600,
    )
    await drain()
    const c = await record()
    // Checkpoint seals are stored once on the first row and cover the
    // entire snapshot. The clean restart below validates the digest.
    assert.equal(c.length, 2)
    assert.equal(c[0].seal?.length, 64)
    assert.equal(c[1].seal, undefined)
    const stable = c.find((row) => row.state.Career?.lightsBook)
    const cut = c.find((row) => !row.state.Career?.lightsBook)
    assert.ok(stable?.state.Career.lightsBook[0].steps > 0)
    assert.equal(stable.state.Credits, 34791 + Number(badge.replace(/\D/g, '')))
    assert.equal(cut.state.Credits, 52826)
    assert.ok(c.every((row) => !row.state.lightRun))
    await run(fresh, 'web')
    await active()
    for (const { p } of tabs) {
      assert.ok(await p.locator('#light-desk').isHidden())
      assert.equal(await p.locator('.lc-log').count(), 0)
      await p.keyboard.press('Alt+u')
      await p.locator('#light-desk[data-page=intro]').waitFor()
    }
    await one.waitForFunction(() => document.querySelector('.lc-record')?.innerText.includes('最佳'))
    assert.doesNotMatch(await two.locator('.lc-record').innerText(), /最佳/)
    assert.equal((await health()).saveErrors, 0)
    await drain()
    const after = await record()
    const ledger = (rows) => rows.map((row) => [row.id, row.state.Credits, row.state.Career?.lightsBook]).sort()
    assert.deepEqual(ledger(after), ledger(c))
    assert.deepEqual(errors, [])
    console.log(
      'PASS both subjects rejoined during debrief and in-flight interruption, signed single payment and transient reset',
      badge,
    )
  }
} finally {
  await browser?.close()
  await drain()
  await rm(folder, { recursive: true, force: true })
}
