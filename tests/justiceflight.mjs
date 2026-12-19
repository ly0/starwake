// Three distinct facts are visible at the same time. The station is
// immortal, the owner is flagged, and independent patrol / response ships
// coexist. Only the owner sees private clocks. No live server is involved.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'

const high = !process.argv.includes('--low')
const mobile = process.argv.includes('--phone')
await game(
  async (pilot, errors, companion) => {
    const first = await pilot(mobile ? 390 : 1498, mobile ? 844 : 879, 0)
    const other = await pilot(1366, 818, 1)
    const distant = await companion(2, high ? 's1' : 's2')
    const { p, wait, snapshot, click } = first
    const flag = high ? 'criminal' : 'suspect'
    const mine = await p.evaluate(() => messages.self.id)
    const rule = () => p.evaluate(() => messages.self.law || {})
    const press = (k) => p.keyboard.press(k)
    const node = other.p.locator('#rows [data-select="' + mine + '"]')
    try {
      await other.wait((id) => document.querySelector('#rows [data-select="' + id + '"]'), mine)
      assert.ok(!(await node.getAttribute('data-seal')))
      assert.match(await node.getAttribute('title'), /中立/)
      assert.equal(
        await p.evaluate(
          () =>
            messages.scene.entities.filter((e) => e.kind === 'pirate' || e.kind === 'asteroid').length,
        ),
        0,
      )
      if (mobile) {
        const button = p.locator('[data-act=collapseList]:visible').first()
        if (!(await p.locator('#rows [data-select=port]').isVisible()) && (await button.isVisible()))
          await button.click()
      }
      await p.locator('#rows .row.station[data-select]').first().click()
      await press('l')
      await wait(() => document.querySelector('#locks [data-locked]'))
      assert.deepEqual(await rule(), {})
      assert.equal(await p.locator('#safety-button').getAttribute('data-level'), 'green')
      // The first attempt cannot queue a cycle, even with a sensor fix.
      await press('F1')
      const protection = p.locator('#safety-settings')
      await protection.waitFor({ state: 'visible' })
      assert.match(await protection.innerText(), /已拦截交战/)
      assert.ok(
        await p.evaluate(
          () => !messages.self.law && !messages.self.sensors?.fire && !messages.self.fire,
        ),
      )
      await snapshot('held')
      const set = async (level) => {
        const choice = protection.locator('label').nth(level)
        if (mobile) await choice.tap()
        else await choice.click()
        assert.equal(await protection.locator('input:checked').inputValue(), String(level))
        await snapshot(level === 1 ? 'partial' : 'red')
        await click('#safety-settings [data-safety-apply]')
        await wait((n) => messages.self.safety === n, level)
        assert.ok(
          await p.evaluate(
            () => !messages.self.law && !messages.self.sensors?.fire && !messages.self.fire,
          ),
        )
      }
      await set(1)
      if (high) {
        await press('F1')
        await protection.waitFor({ state: 'visible' })
        assert.match(await protection.innerText(), /刑事/)
        await set(2)
      }
      await press('F1')
      await wait(() => document.querySelector('#consequences').open)
      assert.equal(await p.evaluate(() => document.activeElement.dataset.verdict), 'cancel')
      assert.match(await p.locator('#consequences').innerText(), /不可损坏/)
      assert.equal(await p.locator('#consequences').getAttribute('class'), flag)
      await snapshot('permit')
      await press('Escape')
      await wait(() => !document.querySelector('#consequences').open)
      assert.ok(await p.evaluate(() => !messages.self.fire && !messages.self.law))
      await press('F1')
      await click('button[data-verdict=yes]')
      await wait((flag) => messages.self.law?.[flag], flag, 26000)
      await wait(() => !messages.self.fire && document.querySelector('#jurisdiction .seal-weapons'))
      const state = await rule()
      assert.equal(state.standing, high ? -25 : -10)
      assert.ok(state.weapons && state[flag])
      const duration = await p.evaluate(
        (f) => messages.self.law[f] - Math.floor(messages.scene.sampled / 1000),
        flag,
      )
      assert.ok(duration <= 900 && duration > 875, duration)
      await snapshot('notified')
      await other.wait(
        ({ flag, id }) =>
          messages.scene.entities.some((e) => e.id === id && e.flag === flag) &&
          document.querySelector('#rows [data-select="' + id + '"]')?.dataset.seal ===
            (flag === 'criminal' ? '刑事' : '嫌疑'),
        { flag, id: mine },
      )
      // An observer at a separate public waypoint sees the temporary
      // flag; neither the location nor the patrol is in their scope.
      for (
        let n = 0;
        n < 80 && !distant.scene.local?.some((e) => e.id === mine && e.flag === flag);
        n++
      )
        await p.waitForTimeout(35)
      const badge = distant.scene.local.find((e) => e.id === mine)
      assert.deepEqual(Object.keys(badge).sort(), ['flag', 'id', 'name'])
      assert.equal(badge.flag, flag)
      assert(!distant.scene.entities.some((e) => e.id === mine || e.target === mine))
      const officer = high ? 'police' : 'sentry'
      await other.wait((o) => messages.scene.entities.some((e) => e.flag === o), officer)
      const live = await other.p.evaluate(
        ([officer, id]) => {
          const scene = messages.scene
          return {
            id: scene.entities.find((e) => e.flag === officer && e.target === id)?.id,
            watch: scene.watch,
            patrol: scene.entities.some((e) => e.kind === 'guard' && e.flag === 'patrol'),
            flag: scene.local?.find((e) => e.id === id)?.flag,
          }
        },
        [officer, mine],
      )
      assert(live.id && live.patrol && !live.watch && live.flag === flag, JSON.stringify(live))
      await other.snapshot('coexist')
      const detail = await other.p.evaluate(
        ({ id, officer }) => {
          const q = messages.scene.entities.find((e) => e.id === id)
          const station = messages.scene.entities.find((e) => e.kind === 'station')
          const guard = messages.scene.entities.find((e) => e.flag === officer)
          return [
            q.flag,
            q.law,
            q.safety,
            station.immortal,
            guard.name,
            guard.immortal,
            guard.shield,
            guard.kind,
          ]
        },
        { id: mine, officer },
      )
      assert.deepEqual(detail, [
        flag,
        undefined,
        undefined,
        true,
        high ? '联防 · 执法舰' : '港务警备艇',
        undefined,
        300,
        'guard',
      ])
      await node.click()
      await other.snapshot('observed')
      assert.ok(
        await p.evaluate(() => {
          const rect = (q) => document.querySelector(q).getBoundingClientRect()
          const a = rect('#jurisdiction')
          return (
            a.height > 0 &&
            a.width > 0 &&
            ['#commands', '#locks', '.where [data-chart-at=site]'].every((q) => {
              const b = rect(q)
              return (
                b.width === 0 ||
                a.top >= b.bottom - 0.5 ||
                a.bottom <= b.top + 0.5 ||
                a.right <= b.left + 0.5 ||
                a.left >= b.right - 0.5
              )
            })
          )
        }),
        'status must not cover selected actions, locks or system',
      )
      await snapshot('response')
      if (high) {
        await wait(
          () =>
            !messages.self.docked &&
            messages.self.class === 214 &&
            document.querySelector('#life-support[data-mode=loss]'),
          null,
          35000,
        )
        await snapshot('custody')
        await other.wait((id) => messages.scene.watch?.id === id, live.id)
        const status = await other.p.evaluate((id) => {
          const { scene } = messages
          const unit = scene.entities.find((e) => e.id === scene.watch.id)
          return {
            keys: Object.keys(scene.watch).sort(),
            watchId: scene.watch.id,
            delay: scene.watch.seconds,
            duration: scene.watch.untilMs - scene.sampled,
            criminal: scene.local.find((m) => m.id === id)?.flag,
            tag: unit?.flag,
            target: unit?.target || '',
            action: unit?.action,
            immortal: unit?.immortal,
            shield: unit?.shield,
          }
        }, mine)
        await other.wait(
          (id) =>
            messages.scene.entities.some(
              (e) => e.id === id && e.class === 214 && e.flag === 'criminal',
            ),
          mine,
        )
        await node.click()
        await other.p.keyboard.press('F1')
        await wait(
          () =>
            messages.self.docked &&
            messages.self.class === 214 &&
            messages.brief.career.podDeaths === 1 &&
            document.querySelector('#life-support[data-mode=medical]'),
          null,
          90000,
        )
        await snapshot('medical')
        await other.wait((id) => !messages.scene.entities.some((e) => e.id === id), mine)
        assert(
          !(await other.p.evaluate((id) => messages.scene.entities.some((e) => e.id === id), mine)),
        )
        await other.p.locator('#rows [data-select="' + mine + '"]').waitFor({ state: 'detached' })
        await other.p.keyboard.press('Alt+i')
        const list = other.p.locator('#shade-panel[open] [data-local-id="' + mine + '"]')
        await list.waitFor()
        assert.match(await list.innerText(), /刑事/)
        assert.doesNotMatch(await list.innerText(), /同场|在港|同站| km| m/)
        assert.equal(await list.locator('[data-veil=select]').count(), 0)
        await other.snapshot('roster-after')
        await list.locator('[data-veil=reason]').click()
        const why = other.p.locator('#local-reason')
        assert.match(await why.innerText(), /仅见呼号[\s\S]*回港后仍会保留/)
        assert.doesNotMatch(await why.innerText(), /正在追|可交战|同站访客| km| m/)
        await other.snapshot('criminal-after')
        await other.p.keyboard.press('Escape')
        assert.deepEqual(status.keys, ['id', 'seconds', 'untilMs'])
        assert.equal(status.watchId, live.id)
        assert(status.duration <= 120300 && status.duration > 112000)
        assert.equal(status.delay, 2)
        assert.deepEqual(
          [status.criminal, status.tag, status.target, status.action, status.immortal, status.shield],
          ['criminal', 'police', '', 'idle', undefined, 300],
        )
        assert(!distant.scene.watch && !distant.scene.entities.some((e) => e.id === live.id))
        await other.click('#rows [data-select="' + live.id + '"][data-seal="值守"]')
        await other.snapshot('guarding')
        await other.click('#security')
        const post = other.p.locator('#content .jr-watch')
        await post.waitFor()
        assert.equal(await other.p.locator('.jr-census [data-count=watch] b').innerText(), '1')
        assert.equal(
          await other.p
            .locator('.jr-census [data-count=police],.jr-census [data-count=criminal]')
            .count(),
          0,
        )
        assert.match(await post.innerText(), /联防现场值守/)
        assert.match(await post.innerText(), /约 2 秒/)
        const guide = other.p.locator('#content .jr-response')
        assert.equal(await guide.locator('b').innerText(), '6 秒')
        assert.match(await guide.innerText(), /现场值守期间，新发案件约 2 秒/)
        const firstClock = await post.locator('time').innerText()
        await other.wait(
          (c) => document.querySelector('#content .jr-watch time')?.innerText !== c,
          firstClock,
          4300,
        )
        await other.snapshot('watch-duty')
        await other.click('[data-duty-open]')
        const room = other.p.locator('#duty-room[open]')
        await room.locator('[data-case=local]:enabled').waitFor()
        await other.click('#duty-room [data-case=local]')
        await other.wait(() => document.querySelector('#duty-room')?.dataset.case === 'local')
        await room.locator('.dt-events [data-jump]').filter({ hasText: '值守' }).last().click()
        await other.wait(() =>
          document.querySelector('#duty-room .dt-list')?.innerText.includes('当前没有追缉目标'),
        )
        await other.snapshot('watch-recording')
        await other.p.keyboard.press('Escape')
        await room.waitFor({ state: 'hidden' })
        await other.close()
        console.log(
          'first responder stayed at scene',
          status.duration,
          'ms remaining',
          status.delay,
          's for new cases',
        )
        await click('#services .pod-service[data-act=starter]')
        await wait(() => document.querySelector('#services .pod-service[data-act=returnShip]'))
        await click('#services .pod-service[data-act=returnShip]')
        await wait(
          () =>
            !messages.self.class && !document.querySelector('#services [data-act=undock]')?.disabled,
          null,
          14000,
        )
        await press('d')
        await wait(() => document.querySelector('#consequences').open)
        await snapshot('departure')
        await press('Escape')
        assert.ok(await p.evaluate(() => messages.self.docked))
      } else {
        assert.ok(!state.response && !state.criminal)
      }
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        flag,
        'station lock, safe cancel, protected facility, public marker + response, private clock',
        duration,
        's',
      )
    } catch (error) {
      console.log(errors)
      await snapshot('error')
      await other.snapshot('other-error')
      throw error
    }
  },
  {
    gpu: !mobile && !process.env.SW_FLAT,
    touch: mobile,
    states: [
      { Sector: high ? 0 : 1 },
      { Sector: high ? 0 : 1, X: 2, Y: 4 },
      { Sector: high ? 0 : 1, Orbit: 1 },
    ],
    pilotNames: ['晴屿', '渡鸦'],
  },
)
