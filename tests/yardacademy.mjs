// Exercise the public lobby with disposable Chrome tabs. Never use a player world.
import assert from 'node:assert/strict'
import { stat, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { openLobby } from '../output/作战训练/lobby.mjs'

process.umask(0o077)
const artifacts = process.env.SW_TEST_ARTIFACTS
if (artifacts) await mkdir(artifacts, { recursive: true })
const lobby = await openLobby(0),
  { rooms, origin } = lobby
const errors = []
let b
try {
  b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
  const ctx = await b.newContext({
    locale: 'zh-CN',
    viewport: { width: 1600, height: 1000 },
    serviceWorkers: 'block',
  })
  const safe = (url) => {
    const u = new URL(url)
    return (
      ['blob:', 'data:'].includes(u.protocol) ||
      u.origin === origin ||
      [...rooms.values()].some((r) => r.live?.origin === u.origin.replace('ws:', 'http:'))
    )
  }
  ctx.on('request', (r) => {
    if (!safe(r.url())) errors.push('outside request')
  })
  ctx.on('page', (page) => {
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('websocket', (r) => {
      if (!safe(r.url())) errors.push('outside socket')
    })
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
    })
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(14000)
  const shot = async (label) => {
    if (!artifacts) return
    await p.waitForTimeout(270)
    await p.screenshot({ type: 'jpeg', quality: 93, path: join(artifacts, label + '.jpg') })
  }
  const state = (step, timeout = 17000) =>
    p.waitForFunction((n) => Number(document.querySelector('#stage').dataset.progress) >= n, step, {
      timeout,
    })
  const ready = async () => {
    await p.waitForSelector('#stage[data-ready=true]')
    const game = p.frames().find((f) => f !== p.mainFrame())
    assert(game && (await game.evaluate(() => !!sessionStorage.swGuest && !localStorage.swPilot)))
    assert.equal(await p.isVisible('#notice'), false)
    await game.waitForSelector(
      [link('watch'), link('arc'), link('signal'), link('ripple')].includes(p.url())
        ? '#services [data-act=gunPost]'
        : p.url() === link('undertow')
          ? '#world'
          : '#dialog[open] #content',
    )
    return game
  }
  const click = async (f, cmd, word) => {
    const q = f.locator('#content [data-cmd="' + cmd + '"]')
    await (word ? q.filter({ hasText: word }) : q).first().click()
  }
  const sign = async (f, word, shotname) => {
    await click(f, 'quote', word)
    await f.waitForSelector('.ct-veil [data-cmd=commit]:enabled')
    if (shotname) await shot(shotname)
    await click(f, 'commit')
    await f.waitForSelector('.ct-veil', { state: 'hidden' })
  }
  const link = (k) => origin + '/?yard=' + k
  const start = async (k) => {
    await p.goto(link(k))
    await p.waitForSelector('#embark:enabled')
    assert.equal(await p.locator('#courses button').count(), 13)
    assert.equal(await p.locator('#courses [aria-current]').getAttribute('data-course'), k)
    await p.waitForFunction(() => document.querySelector('#image').naturalWidth > 0)
    assert.equal(p.url(), link(k))
    await shot(k + '-catalog')
    await p.click('#embark')
    const f = await ready()
    const room = [...rooms.values()].find((x) => x.live?.origin === new URL(f.url()).origin)
    assert(room && !room.live.wing && room.game.blueprint)
    assert.equal(!!room.live.partner, ['signal', 'ripple', 'undertow'].includes(k))
    console.log('begin', k)
    await shot(k + '-start')
    return { room, f }
  }
  const finish = async (k, room) => {
    await state(3)
    const path = room.live.path
    await shot(k + '-finish')
    await p.click('#exit')
    await p.waitForSelector('#embark:enabled')
    await assert.rejects(stat(path), { code: 'ENOENT' })
    assert(!room.live)
    console.log('completed', k, errors)
    assert.deepEqual(errors, [])
  }
  try {
    if (process.argv.includes('--layout')) {
      const status = await (await fetch(origin + '/status')).json()
      assert.equal(status.workshops, 13)
      assert.equal(status.scenarios, 26)
      assert.equal((await fetch(origin + '/?yard=unknown')).status, 404)
      assert.equal((await fetch(origin + '/?yard=cast&bad=1')).status, 404)
      await p.goto(origin)
      await p.locator('#base header button').filter({ hasText: '军团演习' }).click()
      await p.waitForURL(link('cast'))
      await p.waitForSelector('#embark:enabled')
      assert(![...rooms.values()].some((x) => x.live))
      for (const [width, height] of [
        [1600, 1000],
        [1170, 720],
        [830, 690],
        [390, 844],
        [360, 690],
        [1400, 900],
      ]) {
        await p.setViewportSize({ width, height })
        for (const course of [
          'contract',
          'relay',
          'sweep',
          'watch',
          'arc',
          'signal',
          'ripple',
          'undertow',
          'cast',
          'balance',
          'break',
          'silence',
          'approach',
        ]) {
          await p.click('[data-course="' + course + '"]')
          await p.waitForURL(link(course))
          await p.waitForFunction(() => document.querySelector('#image').naturalWidth > 0)
          assert.deepEqual(
            await p.evaluate(() =>
              [
                ...document.querySelectorAll(
                  'html,nav,#courses,#courses button,.below,.launch,article,#hero',
                ),
              ]
                .filter((a) => a.scrollWidth > a.clientWidth + 2)
                .map((a) => a.tagName + '.' + a.id),
            ),
            [],
          )
          if (
            course === 'approach' ||
            (width === 1600 && ['signal', 'cast', 'ripple', 'undertow'].includes(course))
          )
            await shot(course + '-' + width)
          if (width === 1600 && course === 'break') await shot('lights')
        }
      }
      const q = await ctx.newPage()
      await q.goto(p.url())
      await q.waitForSelector('#embark:enabled')
      await Promise.all([p.click('#embark'), q.click('#embark')])
      await ready()
      await q.waitForSelector('#stage[data-ready=true]', { timeout: 25000 })
      const live = [...rooms.values()].filter((x) => x.live)
      assert.equal(live.length, 2)
      const primary = rooms.get(await p.evaluate(() => sessionStorage.yardSeat))
      const other = live.find((x) => x !== primary)
      assert.notEqual(primary.live.origin, other.live.origin)
      assert.notEqual(primary.live.path, other.live.path)
      const res = await fetch(origin + '/arrive', {
        method: 'POST',
        headers: {
          Origin: origin,
          'content-type': 'application/json',
          'X-Starwake-Lobby': 'open',
          'X-Drill-Session': primary.ticket,
        },
      })
      assert.equal(res.status, 409)
      const a = primary.live.path,
        second = other.live.path
      await p.click('#exit')
      await p.click('[value=cancel]')
      assert.equal(primary.live.path, a)
      await p.click('#exit')
      await p.click('#confirm')
      await p.waitForSelector('#port')
      await assert.rejects(stat(a), { code: 'ENOENT' })
      assert.equal(other.live.path, second)
      assert((await fetch(other.live.origin)).ok)
      await q.close()
      await lobby.expire(Date.now() + 14 * 60 * 1000)
      await assert.rejects(stat(second), { code: 'ENOENT' })
      assert.equal(rooms.size, 0)
      assert.deepEqual(errors, [])
    } else if (process.argv.includes('--silence')) {
      const { room, f } = await start('silence')
      await sign(f, '开启干扰', 'silence-confirm')
      const begin = Date.now()
      await state(2)
      await shot('silence-on')
      assert.match(await p.innerText('#metrics'), /预热/)
      const live = room.live
      await p.reload()
      await ready()
      assert.equal(room.live, live)
      await state(2)
      await p.waitForTimeout(2000)
      console.log('real warmup', await p.innerText('#metrics'))
      await state(3, 329000)
      const delta = Date.now() - begin
      console.log('elapsed', delta)
      assert(delta > 295000)
      await finish('silence', room)
    } else {
      const keys = process.argv.slice(2)
      const list = keys.length
        ? keys
        : [
            'contract',
            'balance',
            'break',
            'relay',
            'approach',
            'sweep',
            'cast',
            'watch',
            'arc',
            'signal',
            'ripple',
            'undertow',
          ]
      for (const k of list) {
        let { room, f } = await start(k)
        await p.click('#guide')
        assert.equal(await p.locator('#walk li').count(), 3)
        await p.click('#back')
        if (['signal', 'ripple', 'undertow'].includes(k)) {
          await receiverTrial(k, p, f, shot, state, artifacts)
        } else if (k === 'arc') {
          await f.click('#services [data-act=gunPost]')
          await f.waitForSelector('#gunpost .arc-face')
          await f.locator('[data-bp=select]').filter({ hasText: '退役 01' }).first().click()
          await f.click('[data-bp=lock]')
          await state(1, 36000)
          await shot('arc-lock')
          await f.click('[data-bp=chain]')
          await f.waitForSelector('canvas[data-watch-post^="chain-"]')
          await shot('arc-lens')
          await p.keyboard.press('F1')
          await f.waitForSelector('#gun-relief[open] [data-bp=authorize]')
          assert.equal(await f.locator('#gun-relief [data-watchlist] li').count(), 6)
          await shot('arc-confirm')
          await f.click('#gun-relief [data-bp=authorize]')
          await state(2)
          await shot('arc-warm')
          if (artifacts) {
            await p.setViewportSize({ width: 2360, height: 1420 })
            await p.waitForTimeout(650)
          }
          await f.waitForSelector('canvas[data-bombs="arcHit"]', { timeout: 40000 })
          if (artifacts) {
            await p.waitForTimeout(260)
            await p.screenshot({
              type: 'jpeg',
              quality: 98,
              style: '#gunpost,#toasts{opacity:0!important}',
              clip: { x: 0, y: 76, width: 2360, height: 1270 },
              path: join(artifacts, 'arc-cover.jpg'),
            })
            await p.setViewportSize({ width: 1600, height: 1000 })
          }
          await shot('arc-cascade')
          await state(3)
        } else if (k === 'watch') {
          await guardConvoy(p, f, shot)
        } else if (k === 'contract' || k === 'cast') {
          await click(f, 'plotEdit')
          await state(1)
          assert.match(await f.locator('[data-ct=plotRef] option:checked').innerText(), /潮汐引桥/)
          const field = f.locator('[data-ct=plot-bearing]')
          await field.fill('107')
          await field.blur()
          await f.waitForFunction(() =>
            Object.keys(sessionStorage).some(
              (k) => k.endsWith('-site') && JSON.parse(sessionStorage[k]).bearing === 107,
            ),
          )
          await shot(k + '-site')
          if (k === 'cast') {
            await click(f, 'plotFly')
            await p.waitForFunction(() =>
              document.querySelector('#metrics').textContent.includes('运载舰'),
            )
            await shot('flight')
            await state(2, 113000)
            await shot('land')
          } else {
            const seat = room.live
            await p.reload()
            f = await ready()
            assert.equal(seat, room.live)
            await f.waitForSelector('[data-ct=plot-bearing]')
            assert.equal(await f.inputValue('[data-ct=plot-bearing]'), '107')
          }
          await click(f, 'plotSave')
          await sign(f, '部署设施', k + '-quote')
          await state(3)
        } else if (k === 'balance') {
          await f.click('[data-upgrade="5126"]')
          await sign(f, '置顶', 'balance-confirm')
          await f.waitForFunction(
            () => document.querySelector('[data-upgrade]')?.dataset.upgrade === '5126',
          )
        } else if (k === 'break') {
          await sign(f, '停止服务')
          await state(2)
          await p.click('#panel')
          await f.waitForSelector('[data-radio]')
          await sign(f, '点亮信标', 'break-confirm')
        } else if (k === 'relay') {
          await f.click('.rb-pass button')
          await f.waitForSelector('#checkAction [data-do=yes]')
          assert.match(await f.innerText('#checkAction'), /8 TJ/)
          await f.click('#checkAction [data-do=yes]')
          await state(2)
          await shot('reception')
          await f.click('#veil-open')
          await f.click('#shade-panel [data-veil=ask]')
          await f.click('#shade-panel [data-veil=reveal]')
        } else if (k === 'approach') {
          await click(f, 'signal', '滑跃至设施')
          await state(2)
          if (await f.isVisible('#dialog[open]')) await p.keyboard.press('Escape')
          await shot('approach-align')
          await state(3, 57000)
          assert.match(await p.innerText('#metrics'), /长风引导塔/)
        } else if (k === 'sweep') {
          await click(f, 'siteAction', '锁定建筑')
          await state(1)
          for (let attempt = 0; attempt < 5; attempt++) {
            await f.locator('.wi-module .btn').first().click()
            await f.waitForSelector('.wi-working')
            await state(2)
            // Only visible game buttons are inspected. Try another connection on failure.
            for (let turn = 0; turn < 90; turn++) {
              if (!(await f.isVisible('.ct-hex'))) break
              if (!attempt && turn === 7) await shot('reading')
              const rev = await f.locator('.ct-hex button').first().getAttribute('data-meta')
              const best = await f.locator('.ct-hex button').evaluateAll((nodes) => {
                const score = (e) =>
                  e.classList.contains('ct-core') ? -100 : e.classList.contains('ct-edge') ? 0 : 30
                return nodes.map((e, i) => [score(e), i]).sort((a, b) => a[0] - b[0])[0][1]
              })
              await f.locator('.ct-hex button').nth(best).click()
              await f.waitForFunction(
                (x) => document.querySelector('.ct-hex button')?.dataset.meta !== x,
                rev,
              )
            }
            if (await f.isVisible('.wi-report')) break
          }
          await f.waitForSelector('.wi-report')
        }
        await finish(k, room)
      }
    }
  } catch (e) {
    console.error(
      await p.innerText('#readings').catch(() => ''),
      await p.innerText('#notice').catch(() => ''),
      await p.innerText('#tip').catch(() => ''),
      await p.innerText('#metrics').catch(() => ''),
      errors,
    )
    await shot('failure').catch(() => {})
    throw e
  }
  console.log('PASS private training', b.version())
} finally {
  await b?.close()
  await lobby.close()
}

// Real Chrome and wall time, with the same lock delays and armour as a
// scheduled flight. No clock hooks or packets are injected into the page.
async function guardConvoy(p, f, shot) {
  await f.click('#services [data-act=gunPost]')
  await f.waitForSelector('[data-bp=manifest]:enabled')
  await shot('watch-chair')
  await f.click('[data-bp=manifest]')
  assert.equal(await f.locator('[data-bp=accept]:enabled').count(), 1)
  await shot('watch-board')
  await f.click('[data-bp=accept][data-level="1"]')
  const ship = f.locator('[data-bp=accompany]')
  await ship.click()
  await f.waitForSelector('canvas[data-watch-post^="convoy-"]')
  await p.waitForTimeout(2500)
  await shot('watch-approach')
  const foe = f.locator('.pier-threats button')
  for (let wave = 1; wave <= 3; wave++) {
    await foe.first().waitFor({ timeout: 62000 })
    console.log('engage', wave, await foe.allTextContents())
    if (wave === 3) {
      await shot('watch-ambush')
      await f.locator('#gunpost').focus()
      await p.keyboard.press('F2')
      await f.waitForSelector('#gun-relief[open] [data-bp=authorize]')
      assert.equal(await f.locator('#gun-relief [data-risk]').textContent(), '2')
      await shot('watch-safety')
      await f.click('[data-bp=authorize]')
      await shot('watch-flak')
    } else {
      await foe.first().click()
      await foe.first().filter({ hasText: / s/ }).waitFor()
      assert(await f.isDisabled('.bp-fire [data-bp=repeat]'))
      if (wave === 2) {
        await foe.nth(1).click()
        await f.waitForSelector('.bp-lenses [data-bp=select]:nth-child(2)')
        await foe.first().click()
      }
      await shot('watch-lock' + wave)
      if (wave === 1) {
        await f.click('#gunpost [data-bp=track]')
        await p.waitForTimeout(780)
        await shot('watch-interceptor')
        if (artifacts) {
          // Capture our live game camera without interface elements for the lobby artwork.
          await p.setViewportSize({ width: 2360, height: 1420 })
          await p.waitForTimeout(420)
          for (let index = 0; index < 6; index++) {
            await p.screenshot({
              type: 'jpeg',
              quality: 98,
              style: '#gunpost,#toasts{opacity:0!important}',
              clip: { x: 0, y: 80, width: 2360, height: 1270 },
              path: join(artifacts, 'watch-cover' + index + '.jpg'),
            })
            await p.waitForTimeout(460)
          }
          await p.setViewportSize({ width: 1600, height: 1000 })
        }
      }
      const count = await foe.count()
      for (let i = 0; i < count; i++) {
        const id = await foe.first().getAttribute('data-mark')
        if (i !== 0) await foe.first().click()
        await f.waitForSelector('.bp-fire [data-bp=repeat]:enabled', { timeout: 51000 })
        await f.locator('#gunpost').focus()
        await p.keyboard.press('Shift+F1')
        await shot('watch-volley' + wave + '-' + i)
        await f
          .locator('.pier-threats [data-mark="' + id + '"]')
          .waitFor({ state: 'detached', timeout: 31000 })
      }
    }
    await foe.first().waitFor({ state: 'detached', timeout: 8000 })
    if (wave === 1) {
      await ship.click()
      await p.waitForTimeout(1800)
      await shot('watch-flyby')
    }
  }
  await f.waitForSelector('.pier-status[data-phase=safe]', { timeout: 30000 })
  assert.match(await f.innerText('.pier-status'), /61,?200 CR/)
}

async function receiverTrial(course, p, f, shot, state, folder) {
  const cover = async () => {
    if (!folder) return
    await p.mouse.move(0, 0)
    await p.setViewportSize({ width: 2210, height: 1390 })
    if (course === 'signal' || course === 'ripple') await f.click('[data-bp=track]')
    const lens = await f.addStyleTag({
      content:
        'body > :not(#viewport,#gunpost), #gunpost > :not(.bp-glass) {visibility:hidden!important}#gunpost{background:transparent!important}',
    })
    if (course === 'signal' || course === 'ripple') {
      await p.waitForTimeout(550)
      if (course === 'ripple') {
        await p.mouse.move(1110, 720)
        for (let i = 0; i < 4; i++) await p.mouse.wheel(0, 185)
      }
    }
    await p.waitForTimeout(750)
    await p.screenshot({ type: 'jpeg', quality: 97, path: join(folder, course + '-cover.jpg') })
    if (course === 'ripple' || course === 'signal') {
      await p.mouse.move(1100, 755)
      await p.mouse.down()
      await p.mouse.move(course === 'ripple' ? 1390 : 1220, 830, { steps: 9 })
      await p.mouse.up()
      await p.waitForTimeout(460)
      await p.screenshot({ type: 'jpeg', quality: 97, path: join(folder, course + '-side.jpg') })
    }
    if (course === 'signal') {
      await p.mouse.move(1100, 740)
      await p.mouse.down()
      await p.mouse.move(895, 710, { steps: 9 })
      await p.mouse.up()
      await p.waitForTimeout(300)
      await p.screenshot({ type: 'jpeg', quality: 97, path: join(folder, course + '-beam.jpg') })
    }
    await lens.evaluate((e) => e.remove())
    await p.setViewportSize({ width: 1600, height: 1000 })
  }
  if (course === 'undertow') {
    await p.waitForSelector('#request-wave:enabled')
    await p.click('#request-wave')
    await state(1, 14000)
    await f.waitForSelector('#battery-warning:not([hidden])')
    await shot('undertow-armed')
    await state(2, 35000)
    await f.waitForSelector('#field-contact:not([hidden])')
    await cover()
    await shot('undertow-barrier')
    await f.click('[data-act=leaveField]')
    await p.waitForTimeout(5300)
    await shot('undertow-flight')
    if (folder) {
      await p.setViewportSize({ width: 2210, height: 1390 })
      const lens = await f.addStyleTag({
        content: 'body > :not(#viewport) {visibility:hidden!important}',
      })
      await p.waitForTimeout(493)
      await p.screenshot({ type: 'jpeg', quality: 97, path: join(folder, 'undertow-boost.jpg') })
      await lens.evaluate((e) => e.remove())
      await p.setViewportSize({ width: 1600, height: 1000 })
    }
    await state(3, 51000)
    await f.waitForSelector('#field-contact[data-mode=near]')
    return
  }
  await f.click('#services [data-act=gunPost]')
  await f.waitForSelector('#gunpost .bp-list [data-bp=select]')
  await f.locator('.bp-list [data-bp=select]').filter({ hasText: '满江' }).first().click()
  if (course === 'signal') {
    await f.click('[data-bp=lock]')
    await state(1, 42000)
    await shot('signal-frequency')
    await f.click('.phase-codes [data-item="8338"]')
    await f.click('[data-bp=load]')
    await state(2)
    await f.waitForFunction(() => document.querySelector('.phase-eval b')?.textContent === '100%')
    await shot('signal-loaded')
    await p.keyboard.press('F1')
    await p.keyboard.press('F2')
    await state(3)
    await p.waitForSelector('#readings .illuminated')
    assert.match(await p.locator('#readings').innerText(), /定向干扰/)
    assert.match(await p.locator('#readings').innerText(), /停滞网/)
    await cover()
  } else {
    await p.keyboard.press('F1')
    await f.waitForSelector('#gun-relief.ripple-fix[open]')
    await state(1)
    assert.equal(await f.locator('[data-risks] li').count(), 1)
    await f.fill('[data-coordinate="2"]', '0')
    await f.click('[data-zoom]')
    assert.equal(await f.locator('[data-risks] li').count(), 2)
    await shot('ripple-height')
    await f.click('#gun-relief [data-bp=authorize]')
    await state(2)
    await shot('ripple-charge')
    await cover()
    if (process.env.SW_YARD_RELOAD === '1') {
      const before = await f.evaluate(() => sessionStorage.swGuest)
      await p.reload()
      await p.waitForSelector('#stage[data-ready=true]')
      f = p.frames().find((r) => r !== p.mainFrame())
      assert.ok(before === (await f.evaluate(() => sessionStorage.swGuest)))
      await f.waitForSelector('#services [data-act=gunPost]')
      await f.click('#services [data-act=gunPost]')
      await f.waitForSelector('.rip-card')
      await state(2)
      await shot('ripple-rejoined')
    }
    if (folder && process.env.SW_YARD_RELOAD !== '1') {
      await f.waitForSelector('canvas[data-bombs="rippleHit"]', { timeout: 31000 })
      await shot('ripple-hit')
    }
    await state(3, 35000)
    assert.equal(await p.locator('#readings .illuminated').count(), 2)
  }
}
