// Test the live event path with an offline audio graph. Nothing is sent
// to a speaker, and each case has its own clock and listener lifetime.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(960, 600, 0)
    await p.evaluate(() => {
      const frame = document.createElement('iframe')
      frame.name = 'first-sound'
      document.body.append(frame)
    })
    const frame = p.frame({ name: 'first-sound' })
    const url = new URL('/score.js', p.url()).href
    const r = await frame.evaluate(measure, url)

    const {
      quiet,
      click,
      delayed,
      blocked,
      legacy,
      ignored,
      denied,
      muted,
      closed,
      lateFailure,
      hidden,
      unsupported,
    } = r
    for (const row of Object.values(r)) assert.equal(row.open, row.closed)
    for (const row of [r.prepared, r.abandoned, r.quieted, r.interrupted]) {
      assert.equal(row.pauses, 1)
      assert.equal(row.reserved, 1)
      assert.equal(row.scheduled, 0)
      assert.equal(row.early, 0)
    }
    assert.equal(r.prepared.open, 1)
    assert.equal(r.prepared.attached, 0)
    assert.equal(r.prepared.voices, click.voices)
    assert.equal(r.interrupted.voices, click.voices)
    assert.equal(r.interrupted.open, 2)
    assert.equal(r.abandoned.voices + r.quieted.voices, 0)
    assert(quiet.voices > 0 && click.voices > quiet.voices)
    for (const t of [click, quiet, delayed, blocked, legacy, ignored, muted, unsupported]) {
      assert.equal(t.early, 0)
      assert.equal(t.open, t.closed)
    }
    assert.equal(delayed.before, 0)
    assert.equal(delayed.attached, 1)
    assert.equal(delayed.open, 1)
    assert.equal(delayed.voices, click.voices)
    for (const t of [blocked, legacy, ignored, unsupported]) assert.equal(t.voices, click.voices)
    assert.equal(blocked.open, 2)
    assert.equal(blocked.attached, 1)
    assert.equal(legacy.attached + ignored.attached, 0)
    assert.equal(unsupported.attempts, 2)
    assert.equal(muted.before, 0)
    assert.equal(muted.voices, quiet.voices)
    assert.equal(r.toggle.voices, quiet.voices)
    assert.equal(r.toggle.open, 1)
    assert.equal(muted.open, 1)
    for (const t of [closed, lateFailure, hidden]) {
      assert.equal(t.open, 1)
      assert.equal(t.voices, 0)
      assert.equal(t.closed, 1)
    }
    assert.equal(denied.voices + denied.open, 0)
    assert.deepEqual(errors, [])
    console.log('Checks', {
      parked: r.prepared.reserved,
      idleVoices: r.prepared.scheduled,
      cases: Object.keys(r).length,
      attached: delayed.attached,
      pending: delayed.before,
      extraVoices: click.voices - quiet.voices,
      leaked: Object.values(r).reduce((n, row) => n + Math.abs(row.closed - row.open), 0),
    })
    console.log('PASS first gesture, default output, cue, fallback, mute and disposal')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function measure(url) {
  const { createAudio } = await import(url)
  const original = window.AudioContext
  // Exercise activation with a deterministic offline context in this
  // isolated frame. The automation driver may itself have activated it.
  Object.defineProperty(navigator, 'userActivation', { value: { isActive: false }, configurable: true })
  const report = {}
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
  const modes = [
    'quiet',
    'click',
    'delayed',
    'blocked',
    'legacy',
    'ignored',
    'denied',
    'muted',
    'toggle',
    'closed',
    'lateFailure',
    'hidden',
    'unsupported',
    'prepared',
    'abandoned',
    'quieted',
    'interrupted',
  ]
  for (const mode of modes) {
    const log = { pauses: 0, early: 0, open: 0, closed: 0, attached: 0, voices: 0, before: 0, attempts: 0 }
    let done, reject
    const gate = new Promise((ok, fail) => {
      done = ok
      reject = fail
    })
    class Context {
      constructor(options) {
        log.attempts++
        const empty = options.sinkId?.type === 'none'
        if (mode === 'denied' || (mode === 'unsupported' && empty)) throw Error('Unavailable')
        const ctx = new OfflineAudioContext(2, 4800, 48000)
        const oscillator = ctx.createOscillator.bind(ctx)
        ctx.createOscillator = () => {
          log.voices++
          return oscillator()
        }
        log.open++
        let state = 'suspended'
        Object.defineProperty(ctx, 'state', { get: () => state })
        ctx.resume = async () => {
          if (state !== 'closed') state = 'running'
        }
        ctx.suspend = async () => {
          log.pauses++
          if (mode === 'interrupted') throw Error('Output unavailable')
          if (state !== 'closed') state = 'suspended'
        }
        ctx.close = async () => {
          log.closed++
          state = 'closed'
        }
        const silent = empty && mode !== 'ignored'
        ctx.sinkId = silent ? options.sinkId : ''
        ctx.setSinkId = async (id) => {
          log.attached++
          if (id !== '') throw Error('Unexpected output')
          await gate
          ctx.sinkId = ''
        }
        return ctx
      }
      setSinkId() {}
    }
    if (['legacy', 'quiet', 'click'].includes(mode)) delete Context.prototype.setSinkId
    window.AudioContext = Context
    const audio = createAudio()
    const press = () => document.dispatchEvent(new Event('pointerdown'))
    try {
      press()
      log.early = log.open
      audio.prepare()
      audio.setEnabled(true)
      log.early = log.open
      if (['prepared', 'abandoned', 'quieted', 'interrupted'].includes(mode)) {
        audio.prepare()
        audio.prepare()
        await tick()
        log.reserved = log.open
        log.scheduled = log.voices
        if (mode === 'abandoned') audio.dispose()
        if (mode === 'quieted') audio.setEnabled(false)
      }
      press()
      press()
      if (mode !== 'quiet') audio.cue('click')
      await tick()
      log.before = log.voices
      if (mode === 'muted' || mode === 'toggle') audio.setEnabled(false)
      // A quick unmute while the output is still connecting must not
      // replay a click that arrived before the player muted the game.
      if (mode === 'toggle') audio.setEnabled(true)
      if (mode === 'closed' || mode === 'lateFailure') audio.dispose()
      if (mode === 'hidden') window.dispatchEvent(new Event('pagehide'))
      if (mode === 'blocked' || mode === 'lateFailure') reject(Error('No route'))
      else done()
      await tick()
      if (mode === 'muted') {
        audio.setEnabled(true)
        press()
        await tick()
      }
      report[mode] = log
    } finally {
      audio.dispose()
      window.AudioContext = original
    }
  }
  delete navigator.userActivation
  return report
}
