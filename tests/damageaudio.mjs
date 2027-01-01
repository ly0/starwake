// Offline render. No microphone, active game audio, or system-volume changes.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1180, 770)
    const report = await p.evaluate(async () => {
      const { voices } = await import('./damagefeed.js')
      const { synth } = await import('./score.js')
      function rates(data, hz) {
        let peak = 0,
          sum = 0,
          crossings = 0,
          first = -1,
          last = -1
        for (let i = 0; i < data.length; i++) {
          const x = Math.abs(data[i])
          if (x > 0.0005) {
            if (first < 0) first = i
            last = i
          }
          peak = Math.max(peak, x)
          sum += x * x
          if (i && data[i - 1] < 0 && data[i] >= 0 && x > 0.00002) crossings++
        }
        // Separate the call from its shared 3.9 s room impulse.
        let end = 0,
          power = 0,
          tail = 0
        for (let i = 0; i < data.length; i++) {
          power += data[i] * data[i]
          if (power < sum * 0.95) end = i
          if (i > 4.7 * hz) tail = Math.max(tail, Math.abs(data[i]))
        }
        return {
          peak,
          rms: Math.sqrt(sum / data.length),
          crossings,
          duration: (last - first) / hz,
          energy95: (end - first) / hz,
          tail,
        }
      }
      async function render(name, repeat = false, effects = 1, layer) {
        const hz = 32000,
          ctx = new OfflineAudioContext(2, Math.ceil(hz * 5), hz)
        const audio = synth(ctx, false)
        audio.master.gain.value = 0.91
        const idle = {
          action: 'idle',
          speed: 0,
          maxSpeed: 1000,
          load: 0,
          docked: true,
          cooldown: 0,
          energy: 100,
          head: 0,
        }
        audio.update(idle, false)
        audio.volume(0, effects)
        if (name) {
          audio.cue(name, layer)
          if (repeat) for (let i = 0; i < 16; i++) audio.cue(name, layer)
        }
        return rates((await ctx.startRendering()).getChannelData(0), hz)
      }
      const result = []
      for (const tone of voices) result.push({ tone, ...(await render(tone)) })
      return {
        result,
        general: [await render('bridgeAlarm', false, 1, 1), await render('bridgeAlarm', false, 1, 2)],
        hornsOff: await render('bridgeAlarm', false, 0, 2),
        baseline: await render(''),
        muted: await render(voices[2], false, 0),
        repeat: await render(voices[0], true),
      }
    })
    assert(report.hornsOff.peak < 0.000001)
    const [armor, frame] = report.general
    for (const horn of report.general) {
      assert(horn.peak > 0.01 && horn.peak < 0.24, JSON.stringify(horn))
      assert(horn.tail < 1e-6)
    }
    assert(armor.energy95 > frame.energy95 + 0.21)
    assert(armor.crossings !== frame.crossings)
    console.log('PASS different armor and frame klaxons, bounded tails and silent effects', report.general)
    assert(report.baseline.peak < 0.000001)
    assert(report.muted.peak < 0.000001)
    assert.equal(new Set(report.result.map((x) => x.crossings)).size, 4)
    for (const row of report.result) {
      assert(
        row.rms > 0.001 &&
          row.rms < 0.1 &&
          row.peak < 0.32 &&
          row.duration > 0.15 &&
          row.duration < 4.7 &&
          row.energy95 > 0.08 &&
          row.energy95 < 0.88 &&
          row.tail < 1e-6,
        JSON.stringify(row),
      )
    }
    assert.equal(report.repeat.peak, report.result[0].peak)
    assert.deepEqual(errors, [])
    console.log(
      'PASS four distinct offline tones, bounded peaks, silence at rest, duplicate suppression',
      JSON.stringify(report.result),
    )
  },
  { gpu: false },
)
