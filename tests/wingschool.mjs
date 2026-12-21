import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { join } from 'node:path'
const flat = process.argv.includes('--flat')
const small = process.argv.includes('--small')
const quick = process.argv.includes('--short')
const out = process.env.SW_TEST_ARTIFACTS
await game(
  async (pilot, errors) => {
    const base = await pilot(1280, 820, undefined, 1, true)
    await base.p.keyboard.press('f')
    await base.tab('wing')
    const a = base.p.locator('a.wp-practice')
    assert.equal(await a.getAttribute('href'), '/?practice=wing')
    assert.equal(await a.getAttribute('rel'), 'noopener')
    const identity = () =>
      base.p.evaluate(() =>
        JSON.stringify(
          Object.entries(localStorage)
            .filter(([k]) => /^sw(Pilot|Charter|Previous|Guest|Pending|Seat)/.test(k))
            .sort(),
        ),
      )
    const saved = await identity()
    const p = await base.p.context().newPage()
    const channels = []
    const events = []
    let lesson, team
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (e) => {
      if (e.type() === 'error' || /THREE.WebGLProgram|VALIDATE_STATUS/.test(e.text()))
        errors.push(e.text().slice(0, 230))
    })
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push([r.status(), r.url()])
    })
    p.on('websocket', (ws) => {
      const path = new URL(ws.url()).pathname
      channels.push(path)
      ws.on('framesent', (msg) => {
        if (typeof msg.payload !== 'string') return
        const m = JSON.parse(msg.payload)
        if (m.token || m.name || m.op === 'join') errors.push('training connection sent identity')
        if (m.op === 'wing') events.push(m)
      })
      ws.on('framereceived', (msg) => {
        if (typeof msg.payload !== 'string') return
        const m = JSON.parse(msg.payload)
        if (m.type === 'error') errors.push(m.text)
        if (m.type === 'welcome' && (!m.practice || m.token)) errors.push('training account')
        if (m.type === 'lesson') {
          lesson = m
          console.log('lesson', m.phase, m.convoy)
        }
        if (m.type === 'fleet') team = m
      })
    })
    p.setDefaultTimeout(17000)
    await p.setViewportSize(small ? { width: 390, height: 844 } : { width: 1680, height: 998 })
    const shot = async (k) => {
      if (errors.length) throw Error(errors[0])
      await p.mouse.move(12, 42)
      if (out) await p.screenshot({ path: join(out, k + '.jpg'), quality: 95 })
      const overflow = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.wing-room,.wp-board,.wp-viewport,.wp-set,.wp-stage,.wp-progress,.wp-info,.wp-crew,.wp-tools,.wing-foot,.wing-people',
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => [el.className, el.clientWidth, el.scrollWidth]),
      )
      assert.deepEqual(overflow, [], k)
      console.log('checked', k)
    }
    const op = (m) => p.locator('[data-do="sail"][data-mode="' + m + '"]')
    const waitFor = async (fn, timeout = 33000) => {
      const until = Date.now() + timeout
      while (!fn()) {
        if (errors.length || Date.now() > until) throw Error(errors[0] || 'waiting for ' + fn)
        await p.waitForTimeout(90)
      }
    }
    try {
      await p.goto(new URL('/?practice=wing', base.p.url()).href)
      await op('offer').waitFor()
      await p.waitForTimeout(450)
      await shot('outbound')
      assert.equal(lesson.phase, 'outbound')
      assert.equal(team.members.length, 12)
      assert.match(await p.locator('.wp-set .on').textContent(), /箭阵/)
      await p.locator('.wp-shape').first().click()
      assert.ok(await op('offer').isDisabled())
      await p.locator('.wp-shape').nth(4).click()
      await op('offer').click()
      await waitFor(() => team.wing?.members.length >= 4)
      assert.ok(await op('fire').isDisabled())
      await op('leave').click()
      await op('offer').waitFor()
      assert.equal(team.wing, undefined)
      for (const i of [1, 2]) {
        const shape = i === 1 ? 4 : 5
        await op('offer').click()
        await waitFor(() => team.wing?.members.length === 12)
        assert.equal(team.wing.formation.shape, shape)
        assert.equal(team.wing.to === 0, i === 2)
        assert.deepEqual(
          team.wing.members.map((u) => u.number),
          Array.from({ length: 12 }, (_, j) => j + 1),
        )
        await waitFor(() => team.wing.members.every((d) => d.ready))
        await shot('formation-' + i)
        await op('fire').click()
        await waitFor(() => team.wing?.countdown >= 1)
        await shot('countdown-' + i)
        await waitFor(() => lesson.phase === 'cross')
        await p.waitForFunction(() => !document.querySelector('#dialog[open]'))
        await p.waitForTimeout(2500)
        await shot('sailing-' + i)
        if (!flat) {
          await p.waitForFunction(
            () => document.querySelector('#world').dataset.formationEye?.split(' ').length === 36,
          )
          await p.waitForTimeout(1200)
          await shot('middle-' + i)
          const measured = await p.evaluate(() => {
            const marks = [...document.querySelectorAll('.wing-brackets .wb-slot:not([hidden])')]
            const coordinates = document.querySelector('#world').dataset.formationEye.split(' ').map(Number)
            const offsets = marks.map((node) => {
              const r = new DOMMatrixReadOnly(getComputedStyle(node).transform)
              const j = (Number(node.querySelector('b').textContent) - 1) * 3
              return Math.hypot(r.e - coordinates[j], r.f - coordinates[j + 1])
            })
            const captions = marks
              .map((node) => node.querySelector('span'))
              .filter((n) => !n.hidden)
              .map((n) => n.getBoundingClientRect())
            const clear = captions.every((r, j) =>
              captions
                .slice(0, j)
                .every(
                  (a) => r.right <= a.left || r.left >= a.right || r.bottom <= a.top || r.top >= a.bottom,
                ),
            )
            return { offsets, clear, shown: captions.length }
          })
          assert.equal(measured.offsets.length, 12)
          assert.ok(measured.offsets.every((n) => Number.isFinite(n) && n < 1))
          assert.ok(measured.clear && measured.shown >= (small ? 5 : 10), JSON.stringify(measured))
          if (!small) {
            const toggle = p.locator('#banner .wp-signs')
            await toggle.click({ timeout: 4500 })
            await p.waitForSelector('.wing-brackets', { state: 'detached', timeout: 2500 })
            await p.waitForSelector('#banner .wp-signs[aria-pressed="false"]', { timeout: 2300 })
            await toggle.click({ timeout: 4500 })
            await p.waitForSelector('.wing-brackets .wb-slot', { state: 'attached', timeout: 2500 })
            await p.keyboard.press('t')
            await p.waitForSelector('body.tactical', { timeout: 2200 })
            await p.waitForSelector('.wing-brackets,#world[data-formation-eye]', {
              state: 'detached',
              timeout: 1800,
            })
            await p.keyboard.press('t')
            await p.waitForSelector('.wing-brackets .wb-slot', { state: 'attached', timeout: 2300 })
          }
        }
        if (quick) break
        await waitFor(() => lesson.completed === i, 55000)
        assert.equal(lesson.convoy.arrived, 12)
        assert.equal(lesson.convoy.drift, 0)
        assert.equal(lesson.convoy.shape, shape)
        assert.ok(lesson.convoy.nearest >= 945 && lesson.convoy.width > lesson.convoy.nearest)
        await p.waitForTimeout(600)
        await shot('exit-' + i)
        assert.equal(await p.locator('.wing-brackets,#banner .wp-signs').count(), 0)
        if (i === 1) await p.locator('#clinicTag button').click()
        else await p.keyboard.press('f')
        await op('offer').waitFor()
        await shot('result-' + i)
      }
      assert.deepEqual(channels, ['/practice'])
      assert.equal(await identity(), saved)
      assert.ok(events.length >= 4)
      assert.deepEqual(errors, [])
      console.log(
        'PASS isolated wing exercise',
        lesson.phase,
        events.map((m) => m.mode),
      )
    } finally {
      if (errors.length) console.log(errors.slice(0, 3))
    }
  },
  { gpu: !flat },
)
