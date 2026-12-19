// Same Chrome profile, disposable game server. Keep its real signed pilot
// online and open a class in a second tab. The class operates entirely via
// the rendered controls and the private teaching endpoint.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { join } from 'node:path'
const timeout = process.argv.includes('--timeout')
const small = process.argv.includes('--small'),
  stress = timeout || process.argv.includes('--timed')
const tour = process.argv.includes('--fleet')
const code = stress ? 'FX-72' : small ? 'FA-74' : 'FA-11'
const out = process.env.SW_TEST_ARTIFACTS
const select = (i) => '#aidwatch [data-socket="' + i + '"]'
const slot = { shield: 1, armor: 2, hull: 3, power: 4 }
const prefix = small ? 'compact' : stress ? 'timed' : 'academy'
const waitFor = async (fn, timeout = 15500) => {
  const limit = Date.now() + timeout
  while (!fn()) {
    if (Date.now() > limit) throw Error('Timed out: ' + String(fn))
    await new Promise((r) => setTimeout(r, 80))
  }
}
await game(
  async (pilot, errors) => {
    const { p: base } = await pilot(1200, 820, undefined, 1, true)
    const server = new URL(base.url()).origin
    const health = async () => await (await fetch(server + '/health')).json()
    await base.waitForFunction(
      () => localStorage.swPilot && Object.keys(localStorage).some((k) => k.startsWith('swCharter.')),
    )
    assert.equal((await health()).online, 1)
    const identity = async () =>
      base.evaluate(() =>
        Object.entries(localStorage)
          .filter(([k]) => /^sw(Pilot|Charter|Previous|Guest|Pending|Seat)/.test(k))
          .sort(),
      )
    const saved = JSON.stringify(await identity())
    const p = await base.context().newPage()
    const set = (width, height) => p.setViewportSize({ width, height })
    p.setDefaultTimeout(12800)
    const grab = async (label) => {
      if (!out) return
      await p.screenshot({ path: join(out, prefix + '-' + label + '.jpg'), quality: 93 })
    }
    const seatMarker = () =>
      p.evaluate(() => [sessionStorage.swPending, sessionStorage.swGuest, sessionStorage.swSeatID])
    let returned = 0
    const channels = []
    const issues = []
    const requests = []
    let exercise
    p.on('pageerror', (e) => issues.push(e.message))
    p.on('console', (e) => {
      if (e.type() === 'error' || /THREE.WebGLProgram|VALIDATE_STATUS|shader error/i.test(e.text()))
        issues.push(e.text().slice(0, 200))
    })
    p.on('response', (r) => {
      if (r.status() >= 400) issues.push([r.status(), r.url()])
    })
    p.on('websocket', (ws) => {
      const path = new URL(ws.url()).pathname
      channels.push(path)
      ws.on('close', () => {
        if (path === '/practice') returned++
      })
      ws.on('framesent', (msg) => {
        if (path !== '/practice') return
        const m = JSON.parse(msg.payload)
        if (Object.hasOwn(m, 'token') || Object.hasOwn(m, 'enrollment'))
          issues.push('identity sent to practice')
        requests.push(m.op)
      })
      ws.on('framereceived', (msg) => {
        if (typeof msg.payload !== 'string' || path !== '/practice') return
        const m = JSON.parse(msg.payload)
        if (m.type === 'lesson') exercise = m
        if (m.type === 'welcome' && (m.token || !m.practice)) issues.push('account in exercise')
        if (m.type === 'error') issues.push(m.text)
      })
    })
    const ready = async (code) => {
      await p.locator('#hangar[data-ready="' + code + '"]').waitFor()
      assert(await p.isHidden('#status'))
      assert.equal(await p.getAttribute('[data-code="' + code + '"]', 'aria-pressed'), 'true')
      await p.waitForTimeout(320)
    }
    const fit = async () => {
      const x = await p.evaluate(() => {
        const bad = []
        if (document.body.scrollWidth > innerWidth + 1)
          bad.push(['body', document.body.scrollWidth, innerWidth])
        for (const el of document.querySelectorAll(
          '#clinicGuide,#clinicReport,#clinicTag,#hangar,#ships,#ships button,#start,#aidwatch,.aw-rack,#aidwatch footer',
        )) {
          const q = el.getBoundingClientRect()
          if (q.width > 0 && (el.clientWidth + 2 < el.scrollWidth || q.left < -1 || q.right > innerWidth + 1))
            bad.push([el.id || el.innerText, el.clientWidth, el.scrollWidth, q.x])
        }
        return bad
      })
      assert.deepEqual(x, [])
    }
    try {
      await set(small ? 390 : 1580, small ? 844 : 968)
      await p.goto(server + '/clinic.html#' + code)
      await ready(code)
      await fit()
      await grab('select')
      if (tour) {
        const sizes = [
          [1820, 970],
          [1160, 820],
          [896, 630],
          [768, 990],
          [412, 815],
          [320, 666],
        ]
        for (const [i, id] of ['FA-32', 'FA-53', 'FA-74', 'FX-11', 'FX-72', 'FA-11'].entries()) {
          await set(...sizes[i])
          await p.click('[data-code="' + id + '"]')
          await ready(id)
          await fit()
          await grab('hangar-' + id)
        }
        await set(1580, 968)
        await p.keyboard.press('g')
        await p.waitForFunction(
          () => document.querySelector('#open').style.getPropertyValue('--level') === '0%',
        )
        await p.keyboard.press('r')
        await p.waitForFunction(
          () => document.querySelector('#open').style.getPropertyValue('--level') === '100%',
        )
      }
      assert.deepEqual(channels, [])
      // A course can open in a restored tab or a copy of the account chooser
      // with a guest marker and a pending pilot switch. Never consume them.
      const reserved = ['pending-unchanged', 'guest-unchanged', 'pilot-unchanged']
      await p.evaluate(([pending, guest, id]) => {
        sessionStorage.swPending = pending
        sessionStorage.swGuest = guest
        sessionStorage.swSeatID = id
      }, reserved)
      if (stress) await p.click('[data-mode="1"]')
      await p.click('#start')
      await p.locator(select(0)).waitFor()
      await p.locator('#aidwatch .aw-hp').first().waitFor()
      await waitFor(() => exercise?.phase === 'core')
      await fit()
      await grab('brief')
      assert.deepEqual(await seatMarker(), reserved)
      assert.equal(exercise.total, stress ? 8 : 4)
      assert.equal((await health()).online, 1)
      await p.click(select(0))
      await p.locator('#content [data-cmd=fire]').filter({ hasText: '启动一轮' }).first().click()
      await grab('confirm')
      await p.click('#dialog [data-do=yes]')
      await waitFor(() => exercise.phase === 'rescue')
      if (await p.isVisible('#dialog[open]')) await p.keyboard.press('Escape')
      const row = (i) => '#aidwatch .aw-people [data-wingman="' + exercise.crew[i].id + '"]'
      await p.locator(row(1) + ' [data-aw=answer]').waitFor()
      assert.equal(exercise.completed, 0)
      await p.click(row(1) + ' [data-aw=answer]')
      assert.equal(exercise.completed, 0)
      if (timeout) {
        // Let the real clock run in Chrome. No scene or timer overrides.
        const first = await p.locator(row(1) + ' [data-aw=answer]').getAttribute('title')
        assert(first)
        await p.locator('#clinicGuide.alarm').waitFor({ timeout: 90000 })
        await grab('alarm')
        await p.locator('#clinicReport[open]').waitFor({ timeout: 36000 })
        await waitFor(() => returned === 1)
        assert.equal(exercise.phase, 'timeout')
        assert.equal(exercise.elapsed, 90)
        assert.equal(exercise.completed, 0)
        assert.equal(exercise.pulses, 0)
        assert.equal(exercise.repaired, 0)
        assert.equal(await p.textContent('#clinicResult'), '救援时间已到')
        assert.equal((await health()).online, 1)
        assert.equal(await p.isHidden('#disconnected'), true)
        assert.deepEqual(await seatMarker(), reserved)
        assert(saved === JSON.stringify(await identity()), 'identity changed at timeout')
        await grab('timeout')
        await fit()
        assert.deepEqual(issues, [])
        console.log(
          'PASS challenge 90s timeout, zero automatic credit, released room, live account unchanged',
        )
        return
      }
      const bound = new Set()
      for (let round = 1; round <= 4; round++) {
        await waitFor(() => exercise.round === round, 33000)
        const tasks = exercise.tasks
        for (const task of tasks) {
          const id = task.seat
          const n = row(id)
          await p.locator(n + '[data-kind="' + task.kind + '"]').waitFor()
          if (!bound.has(id)) {
            await p.click(n + ' [data-aw=lock]')
            bound.add(id)
          }
        }
        for (const task of tasks) {
          const id = task.seat
          const n = row(id)
          const key = slot[task.kind]
          await p.click(n + ' [data-aw=focus]')
          await p.locator(n + '.aw-ready').waitFor()
          await p.waitForFunction(
            (k) =>
              /预计 \+[1-9]/.test(
                document.querySelector('.matching:not(.running)[data-socket="' + k + '"]')?.title,
              ),
            key,
          )
          if (round === 1 && task.kind === 'shield') {
            await p.click('#aidwatch [data-act=pair]')
            await p.waitForTimeout(900)
            await grab('pair')
            await p.click('#aidwatch [data-aw=group]')
            await p.waitForFunction(
              () => document.querySelector('#world')?.dataset.supportEye?.split(' / ').length === 3,
            )
            await p.waitForTimeout(1200)
            await grab('formation')
            await fit()
            assert.equal(await p.getAttribute('#aidwatch [data-aw=group]', 'aria-pressed'), 'true')
            assert.equal(await p.locator('#aidwatch .aw-ready').count(), stress ? 2 : 1)
            const framing = await p.evaluate(() => {
              const r = document.querySelector('#aidwatch').getBoundingClientRect()
              const values = document
                .querySelector('#world')
                .dataset.supportEye.split(' / ')
                .map((t) => t.split(' ').map(Number))
              return {
                width: innerWidth,
                height: innerHeight,
                overlay: [r.left, r.top, r.right, r.bottom],
                values,
                clipped: values.some(
                  ([x, y, z]) =>
                    x < 0 ||
                    x > innerWidth ||
                    y < 0 ||
                    y > innerHeight ||
                    z < -1 ||
                    z > 1 ||
                    (x > r.left && x < r.right && y > r.top && y < r.bottom),
                ),
              }
            })
            assert(!framing.clipped, JSON.stringify(framing))
          }
          await p.click(select(key))
          await p.waitForTimeout(240)
          await grab(round + '-' + task.kind)
          if (await p.isVisible('#dialog[open]')) throw Error('unexpected review')
        }
        await fit()
      }
      await p.locator('#clinicReport[open]').waitFor({ timeout: 31000 })
      await waitFor(() => returned === 1)
      assert.equal(await p.isHidden('#disconnected'), true)
      assert.equal(await p.textContent('#clinicResult'), '护航编队脱险')
      await fit()
      await grab('rescued')
      assert.equal(exercise.phase, 'saved')
      assert.equal(exercise.total, exercise.completed)
      assert(exercise.repaired > 0)
      assert.equal(exercise.pulses, exercise.total / 4)
      assert.equal(requests.filter((k) => k === 'systemCycle').length, exercise.total + 1)
      assert.deepEqual(channels, ['/practice'])
      assert(saved === JSON.stringify(await identity()), 'pilot selection or identity changed')
      assert.equal((await health()).online, 1)
      assert.deepEqual(issues, [])
      console.log(
        'PASS',
        code,
        exercise.total,
        'effective calls',
        exercise.elapsed,
        'seconds',
        exercise.repaired,
        'HP',
      )
      await p.locator('#clinicReport footer a').first().click()
      await ready(code)
      assert.deepEqual(await seatMarker(), reserved)
      if (tour) {
        exercise = undefined
        await p.click('#start')
        await p.locator(select(0)).waitFor()
        await waitFor(() => exercise?.phase === 'core')
        assert.equal(exercise.completed, 0)
        assert.deepEqual(channels, ['/practice', '/practice'])
        await p.click('#clinicGuide a')
        await ready(code)
        assert.deepEqual(await seatMarker(), reserved)
        assert(saved === JSON.stringify(await identity()), 'pilot selection changed after retry')
        // Unknown identifiers must not fall back to the real pilot.
        await p.goto(server + '/?practice=invalid&guest=1&pilots=1')
        await p.locator('#disconnected:not([hidden]) a').first().waitFor()
        assert.match(await p.innerText('#disconnected'), /演练舰型无效/)
        assert.deepEqual(channels, ['/practice', '/practice'])
        assert.deepEqual(await seatMarker(), reserved)
        assert.deepEqual(issues, [])
      }
      await p.close()
      assert.equal((await health()).online, 1)
      assert(await base.evaluate(() => !document.querySelector('#disconnected:not([hidden])')))
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log('failed state', exercise?.phase, exercise?.completed, requests.slice(-12), issues.slice(-3))
      if (!p.isClosed()) await grab('failed')
      throw e
    }
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
