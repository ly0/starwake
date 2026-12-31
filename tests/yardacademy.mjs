// Exercise the public lobby with disposable Chrome tabs. Never use a player world.
import assert from 'node:assert/strict'
import { stat, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { solveSurvey } from './deciphers.mjs'
import { sceneDecoder } from '../web/stream.js'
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
  // Passive reader for the temporary air wing. Keep only deck and
  // contribution snapshots. No privileged packets or clock changes.
  let chair = null,
    survey = null
  const keys = process.argv
    .slice(2)
    .filter((x) => x !== '--divert' && x !== '--source' && !x.startsWith('--sky='))
  if (!keys.length || keys.some((k) => ['sortie', 'aircover', 'cask'].includes(k))) {
    ctx.on('page', (page) =>
      page.on('websocket', (ws) => {
        const decode = sceneDecoder()
        ws.on('framereceived', ({ payload }) => {
          const m = decode(
            typeof payload === 'string'
              ? payload
              : payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength),
          )
          if (m?.type === 'survey') survey = m
          const owner = m?.type === 'self' ? m : m?.owner
          if (owner) chair = { deck: owner.defenseDeck, duty: owner.duty }
        })
      }),
    )
  }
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
      [link('watch'), link('arc'), link('signal'), link('ripple'), link('sortie'), link('aircover')].includes(
        p.url(),
      )
        ? '#services [data-act=gunPost]'
        : atField()
          ? '#sw-landing.da-ready'
          : [link('undertow'), link('cordon')].includes(p.url())
            ? '#world'
            : '#dialog[open] #content',
    )
    const light = await game.evaluate(() => sessionStorage.swFieldLight || 'day')
    assert.equal(light, atField() ? sky : 'day')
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
  const sky = process.argv.find((k) => k.startsWith('--sky='))?.slice(6) || 'day'
  assert.ok(['dawn', 'day', 'dusk', 'night'].includes(sky))
  const fields = new Map([
    ['landfall', { body: '白鹿径 VI', pad: 0, site: '雾杉谷', target: 8, sample: '光藻簇', units: 173 }],
    ['redsalt', { body: '曙光星系 I', pad: 0, site: '赤盐盆地', target: 8, sample: '地幔铁', units: 223 }],
    ['blueice', { body: '曙光星系 V', pad: 1, site: '白夜谷', target: 9, sample: '盐水', units: 251 }],
    [
      'cinder',
      { body: '曙光星系 I-2', pad: 1, site: '炽川地堑', target: 11, sample: '硅酸岩浆', units: 156 },
    ],
    ['mare', { body: '曙光星系 II', pad: 1, site: '静海台地', target: 11, sample: '镜银矿', units: 248 }],
    ['ringmoon', { body: '天琴月 IV-1', pad: 1, site: '月弦谷', target: 12, sample: '黑碳酯', units: 180 }],
    ['cloudsea', { body: '曙光星系 IV', target: 3, orbital: true }],
    ['jetstream', { body: '曙光星系 VI', target: 4, orbital: true }],
    ['coral', { body: '曙光星系 III', pad: 2, site: '羽鲸湾', target: 10, sample: '漂浮微群', units: 159 }],
  ])
  const isFlight = (k) => k === 'tidal' || fields.has(k)
  const atField = () => ['tidal', ...fields.keys()].some((k) => p.url() === link(k))
  const link = (k) => origin + '/?yard=' + k + (isFlight(k) && sky !== 'day' ? '&sky=' + sky : '')
  const start = async (k) => {
    await p.goto(link(k))
    await p.waitForSelector('#embark:enabled')
    assert.equal(await p.locator('#courses button').count(), 39)
    assert.equal(
      await p
        .locator('#courses path')
        .evaluateAll((nodes) => nodes.filter((n) => n.getTotalLength() > 10).length),
      39,
    )
    assert.equal(await p.locator('#courses [aria-current]').getAttribute('data-course'), k)
    await p.waitForFunction(() => document.querySelector('#image').naturalWidth > 0)
    assert.equal(p.url(), link(k))
    if (isFlight(k)) {
      assert.equal(await p.getAttribute('#skies [aria-pressed=true]', 'data-sky'), sky)
      assert.equal(await p.getAttribute('#image', 'src'), '/yard/' + k + (sky === 'day' ? '' : '-' + sky))
    } else assert.ok(await p.isHidden('#skies'))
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
    if (process.argv.includes('--briefing')) {
      // Open more direct film links than the lobby has seats. Looking through
      // the catalogue must never reserve a classroom or send a heartbeat.
      const calls = []
      p.on('request', (r) => {
        const u = new URL(r.url())
        if (u.origin === origin && r.method() === 'POST') calls.push(u.pathname)
      })
      const free = async () => {
        await p.waitForSelector('#embark:enabled')
        assert(await p.isHidden('#notice'))
        assert.equal(await p.evaluate(() => sessionStorage.getItem('yardSeat')), null)
        assert.equal(rooms.size, 0)
      }
      for (let i = 0; i < 54; i++) {
        const k = i % 2 ? 'cinder' : 'mare'
        await p.goto(origin + '/?yard=' + k + '&sky=dawn&vista=' + ((i % 9) + 1))
        await free()
        assert.equal(await p.locator('#courses [aria-current]').getAttribute('data-course'), k)
      }
      await p.reload()
      await free()
      await p.waitForTimeout(8200)
      assert.deepEqual(calls, Array(55).fill('/briefing'))
      const atGate = async () => {
        await p.waitForSelector('#stage[data-ready=true]', { timeout: 30000 })
        const game = p.frameLocator('#game')
        await game.locator('#sw-landing.da-ready .da-elevation.da-scanned').waitFor()
        assert(await game.locator('[data-air=site-9][aria-current=true]').isVisible())
      }
      for (const again of [true, false]) {
        await p.click('#embark')
        await atGate()
        assert.equal(rooms.size, 1)
        const [seat] = rooms.values()
        const live = seat.live
        assert(live)
        if (again) {
          await p.reload()
          await atGate()
          assert.equal(rooms.size, 1)
          assert.equal(seat.live, live)
          assert.equal(calls.filter((c) => c === '/arrive').length, 1)
        }
        await p.click('#exit')
        // The old world must let go before the lobby retires its server.
        // Pause just the departure request, leaving the real response intact.
        let detached = false
        await p.route(
          origin + '/course',
          async (route) => {
            detached = (await p.locator('#game:not([src])').count()) === 1
            await route.continue()
          },
          { times: 1 },
        )
        await p.click('#confirm')
        await free()
        assert(detached, 'exercise still attached at the start of departure')
        await assert.rejects(stat(live.path), { code: 'ENOENT' })
      }
      assert.equal(calls.filter((c) => c === '/arrive').length, 2)
      assert.deepEqual(errors, [])
      console.log('55 free previews, 2 launches, live reload, 2 releases')
    } else if (process.argv.includes('--preload')) {
      for (const [course, mode, next, quality, light] of [
        ['landfall', 'auto', 'wide', 'auto', 'high'],
        ['redsalt', 'wide', 'max', 'high', 'compat'],
        ['landfall', 'max', 'auto', 'compat', 'auto'],
        ['redsalt', 'auto', null, 'auto'],
      ]) {
        const { room, f } = await start(course)
        assert.equal(await f.evaluate(() => sessionStorage.swLandPreload), mode)
        assert.equal(await f.evaluate(() => sessionStorage.swLandLight), quality)
        assert.equal(await f.evaluate(() => localStorage.swLandLight), undefined)
        // The flight is disposable. Only the training entrance should
        // retain a choice after its temporary world is closed.
        assert.equal(await f.evaluate(() => localStorage.swLandPreload), undefined)
        if (next) {
          await f.click('#sw-landing [data-air=manual]:enabled')
          await f.waitForSelector('#sw-landing[data-phase=orbit]', { timeout: 32000 })
          await p.keyboard.press('F1')
          const weather = f.locator('.da-manual select[data-land-sky]')
          if (course === 'landfall') {
            assert.equal(await weather.inputValue(), 'auto')
            await weather.selectOption('squall')
            assert.equal(await f.evaluate(() => sessionStorage.swTrialSky), 'squall')
            assert.equal(await f.evaluate(() => localStorage.swTrialSky), undefined)
            assert.equal(await p.evaluate(() => localStorage.swTrialSky), undefined)
            await f.waitForSelector('[data-air-forecast]:text("骤雨")')
            const below = f.locator('[data-air-forecast]')
            assert.equal(await below.textContent(), '高空无降水 · 地表骤雨')
            await weather.selectOption('flurry')
            await f.waitForSelector('[data-air-forecast]:text("地表大雪")')
            assert.equal(await below.textContent(), '高空无降水 · 地表大雪')
          } else {
            assert.equal(course, 'redsalt')
            assert.equal(await weather.inputValue(), 'auto')
            assert.equal(await weather.locator('option[value="squall"]').count(), 0)
            assert.equal(await weather.locator('option[value="flurry"]').count(), 0)
            await weather.selectOption('gust')
            await f.waitForSelector('[data-air-forecast]:text("浓沙幕")')
            assert.equal(await f.evaluate(() => sessionStorage.swTrialDust), 'gust')
            assert.equal(await f.evaluate(() => sessionStorage.swTrialSky), undefined)
            assert.equal(await f.evaluate(() => localStorage.swTrialDust), undefined)
            assert.equal(await p.evaluate(() => localStorage.swTrialDust), undefined)
          }
          const control = f.locator('.da-manual select[data-land-preload]')
          assert.equal(await control.inputValue(), mode)
          const lighting = f.locator('.da-manual select[data-land-light]')
          assert.equal(await lighting.inputValue(), quality)
          await lighting.selectOption(light)
          await p.waitForFunction((value) => localStorage.swLandLight === value, light)
          assert.equal(await f.evaluate(() => sessionStorage.swLandLight), light)
          assert.equal(await f.evaluate(() => localStorage.swLandLight), undefined)
          await control.selectOption(next)
          await p.waitForFunction((value) => localStorage.swLandPreload === value, next)
          assert.equal(await f.evaluate(() => sessionStorage.swLandPreload), next)
          assert.equal(await f.evaluate(() => localStorage.swLandPreload), undefined)
          await p.keyboard.press('Escape')
        }
        await p.click('#exit')
        await p.click('#confirm')
        await p.waitForSelector('#embark:enabled')
        assert(!room.live)
        assert.equal(await p.evaluate(() => localStorage.swLandPreload), next || mode)
        assert.equal(await p.evaluate(() => localStorage.swLandLight), light || quality)
      }
      assert.deepEqual(errors, [])
    } else if (process.argv.includes('--layout')) {
      const status = await (await fetch(origin + '/status')).json()
      assert.equal(status.workshops, 39)
      assert.equal(status.scenarios, 26)
      assert.equal((await fetch(origin + '/?yard=unknown')).status, 404)
      assert.equal((await fetch(origin + '/?yard=cast&sky=dawn')).status, 404)
      assert.equal((await fetch(origin + '/?yard=cast&bad=1')).status, 404)
      await p.goto(origin)
      await p.locator('#base header button').filter({ hasText: '军团演习' }).click()
      await p.waitForURL(link('cast'))
      await p.waitForSelector('#embark:enabled')
      assert(![...rooms.values()].some((x) => x.live))
      const tours = new Map([
        ['cinder', 5],
        ['mare', 4],
        ['landfall', 1],
        ['blueice', 6],
        ['redsalt', 3],
        ['ringmoon', 5],
        ['coral', 7],
        ['tidal', 3],
      ])
      for (const [width, height] of [
        [1600, 1000],
        [1170, 720],
        [830, 690],
        [390, 844],
        [360, 690],
        [320, 640],
        [1400, 900],
      ]) {
        await p.setViewportSize({ width, height })
        // A direct change of landing site preserves the selected watch.
        // Passing through a non-flight mission returns to the default.
        let watch = 'day'
        for (const course of [
          'contract',
          'relay',
          'sweep',
          'watch',
          'arc',
          'signal',
          'ripple',
          'undertow',
          'sortie',
          'aircover',
          'refit',
          'salvage',
          'furnace',
          'slipway',
          'dew',
          'cordon',
          'cask',
          'retort',
          'landfall',
          'cast',
          'redsalt',
          'balance',
          'blueice',
          'break',
          'cinder',
          'silence',
          'mare',
          'cast',
          'coral',
          'ringmoon',
          'cloudsea',
          'jetstream',
          'frontier',
          'quarry',
          'charter',
          'picket',
          'tidal',
          'armada',
          'titan',
          'approach',
        ]) {
          await p.click('[data-course="' + course + '"]')
          if (!isFlight(course)) watch = 'day'
          await p.waitForURL(origin + '/?yard=' + course + (watch === 'day' ? '' : '&sky=' + watch))
          await p.waitForFunction(() => document.querySelector('#image').naturalWidth > 0)
          assert.deepEqual(
            await p.evaluate(() =>
              [...document.querySelectorAll('html,nav,#courses,#courses button,.below,.launch,article,#hero')]
                .filter((a) => a.scrollWidth > a.clientWidth + 2)
                .map((a) => a.tagName + '.' + a.id),
            ),
            [],
          )
          if (
            course === 'approach' ||
            (width === 1600 &&
              [
                'signal',
                'cast',
                'ripple',
                'undertow',
                'sortie',
                'aircover',
                'refit',
                'furnace',
                'slipway',
                'dew',
                'cordon',
                'cask',
                'retort',
                ...fields.keys(),
                'salvage',
              ].includes(course))
          )
            await shot(course + '-' + width)
          if (isFlight(course)) {
            assert.equal(await p.getAttribute('#skies [aria-pressed=true]', 'data-sky'), watch)
            assert.equal(
              await p.getAttribute('#image', 'src'),
              '/yard/' + course + (watch === 'day' ? '' : '-' + watch),
            )
            watch = 'dawn'
            for (const mode of ['dusk', 'night', 'day', 'dawn']) {
              await p.locator('#skies [data-sky=' + mode + ']').press('Enter')
              const suffix = mode === 'day' ? '' : '&sky=' + mode
              assert.equal(p.url(), origin + '/?yard=' + course + suffix)
              assert.equal(await p.getAttribute('#skies [aria-pressed=true]', 'data-sky'), mode)
              assert.equal(
                await p.getAttribute('#image', 'src'),
                '/yard/' + course + (suffix ? '-' + mode : ''),
              )
              if (mode === 'dawn') {
                assert.match(await p.title(), /晨光/)
                assert.match(await p.innerText('#story'), /晨|第一束光/)
              }
              await p.evaluate(() => document.querySelector('#image').decode())
              assert.ok(
                await p.evaluate(() =>
                  ['html', '#skies', '.launch'].every((selector) => {
                    const el = document.querySelector(selector)
                    return el.clientWidth > 0 && el.scrollWidth <= el.clientWidth + 2
                  }),
                ),
              )
            }
          } else assert.ok(await p.isHidden('#skies'))
          assert.equal(await p.isVisible('#modes'), tours.has(course))
          if (tours.has(course)) {
            const seat = origin + '/?yard=' + course + '&sky=dawn'
            await p.click('#modes [data-mode=tour]')
            assert.equal(p.url(), seat + '&vista=' + tours.get(course))
            assert.match(await p.innerText('#instructions'), /穿越巨构/)
            assert.equal(await p.getAttribute('#modes [aria-pressed=true]', 'data-mode'), 'tour')
            for (const sky of ['day', 'dusk', 'night', 'dawn']) {
              await p.click('#skies [data-sky=' + sky + ']')
              const suffix = sky === 'day' ? '' : '-' + sky
              assert.equal(await p.getAttribute('#image', 'src'), '/yard/' + course + '-works' + suffix)
              await p.evaluate(() => document.querySelector('#image').decode())
            }
            assert.deepEqual(
              await p.evaluate(() =>
                [...document.querySelectorAll('html,#modes,#skies,.brief-options,.launch')]
                  .filter((el) => !el.clientWidth || el.scrollWidth > el.clientWidth + 2)
                  .map((el) => el.id || el.className),
              ),
              [],
            )
            if (course === 'cinder') await shot('industrial-' + width)
            await p.click('#modes [data-mode=mission]')
            assert.equal(p.url(), seat)
            assert.equal(await p.getAttribute('#image', 'src'), '/yard/' + course + '-dawn')
          }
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
      // The idle clock jumps fourteen minutes. Close both heartbeat
      // sources before that jump, including the lobby we left open.
      await Promise.all([p.close(), q.close()])
      await lobby.expire(Date.now() + 14 * 60 * 1000)
      await assert.rejects(stat(second), { code: 'ENOENT' })
      assert.equal(rooms.size, 0)
      assert.deepEqual(errors, [])
    } else if (process.argv.includes('--wing-layout')) {
      const { f } = await start('aircover')
      await f.click('#services [data-act=gunPost]')
      await f.click('[data-bp=hangar]')
      await f.click('[data-bp=fwEvery]')
      await f.locator('.fw-console [data-bp=tubeLaunch]').click()
      await f.click('[data-bp=tubeScreen][data-level="1"]')
      await state(1)
      await f.click('[data-bp=tubeBurst]')
      for (const [width, height] of [
        [320, 688],
        [360, 740],
        [390, 844],
        [684, 403],
        [840, 610],
        [990, 735],
        [1366, 768],
        [1600, 1000],
      ]) {
        await p.setViewportSize({ width, height })
        await f.locator('.fw-screen').scrollIntoViewIfNeeded()
        await shot('wing-' + width)
        const obstacles = await f.evaluate(() => {
          const info = []
          for (const a of document.querySelectorAll(
            '.bp-fire,.bp-top,.fw-console,.fw-choose,.fw-line,.fw-joint,.fw-summary,.fw-screen,.fw-stand,.fw-group,.bp-escort',
          )) {
            if (a.clientWidth && a.scrollWidth > a.clientWidth + 2)
              info.push(a.className + ' ' + a.scrollWidth + '/' + a.clientWidth)
          }
          for (const a of document.querySelectorAll(
            '.bp-fire button,.fw-screen button,.bp-escort button,[data-bp=wingControls]',
          )) {
            const r = a.getBoundingClientRect()
            if (!r.width || !r.height) continue
            const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            if (!a.contains(top)) info.push(a.dataset.bp + ' obstructed by ' + top?.className)
          }
          return info
        })
        assert.deepEqual(obstacles, [], String(width))
        const entry = width <= 960 ? 'wingManifest' : 'manifest'
        assert(await f.isVisible('[data-bp="' + entry + '"]'))
        await f.click('[data-bp="' + entry + '"]')
        await f.waitForSelector('#gun-relief [data-bp=accept]:enabled')
        await f.click('#gun-relief [data-bp=cancel]')
        if (width <= 960) {
          await f.click('[data-bp=wingControls]')
          await f.waitForSelector('[data-bp=manifest]')
          await f.click('[data-bp=wingControls]')
          await f.waitForSelector('.fw-group[data-count="5"]', { state: 'attached' })
        }
      }
      await p.setViewportSize({ width: 390, height: 844 })
      await f.click('[data-bp=wingManifest]')
      await f.click('[data-bp=accept][data-level="1"]')
      await f.waitForSelector('.pier-status')
      await f.waitForSelector('[data-bp=wingControls][aria-expanded="false"]')
      assert.equal(await f.locator('.fw-tube[aria-pressed=true]').count(), 5)
      await shot('wing-mobile-accept')
      await p.click('#exit')
      await p.click('#confirm')
      await p.waitForSelector('#port')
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
      const divert = process.argv.includes('--divert')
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
            'sortie',
            'aircover',
            'refit',
            'slipway',
            'dew',
            'cordon',
            'cask',
            'retort',
            ...fields.keys(),
            'frontier',
            'quarry',
            'charter',
            'picket',
            'salvage',
            'furnace',
          ]
      for (const k of list) {
        let { room, f } = await start(k)
        await p.click('#guide')
        assert.equal(await p.locator('#walk li').count(), 3)
        await p.click('#back')
        // Explicit 9-minute flight. A real receipt at the end of the
        // controller path is needed even if we land on the right pad.
        if (k === 'tidal') {
          const act = (key) => f.click('#sw-landing [data-air="' + key + '"]:visible')
          await act('launch')
          await state(1, 73000)
          await act('pilot')
          await act('circuit')
          await p.waitForFunction(() => document.querySelector('.strip').innerText.includes('1 / 8'))
          await p.keyboard.press('u')
          await p.waitForSelector('#stage.scenic')
          await shot('tidal-seat')
          await p.waitForSelector('#stage.scenic .strip', { state: 'hidden' })
          await p.keyboard.press('Escape')
          await p.waitForSelector('.strip', { state: 'visible' })
          await state(2, 570000)
          await act('gear')
          await state(3, 34000)
          await finish(k, room)
          continue
        }
        if (k === 'quarry') {
          await f.waitForSelector('.ct-ore-profile')
          await sign(f, '整线投建', 'quarry-quote')
          await state(1)
          await state(2,300000)
          await sign(f, '发往私人海关仓', 'quarry-send')
          await finish(k,room)
          continue
        }
        if (k === 'charter') {
          await f.waitForSelector('.ct-title-report')
          assert.equal(await f.locator('.ct-claim-step[data-passed=true]').count(),3)
          await sign(f,'申领所有权','charter-deed')
          await state(1)
          await f.click('.ct-estate-row')
          await f.waitForSelector('.ct-estate-badge')
          await state(2)
          await click(f,'landTab','物流')
          await click(f,'landTab','所有权')
          await f.click('[data-policy="port"] button:has-text("本军团")')
          await f.waitForSelector('.ct-veil [data-cmd=commit]:enabled')
          await click(f,'commit')
          await finish(k,room)
          continue
        }
        if (k === 'picket') {
          await f.waitForSelector('.ct-ring-card')
          await sign(f,'部署防御台','picket-quote')
          await state(1)
          await f.waitForSelector('.ct-ring-orders',{timeout:66000})
          await sign(f,'装入导弹')
          await state(2)
          await sign(f,'执法')
          await finish(k,room)
          continue
        }
        if (k === 'frontier') {
          await f.waitForSelector('.ct-landing-row[aria-pressed=true]')
          assert.equal(await f.locator('.ct-landing-row').count(), 3)
          await sign(f, '部署 A-01', 'frontier-quote')
          await state(1)
          await p.waitForSelector('#metrics:text("已通航")', { timeout: 70000 })
          await p.click('#panel')
          await f.waitForSelector('#sw-landing.da-ready')
          assert.match(await f.innerText('.da-prep [data-fix="0"]'), /军团登陆站/)
          await f.click('#sw-landing [data-air=launch]:enabled')
          await state(2)
          await f.waitForSelector('#sw-landing[data-phase=air]', { timeout: 51000 })
          await f.click('#sw-landing [data-air=gear]:visible')
          await finish(k, room)
          continue
        }
        if (isFlight(k)) {
          const act = (key) => f.click('#sw-landing [data-air="' + key + '"]:visible')
          await act('close')
          await p.click('#panel')
          await f.waitForSelector('#sw-landing.da-ready [data-air=launch]:enabled')
          const { body, pad, site, target, sample, units } = fields.get(k)
          assert.equal(await f.innerText('.da-captioning h2'), body)
          const initial = f.locator('.da-prep .da-way[aria-current=true]')
          if (fields.get(k).orbital) {
            assert.equal(await initial.getAttribute('data-fix'), '3')
            assert.match(await initial.innerText(), /晨侧磁尾/)
            assert.match(await f.innerText('[data-air=launch]'), /前往信号/)
            await act('launch')
            await f.waitForSelector('#sw-landing[data-phase=orbit]', { timeout: 32000 })
            assert.equal(await f.locator('#sw-landing [data-air=gear]').count(), 0)
            await p.waitForSelector('#metrics:text("阵列就绪")')
            const pair = target === 4
            assert.equal(await p.getAttribute('#stage', 'data-progress'), pair ? '0' : '1')
            await shot(k + '-first')
            await p.keyboard.press('c')
            await state(pair ? 1 : 2)
            const session = room.live
            await p.reload()
            f = await ready()
            await state(pair ? 1 : 2)
            assert.equal(room.live, session)
            await f.waitForSelector('#sw-landing[data-phase=orbit]')
            if (pair) {
              await act('map')
              const marker = '.da-waylist [data-fix="4"]'
              assert.match(await f.innerText(marker), /高层粒子带/)
              await f.click(marker)
              await f.waitForSelector(marker + '[aria-current=true]')
              await shot(k + '-map')
              await act('hide')
              await p.keyboard.press('r')
              await f.waitForSelector('#sw-landing[data-phase=coast]')
              assert.equal(await p.getAttribute('#stage', 'data-progress'), '1')
              await f.waitForSelector('#sw-landing[data-phase=orbit]', { timeout: 40000 })
              await p.waitForSelector('#metrics:text("阵列就绪")')
              await shot(k + '-second')
              await p.keyboard.press('c')
              await state(2)
            }
            await act('return')
            await f.waitForSelector(pair ? '#sw-landing[data-phase=coast]' : '#sw-landing[data-phase=board]')
            assert.equal(await p.getAttribute('#stage', 'data-progress'), '2')
            await state(3, 40000)
            assert.match(await p.innerText('#metrics'), pair ? /两组遥测已交接/ : /晨侧磁尾已交接/)
            await f.waitForSelector('#deep-card [data-act=landingDesk]')
            await finish(k, room)
            continue
          }
          assert.equal(await initial.getAttribute('data-fix'), String(pad))
          assert((await initial.innerText()).includes(site))
          assert(await f.isVisible('.da-approach-note'))
          await act('launch')
          await f.waitForSelector('#sw-landing[data-phase=air]', { timeout: 50000 })
          await p.waitForSelector('#metrics:text("净空确认")')
          await shot(k + '-air')
          assert.equal(await p.getAttribute('#stage', 'data-progress'), '0')
          await p.keyboard.press('f')
          await state(1)
          await f.waitForSelector('#sw-landing[data-phase=ground]')
          if (k === 'ringmoon')
            await p.waitForFunction(() => document.querySelector('#walk ol').textContent.includes('059°'))
          await shot(k + '-ground')
          const before = room.live
          await p.reload()
          f = await ready()
          await state(1)
          assert.equal(room.live, before)
          await f.waitForSelector('#sw-landing[data-phase=ground]')
          await f.locator('#sw-landing [data-air=map]:visible').first().click()
          const marker = '.da-waylist [data-fix="' + target + '"]'
          assert((await f.innerText(marker)).includes(sample))
          await f.click(marker)
          await f.waitForSelector(marker + '[aria-current=true]')
          await shot(k + '-map')
          await act('hide')
          if (pad !== 0) {
            await p.waitForSelector('#metrics:text("引导飞行")')
            await p.keyboard.press('r')
            await p.waitForSelector('#metrics:text("飞往采样点")')
            if (k === 'ringmoon') {
              for (const phase of ['climb', 'coast', 'entry']) {
                await f.waitForSelector('#sw-landing[data-phase=' + phase + ']', { timeout: 22000 })
                assert.equal(await p.getAttribute('#stage', 'data-progress'), '1')
                await shot(k + '-' + phase)
              }
            }
            await p.waitForSelector('#metrics:text("阵列就绪")', { timeout: 56000 })
            await f.waitForSelector('#sw-landing[data-phase=air]')
            assert.equal(await p.getAttribute('#stage', 'data-progress'), '1')
            await shot(k + '-arrive')
            await p.keyboard.press('o')
            await f.waitForSelector('.da-watching')
            assert.equal(await p.getAttribute('#stage', 'data-progress'), '1')
            await shot(k + '-observe')
          }
          await p.keyboard.press('c')
          await p.waitForSelector('#metrics:text("采样中")')
          assert.equal(await p.getAttribute('#stage', 'data-progress'), '1')
          await shot(k + '-read')
          if (pad !== 0) {
            await p.waitForTimeout(725)
            await shot(k + '-slice')
          }
          await state(2)
          if (pad !== 0) {
            await p.keyboard.press('o')
            await f.waitForSelector('.da-watching', { state: 'hidden' })
          }
          await act('return')
          await f.waitForSelector('#sw-landing[data-phase=climb]')
          assert.equal(await p.getAttribute('#stage', 'data-progress'), '2')
          await state(3, 40000)
          assert.match(await p.innerText('#metrics'), new RegExp(sample + ' × ' + units + ' 已入舱'))
          await f.waitForSelector('#deep-card [data-act=landingDesk]')
        } else if (k === 'dew') {
          const primary = f.locator('.dg-node').first()
          await primary.waitFor()
          assert.equal(await primary.getAttribute('data-cloud'), '8467')
          assert.equal(await f.locator('.dg-node').count(), 2)
          const watch = primary.getByText('开始采集', { exact: true })
          assert(await watch.isDisabled())
          await primary.getByText('锁定目标', { exact: true }).click()
          await state(1)
          await watch.click()
          await primary.getByText('停止采集', { exact: true }).waitFor()
          await shot('dew-pressure')
          await state(2, 48000)
          await shot('dew-transfer')
          await primary.getByText('停止采集', { exact: true }).click()
        } else if (k === 'cordon') {
          const foes = f.locator('#rows .raider[data-select], #rows .warden[data-select]')
          for (let i = 0; i < 8; i++) {
            const foe = foes.first()
            await foe.waitFor({ timeout: 26000 })
            const target = await foe.getAttribute('data-select')
            console.log('next target', i, target)
            await foe.click()
            await f.click('#commands [data-act=attack]:enabled')
            if (i === 0) await shot('cordon-first')
            if (i === 4) {
              await state(2)
              await shot('cordon-second')
            }
            await f
              .locator('#rows [data-select="' + target + '"]')
              .waitFor({ state: 'detached', timeout: 43000 })
            if (i === 0) await state(1)
          }
          await p.click('#panel')
          await f.waitForSelector('.ct-laboratory')
          assert.equal(await f.locator('.ct-vault').count(), 4)
        } else if (k === 'cask') {
          const node = f.locator('.ct-vault[data-cache="0"]')
          const start = node.getByText('解析 01', { exact: true })
          assert(await start.isDisabled())
          await node.getByText('锁定目标', { exact: true }).click()
          await state(1)
          await start.click()
          const board = () => survey?.room
          const waitUntil = async (fn) => {
            for (let i = 0; i < 100; i++) {
              if (fn()) return
              await p.waitForTimeout(55)
            }
            throw Error('Missing survey response')
          }
          await waitUntil(() => board()?.decode?.rev)
          if (divert) {
            for (let attempt = 0; attempt < 2; attempt++) {
              if (attempt) {
                await start.click()
                await waitUntil(() => board()?.decode?.rev)
              }
              await f.getByText('放弃解析', { exact: true }).click()
              await f.click('#checkAction [data-do=yes]')
              await waitUntil(() => !board()?.decode && board()?.vaults)
              if (!attempt) assert.equal(board().vaults[0].tries, 1)
            }
            await p.waitForFunction(() => document.querySelector('#tip').textContent.includes('监测台已损毁'))
            assert.equal(await p.getAttribute('#stage', 'data-progress'), '1')
            assert.equal(board().lab.lost, 1)
            assert.equal(await node.count(), 0)
            await shot('cask-lost')
            const path = room.live.path
            await p.click('#exit')
            await p.click('#confirm')
            await p.waitForSelector('#embark:enabled')
            await assert.rejects(stat(path), { code: 'ENOENT' })
            assert(!room.live)
            assert.deepEqual(errors, [])
            console.log('Two failed attempts, one sealed crate removed', k)
            continue
          }
          await shot('cask-code')
          await solveSurvey(
            {
              p: { keyboard: p.keyboard, locator: (selector) => f.locator(selector) },
              stable: shot,
              room: board,
              nextRevision: (rev) => waitUntil(() => board()?.decode?.rev !== rev),
            },
            'cask-',
          )
          await state(2)
          assert.equal(board().vaults[0].contents[8692], 1)
          await node.evaluate((e) => e.scrollIntoView({ block: 'center' }))
          await shot('cask-wheel')
          await node.getByText('提取物资', { exact: true }).click()
        } else if (k === 'retort') {
          const open = () => f.locator('#content [data-cmd=quote]').filter({ hasText: '开始生产' }).first()
          await f.waitForSelector('.rx-board')
          const receipt = f.getByText('交付个人仓', { exact: true }).first()
          await f.waitForFunction(() =>
            [...document.querySelectorAll('.ct-postline[data-key^="job-"] button')].some((e) => {
              const a = e.getBoundingClientRect()
              return (
                a.width > 0 && e.contains(document.elementFromPoint(a.x + a.width / 2, a.y + a.height / 2))
              )
            }),
          )
          await receipt.waitFor()
          await shot('retort-queue')
          assert(await open().isDisabled())
          await sign(f, divert ? '改为现场领取' : '交付个人仓', 'retort-night')
          await state(1)
          const before = room.live.path
          await p.reload()
          f = await ready()
          await state(1)
          assert.equal(before, room.live.path)
          const desk = f.locator('.mk-desk')
          await desk.waitFor()
          if (divert) {
            await p.waitForFunction(() => document.querySelector('#tip').innerText.includes('都在本站'))
          } else {
            assert(await open().isDisabled())
            await desk.getByText('个人仓 + 本站仓库', { exact: true }).click()
            await f.waitForSelector('.mk-desk[data-route=blend]')
          }
          await desk.evaluate((e) => e.scrollIntoView({ block: 'center' }))
          await shot('retort-return')
          await click(f, 'quote', '开始生产')
          await f.waitForSelector('.ct-veil [data-cmd=commit]:enabled')
          await state(2)
          await click(f, 'abort')
          await f.waitForSelector('.ct-veil', { state: 'hidden' })
          assert.equal(await p.getAttribute('#stage', 'data-progress'), '2')
          await sign(f, '开始生产', 'retort-order')
        } else if (['salvage', 'slipway', 'furnace'].includes(k)) {
          const stageIs = async (n) =>
            assert.equal(await p.locator('#stage').getAttribute('data-progress'), String(n))
          const action = (label) => f.locator('#content [data-cmd=quote]').filter({ hasText: label }).first()
          const check = async (label, n) => {
            await action(label).click()
            await f.waitForSelector('.ct-veil [data-cmd=commit]:enabled')
            await stageIs(n)
            await click(f, 'abort')
            await f.waitForSelector('.ct-veil', { state: 'hidden' })
            await stageIs(n)
          }
          const revive = async (n) => {
            const before = room.live.path
            await p.reload()
            f = await ready()
            await state(n)
            await stageIs(n)
            assert.equal(before, room.live.path)
          }
          const panel = () => p.click('#panel')
          const card = () => f.locator('.mk-desk')
          const at = async (label) => {
            await action(label).evaluate((el) => el.scrollIntoView({ block: 'center' }))
            await shot(k + '-queue')
          }
          if (k === 'salvage') {
            await f.waitForSelector('.mill-bom')
            assert.equal(await f.inputValue('[data-ct=scrapLots]'), '2')
            await check('拆检入库', 0)
            await sign(f, '拆检入库', 'salvage-cut')
            await state(1)
            await panel()
          }
          if (k === 'salvage' || (divert && k === 'furnace')) {
            await card()
              .locator('.mk-dispatch [data-cmd=set]')
              .filter({ hasText: '设施个人仓' })
              .first()
              .click()
            await f.waitForSelector('.mk-desk[data-target=private]')
          }
          if (k === 'slipway') {
            await card().waitFor()
            assert.ok(await action('开始生产').isDisabled())
            await check('交付个人仓', 0)
            await sign(f, divert ? /^交付$/ : '交付个人仓', 'slipway-claim')
            await state(1)
            await revive(1)
            assert.match(await p.innerText('#tip'), divert ? /市场清算段/ : /承力龙骨段/)
            await sign(f, divert ? '改为现场领取' : /^交付$/, 'slipway-keel')
            await state(2)
            if (divert) {
              assert.match(await p.innerText('#tip'), /都在本站/)
            } else {
              assert.ok(await action('开始生产').isDisabled())
              await shot('slipway-port')
              await card().getByText('个人仓 + 本站仓库', { exact: true }).click()
              await shot('slipway-split')
              await f.waitForSelector('.mk-desk[data-route=blend]')
            }
            assert.ok(await action('开始生产').isEnabled())
            await check('开始生产', 2)
            await sign(f, '开始生产', 'slipway-order')
          } else {
            const first = +(k === 'salvage')
            await card().waitFor()
            await check('开始生产', first)
            await sign(f, '开始生产', k + '-order')
            await state(first + 1)
            console.log('Shift running', k, new Date().toISOString(), await p.innerText('#metrics'))
            await revive(first + 1)
            await p.waitForFunction(() => document.querySelector('#metrics').textContent.includes('生产中'))
            const label = first || divert ? '交付个人仓' : /^交付$/
            await at(label)
            assert.ok(await action(label).isDisabled())
            await action(label).and(f.locator(':enabled')).waitFor({ timeout: 720000 })
            await check(label, first + 1)
            await sign(f, label, k + '-receive')
            await state(first + 2)
            if (!first) {
              if (divert) {
                assert.match(await p.innerText('#tip'), /船台个人仓/)
                await revive(2)
                await f.waitForSelector('[data-ct=storeLots]')
                assert.equal(await f.inputValue('[data-ct=storeLots]'), '40')
                await sign(f, /^取出$/, 'furnace-transfer')
                await p.waitForFunction(() => document.querySelector('#tip').textContent.includes('注入'))
                await stageIs(2)
              }
              await panel()
              await f.waitForSelector('.depot-desk [data-grade="8414"] .selected')
              assert.equal(await f.inputValue('[data-ct=blocks]'), '40')
              if (divert) {
                const lots = async (n) => {
                  await f.locator('[data-ct=blocks]').fill(String(n))
                  await f.locator('[data-ct=blocks]').blur()
                }
                await lots(25)
                await sign(f, /^注入$/, 'furnace-first')
                await p.waitForFunction(() =>
                  document.querySelector('#metrics').textContent.includes('25 / 40'),
                )
                await lots(5)
                await sign(f, /^抽取$/, 'furnace-return')
                await p.waitForFunction(() =>
                  document.querySelector('#metrics').textContent.includes('20 / 40'),
                )
                await revive(2)
                assert.equal(await f.inputValue('[data-ct=blocks]'), '20')
              }
              await check(/^注入$/, 2)
              await sign(f, /^注入$/, 'furnace-refuel')
              await state(3)
              await f.locator('.depot-desk').evaluate((el) => el.scrollIntoView({ block: 'center' }))
            }
          }
        } else if (k === 'refit') {
          const bin = (k) => f.locator('.ct-fit-store[data-bin="' + k + '"]')
          const install = () =>
            f
              .locator('#content [data-cmd=quote]')
              .filter({ hasText: /^装配$/ })
              .first()
          const quoted = async (match) => {
            await f.waitForSelector('.ct-veil .ct-fitreply')
            assert.match(await f.innerText('.ct-veil .ct-fitreply'), match)
            await f.waitForSelector('.ct-veil .pw-review')
            const proof = await f.innerText('.ct-veil .pw-review')
            assert.match(proof, /飞行速度/)
            assert.doesNotMatch(proof, /undefined|NaN/)
            return proof
          }
          const signWork = async (n) => {
            await click(f, 'commit')
            await f.waitForSelector('.ct-veil', { state: 'hidden' })
            await state(n)
          }
          await bin('private').waitFor()
          await f.waitForSelector('[data-engineering="5390"]')
          await install().click()
          await quoted(/取自个人保管仓[\s\S]*1 → 0 件/)
          await shot('private')
          await click(f, 'abort')
          await f.waitForSelector('.ct-veil', { state: 'hidden' })
          assert.equal(await p.locator('#stage').getAttribute('data-progress'), '0')
          assert.equal((await bin('private').locator('.selected b').innerText()).trim(), '1')
          await install().click()
          await signWork(1)
          await click(f, 'pickFitStore', '公共储罐')
          await bin('shared').waitFor()
          await f.locator('[data-ct="part:select"]').selectOption('5392')
          await f.waitForSelector('[data-engineering="5392"]')
          await shot('choose-second')
          await install().click()
          assert.match(await quoted(/取自公共储罐[\s\S]*1 → 0 件/), /10\.1/)
          await shot('second')
          for (const [width, height] of [
            [820, 840],
            [390, 844],
            [1600, 1000],
          ]) {
            await p.setViewportSize({ width, height })
            await p.waitForTimeout(320)
            const overflow = await f
              .locator('.ct-fit-store, .ct-fitreply, .pw-review, .ct-recovery')
              .evaluateAll((items) =>
                items
                  .filter((a) => a.scrollWidth > a.clientWidth + 1)
                  .map((x) => [x.className, x.clientWidth, x.scrollWidth]),
              )
            assert.deepEqual(overflow, [])
            await shot('second-' + width)
          }
          await signWork(2)
          await bin('shared').waitFor()
          const take = f
            .locator('.ct-postline[data-key$="-5392"] [data-cmd=quote]')
            .filter({ hasText: '卸下' })
          await take.scrollIntoViewIfNeeded()
          await click(f, 'pickReturnStore', '个人保管仓')
          await bin('private').waitFor()
          await take.click()
          await quoted(/卸回个人保管仓[\s\S]*0 → 1 件/)
          await click(f, 'abort')
          await f.waitForSelector('.ct-veil', { state: 'hidden' })
          await click(f, 'pickReturnStore', '公共储罐')
          await bin('shared').waitFor()
          await take.scrollIntoViewIfNeeded()
          await shot('fitted')
          await take.click()
          await quoted(/卸回公共储罐[\s\S]*0 → 1 件/)
          await shot('return')
          await signWork(3)
          await bin('shared').waitFor()
          assert.equal(await f.locator('.ct-postline[data-key$="-5392"]').count(), 0)
          assert.equal(await f.locator('.ct-postline[data-key$="-5390"]').count(), 1)
        } else if (k === 'sortie' || k === 'aircover') {
          await wingTrial(k, p, f, shot, state, () => chair)
        } else if (['signal', 'ripple', 'undertow'].includes(k)) {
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
            await p.waitForFunction(() => document.querySelector('#metrics').textContent.includes('运载舰'))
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
          await f.waitForFunction(() => document.querySelector('[data-upgrade]')?.dataset.upgrade === '5126')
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

async function wingTrial(course, p, f, shot, state, chair) {
  const key = async (key) => {
    await f.locator('#gunpost').focus()
    await p.keyboard.press(key)
  }
  const bp = (name) => '[data-bp="' + name + '"]'
  const panel = (name) => f.locator('.fw-console ' + bp(name))
  const fly = (name) => f.locator('.bp-fire ' + bp(name))
  const selected = (n) => f.waitForSelector('.fw-group[data-count="' + n + '"]')
  async function wait(test, timeout = 16000) {
    const end = Date.now() + timeout
    while (Date.now() < end) {
      const h = chair()?.deck?.hangar
      if (h && test(h.tubes, h)) return h
      await p.waitForTimeout(80)
    }
    throw Error(
      'air patrol timeout ' +
        test +
        ' ' +
        JSON.stringify(
          chair()?.deck?.hangar?.tubes.map((a) => [a.slot, a.mode, a.count, a.screen, a.shift, a.mark]),
        ),
    )
  }
  const cover = async (label, n = 2) => {
    if (!artifacts) return
    const { width, height } = p.viewportSize()
    for (let i = 0; i < n; i++) {
      await p.waitForTimeout(580)
      await p.screenshot({
        type: 'jpeg',
        quality: 98,
        style: '#gunpost,#toasts{opacity:0!important}',
        clip: { x: 0, y: 90, width, height: height - 138 },
        path: join(artifacts, course + '-' + label + i + '.jpg'),
      })
    }
  }
  await f.click('#services [data-act=gunPost]')
  await f.waitForSelector('[data-bp=hangar]')
  await key('g')
  await selected(1)
  if (course === 'sortie') {
    await key('Shift+F3')
    await selected(2)
    await key('Shift+F3')
    await selected(1)
    await f.click('[data-bp=fwPick][data-tube="2"]')
    await selected(2)
    await shot('sortie-duo')
    await fly('tubeLaunch').click()
    await wait((a) => a[0].live && a[2].live && !a[1].live)
    await state(1)
    await selected(2)
    await panel('fwPlot').click()
    await f.click('[data-bp=fwLeg][data-n="5"]')
    await f.click('[data-bp=fwRise][data-n="45"]')
    await shot('sortie-vector')
    await panel('tubeMove').click()
    await wait((a) => a[0].mode === 'vector' && a[2].mode === 'vector')
    await state(2)
    await panel('fwLook').click()
    await p.waitForTimeout(980)
    await shot('sortie-flight')
    await cover('fly', 5)
    await key('r')
    await shot('sortie-return')
    await wait((a) => !a.some((u) => u.live) && a[0].count === 6 && a[2].count === 12, 55000)
    await state(3)
    await shot('sortie-home')
    return
  }
  await panel('fwEvery').click()
  await selected(5)
  await shot('escort-ready')
  const started = Date.now()
  await panel('tubeLaunch').click()
  await wait((a) => a.length === 5 && a.every((u) => u.live))
  await selected(5)
  await f.click('[data-bp=tubeScreen][data-level="1"]')
  await wait((a) => a.every((u) => u.screen === 1))
  await state(1)
  await panel('tubeBurst').click()
  await wait((a) => a.every((u) => u.drive > 0))
  assert(await panel('tubeBurst').isDisabled())
  await shot('escort-screen')
  console.log('assembling', await f.innerText('.fw-stand'))
  await panel('fwLook').click()
  await p.waitForTimeout(1500)
  await shot('escort-flight')
  await cover('chase', 5)
  await key('g')
  await key('g')
  await selected(5)
  await wait((a) => a.every((u) => u.screen === 1 && (u.shift || 0) < 1800), 215000)
  assert(Date.now() - started > 30000)
  console.log('assembled after', Date.now() - started)
  await f.locator('.fw-stand').filter({ hasText: '已就位' }).waitFor()
  await shot('escort-assembled')
  await f.click('[data-bp=manifest]')
  await f.click('[data-bp=accept][data-level="1"]')
  await f.waitForSelector('.pier-status')
  await selected(5)
  await shot('escort-inbound')
  await cover('escort', 3)
  const foe = f.locator('.pier-threats button')
  for (let wave = 1; wave <= 3; wave++) {
    await foe.first().waitFor({ timeout: 62000 })
    const n = wave === 1 ? 1 : 2
    console.log('lock', wave, await foe.allTextContents())
    for (let i = 0; i < n; i++) {
      await foe.nth(i).click()
      await foe.nth(i).filter({ hasText: / s/ }).waitFor()
    }
    if (n > 1) await foe.first().click()
    assert(await fly('tubeEngage').isDisabled())
    await shot('escort-lock' + wave)
    for (let i = 0; i < n; i++) {
      const id = await foe.first().getAttribute('data-mark')
      if (i) await foe.first().click()
      const launch = f.locator('.bp-fire [data-bp=tubeEngage][data-aim="' + id + '"]:enabled')
      await launch.waitFor({ timeout: 36000 })
      assert.equal((await launch.getAttribute('data-group')).split('_').length, 5)
      await launch.click()
      await wait((a) => a.every((u) => u.mark === id))
      await shot('escort-attack' + wave + '-' + i)
      if (wave === 1) await cover('strike', 3)
      await f.locator('.pier-threats [data-mark="' + id + '"]').waitFor({ state: 'detached', timeout: 38000 })
    }
    await state(2)
    await foe.first().waitFor({ state: 'detached', timeout: 8000 })
    await f.locator('.fw-ledger').scrollIntoViewIfNeeded()
    await shot('escort-ledger' + wave)
    console.log('clear', wave, chair().deck.hangar.scores)
  }
  await f.waitForSelector('.pier-status[data-phase=safe]', { timeout: 36000 })
  await state(3)
  const { duty, deck } = chair()
  assert.equal(duty.paid, 61200)
  assert.equal(
    duty.points,
    deck.hangar.scores.reduce((n, k) => n + k, 0),
  )
  assert(deck.hangar.scores.every((k) => k > 0))
  console.log('safe', duty.points, duty.paid)
  await shot('escort-paid')
}
