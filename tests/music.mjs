import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { capsuleClass } from '../web/capspec.js'
import { alternate, neighbour, recording, recordings } from '../web/musiclist.js'
import { passage } from '../web/musicroute.js'

const space = (pilot = {}, scene = {}) => ({
  self: { class: 3, hull: 800, shield: 100, ...pilot },
  scene: { sector: { security: 0.8 }, ...scene },
})
function land(terrain, height = 500, extra = {}, phase = 'flight') {
  return {
    ...space({ descent: { height, phase, at: [0, Math.PI - 0.002] } }),
    descent: { scoreChart: () => ({ way: 'a', radius: 900000, terrain, ...extra }) },
  }
}
const monument = (stage, lon = -Math.PI + 0.003) => ({ monuments: [{ at: [0, lon], stage }] })
const themes = [
  [{}, 'sail'],
  [space({ docked: true }), 'lights'],
  [space(), 'drift'],
  [space({ action: 'slip' }), 'thread'],
  [space({ shuttle: {} }), 'thread'],
  [space({ mining: { target: 'rock' } }), 'forge'],
  [space({ sectorScan: 3 }), 'signal'],
  [space({}, { sector: { security: 0.3 } }), 'night'],
  [space({ fire: 'target' }), 'war'],
  [space({}, { armada: {} }), 'corona'],
  [space({}, { armada: { result: 'over' } }), 'wake'],
  [land(7, 29000), 'entry'],
  [land(1, 120000), 'cloud'],
  [land(6, 100000), 'haze'],
  [{ ...space(), productionOpen: () => true }, 'forge'],
  [{ ...space(), descent: { active: () => true } }, 'entry'],
  [land(2, 50000, { broken: true }), 'ruin'],
  [land(2, 200, monument(0)), 'ruin'],
  [land(2, 200, monument(1), 'ground'), 'forge'],
  [land(2, 200, monument(0, 0)), 'ash'],
  [space({}, { rift: { objective: {} } }), 'ruin'],
  ...'sea cloud ash frost stone dune haze canopy'.split(' ').map((key, i) => [land(i), key]),
]
assert.equal(recordings.length, 28)
assert.equal(new Set(recordings.map((r) => r.key)).size, recordings.length)
assert.deepEqual(new Set(themes.map(([, key]) => key)), new Set(recordings.slice(0, 20).map((r) => r.key)))
for (const [s, key] of themes) {
  assert.equal(passage()(s, 0), key)
  const other = alternate(key, key)
  assert.ok(other !== key && recording(other))
  assert.equal(alternate(key, other), key)
}
assert.equal(neighbour('sail', -1), recordings.at(-1).key)
assert.equal(neighbour(recordings.at(-1).key), 'sail')
const choose = passage()
for (const [time, state, expected] of [
  [0, space(), 'drift'],
  [10, space({ action: 'jump' }), 'drift'],
  [12.3, space(), 'thread'],
  [12.6, space({ shield: 89 }), 'war'],
  [19, space(), 'war'],
  [23, space(), 'war'],
  [27, space(), 'drift'],
  [28, space({ class: capsuleClass }), 'wake'],
  [29, space({ docked: true }), 'wake'],
  [30, space({ docked: true }), 'lights'],
  [50, land(7, 27000), 'lights'],
  [52, land(7, 24000), 'entry'],
  [62, land(7, 19900), 'entry'],
  [63, land(7, 17000), 'entry'],
  [65, land(7, 17500), 'canopy'],
  [65.1, space({ descent: { alert: {} } }), 'war'],
])
  assert.equal(choose(state, time), expected, 'score at ' + time)
console.log('PASS 20 themes, 8 worlds, descent, antimeridian, industry, combat, rescue and cooldown')

const files = []
await game(
  async (pilot, errors) => {
    const { p, click } = await pilot(1440, 920, 0)
    const panel = p.locator('[data-recordings]')
    const pick = p.locator('[data-music-pick]')
    const seek = p.locator('[data-music-seek]')
    const waitFor = (f, v) => p.waitForFunction(f, v, { timeout: 8000 })
    const ready = (key) =>
      waitFor(
        (key) =>
          document.querySelector('[data-music-name]')?.textContent === key.title &&
          !document.querySelector('[data-music-seek]')?.disabled &&
          window.streams.active().some((t) => t.key === key.key && !t.el.paused && t.el.currentTime > 0.05),
        recording(key),
      )
    const fader = (value) =>
      p.locator('[data-volume=music]').evaluate((node, n) => {
        node.value = n
        node.dispatchEvent(new Event('input', { bubbles: true }))
      }, value)
    const go = async (key) => {
      await pick.selectOption(key)
      await ready(key)
    }
    assert.equal(files.length, 0)
    await click('.tools [data-page=settings]')
    await panel.scrollIntoViewIfNeeded()
    assert.equal(await pick.locator('option').count(), recordings.length + 3)
    // Starting muted must not fetch the album or spend time decoding.
    await p.waitForTimeout(550)
    assert.equal(files.length, 0)
    await fader(65)
    await ready('night')
    await go('corona')
    await waitFor(() => window.streams.active().length === 2)
    await p.setViewportSize({ width: 390, height: 844 })
    await panel.scrollIntoViewIfNeeded()
    assert.ok(await panel.evaluate((n) => n.scrollWidth <= n.clientWidth))
    await click('[data-do=nextSong]')
    await ready('wake')
    await click('[data-do=previousSong]')
    await ready('corona')
    assert.equal(await pick.inputValue(), 'album')
    await seek.evaluate((n) => {
      n.value = 500
      n.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await waitFor(() => window.streams.last()?.el.currentTime > 66)
    await fader(0)
    await waitFor(() => window.streams.active().every((t) => t.el.paused))
    const parked = await p.evaluate(() => window.streams.last().el.currentTime)
    await p.waitForTimeout(430)
    assert.ok(Math.abs(parked - (await p.evaluate(() => window.streams.last().el.currentTime))) < 0.1)
    await fader(64)
    await ready('corona')
    assert.ok(await p.evaluate(() => window.streams.last().el.currentTime > 66))
    await p.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    await waitFor(() =>
      window.streams.active().every((t) => t.el.paused && t.a.context.state === 'suspended'),
    )
    await p.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    await ready('corona')
    await click('#dialog [data-do=sound]')
    await waitFor(() => window.streams.active().every((t) => t.el.paused))
    await click('#dialog [data-do=sound]')
    await ready('corona')
    console.log('PASS mobile player, two decks, seek, silent load, volume, master and page lifecycle')
    await p.setViewportSize({ width: 1440, height: 920 })
    await panel.scrollIntoViewIfNeeded()
    await pick.selectOption('classic')
    await waitFor(() => window.streams.active().length === 0)
    assert.equal(await p.locator('[data-music-name]').textContent(), '远岸')
    await pick.selectOption('auto')
    await ready('night')
    await p.evaluate(() => {
      window.streams.reject = true
    })
    await pick.selectOption('sail')
    await waitFor(() => document.querySelector('[data-music-place]')?.textContent === '备用配乐')
    assert.ok(await seek.isDisabled())
    await go('sea')
    await pick.selectOption('auto')
    await ready('night')
    await pick.evaluate((n) => {
      for (const key of [
        'signal',
        'ruin',
        'ash',
        'forge',
        'sail',
        'war',
        'classic',
        'album',
        'war',
        'sea',
        'frost',
      ]) {
        n.value = key
        n.dispatchEvent(new Event('change', { bubbles: true }))
      }
    })
    await ready('frost')
    assert.equal(await p.evaluate(() => localStorage['sw.score']), 'frost')
    const end = () =>
      seek.evaluate((n) => {
        n.value = 994
        n.dispatchEvent(new Event('input', { bubbles: true }))
      })
    await end()
    await waitFor(() => window.streams.active().filter((r) => r.key === 'frost').length === 2)
    await click('[data-do=nextSong]')
    await ready('stone')
    await end()
    await ready('dune')
    console.log('PASS original score, fallback, switching under load, single repeat and album advance')
    for (const { key, seconds } of recordings) {
      await go(key)
      await waitFor(
        (key) =>
          window.streams.active().some((r) => {
            if (r.el.paused || r.key !== key) return false
            const data = new Float32Array(r.a.fftSize)
            r.a.getFloatTimeDomainData(data)
            return data.some((v) => Math.abs(v) > 0.0002)
          }),
        key,
      )
      const d = await p.evaluate((key) => window.streams.active().find((t) => t.key === key).el.duration, key)
      assert.ok(Math.abs(d - seconds) < 0.05, key + ' length ' + d)
    }
    const peak = await p.evaluate(() => window.streams.peak)
    assert.equal(peak, 2)
    assert.deepEqual(new Set(files.map(([name]) => name)), new Set(recordings.map((t) => t.key + '.ogg')))
    assert.ok(files.every(([, status]) => [200, 206].includes(status)))
    assert.ok(files.some(([, status]) => status === 206))
    assert.deepEqual(errors, [])
    console.log('PASS local playback, timed and non-silent in Chrome', recordings.length, 'max streams', peak)
    // Use an independent muted output to verify the mix, not the user's speakers.
    await fader(0)
    await click('#dialog [data-do=close]')
    await p.evaluate(async () => {
      const { soundtrack } = await import('./soundtrack.js')
      const ctx = new AudioContext()
      await ctx.resume()
      const muted = ctx.createGain(),
        recordings = ctx.createAnalyser()
      muted.gain.value = 0
      recordings.connect(muted)
      muted.connect(ctx.destination)
      localStorage['sw.score'] = 'auto'
      const music = soundtrack()
      music.attach(ctx, { recordings, classic() {} })
      music.update({ self: {}, scene: { armada: {} } }, 1)
      music.volume(100)
      music.wake(true)
      const rms = (node) => {
        const a = new Float32Array(node.fftSize)
        node.getFloatTimeDomainData(a)
        return Math.sqrt(a.reduce((sum, v) => sum + v * v, 0))
      }
      const clock = setInterval(music.tick, 60)
      window.mixCheck = {
        music,
        ctx,
        level: () => rms(recordings) / rms(window.streams.last().a),
        close: async () => {
          clearInterval(clock)
          music.dispose()
          await ctx.close()
        },
      }
    })
    await waitFor(
      () =>
        window.mixCheck.music.read().key === 'corona' &&
        window.mixCheck.music.read().current > 1.1 &&
        Math.abs(window.mixCheck.level() - 1) < 0.04,
    )
    const mix = await p.evaluate(async () => {
      const { level, music } = window.mixCheck
      const sample = async (cue) => {
        music.cue(cue)
        await new Promise((resolve) => setTimeout(resolve, 263))
        return level()
      }
      const before = level()
      const impact = await sample('keelHit')
      const alert = await sample('shieldWatch')
      const held = await sample('barrage')
      return [before, impact, alert, held]
    })
    const target = [1, 0.7, 0.42, 0.42]
    assert.ok(
      mix.every((value, i) => Math.abs(value - target[i]) < 0.07),
      mix.join(' '),
    )
    await waitFor(() => window.mixCheck.level() > 0.93)
    await p.evaluate(() => window.mixCheck.music.seek(994))
    await waitFor(() => window.mixCheck.music.read().key === 'corona-alt')
    await p.evaluate(() =>
      window.mixCheck.music.update({ self: {}, scene: { armada: { result: 'held' } } }, 120),
    )
    await waitFor(() => window.mixCheck.music.read().key === 'wake' && window.mixCheck.music.read().playing)
    const auto = async (time, activity = {}) =>
      p.evaluate(
        ([t, s]) => {
          window.mixCheck.music.update({ self: { class: 4, hull: 200, shield: 80, ...s } }, t)
        },
        [time, activity],
      )
    await auto(135)
    await auto(140)
    await waitFor(
      () => window.mixCheck.music.read().key === 'drift' && window.mixCheck.music.read().current > 0.1,
    )
    await p.evaluate(() => window.mixCheck.music.seek(355))
    await waitFor(() => window.mixCheck.music.read().current > 83)
    await auto(144, { fire: 'target' })
    await waitFor(
      () =>
        window.mixCheck.music.read().key === 'war' &&
        window.mixCheck.music.read().current > 2.4 &&
        window.streams.active().filter((t) => t.a.context === window.mixCheck.ctx).length === 1,
    )
    await auto(156)
    await auto(162)
    await waitFor(
      () => window.mixCheck.music.read().key === 'drift' && window.mixCheck.music.read().current > 83,
    )
    const later = await p.evaluate(() => window.mixCheck.music.read().current)
    assert.ok(later < 92)
    console.log('PASS cruise continued after battle', later)
    await p.evaluate(() => window.mixCheck.close())
    assert.ok(
      await p.evaluate(() =>
        window.streams.active().every((t) => t.el.paused && t.a.context !== window.mixCheck.ctx),
      ),
    )
    assert.equal(await p.evaluate(() => window.mixCheck.ctx.state), 'closed')
    assert.deepEqual(errors, [])
    console.log('PASS measured impact, alarm priority, recovery, alternate, post-battle and release', mix)
  },
  {
    states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }],
    gpu: false,
    serverBinary: process.env.SW_SYSTEM_SERVER,
    prepare: async (p) => {
      p.on('response', (r) => {
        if (r.url().includes('/music/')) files.push([r.url().split('/').at(-1), r.status()])
      })
      await p.addInitScript(() => {
        localStorage['sw.music'] = 0
        const rows = []
        const streams = (window.streams = {
          peak: 0,
          active: () => rows.filter((t) => t.el.getAttribute('src')),
          last: () => streams.active().at(-1),
        })
        const make = AudioContext.prototype.createMediaElementSource
        AudioContext.prototype.createMediaElementSource = function (el) {
          if (streams.reject) {
            streams.reject = false
            throw new Error('simulated decoder unavailable')
          }
          const stream = make.call(this, el)
          const a = this.createAnalyser()
          stream.connect(a)
          rows.push({
            el,
            a,
            get key() {
              return el.src.split('/').at(-1).replace('.ogg', '')
            },
          })
          el.addEventListener('play', () => {
            streams.peak = Math.max(streams.peak, streams.active().length)
          })
          return stream
        }
      })
    },
  },
)
