// Render effects offline without opening a microphone or changing system audio.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1120, 720)
    const report = await p.evaluate(async () => {
      const T = await import('three')
      const { synth } = await import('./score.js')
      const { gunEcho } = await import('./gunecho.js')
      const voices = [],
        engine = gunEcho(),
        camera = new T.PerspectiveCamera()
      const ship = new T.Group()
      const s = {
        id: 'pilot',
        sound: true,
        features: { wakes: true },
        self: {},
        fieldSound: (q) => voices.push(q),
      }
      const beam = { source: 'ally', victim: 'enemy', effect: 'prism', amount: 100 }
      const emitter = { position: new T.Vector3(-7, 0.5, -2) }
      const hit = new T.Vector3(8, 0.5, -2)
      const volley = (t, ...rounds) => {
        engine.start()
        for (const b of rounds) engine.listen(s, camera, b, emitter, hit, b.age || 0)
        engine.finish(s, t)
      }
      volley(
        1,
        ...[
          { source: s.id },
          { victim: s.id },
          { detached: true },
          { amount: 0 },
          { age: 0.3 },
          { ring: true },
        ].map((q) => ({ ...beam, ...q })),
      )
      volley(2, { ...beam, amount: 11, effect: 'shard' }, beam)
      volley(2.1, { ...beam })
      volley(3, beam)
      s.tactical = true
      volley(4, { ...beam })
      s.tactical = false
      s.sound = false
      volley(5, { ...beam })
      s.sound = true
      volley(6, { ...beam, effect: 'tide' })
      ship.position.set(-1, 0, -0.4)
      const prior = { action: 'attack', wake: [-14000, 0, 0, 1] }
      const actors = new Map([['craft', { prior, obj: ship }]])
      engine.pass(s, camera, actors, 6.5)
      prior.wake[0] = 14000
      engine.pass(s, camera, actors, 7)
      engine.pass(s, camera, actors, 10)
      const hz = 32000
      async function render(weapon, count = 1, level = 1, vents = 0) {
        const ctx = new OfflineAudioContext(2, hz * 5, hz)
        const bus = synth(ctx, false)
        bus.master.gain.value = 0.91
        bus.volume(0, level)
        const name = weapon === 'ship' ? 'rupture' : 'barrage'
        for (let i = 0; i < count; i++)
          bus.cue(name, {
            weapon,
            level: 1,
            from: -0.87,
            to: 0.87,
            skim: false,
            type: 'ship',
            size: 16,
            vents,
          })
        const sound = await ctx.startRendering()
        return [0, 1].map((i) => {
          const x = sound.getChannelData(i)
          let peak = 0,
            first = 0,
            last = 0,
            delayed = 0
          for (let k = 0; k < x.length; k++) {
            peak = Math.max(peak, Math.abs(x[k]))
            if (k < 0.35 * hz) first += x[k] * x[k]
            if (k >= 0.76 * hz && k < 1.1 * hz) last += x[k] * x[k]
            if (k >= 1.61 * hz) delayed += x[k] * x[k]
          }
          return { peak, first, last, delayed }
        })
      }
      const clips = {}
      for (const name of ['pulse', 'prism', 'tide', 'drive', 'ship']) clips[name] = await render(name)
      clips.muted = await render('prism', 1, 0)
      clips.stack = await render('pulse', 50)
      clips.vents = await render('ship', 1, 1, 5.2)
      return { voices, clips }
    })
    const { voices, clips } = report
    assert.deepEqual(
      voices.map((q) => q.weapon),
      ['prism', 'tide', 'drive'],
    )
    assert(voices[0].skim && voices[0].from < 0 && voices[0].to > 0)
    assert(voices[2].from < 0 && voices[2].to > 0)
    for (const [name, bands] of Object.entries(clips)) {
      for (const b of bands) {
        if (name === 'muted') assert.equal(b.peak, 0)
        else assert(b.peak > 0.001 && b.peak < 0.91, name)
      }
    }
    assert.deepEqual(clips.pulse, clips.stack)
    assert(clips.pulse[0].first > clips.pulse[1].first)
    assert(clips.drive[0].first > clips.drive[1].first && clips.drive[0].last < clips.drive[1].last)
    assert(clips.vents[0].delayed > clips.ship[0].delayed)
    assert.deepEqual(errors, [])
    console.log(
      'PASS spatial weapon mix, drive approach and stereo crossing, secondary charges, duplicate suppression and mute',
    )
  },
  { gpu: false },
)
