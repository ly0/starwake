// The student and a live signed-in pilot share one browser profile.
// No instrumentation is injected into the game or the lesson.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { join } from 'node:path'

const menu = process.argv.includes('--hangar')
const compact = process.argv.includes('--small')
const miner = process.argv.includes('--miner')
const optics = process.argv.includes('--optics')
const feed = process.argv.find((s) => s.startsWith('--feed='))?.slice(7) || 'gas'
const platform = process.argv.find((s) => s.startsWith('--code='))?.slice(7) || 'CI-11'
const out = process.env.SW_TEST_ARTIFACTS
await game(
  async (pilot, errors) => {
    const { p: base } = await pilot(1200, 820, undefined, 1, true)
    const server = new URL(base.url()).origin
    const health = async () => await (await fetch(server + '/health')).json()
    await base.waitForFunction(
      () => localStorage.swPilot && Object.keys(localStorage).some((k) => k.startsWith('swCharter.')),
    )
    const identity = () =>
      base.evaluate(() =>
        JSON.stringify(
          Object.entries(localStorage)
            .filter(([k]) => /^sw(Pilot|Charter|Previous|Guest|Pending|Seat)/.test(k))
            .sort(),
        ),
      )
    const saved = await identity()
    const p = await base.context().newPage()
    const size = (width, height) => p.setViewportSize({ width, height })
    const shot = async (name) => {
      if (!out) return
      await p.mouse.move(2, 2)
      await p.waitForTimeout(230)
      await p.screenshot({ path: join(out, name + '.jpg'), quality: 91, fullPage: true })
    }
    const issues = [],
      sockets = [],
      commands = []
    let lesson
    p.setDefaultTimeout(13400)
    p.on('pageerror', (e) => issues.push(e.message))
    p.on('console', (e) => {
      if (e.type() === 'error' || /THREE.WebGLProgram|shader error/i.test(e.text()))
        issues.push(e.text().slice(0, 180))
    })
    p.on('response', (r) => {
      if (r.status() >= 400) issues.push(r.status() + ' ' + r.url())
    })
    p.on('websocket', (ws) => {
      sockets.push(new URL(ws.url()).pathname)
      ws.on('framesent', (f) => {
        const cmd = JSON.parse(f.payload)
        if (cmd.token || cmd.name || cmd.enrollment) issues.push('unexpected credentials')
        commands.push(cmd)
      })
      ws.on('framereceived', (f) => {
        if (typeof f.payload === 'string') {
          const v = JSON.parse(f.payload)
          if (v.type === 'lesson') lesson = v
          if (v.type === 'error') issues.push(v.text)
        }
      })
    })
    const choose = async (code) => {
      await p.click('[data-code="' + code + '"]')
      await p.waitForSelector('#hangar[data-ready="' + code + '"]')
      assert(await p.isHidden('#still'))
    }
    const fit = async (selectors, context) => {
      const overflow = await p.evaluate((q) => {
        const bad = []
        for (const el of document.querySelectorAll(q)) {
          if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)
            bad.push([el.id || el.className, el.clientWidth, el.scrollWidth])
        }
        return bad
      }, selectors)
      assert.deepEqual(overflow, [], context + ' ' + JSON.stringify(overflow))
    }
    try {
      const seat = miner ? 'miner' : 'host'
      await size(...(compact ? [390, 844] : [1536, 912]))
      await p.goto(server + '/foundry.html#' + platform + '/' + seat + '/' + feed)
      await p.waitForSelector('#hangar[data-ready="' + platform + '"]')
      assert(await p.isHidden('#still'))
      assert.equal(await p.locator('#ships button').count(), 6)
      assert.deepEqual(sockets, [])
      if (menu) {
        for (const [w, h] of [
          [1920, 1080],
          [1440, 900],
          [1180, 700],
          [1024, 660],
          [991, 600],
          [866, 650],
          [864, 681],
          [768, 1024],
          [660, 640],
          [600, 400],
          [480, 700],
          [390, 844],
          [375, 680],
          [360, 640],
          [320, 568],
        ]) {
          await size(w, h)
          await p.waitForTimeout(160)
          await fit(
            'html,body,main,header,aside,button,#tools,.identity,.figures,#ships,.task,#start',
            'hangar ' + w,
          )
          const overlap = await p.evaluate(() => {
            const rect = (id) => document.querySelector(id).getBoundingClientRect()
            const pair = (a, b) =>
              Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
              Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)
            return (
              pair(rect('#tools'), rect('.figures')) ||
              pair(rect('.identity'), rect('.figures')) ||
              pair(rect('header'), rect('main'))
            )
          })
          assert(!overlap, 'flight deck ' + w)
          if ([1920, 1440, 866, 768, 390, 320].includes(w)) await shot('hangar-' + w)
        }
        await size(1480, 900)
        for (const [code, range, duration, n] of [
          ['IT-31', '124.5', 150, 4],
          ['IT-72', '66', 75, 1],
          ...['11', '32', '53', '74'].map((t) => ['CI-' + t, '216', 300, 4]),
        ]) {
          await choose(code)
          assert.equal(await p.innerText('#reach'), range + ' km')
          assert.equal(await p.innerText('#cycle'), duration + ' s')
          assert.equal(await p.locator('#feeds button').count(), n)
          await p.click('#detail')
          await shot(code + '-working')
          await p.keyboard.press('g')
          await p.waitForFunction(
            () => document.querySelector('#open').getAttribute('aria-pressed') === 'false',
          )
          await p.keyboard.press('r')
          await p.waitForFunction(
            () =>
              document.querySelector('#open').getAttribute('aria-pressed') === 'true' &&
              document.querySelector('#open').style.getPropertyValue('--level') === '100%',
          )
          await p.click('[data-seat=miner]')
          await p.locator('#feeds button').last().click()
          const target = await p.getAttribute('#start', 'href')
          assert.equal(target, '/?practice=' + code + '&seat=miner&feed=' + (n === 4 ? 'rare' : 'gas'))
        }
        await p.reload()
        await p.waitForSelector('#hangar[data-ready=CI-74]')
        assert.equal(await p.getAttribute('#start', 'href'), '/?practice=CI-74&seat=miner&feed=rare')
        assert.deepEqual(sockets, [])
        console.log('PASS hangar, six hulls, real meshes, feed selection, role transfer, fifteen layouts')
      } else {
        await fly()
      }
      assert.deepEqual(issues, [])
      assert.deepEqual(errors, [])
      assert.equal(await identity(), saved)
      assert.equal((await health()).online, 1)
      await p.close()
    } catch (err) {
      console.log(
        'failure',
        issues,
        lesson?.phase,
        commands.slice(-8).map((c) => [c.op, c.mode]),
        (await p.innerText('body')).slice(-280),
      )
      await shot('failed')
      throw err
    }
    async function fly() {
      await p.click('#start')
      await p.locator('#clinicTag button:enabled').waitFor()
      await p.waitForTimeout(900)
      assert.equal(await identity(), saved)
      assert.deepEqual(sockets, ['/practice'])
      assert.equal((await health()).online, 1)
      const v = () => lesson?.foundry
      assert.equal(v().platform, miner ? 1 : 0)
      assert.equal(lesson.phase, miner ? 'pack' : 'core')
      assert.equal(commands[0].op, 'practice')
      if (optics) {
        assert(!miner)
        await p.waitForFunction(() => document.querySelector('#world')?.dataset.kilns === 'pilot/0')
      }
      await shot('formation')
      if (compact) await p.keyboard.press('Shift+f')
      else await p.click('#clinicTag button')
      const teacher = p.locator('#millTutor')
      const when = (phase) => p.locator('#millTutor[data-phase="' + phase + '"]').waitFor()
      await when(miner ? 'pack' : 'core')
      await p.locator('.pr-order .pr-tabs').waitFor()
      const layout = (label) =>
        fit(
          '.ct-window,.pr-floor>div,.pr-slot,.pr-order,.pr-source,#millTutor,.pr-tabs,.pr-list,.mc-stages,.pr-line',
          label,
        )
      await shot('board')
      await layout('board')
      const btn = (slot) =>
        p
          .locator('.pr-slot[data-slot="' + slot + '"] [data-cmd=pressCycle]')
          .filter({ hasText: '启动一轮' })
          .first()
      const yes = () => p.click('#checkAction [data-do=yes]')
      const no = () => p.click('#checkAction [data-do=no]')
      if (!miner) {
        assert(await btn(1).isDisabled())
        const fuel = v().fuel
        await btn(0).click()
        await no()
        assert.equal(v().fuel, fuel)
        for (const [i, state] of ['ore', 'feed', 'pack'].entries()) {
          await btn(i).click()
          if (i === 0) await yes()
          await when(state)
          assert.equal(v().active[i], true)
        }
        assert.equal(v().fuel, fuel - v().perCycle)
        assert.equal(commands.filter((x) => x.op === 'systemCycle').length, 3)
        await shot('running')
        if (optics) {
          await p.keyboard.press('Escape')
          await p.locator('#millTutor').waitFor({ state: 'hidden' })
          await p.waitForFunction(() =>
            /^pilot\/[1-9]\d?$/.test(document.querySelector('#world')?.dataset.kilns),
          )
          await shot('deploy')
          await p.waitForFunction(() => document.querySelector('#world')?.dataset.kilns === 'pilot/100')
          await shot('refinery')
          await p.click('#clinicTag button')
          await when('pack')
        }
      } else {
        assert(v().active.every(Boolean))
        assert.equal(await p.locator('.pr-slot').count(), 0)
        assert.equal(commands.filter((x) => x.op === 'systemCycle').length, 0)
      }
      const press = (label) =>
        p.locator('.pr-order button[data-cmd=press]').filter({ hasText: label }).first().click()
      await press('批量压缩')
      const all = () => press('选择可用原料')
      await all()
      const go = p.locator('.pr-order [data-cmd=millBatch]')
      await go.scrollIntoViewIfNeeded()
      await p.waitForFunction(() => document.querySelector('[data-cmd=millBatch]:enabled'))
      await layout('batch')
      await shot('batch')
      await go.click()
      await no()
      assert.equal(commands.filter((x) => x.op === 'compress').length, 0)
      await go.click()
      await shot('review')
      await yes()
      await p.locator('#clinicReport[open]').waitFor()
      assert.equal(lesson.phase, 'saved')
      assert.equal(lesson.total, miner ? 5 : 6)
      assert.equal(lesson.total, lesson.completed)
      assert(v().orders.every((row) => row.units === row.packed))
      assert.equal(
        +(await p.getAttribute('#clinicReport [data-total]', 'data-total')),
        v().orders.reduce((a, r) => a + r.litres, 0),
      )
      const orders = commands.filter((x) => x.op === 'compress')
      assert.equal(orders.length, 1)
      assert.equal(orders[0].mode, 'hold')
      assert.equal(orders[0].mills.length, 2)
      assert(orders[0].mills.every((x) => x.target === lesson.crew[v().platform].id))
      await p.waitForFunction(() => {
        const r = document.getElementById('clinicReport').getBoundingClientRect()
        return Math.abs(r.left + r.right - innerWidth) < 3 && Math.abs(r.top + r.bottom - innerHeight) < 3
      })
      await shot('success')
      assert.equal(
        await p.getAttribute('#clinicReport footer a:last-child', 'href'),
        '/?practice=' + platform + '&seat=' + (miner ? 'host' : 'miner') + '&feed=' + feed,
      )
      await fit('#clinicReport,#clinicReport footer,#clinicReport dd', 'summary')
      await p.locator('#clinicReport a').first().click()
      await p.locator('#hangar[data-ready="' + platform + '"]').waitFor()
      assert.deepEqual(sockets, ['/practice'])
      console.log('PASS foundry', platform, miner ? 'miner' : 'operator', feed, v().saved)
    }
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
