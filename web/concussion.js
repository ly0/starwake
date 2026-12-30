// Impulse responses for the pilot's hull transducers. Mix a travelling
// compression front, a flexing bulkhead, then loose fittings and diffuse
// pressure. No pitch or tempo grid. Generate each sample once per context.
export function ordnance(ctx, bus) {
  const clips = new Map()
  let seed = 5831602
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }

  function render(kind) {
    const rate = 24000
    const heavy = kind === 'break'
    const beam = kind === 'ray'
    const crack = kind === 'crack'
    const seconds = heavy ? 3.4 : beam ? 1.58 : crack ? 0.84 : 2.02
    const clip = ctx.createBuffer(1, Math.round(rate * seconds), rate)
    const data = clip.getChannelData(0)
    const shock = heavy ? 0.009 : crack ? 0.00095 : 0.0034
    const rumble = heavy ? 0.545 : crack ? 0.085 : beam ? 0.208 : 0.31
    const tau = 2 * Math.PI
    let sub = 0,
      body = 0,
      rattle = 0,
      roar = 0,
      dust = 0
    let peak = 0.06
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        x = noise()
      // Three bands of turbulence and a slowly varying pressure field.
      sub += 0.017 * (x - sub)
      body += 0.067 * (x - body)
      rattle += 0.356 * (x - rattle)
      roar += 0.0021 * (x - roar)
      dust += 0.00055 * (x - dust)
      const scaled = t / shock
      const first = (1 - scaled) * Math.exp(-scaled)
      const push = (1 - Math.exp(-t * 86)) * Math.exp(-t / rumble)
      const air = (sub - roar) * 8.27 + (body - sub) * 1.52 + (rattle - body) * 0.345
      const edge = (x - rattle) * 0.57 + (rattle - body) * 0.88
      const steel =
        Math.sin(tau * (96 * t + 0.073 * Math.sin(617 * t))) +
        0.59 * Math.sin(tau * 171 * t) +
        0.28 * Math.sin(tau * 307 * t)
      let v = first * 1.3 + edge * Math.exp(-t / (heavy ? 0.123 : 0.033)) * 0.63
      v += (0.86 + 5 * Math.abs(dust)) * air * push
      v +=
        (0.34 * steel + Math.sin(tau * (48 * t - 0.131 * Math.exp(-t * 27))) * 0.59) * push * Math.exp(-t * 5)
      if (heavy) {
        // Irregular spalling after the initial break.
        const a = (t - 0.159) * 17,
          b = (t - 0.497) * 13
        v += ((rattle - sub) * 1.34 + air * 0.51) * (Math.exp(-a * a) + 0.68 * Math.exp(-b * b))
      } else if (beam) {
        const phase = tau * (231 * t + 11 * (1 - Math.exp(-31 * t)))
        v += Math.sin(phase + 0.64 * Math.sin(t * 3141)) * 0.38 * push
        v += (rattle - body) * Math.exp(-Math.pow((t - 0.21) * 10, 2)) * 0.77
      }
      // Several scattered returns, never a regularly repeating delay.
      if (i >= 1073) v += data[i - 1073] * 0.24
      if (i >= 3211) v -= data[i - 3211] * 0.18
      if (i >= 5416) v += data[i - 5416] * 0.15
      data[i] = (v / (1 + Math.abs(v) * 0.59)) * Math.min(1, i / 14, (data.length - i) / 560)
      peak = Math.max(peak, Math.abs(data[i]))
    }
    for (let i = 0; i < data.length; i++) data[i] /= peak
    return clip
  }

  return function blast(kind, t, level, pan = 0, rate = 1, range = 0) {
    if (level < 0.001) return
    if (!clips.has(kind)) clips.set(kind, render(kind))
    const source = ctx.createBufferSource()
    source.buffer = clips.get(kind)
    source.playbackRate.value = rate * (1 + noise() * 0.117)
    const amp = ctx.createGain()
    amp.gain.value = level
    if (range > 3) {
      const distance = ctx.createBiquadFilter()
      distance.type = 'lowpass'
      distance.frequency.value = 10500 / (1 + range * 0.104)
      source.connect(distance)
      distance.connect(amp)
    } else source.connect(amp)
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner()
      p.pan.value = Math.max(-1, Math.min(1, pan))
      amp.connect(p)
      p.connect(bus)
    } else amp.connect(bus)
    source.start(t)
    return source
  }
}
