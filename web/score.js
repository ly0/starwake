import { driveLoad, topSpeed } from './propulsion.js'
import { soundtrack } from './soundtrack.js'
import { ordnance } from './concussion.js'
// 星潮 · 远岸 / The Far Shore
// An original 16-bar cycle, 8 beats per bar at 50 bpm. Bass, inner strings,
// two sung notes and a sparse felt-key melody. Pitches use MIDI note numbers.
const chart = [
  [
    [38, 45, 53, 57, 64],
    [
      [0.7, 69],
      [2.3, 76],
      [4.8, 74],
    ],
  ],
  [
    [34, 41, 53, 57, 62],
    [
      [3.5, 65],
      [4.5, 69],
      [5, 72],
    ],
  ],
  [
    [29, 41, 48, 57, 60],
    [
      [1, 69],
      [6.25, 67],
    ],
  ],
  [
    [36, 43, 50, 55, 64],
    [
      [0.5, 64],
      [2, 62],
      [3, 67],
      [6.5, 72],
    ],
  ],
  [
    [31, 43, 50, 58, 65],
    [
      [2, 70],
      [3.75, 74],
    ],
  ],
  [
    [34, 41, 50, 57, 65],
    [
      [0, 77],
      [4.5, 72],
      [5, 69],
    ],
  ],
  [
    [33, 45, 52, 57, 62],
    [
      [1, 64],
      [2.5, 69],
      [4, 74],
    ],
  ],
  [
    [33, 40, 48, 55, 64],
    [
      [3.5, 72],
      [6.5, 67],
    ],
  ],
  [
    [38, 45, 53, 57, 62],
    [
      [0.5, 65],
      [1.5, 69],
      [2.25, 76],
      [5.5, 74],
    ],
  ],
  [
    [36, 43, 52, 59, 62],
    [
      [1, 71],
      [3, 67],
      [5.5, 64],
    ],
  ],
  [
    [35, 42, 50, 57, 62],
    [
      [1.5, 66],
      [4.5, 69],
      [6, 74],
    ],
  ],
  [
    [34, 41, 50, 57, 60],
    [
      [0.5, 77],
      [1.75, 76],
      [3, 72],
    ],
  ],
  [
    [31, 38, 53, 58, 62],
    [
      [2.5, 70],
      [5, 74],
      [6, 81],
    ],
  ],
  [
    [33, 40, 48, 55, 60],
    [
      [1.5, 79],
      [3, 76],
      [5.5, 72],
    ],
  ],
  [
    [34, 41, 53, 57, 62],
    [
      [1, 69],
      [2.5, 65],
      [5, 62],
    ],
  ],
  [
    [36, 43, 50, 55, 62],
    [
      [0.5, 60],
      [3, 67],
      [5, 62],
    ],
  ],
]
const beat = 1.2
const hz = (note) => 440 * 2 ** ((note - 69) / 12)
const clamp = (v) => Math.min(1, Math.max(0, v))

export function synth(ctx, withScore = true) {
  let seed = 34745
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const now = () => ctx.currentTime

  function gain(value, out) {
    const g = ctx.createGain()
    g.gain.value = value
    if (out) g.connect(out)
    return g
  }
  function pan(position, out) {
    if (!position || !ctx.createStereoPanner) return out
    const node = ctx.createStereoPanner()
    node.pan.value = position
    node.connect(out)
    return node
  }
  function filter(type, frequency, q, out) {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = frequency
    node.Q.value = q
    node.connect(out)
    return node
  }
  function swell(out, time, level, attack, length, sustain = 0) {
    const v = gain(0, out)
    const curve = v.gain
    curve.setValueAtTime(0, time)
    curve.linearRampToValueAtTime(level, time + attack)
    if (sustain) curve.linearRampToValueAtTime(level * 0.82, time + attack + sustain)
    curve.exponentialRampToValueAtTime(0.00001, time + length)
    curve.linearRampToValueAtTime(0, time + length + 0.02)
    return v
  }

  // One shared room, with diffusing early reflections and a progressively
  // darker tail. Noise and impulses are generated once, entirely in memory.
  const master = gain(0, ctx.destination)
  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -14
  compressor.knee.value = 8
  compressor.ratio.value = 4
  compressor.attack.value = 0.012
  compressor.release.value = 0.34
  compressor.connect(master)
  const mix = filter('highpass', 29, -3, compressor)
  const room = ctx.createConvolver()
  const ir = ctx.createBuffer(2, Math.ceil(3.9 * ctx.sampleRate), ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const a = ir.getChannelData(channel)
    let y = 0
    for (let i = Math.floor(ctx.sampleRate * 0.031); i < a.length; i++) {
      const x = i / a.length
      y += (random() * 2 - 1 - y) * (0.46 - x * 0.41)
      a[i] = y * (1 - x) ** 3.4
    }
    for (const dt of [0.019, 0.037, 0.063, 0.142]) {
      a[Math.floor((dt + random() * 0.008) * ctx.sampleRate)] += random() * 2 + 0.9
    }
  }
  room.buffer = ir
  room.connect(gain(1.35, mix))
  const hall = filter('highpass', 160, -4, room)
  const recordings = gain(0, mix)
  const strings = gain(0.86, mix)
  strings.connect(gain(0.95, hall))
  const keys = gain(0.82, mix)
  keys.connect(gain(1.25, hall))
  const echo = ctx.createDelay(1)
  echo.delayTime.value = beat * 0.5
  keys.connect(gain(0.26, echo))
  echo.connect(filter('lowpass', 1600, -3, pan(-0.46, mix)))
  echo.connect(gain(0.18, echo))
  const fx = gain(0.9, mix)
  const blast = ordnance(ctx, fx)
  fx.connect(gain(0.43, hall))
  // A long stereo return masks which side a passing engine exits.
  const flybys = gain(0.9, mix)
  flybys.connect(gain(0.082, hall))
  // Alerts come from the console. Limit cabin reflections so even the
  // third frame pulse remains intelligible over the longer effects tails.
  const warnings = gain(0.9, mix)
  const siren = gain(0, warnings)
  warnings.connect(gain(0.045, hall))
  const noise = ctx.createBuffer(1, Math.ceil(2.8 * ctx.sampleRate), ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1

  // Hand-shaped harmonic spectra. For the choir, place vowel formants at
  // fixed frequencies as the fundamental moves through the chord.
  const waves = new Map()
  function wave(kind, frequency) {
    const id = kind === 'voice' ? kind + frequency : kind
    if (waves.has(id)) return waves.get(id)
    const spectrum = new Float32Array(32)
    for (let n = 1; n < spectrum.length; n++) {
      const f = n * frequency
      const formant = (center, width) => Math.exp(-(((f - center) / width) ** 2))
      if (kind === 'voice') {
        spectrum[n] = (0.12 + 1.6 * formant(615, 180) + 1.1 * formant(1070, 190) + 0.46 * formant(2470, 320)) / n
      } else if (kind === 'bow') {
        spectrum[n] = (n % 2 ? 1 : 0.71) / n ** 1.27
      } else if (kind === 'engine') {
        spectrum[n] = [0, 1, 0.26, 0.32, 0.08, 0.14, 0.04, 0.07][n] || 0
      } else {
        spectrum[n] = [0, 1, 0.34, 0.14, 0.065, 0.021][n] || 0
      }
    }
    const shape = ctx.createPeriodicWave(new Float32Array(spectrum.length), spectrum)
    waves.set(id, shape)
    return shape
  }
  function oscillator(out, kind, frequency) {
    const o = ctx.createOscillator()
    if (kind !== 'sine') o.setPeriodicWave(wave(kind, frequency))
    o.frequency.value = frequency
    o.connect(out)
    return o
  }
  function note(out, kind, t, freq, volume, attack, duration, to = freq, position = 0) {
    const env = swell(pan(position, out), t, volume, attack, duration)
    const o = oscillator(env, kind, freq)
    if (to !== freq) {
      o.frequency.setValueAtTime(freq, t)
      o.frequency.exponentialRampToValueAtTime(to, t + duration * 0.8)
    }
    o.start(t)
    o.stop(t + duration + 0.04)
  }
  function wind(out, t, start, end, volume, attack, duration, position = 0, q = 0.85) {
    const env = swell(pan(position, out), t, volume, attack, duration)
    const b = filter('bandpass', start, q, env)
    b.frequency.setValueAtTime(start, t)
    b.frequency.exponentialRampToValueAtTime(end, t + duration)
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.connect(b)
    source.start(t, random() * noise.duration)
    source.stop(t + duration + 0.05)
  }

  function choir(t, midi, level, pos, kind, first) {
    const f = hz(midi)
    const attack = first ? 1.2 + random() * 0.8 : 3 + random() * 1.4
    const length = 15.8 + random() * 1.4
    const env = gain(0, strings)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + attack)
    env.gain.linearRampToValueAtTime(level * 0.78, t + 9.3)
    env.gain.linearRampToValueAtTime(0, t + length)
    const tone = filter('lowpass', 410, -3, env)
    tone.frequency.setValueAtTime(410, t)
    tone.frequency.exponentialRampToValueAtTime(kind === 'voice' ? 1880 : 1070, t + attack + 1.7)
    tone.frequency.exponentialRampToValueAtTime(310, t + length)
    for (const side of [-1, 1]) {
      const o = oscillator(pan(pos + side * 0.28, tone), kind, f)
      const drift = new Float32Array(100)
      const phase = random() * 6
      for (let j = 0; j < drift.length; j++) {
        drift[j] = side * 3.4 + 2.3 * Math.sin(j * 0.095 + phase) + 0.8 * Math.sin(j * 0.47)
      }
      o.detune.setValueCurveAtTime(drift, t, length)
      o.start(t + random() * 0.19)
      o.stop(t + length + 0.04)
    }
  }
  function key(t, pitch, level, position) {
    const f = hz(pitch)
    // A soft hammer, paired strings and short inharmonic upper partials.
    note(keys, 'felt', t, f, level, 0.012, 6.2, f, position)
    note(keys, 'sine', t + 0.005, f * 1.0024, level * 0.47, 0.019, 5.5, f, position + 0.09)
    note(keys, 'sine', t, f * 3.014, level * 0.14, 0.003, 1.6, f * 3.01, position)
    note(keys, 'sine', t + 0.002, f * 5.053, level * 0.062, 0.003, 0.79, f * 5.04, position)
    wind(keys, t, 1350, 330, level * 0.39, 0.004, 0.16, position)
  }

  let state = {},
    next = now() + 0.04,
    bar = 0,
    chord = chart[0][0]
  function schedule() {
    const t = now()
    if (next > t + 0.95) return
    if (next < t) next = t + 0.03
    const [pitches, melody] = chart[bar % chart.length]
    chord = pitches
    const variation = Math.floor(bar / chart.length) % 3
    const bass = hz(chord[0])
    const gainFactor = state.docked ? 0.8 : 1
    note(strings, 'engine', next, bass, 0.049 * gainFactor, bar ? 2.8 : 0.8, 14, bass)
    for (let i = 1; i < chord.length; i++) {
      const level = [0, 0.028, 0.025, 0.017, 0.013][i] * gainFactor
      choir(next, chord[i], level, [0, -0.3, 0.31, -0.22, 0.18][i], i >= 3 ? 'voice' : 'bow', !bar)
    }
    for (const [i, [offset, pitch]] of melody.entries()) {
      if (variation === 1 && i === 1) continue
      const octave = variation === 2 && bar % 4 === 1 ? -12 : 0
      key(next + beat * offset, pitch + octave, (0.023 + random() * 0.014) * gainFactor, random() * 0.7 - 0.35)
    }
    if ((bar + variation) % 4 === 2) {
      const pitch = hz(chord[4] + 12)
      note(keys, 'sine', next + beat * 4.52, pitch, 0.011, 0.75, 7, pitch * 1.003, 0.55)
      note(keys, 'sine', next + beat * 4.52, pitch * 2.71, 0.0028, 0.02, 4.8, pitch * 2.72, -0.54)
    }
    if (state.danger) {
      for (const b of [0, 1.5, 3, 4, 5.5, 7]) {
        const f = bass * (b === 5.5 ? 1.5 : 1)
        note(strings, 'bow', next + b * beat, f, 0.026, 0.18, 2.7, f, -0.32)
      }
    }
    bar++
    next += beat * 8
  }
  if (withScore) schedule()

  // One continuously retuned engine instead of allocating sources per tick.
  const drives = gain(1, mix)
  const thrust = gain(0, drives)
  const rumble = oscillator(thrust, 'engine', 45)
  rumble.start()
  const exhaust = gain(0, drives)
  const jet = filter('bandpass', 190, 1.15, exhaust)
  const motor = ctx.createBufferSource()
  motor.buffer = noise
  motor.loop = true
  motor.connect(jet)
  motor.start()

  // A pair of overlapping rain beds on the canopy. Build them only
  // for a wet flight. Independent streams keep the score deterministic.
  const canopy = gain(1, mix)
  let rainBeds, rainVoices
  function impacts(length, count, frequency, ring) {
    const rate = 16000
    const buffer = ctx.createBuffer(2, Math.round(length * rate), rate)
    let seed = 2931 + count
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch)
      let body = 0
      for (let i = 0; i < data.length; i++) {
        const x = rand() - 0.5
        body += (x - body) * 0.28
        data[i] = ring ? body * 0.42 : (x - body) * 0.15
      }
      // The high tick of a bead and the lower resonance of the panel.
      // Wrap impact tails to keep the loop seamless.
      for (let i = 0; i < count; i++) {
        const first = Math.floor(rand() * data.length)
        const step = 2 * Math.PI * frequency * (0.6 + 0.84 * rand()) / rate
        const decay = 1 - (ring ? 125 : 220) * (0.7 + 0.53 * rand()) / rate
        let level = 0.08 + 0.36 * rand() ** 3
        for (let j = 0; level > 0.00012; j++) {
          const sample = Math.sin(step * j) + (rand() - 0.5) * 0.7
          data[(first + j) % data.length] += sample * level * Math.min(1, j * 0.5)
          level *= decay
        }
      }
    }
    return buffer
  }
  function rainOnGlass(amount, t) {
    if (amount <= 0.001) {
      if (rainVoices) {
        for (const { source, out } of rainVoices) {
          out.gain.setTargetAtTime(0, t, 0.12)
          source.stop(t + 1)
        }
        rainVoices = null
      }
      return
    }
    rainBeds ??= [impacts(4.033, 347, 2220, false), impacts(5.431, 148, 602, true)]
    rainVoices ??= rainBeds.map((buffer) => {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const out = gain(0, canopy)
      source.connect(out)
      source.onended = () => {
        source.disconnect()
        out.disconnect()
      }
      source.start(t, t % buffer.duration)
      return { source, out }
    })
    rainVoices[0].out.gain.setTargetAtTime(0.054 * amount ** 0.64, t, 0.29)
    rainVoices[1].out.gain.setTargetAtTime(0.077 * amount ** 1.2, t, 0.37)
  }

  const last = new Map()
  function cue(name, sample) {
    if (name === 'bridgeClear') {
      siren.gain.cancelScheduledValues(now())
      siren.gain.setTargetAtTime(0, now(), 0.027)
      return
    }
    if (name === 'barrage' && sample?.weapon === 'drive') name = 'flypast'
    const time = now()
    const cooldown = name === 'rupture' ? 0.33 : name === 'glance' ? 0.28 : ['incoming','plateHit','keelHit','restored'].includes(name) ? 0.32 : name === 'reward' ? 0.55 : 0.055
    if (time - (last.get(name) ?? -100) < cooldown) return
    last.set(name, time)
    const t = time + 0.012
    const f = hz(chord[3])
    // A two-note call sign per story contact. Derive both intervals
    // from the current score, with a quiet receiver transient on the left.
    if (/^air[0-8]$/.test(name)) {
      const id = Number(name[3])
      const interval = [1, 1.125, 4 / 3]
      const root = f * interval[Math.floor(id / 3)]
      const close = root * [1.5, 4 / 3, 2][id % 3]
      wind(fx, t, 2310, 1280, 0.015, 0.009, 0.145, -0.48, 3)
      note(fx, 'felt', t + 0.042, root, 0.035, 0.008, 0.34, root, -0.46)
      note(fx, 'sine', t + 0.182, close, 0.026, 0.012, 0.47, close, -0.32)
      return
    }
    switch (name) {
      case 'castoff':
        // Interlocks disengage port, then starboard. The confirmation
        // interval is tuned to the current background score.
        for (const side of [-1, 1]) {
          const a = t + (side + 1) * .085
          wind(fx, a, 740, 151, .047, .003, .24, side * .69, 2)
          note(fx, 'sine', a, 102, .08, .009, .3, 42, side * .48)
        }
        note(fx, 'felt', t + .32, f * .75, .043, .01, .65)
        note(fx, 'sine', t + .53, f, .026, .017, .84)
        break
      case 'outBrake':
        wind(fx, t, 108, 396, .036, .29, .96, .07, 1.4)
        note(fx, 'felt', t + .21, f * .5, .022, .072, .96)
        break
      // A stereo sweep through the luminous portals, followed by two
      // lower notes for the quiet channel and a short cut-thrust cue.
      case 'lightClear':
      case 'lightMiss':
        for (const side of [-1, 1]) {
          const pitch = f * (name === 'lightClear' ? (side === 1 ? 2.25 : 1.5) : 0.88)
          note(fx, 'felt', t + 0.048 * (side + 1), pitch, 0.031, 0.011, 0.65, pitch * 0.96, side * 0.62)
          wind(fx, t, 1780, 275, 0.029, 0.031, 0.58, side * 0.76, 1.9)
        }
        break
      case 'lightQuiet':
        note(fx, 'sine', t + 0.29, f, 0.036, 0.01, 0.41, f * 0.76)
        note(fx, 'sine', t + 0.68, f, 0.044, 0.01, 0.49, f * 0.5)
        break
      case 'lightBrake':
        for (const beat of [0, 1, 2])
          note(fx, 'sine', t + beat * 0.235, f * 1.5, 0.032, 0.004, 0.12, f * (1.5 + beat / 4))
        break
      case 'lightCut':
        wind(fx, t, 1220, 125, 0.068, 0.012, 1.07, 0, 1.22)
        break
      // Shipboard rescue transponder. Keep the rhythm distinct from
      // target alarms, and route all sound through the effects control.
      case 'distress':
        for (const i of [0, 1, 3]) {
          const r = i === 3 ? 1.5 : 2
          note(fx, 'sine', t + 0.16 * i, f * r, 0.026, 0.017, 0.32, f * r, -0.2 + 0.12 * i)
        }
        wind(fx, t, 470, 1735, 0.024, 0.11, 0.87, -0.18, 2.1)
        break
      case 'equalize':
        wind(fx, t, 350, 1270, 0.043, 0.015, 0.77, 0, 1.7)
        for (const i of [0, 1])
          note(
            fx,
            'felt',
            t + 0.19 * i,
            f * (1.5 + i * 0.5),
            0.019,
            0.024,
            0.5,
            f * (1.5 + i * 0.5),
            i ? 0.2 : -0.2,
          )
        break
      case 'evacuation':
        wind(fx, t, 1680, 330, 0.05, 0.035, 1.28, -0.09, 1.6)
        note(fx, 'engine', t, 96, 0.032, 0.019, 0.61, 49)
        note(fx, 'sine', t + 0.041, f * 3, 0.011, 0.037, 1.2, f * 1.5, 0.18)
        break
      case 'recall':
        note(fx, 'felt', t, f * 2, 0.024, 0.005, 0.57, f * 1.5)
        note(fx, 'felt', t + 0.18, f * 1.5, 0.032, 0.011, 0.76, f)
        break
      case 'breachOpen':
      case 'breachNext':
      case 'breachBoss': {
        const opening = name === 'breachOpen',
          heavy = name === 'breachBoss'
        const base = f * (opening ? 1.5 : heavy ? 0.5 : 1)
        const span = heavy ? 1.96 : 1.21
        for (const side of [-1, 1]) {
          const pitch = base * (1 + side * 0.0022)
          wind(fx, t, 190, heavy ? 758 : 1920, 0.032, 0.113, span, side * 0.57, 1.5)
          note(fx, 'sine', t, pitch, 0.042, 0.081, span, pitch * 1.012, 0.56 * side)
          note(fx, 'felt', t + 0.2, pitch * (opening ? 1.5 : 2), 0.029, 0.024, span * 0.8, pitch * 2, 0.43 * side)
        }
        if (heavy) note(fx, 'engine', t + 0.032, 101, 0.063, 0.031, 1.94, 35)
        break
      }
      case 'breachWarn':
      case 'breachClose': {
        const late = name === 'breachClose'
        const tone = late ? 494 : 330
        for (const k of [0, 1]) {
          const start = t + (late ? 0.115 : 0.225) * k
          note(fx, 'felt', start, tone, 0.04, 0.012, 0.385, tone * (late ? 1.5 : 1.25), 0.25 - 0.5 * k)
          note(fx, 'sine', start, tone * 1.5, 0.017, 0.02, 0.36, tone * 1.5)
        }
        wind(fx, t, 219, 1900, 0.036, 0.19, 0.86, 0, 2)
        break
      }
      case 'breachPeal':
        for (const side of [-1, 1]) {
          wind(fx, t, 1547, 82, 0.075, 0.021, 1.52, side * 0.51, 0.75)
          note(fx, 'sine', t + 0.015, 94 + side * 2, 0.069, 0.04, 1.51, 39, 0.47 * side)
          note(fx, 'felt', t + 0.21, 237, 0.019, 0.04, 1.55, 151, 0.72 * side)
        }
        break
      case 'glance':
        // Contact transmitted through the hull. A short attack followed by
        // a damped structural resonance; no repeated sound while coasting.
        wind(fx, t, 1650, 125, 0.095, 0.003, 0.26, 0.04, 0.63)
        note(fx, 'engine', t, 107, 0.074, 0.004, 0.53, 39)
        note(fx, 'felt', t + 0.021, 286, 0.019, 0.005, 0.79, 183, -0.08)
        break
      case 'pressEngage':
        // Two lateral drives converge before the lift takes the load.
        for (const side of [-1, 1]) {
          const at = t + (side + 1) * 0.066
          wind(fx, at, 1460, 285, 0.041, 0.019, 0.31, side * 0.64, 1.08)
          note(fx, 'engine', at + 0.145, 115, 0.052, 0.004, 0.43, 57, side * 0.41)
        }
        note(fx, 'sine', t + 0.25, 56, 0.036, 0.063, 0.74, 148)
        break
      case 'pressResearch':
        wind(fx, t, 620, 2880, 0.026, 0.11, 0.43, -0.28, 2.4)
        for (let i = 0; i < 3; i++)
          note(fx, 'felt', t + i * 0.078, f * (1 + i * 0.5), 0.019, 0.013, 0.29, f * (1 + i * 0.5), 0.23 * (i - 1))
        break
      case 'pressReady':
        note(fx, 'felt', t, f * 2, 0.035, 0.016, 0.71, f * 2, -0.17)
        note(fx, 'sine', t + 0.192, f * 3, 0.029, 0.031, 0.92, f * 3, 0.17)
        break
      case 'pressCollect':
        wind(fx, t, 2180, 540, 0.036, 0.006, 0.33, -0.08, 1.13)
        note(fx, 'engine', t, 145, 0.047, 0.007, 0.48, 64, 0.13)
        note(fx, 'felt', t + 0.082, f, 0.031, 0.016, 0.68, f, -0.18)
        note(fx, 'felt', t + 0.199, f * 1.5, 0.026, 0.021, 0.74, f * 1.5, 0.18)
        break
      case 'pressEmpty':
        wind(fx, t, 1160, 275, 0.032, 0.025, 0.57, 0.16, 1.1)
        note(fx, 'felt', t + 0.078, f, 0.026, 0.012, 0.54, f * 0.5, -0.18)
        break
      case 'cargoClasp':
        for (const side of [-1,1]) {
          const tap=t+(side+1)*.057
          wind(fx,tap,1714,132,.059,.004,.23,side*.45,.83)
          note(fx,'engine',tap,87,.05,.005,.42,48,side*.42)
          note(fx,'felt',tap+.03,312,.027,.008,.41,234,side*.36)
        }
        break
      case 'cargoGlide':
        wind(fx,t,274,783,.024,.21,1.19,.09,1.95)
        note(fx,'sine',t,52,.041,.24,1.54,96,-.09)
        break
      case 'click':
        wind(fx, t, 2450, 680, 0.042, 0.002, 0.1)
        note(fx, 'felt', t, 346, 0.024, 0.003, 0.135, 215)
        break
      case 'listen':
        wind(fx, t, 530, 1650, 0.022, 0.032, 0.45, -0.18, 1.1)
        note(fx, 'sine', t, f * 1.5, 0.016, 0.027, 0.37, f * 2, -0.14)
        break
      case 'returnSignal':
        note(fx, 'sine', t, f * 3, 0.014, 0.015, 0.54, f * 3.001, 0.2)
        note(fx, 'sine', t + 0.105, f * 2, 0.011, 0.01, 0.68, f * 2.004, -0.15)
        break
      case 'select':
        note(fx, 'sine', t, 670, 0.02, 0.005, 0.18, 820, -0.15)
        note(fx, 'sine', t + 0.043, 1010, 0.012, 0.004, 0.2, 995, 0.18)
        break
      case 'sweepStart':
        wind(fx, t, 360, 1480, 0.009, 0.022, 0.29, -0.14)
        note(fx, 'sine', t, 470, 0.012, 0.012, 0.25, 705, -0.1)
        break
      case 'sweepClose':
        note(fx, 'sine', t, 817, 0.009, 0.004, 0.088, 826, 0.08)
        break
      case 'lock':
        for (const [i, p] of [1, 1.5, 2].entries())
          note(fx, 'felt', t + i * 0.073, 410 * p, 0.021, 0.005, 0.29, 410 * p, (i - 1) * 0.4)
        break
      case 'medal':
        wind(fx, t, 190, 2200, 0.04, 0.29, 2.4)
        for (const [i, n] of [chord[0], chord[3], chord[2] + 12, chord[3] + 12, chord[4] + 12].entries()) {
          key(t + i * 0.136, n, 0.033, (i - 2) * 0.16)
          if (i > 1)
            note(fx, 'sine', t + i * 0.136, hz(n + 12), 0.008, 0.13, 1.62, hz(n + 12) * 1.001, (i - 2) * 0.18)
        }
        break
      case 'reward':
        for (const [i, p] of [chord[2], chord[3], chord[4], chord[3] + 12].entries())
          key(t + i * 0.117, p + 12, 0.034 - i * 0.004, -0.37 + i * 0.19)
        break
      case 'plateHit':
        wind(fx,t,2600,460,.095,.005,.42,-.13,1.34)
        note(fx,'engine',t,218,.057,.005,.53,79,.1)
        for (const [i,r] of [685,1170,907].entries())
          note(fx,'sine',t+.018*i,r,.012,.003,.38-i*.061,r*.76,(i-1)*.37)
        break
      case 'flypast': {
        const {from, to, level} = sample
        const sweep = ctx.createStereoPanner?.()
        if (sweep) {
          sweep.connect(flybys)
          sweep.pan.setValueAtTime(from,t)
          sweep.pan.linearRampToValueAtTime(to,t+.86)
        }
        const bus=sweep || flybys
        // Induction whine crosses the engine's low roar at closest approach.
        wind(bus, t, 271,1120,.16*level,.38,.94,0,.79)
        wind(bus, t+.265,1054,81,.28*level,.143,1.44,0,1.27)
        wind(bus, t+.1,2170,452,.046*level,.41,1.29,0,1.63)
        for (const band of [311,336,584]) {
          const env=swell(bus,t,.014*level,.294,1.18,.14)
          const turbine=oscillator(env,'sine',band)
          turbine.frequency.setValueAtTime(band,t)
          turbine.frequency.linearRampToValueAtTime(band*1.083,t+.291)
          turbine.frequency.exponentialRampToValueAtTime(band*.64,t+.57)
          turbine.frequency.linearRampToValueAtTime(band*.48,t+1.19)
          turbine.start(t)
          turbine.stop(t+1.22)
        }
        break
      }
      case 'barrage': {
        const { weapon, from, to, skim, level, range = 0 } = sample
        const rack = weapon === 'tide'
        const beam = weapon === 'prism'
        // Remote fire has a short high-frequency leading edge. A nearby
        // transit crosses between the muzzle and strike bearings.
        const power = (rack ? .176 : beam ? .153 : .103)*level
        const onset = t + Math.min(.119, range*.0039)
        blast(rack ? 'blast' : beam ? 'ray' : 'crack', onset, power, from, rack?.91:beam?1.04:1.5, range)
        if (beam) wind(fx,onset+.043,421,2060,.052*level,.064,.44,to,3.4)
        if (skim) {
          wind(fx,t+.016,431,3260,.109*level,.12,.236,from,1.64)
          wind(fx,t+.141,2450,121,.115*level,.018,.65,to,1.38)
        }
        break
      }
      case 'rupture': {
        // One cue for a cluster of synchronous kills. Retain some of the
        // attack on small speakers and keep the tail off the warning bus.
        const { pan = 0, level = 1, size = 0.16, type = 'ship' } = sample || {}
        const mass = Math.min(1, Math.sqrt(size * 0.78))
        const light = type === 'scrap' || type === 'light'
        const amp = level * (light ? 0.38 : 1)
        const decay = light ? 0.42 : 1.04 + mass * 1.16
        wind(fx, t, 3260, 480, 0.087 * amp, 0.007, 0.32, pan, 0.83)
        blast(light ? 'crack' : 'break', t+.012, amp * (.189 + .196 * mass), pan, 1.56 - .76 * mass)
        wind(fx, t + 0.065, 580, 72, 0.156 * amp, 0.06, decay, pan * 0.6, 1.25)
        if (type === 'node') {
          note(fx, 'sine', t + 0.022, 1308, amp * 0.043, 0.011, 0.48, 132, pan)
          wind(fx, t + 0.127, 2840, 245, 0.059 * amp, 0.011, 0.83, pan * 0.7, 4)
        } else if (!light) {
          wind(fx, t + 0.16 + mass * 0.12, 962, 184, 0.09 * amp, 0.018, 0.84, pan * 0.87)
          if (type === 'ship' && size >= 2 && sample.vents) {
            for (const beat of [.16,.31]) {
              const at = t + sample.vents * beat
              wind(fx, at, 1620, 154, .081 * amp, .011, .71, pan, 1.17)
              blast('blast', at+.015, .239 * amp, pan*.69, .88)
            }
          }
        }
        break
      }
      case 'keelHit':
        wind(fx,t,1760,119,.13,.017,.84,.2,.94)
        note(fx,'engine',t,152,.08,.009,1.08,33,-.16)
        note(fx,'felt',t+.063,151,.052,.014,.95,82,.28)
        note(fx,'sine',t+.171,341,.023,.004,.32,256,-.23)
        break
      case 'restored':
        for(const [i,p] of [332,498].entries())
          note(fx,'felt',t+i*.065,p,.019,.022,.39,p*1.025,i*.28-.14)
        break
      case 'incoming':
        note(fx, 'engine', t, 185, 0.074, 0.009, 0.94, 42, -0.12)
        wind(fx, t, 920, 135, 0.12, 0.012, 0.84, 0.21)
        note(fx, 'sine', t + 0.07, 420, 0.01, 0.07, 1.2, 317, -0.38)
        break
      // Six circuit timbres on the effects bus, triggered by a cycle clock.
      case 'prism': {
        const start = 172 + 32 * Math.max(0, (sample?.focus || 1) - 1)
        for (const spread of [-1, 1]) {
          note(fx, 'sine', t, start * 2, 0.021, 0.053, 0.63, start * 3 + spread * 5, spread * 0.46)
          note(fx, 'felt', t + 0.105, start, 0.023, 0.014, 0.8, start * 0.5, spread * 0.21)
        }
        wind(fx, t, 410, 2580, 0.03, 0.19, 0.48, 0.07, 2.6)
        break
      }
      case 'tide':
        wind(fx, t, 120, 2150, 0.054, 0.082, 0.78, -0.18, 2)
        note(fx, 'engine', t, 55, 0.052, 0.016, 0.7, 148, 0.23)
        note(fx, 'sine', t + 0.16, 375, 0.008, 0.06, 0.59, 1270, -0.24)
        break
      case 'tideReturn':
        note(fx, 'felt', t, 124, 0.044, 0.008, 0.75, 51)
        wind(fx, t, 1110, 176, 0.04, 0.015, 0.57)
        break
      case 'shard':
        for (const i of [0,1,2]) {
          const at = t + i * 0.2
          const side = (i - 1) * 0.35
          wind(fx, at, 3650, 412, 0.042, 0.01, 0.18, side)
          note(fx, 'felt', at, 386 + 38 * i, 0.027, 0.006, 0.21, 116 + i * 12, -side)
        }
        break
      case 'kite':
        for (const i of [0,1,2])
          note(fx,'sine',t+i*0.08,[520,690,780][i],0.014,0.016,0.228,530+i*111,(i-1)*0.57)
        break
      case 'hush':
        for (const phase of [-1,1])
          note(fx,'sine',t,372+phase*7,0.024,0.045,0.91,54+phase*3,phase*.4)
        wind(fx,t,1660,110,0.044,0.032,0.9,0,3.3)
        break
      case 'disrupt':
        for (const i of [0,1])
          note(fx, 'felt', t+i*.125, 216-i*38, .028,.018,.35,135-i*30,.14)
        break
      case 'shot':
        if (sample?.capital) {
          blast('blast', t, .146, .085, .84)
          wind(fx, t+.091, 3735, 841, .04, .007, .31, -.36, 2.8)
          wind(fx, t+.171, 754, 263, .068, .013, .47, .21, 1.6)
        } else blast('crack', t, .104, .22, 1.36)
        wind(fx, t, 3200, 260, 0.065, 0.032, 0.52, -0.18)
        break
      case 'mine': {
        // Leave the carrier in the score's current key. The mineral
        // supplies a short partial, with a second head on a high draw.
        const overtone = f * ([4, 3, 6, 4.5][sample?.item] || 4)
        wind(fx, t, 580, 2100, 0.053, 0.095, 0.72, 0.2, 3)
        note(fx, 'sine', t, 146, 0.021, 0.17, 0.94, 232, -0.26)
        note(fx, 'sine', t + 0.14, overtone, 0.009, 0.012, 0.88, overtone, 0.35)
        if (sample?.cost === 12) {
          wind(fx, t + 0.092, 418, 1250, 0.023, 0.05, 0.47, -0.38, 2)
          note(fx, 'felt', t + 0.052, 127, 0.014, 0.06, 0.41, 84, -0.27)
        }
        if (sample?.result === 'quota') {
          key(t + 0.27, chord[2] + 12, 0.016, -0.3)
          key(t + 0.43, chord[3] + 12, 0.015, 0.22)
        }
        break
      }
      case 'braking': {
        // A single pair of descending notes marks final capture. The
        // next sound belongs to the actual transfer, never a timer.
        wind(fx, t, 338, 94, 0.038, 0.13, 1.38, -0.12, 1.17)
        note(fx, 'sine', t, f * 3, 0.013, 0.022, 0.63, f * 3, 0.22)
        note(fx, 'sine', t + 0.186, f * 2, 0.015, 0.02, 0.86, f * 2, -0.22)
        break
      }
      case 'dock':
      case 'undock': {
        const entering = name === 'dock'
        wind(fx, t, entering ? 980 : 100, entering ? 110 : 1250, 0.088, 0.3, 2.2)
        for (const [i, p] of (entering ? [1.5, 1] : [1, 1.5]).entries())
          note(fx, 'felt', t + 0.26 * i, f * p, 0.033, 0.038, 2.2, f * p, i ? 0.3 : -0.3)
        break
      }
      case 'jump':
      case 'boost':
        wind(fx, t, 100, 1950, 0.12, 0.75, 3, -0.28, 1.5)
        wind(fx, t + 0.15, 165, 900, 0.087, 1.05, 3.1, 0.28)
        note(fx, 'engine', t, 43, 0.044, 0.57, 3.6, name === 'jump' ? 295 : 137)
        break
      case 'foldIn':
      case 'foldOut': {
        const inbound = name === 'foldIn'
        const delay = inbound ? 0.11 : 0.025
        wind(fx, t, inbound ? 1610 : 178, inbound ? 231 : 2140, 0.035, 0.058, 0.83, inbound ? 0.21 : -0.21, 1.44)
        note(fx, 'engine', t + delay, inbound ? 156 : 54, 0.038, 0.03, 1.08, inbound ? 44 : 117)
        note(
          fx,
          'sine',
          t + delay,
          inbound ? 682 : 277,
          0.012,
          0.07,
          0.86,
          inbound ? 283 : 701,
          inbound ? -0.13 : 0.13,
        )
        break
      }
      case 'contactIn':
      case 'contactOut': {
        const inbound = name === 'contactIn'
        wind(fx, t, inbound ? 1640 : 180, inbound ? 130 : 1310, 0.064, 0.052, 1.01, inbound ? 0.25 : -0.25, 1.46)
        note(fx, 'engine', t, inbound ? 115 : 46, 0.041, 0.032, 1.36, inbound ? 41 : 92)
        for (const [i, k] of (inbound ? [2, 3] : [3, 2]).entries())
          note(fx, 'felt', t + 0.07 + 0.12 * i, f * k, 0.017, 0.016, 1.14, f * k * 0.998, (i - 0.5) * 0.79)
        break
      }
      case 'receiver':
        // A pressure front at the hull, then the fading resonance of the
        // aperture. Everything uses the ordinary effects volume and bus.
        wind(fx, t, 3200, 80, 0.18, 0.012, 1.69, -0.13, 0.62)
        wind(fx, t + 0.046, 1250, 146, 0.126, 0.094, 2.24, 0.29, 1.6)
        note(fx, 'engine', t, 153, 0.098, 0.018, 1.84, 36)
        note(fx, 'sine', t + 0.064, 63, 0.086, 0.05, 2.56, 28)
        for (const [i, pitch] of [2, 3, 4.01].entries())
          note(
            fx,
            'felt',
            t + 0.107 + i * 0.092,
            f * pitch,
            0.018 - i * 0.003,
            0.064,
            2.34,
            f * pitch * 0.992,
            (i - 1) * 0.62,
          )
        break
      case 'arrival':
        wind(fx, t, 1650, 85, 0.105, 0.077, 2.5, -0.36)
        wind(fx, t, 640, 120, 0.132, 0.17, 2.6, 0.35)
        note(fx, 'engine', t, 123, 0.076, 0.023, 2.78, 32)
        key(t + 0.41, chord[4] + 12, 0.025, 0.47)
        break
      case 'scan':
        wind(fx, t, 180, 1970, 0.043, 0.55, 1.86, 0.12, 3)
        note(fx, 'sine', t, 180, 0.029, 0.21, 2.1, 560)
        note(fx, 'sine', t + 0.052, 187, 0.021, 0.13, 2.03, 555)
        break
      case 'signal':
        for (const i of [0, 1, 2])
          note(fx, 'felt', t + 0.085 * i, 680 * (1 + i * 0.5), 0.019, 0.008, 0.36, 679 * (1 + i * 0.5))
        break
      case 'bridgeAlarm': {
        // Twin sweeping horns on the bulkhead address system. The
        // emergency circuit runs a shorter, more urgent sweep.
        const core = sample === 2
        const spacing = core ? 0.53 : 0.865
        const length = core ? 0.41 : 0.65
        siren.gain.cancelScheduledValues(t)
        siren.gain.setTargetAtTime(1, t, 0.012)
        for (const side of [-1, 1]) {
          const when = t + (side + 1) * 0.5 * spacing
          const low = core ? 316 : 224
          const high = core ? 761 : 506
          const start = side < 0 ? low : high
          const end = side < 0 ? high : low
          const voice = swell(pan(side * 0.4, siren), when, 0.066, 0.05, length, length * 0.5)
          const horn = oscillator(voice, 'engine', start)
          horn.frequency.setValueAtTime(start, when)
          horn.frequency.exponentialRampToValueAtTime(end, when + length * 0.66)
          horn.start(when)
          horn.stop(when + length + 0.04)
          note(siren, 'sine', when + 0.034, start * 1.98, 0.019, 0.046, length, end * 2.02, -side * 0.3)
          wind(siren, when, 2660, 520, core ? 0.057 : 0.027, 0.017, length * 0.63, side * 0.58, 1.9)
        }
        break
      }
      // A short descending third, two pulses, a three-beat distress
      // signal and an ascending pair. Never bypass the effects bus.
      case 'shieldWatch':
        note(warnings,'sine',t,784,.061,.009,.31,769)
        note(warnings,'felt',t+.14,622,.05,.012,.42,620)
        break
      case 'plateWatch':
        for (const dt of [0,.21]) note(warnings,'felt',t+dt,440,.052,.007,.24,358)
        break
      case 'frameWatch':
        for (const dt of [0,.17,.34]) {
          note(warnings,'felt',t+dt,247,.054,.007,.18,220)
          note(warnings,'sine',t+dt,493,.033,.006,.17,440)
        }
        break
      case 'cellWatch':
        note(warnings,'felt',t,370,.04,.009,.18,415)
        note(warnings,'sine',t+.12,554,.051,.011,.38,622)
        break
      case 'alert':
        for (const dt of [0, 0.27]) note(fx, 'felt', t + dt, 312, 0.028, 0.026, 0.45, 259)
        break
    }
  }
  function update(ship, play = true) {
    const old = state
    state = ship
    const v = ship.docked ? 0 : clamp(ship.speed / ship.maxSpeed)
    const thrustLevel = ship.load
    const boost = ship.boost > 0 ? 1 : 0
    const charge = ship.action === 'jump' ? 1 : 0
    const t = now()
    const glide = (param, value) => param.setTargetAtTime(value, t, 0.34)
    rainOnGlass(ship.docked ? 0 : clamp(ship.rain || 0), t)
    // In low flight, leave room for the jet on a powered pass. Smooth the
    // throttle changes independently of the faster warning duck in the player.
    const air = ship.air ? Math.max(v, boost, clamp(thrustLevel)) : 0
    if (air !== slip) {
      slip = air
      glide(recordings.gain, scoreLevel())
    }
    const pass = 1 + air * 0.44
    glide(thrust.gain, ship.docked ? 0 : (0.004 + thrustLevel * 0.015 + charge * 0.009) * pass)
    glide(exhaust.gain, (thrustLevel * 0.069 + charge * 0.035) * pass)
    glide(rumble.frequency, 40 + 21 * v + 12 * boost + 19 * charge)
    glide(jet.frequency, 120 + 105 * thrustLevel + 63 * v + 245 * boost + 335 * charge)
    if (!play || !old.action) return
    if (ship.contact && ship.contact !== old.contact) cue('glance')
    if (old.docked !== ship.docked) cue(ship.docked ? 'dock' : 'undock')
    if (ship.braking && !old.braking && !ship.docked) cue('braking')
    if (ship.action === 'jump' && old.action !== 'jump') cue('jump')
    if (boost && !old.boost) cue('boost')
    if (ship.mining?.taken && (old.mining?.run !== ship.mining.run || ship.mining.taken > old.mining.taken))
      cue('mine', ship.mining)
    else if (!ship.mining && ship.action === 'mine' && ship.cargo > old.cargo) cue('mine')
    // Only an authoritative cycle can start a tone. Energy can fall
    // during boost, repairs or interference without any emission.
    const voices=['shot','prism','tide','shard','kite','hush']
    // An external fleet camera listens at its eye. The same receipt
    // then competes with nearby fire instead of a second cockpit cue.
    if (!ship.external && ship.channels) {
      // A grouped salvo has a single acoustic onset. An independent slot
      // keeps its own timbre even when it isn't the designated primary.
      if(old.channels && ship.setup===old.setup){
        const fired=new Set()
        for(let j=0;j<ship.channels.length;j++){
          const head=ship.channels[j]
          if(voices[head] && (ship.cycles?.[j]||0)>(old.cycles?.[j]||0) && (head!==4 || !old.flying))fired.add(head)
        }
        for(const head of fired)cue(voices[head],ship)
      }
    } else if (!ship.external) {
      if(ship.firing && ship.cooldown>old.cooldown && (ship.head!==4||!old.flying))
        cue(voices[ship.head]||'shot',ship)
      if(ship.head===2 && ship.hitAt && ship.hitAt!==old.hitAt)cue('tideReturn')
    }
    if (ship.jam && !old.jam) cue('disrupt')
    if (ship.scan && !old.scan) cue('scan')
    if (ship.signal && ship.signal !== old.signal) cue('signal')
  }
  let procedural = withScore
  let musicLevel = 1, effectsLevel = 1, slip = 0
  const scoreLevel = () => 0.34 * musicLevel * (1 - 0.34 * slip * effectsLevel)
  function classic(on) {
    if (on === procedural) return
    procedural = on
    for (const [node, amount] of [[strings, 0.86], [keys, 0.82]]) {
      node.gain.setTargetAtTime(on ? amount * musicLevel : 0, now(), on ? 0.16 : 0.09)
    }
    if (on) schedule()
  }
  function volume(music, effects) {
    musicLevel = music
    effectsLevel = effects
    const t = now()
    for (const [channel, n] of [
      [recordings, scoreLevel()],
      [strings, procedural ? 0.86 * music : 0],
      [keys, procedural ? 0.82 * music : 0],
      [fx, 0.9 * effects],
      [flybys, 0.9 * effects],
      [warnings, 0.9 * effects],
      [drives, effects],
      [canopy, effects],
    ])
      if (n === 0) {
        channel.gain.cancelScheduledValues(t)
        channel.gain.setValueAtTime(0,t)
      } else channel.gain.setTargetAtTime(n, t, 0.065)
  }
  return { schedule, cue, update, master, volume, recordings, classic }
}

// Only a local training session started in the launch window can
// reserve a suspended output while loading. The exercise may request playback
// following the start click, subject to the browser autoplay policy.
// A muted or background tab stops both the audio clock and the scheduler.
export function createAudio() {
  const Context = window.AudioContext || window.webkitAudioContext
  const music = soundtrack()
  const levels = Object.fromEntries(
    ['music', 'effects'].map((k) => [k, Math.min(100, Math.max(0, Number(localStorage['sw.' + k] ?? 100)))]),
  )
  let ctx,
    reserved,
    engine,
    enabled = false,
    disposed = false,
    leaving = false
  let timer,
    suspendTimer,
    running = false,
    pending = false,
    ship = null
  const alive = () => enabled && !disposed && !leaving && !document.hidden
  const cleanups = []
  const waiting = []
  function listen(target, type, handler) {
    target.addEventListener(type, handler, true)
    cleanups.push(() => target.removeEventListener(type, handler, true))
  }

  const options = { latencyHint: 'interactive' }
  function release() {
    const device = reserved
    reserved = null
    if (device && device.state !== 'closed') device.close().catch(() => {})
  }
  function prepare() {
    if (!alive() || !Context || ctx || reserved || pending) return
    // The embedded game cannot select an output. Open the default
    // while the loading screen is up and park it without any sources.
    try {
      const device = new Context(options)
      reserved = device
      device.suspend().catch(() => {
        if (reserved === device) release()
      })
    } catch {
      release()
    }
  }
  function sleep() {
    music.wake(false)
    release()
    waiting.length = 0
    clearInterval(timer)
    clearTimeout(suspendTimer)
    running = false
    if (!ctx || ctx.state === 'closed') return
    if (engine) engine.master.gain.setTargetAtTime(0, ctx.currentTime, 0.012)
    const pause = () => {
      if (!alive() && ctx.state === 'running') ctx.suspend().catch(() => {})
    }
    if (leaving || document.hidden) pause()
    else suspendTimer = setTimeout(pause, 95)
  }
  let startingCourse = false
  async function wake() {
    if (startingCourse && pending && alive() && ctx?.state === 'suspended' && navigator.userActivation?.isActive) {
      // Browsers that wait for a gesture inside the frame can now resume.
      ctx.resume().catch(() => {})
      return
    }
    if (!alive() || !Context || pending || (running && ctx?.state === 'running')) return
    clearTimeout(suspendTimer)
    pending = true
    try {
      if (reserved) {
        // If a gesture arrived before suspension completed, avoid a
        // late suspend interrupting a new sound.
        if (reserved.state === 'suspended') {
          ctx = reserved
          reserved = null
        } else release()
      }
      if (!ctx) {
        // Opening a device synchronously can block the first launch click.
        // On supporting browsers start without a device, then asynchronously
        // attach the system default. No device enumeration or capture.
        if (
          window.isSecureContext &&
          typeof Context.prototype.setSinkId === 'function' &&
          document.featurePolicy?.allowsFeature?.('speaker-selection') !== false
        ) {
          try {
            ctx = new Context({ ...options, sinkId: { type: 'none' } })
            if (ctx.sinkId?.type === 'none') await ctx.setSinkId('')
          } catch {
            if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {})
            ctx = null
          }
        }
        if (!alive()) return sleep()
        ctx ??= new Context(options)
      }
      await ctx.resume()
      if (!alive()) return sleep()
      if (!engine) {
        engine = synth(ctx, false)
        music.attach(ctx, engine)
      }
      engine.volume(levels.music / 100, levels.effects / 100)
      if (ship) engine.update(ship, false)
      running = true
      engine.master.gain.setTargetAtTime(0.87, ctx.currentTime, 0.045)
      music.volume(levels.music)
      music.wake(true)
      clearInterval(timer)
      timer = setInterval(() => {
        music.tick()
        if (levels.music && music.read().classic) engine.schedule()
      }, 500)
      for (const [name, sample] of waiting) engine.cue(name, sample)
    } catch {
      // Missing audio support or a denied output device must not prevent play.
    } finally {
      pending = false
      waiting.length = 0
    }
  }
  function visibility() {
    if (!alive()) sleep()
    else if (ctx) wake()
  }
  for (const type of ['pointerdown', 'touchend', 'keydown', 'click']) listen(document, type, wake)
  listen(document, 'visibilitychange', visibility)
  listen(window, 'pagehide', () => {
    leaving = true
    sleep()
  })
  listen(window, 'pageshow', () => {
    leaving = false
    visibility()
  })
  return {
    prepare,
    startCourse(state) {
      // Entering a local exercise is an explicit click in the launcher.
      // Honour the host's autoplay policy, the master switch and the fader.
      if (!levels.music || !alive() || window.parent === window ||
          document.featurePolicy?.allowsFeature?.('autoplay') === false) return
      music.update(state, performance.now() / 1000, true)
      startingCourse = true
      wake().finally(() => { startingCourse = false })
    },
    volume(key, value) {
      if (!['music', 'effects'].includes(key)) return
      levels[key] = Math.max(0, Math.min(100, value))
      localStorage['sw.' + key] = levels[key]
      engine?.volume(levels.music / 100, levels.effects / 100)
      music.volume(levels.music)
    },
    levels,
    soundtrack: music,
    setEnabled(value) {
      if (disposed) return
      enabled = Boolean(value)
      if (!enabled) sleep()
      else if (ctx || navigator.userActivation?.isActive) wake()
    },
    update(s,plan) {
      const p = s?.self
      if (!p || disposed) return
      const flight = p.descent
      ship = {
        action: p.action,
        docked: !!p.docked,
        rain: flight ? s.localRain || 0 : 0,
        speed: flight ? Math.hypot(flight.vs,flight.groundSpeed) : p.speed || 0,
        maxSpeed: flight ? flight.height > 13000 ? 9800 : 410 : topSpeed(s) || 1,
        load: flight ? Math.min(1,flight.thrust*.84+flight.lift*.59) : driveLoad(s),
        contact: p.helm?.keel || p.helm?.contact || null,
        braking: p.helm?.berth?.phase === 'brake' && !!p.helm.berth.ticks,
        shield: p.shield,
        air: flight?.phase === 'air' && flight.height < 13000,
        boost: flight ? Number(!!flight.boost) : p.boost,
        cargo: p.cargo + (p.freight || 0),
        mining: p.mining,
        head: p.rack?.head?.[p.class || 0] || 0,
        capital: !!s.catalog?.hulls?.[p.class]?.capital,
        external: !!s.scene?.armada && document.body.classList.contains('cinema'),
        channels: plan ? [...plan.slots.slice(0,8),plan.slots[27]].map(n=>(n&127)-21) : null,
        setup: plan?.hull,
        cycles: p.rack?.switches?.cycles,
        cooldown: p.cooldown || 0,
        focus: p.combat?.focus || 0,
        flying: !!p.combat?.flying,
        hitAt: p.combat?.at || 0,
        jam: !!p.combat?.jam,
        firing: !!p.fire,
        scan: !!(p.sectorScan || flight?.reading),
        signal: p.signal || 0,
        danger: !p.docked && (p.fire || p.action === 'attack' || s.scene?.sector?.security < 0.5),
      }
      music.update(s, performance.now() / 1000)
      if (running && alive()) engine.update(ship)
    },
    cue(name, sample) {
      if (!alive()) return
      if (running) {
        if (levels.effects) music.cue(name)
        return engine.cue(name, sample)
      }
      // The silent clock advances during startup. Keep the first cues
      // for the real output, with a bound for a stalled device.
      if (pending && waiting.length < 16) waiting.push([name, sample])
    },
    dispose() {
      if (disposed) return
      disposed = true
      music.dispose()
      release()
      waiting.length = 0
      clearInterval(timer)
      clearTimeout(suspendTimer)
      cleanups.forEach((fn) => fn())
      if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {})
    },
  }
}
