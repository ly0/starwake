// Render the actual Web Audio graph without changing the pilot's sound,
// playing any media, or using the system microphone.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1130, 758)
    const report = await p.evaluate(async () => {
      const { synth } = await import('./score.js')
      const rows = []
      const render = async (id, repeated = 0) => {
        const rate = 32000
        const ctx = new OfflineAudioContext(2, Math.round(rate * 1.25), rate)
        const audio = synth(ctx, false)
        audio.master.gain.value = 0.87
        const base = {
          action: 'idle',
          speed: 0,
          load: 0,
          maxSpeed: 1600,
          energy: 100,
          docked: true,
          cooldown: 0,
          head: id,
        }
        audio.update(base, false)
        const next = { ...base, energy: 80, firing: true, focus: 3, cooldown: id < 0 || id > 5 ? 0 : 6 }
        audio.update(next)
        for (let i = 0; i < repeated; i++) audio.update(next)
        if (id === 7) audio.cue('tideReturn')
        if (id === 8) audio.cue('disrupt')
        if(id>=9&&id<12)audio.cue(['plateHit','keelHit','restored'][id-9])
        if(id===12||id===13){
          const setup={...base,firing:true,head:0,channels:[0,1,1],cycles:[0,0,0],focus:3}
          audio.update(setup,false)
          const cycle={...setup,cooldown:6,cycles:[0,5,id===12?5:0]}
          audio.update(cycle)
          audio.update(cycle)
        }
        const buf = await ctx.startRendering()
        let peak = 0,
          energy = 0,
          edge = 0
        for (let ch = 0; ch < buf.numberOfChannels; ch++) {
          const arr = buf.getChannelData(ch)
          for (let i = 1; i < arr.length; i++) {
            peak = Math.max(peak, Math.abs(arr[i]))
            energy += arr[i] * arr[i]
            edge += (arr[i] - arr[i - 1]) ** 2
          }
        }
        return { peak, energy, edge }
      }
      for (const id of [-1, 0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11]) rows.push(await render(id))
      const repeat = await render(3, 5)
      return { rows, repeat, linked:await render(12),single:await render(13) }
    })
    const [idle, ...active] = report.rows
    assert.ok(idle.peak < 1e-7, 'energy drain alone triggered a cue')
    for (const x of active)
      assert.ok(
        x.peak > 0.001 && x.peak < 0.95 && x.energy > 0.001 && Number.isFinite(x.edge),
        JSON.stringify(x),
      )
    assert.equal(new Set(active.map((x) => x.edge.toPrecision(3))).size, active.length)
    assert.ok(
      Math.abs(report.repeat.energy - active[3].energy) < 0.001,
      'duplicate tone on repeated snapshot',
    )
    assert(Math.abs(active[1].energy-report.linked.energy)<.001,'non-primary voice or stacked salvo')
    assert(Math.abs(report.single.energy-report.linked.energy)<.001,'independent rack mismatch')
    assert.deepEqual(errors, [])
    console.log(
      'PASS offline stereo, six timbres, delayed return, interference, quiet drain and duplicate suppression',
      report.rows.map((r) => +r.peak.toFixed(4)),
    )
  },
  { gpu: false },
)
