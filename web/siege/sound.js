import { ordnance } from '../concussion.js'
import { cutStart, portBreak, towerBreak, span, coreFlight } from './course.js'

// Exhibition cues are driven by the same playhead as the visible contacts.
// No combat state is consulted and a seek never replays the skipped cues.
const cues = []
function hit(at, kind, level, pan = 0, pitch = 1, distance = 0) {
  cues.push({ at, kind, level, pan, pitch, distance })
}
for (let j = 0; j < 9; j++) {
  hit(0.2 + j * 1.03, 'crack', 0.14, j % 2 ? -0.7 : 0.53, 0.82, 6)
  hit(0.57 + j * 1.02, 'salvo', 0.21, j % 2 ? 0.36 : -0.1, 0.93 + j * 0.03, 2)
}
for (let i = 0; i < 4; i++) {
  hit(11.12 + i * 1.46, 'salvo', 0.3, -0.42, 0.7 + i * 0.1)
  hit(16.25 + i * 1.46, 'break', 0.34, 0.4 - i * 0.16, 1.36 - i * 0.14)
  hit(16.63 + i * 1.46, 'crack', 0.26, 0.3 - i * 0.18)
  hit(26.66 + i * 1.95, 'ray', 0.26 + i * 0.082, -0.19, 1.34 - i * 0.159)
  hit(56.18 + i * 0.211, 'break', 0.2, i * 0.22 - 0.29, 1.43 - i * 0.08, 5)
}
hit(24.7, 'break', 0.35, 0.55, 1)
hit(33.18, 'break', 0.62, 0.12, 0.78)
hit(40.24, 'ray', 0.2, 0.2, 0.58)
for (let i = 0; i < 6; i++) {
  hit(43.2 + i * 0.336, 'crack', 0.33, 0.58 - i * 0.22, 1.45 - i * 0.11)
  hit(43.28 + i * 0.336, 'break', 0.21, 0.58 - i * 0.22, 1.43, 9)
}
hit(52.1, 'ray', 0.2, -0.26, 0.46)
hit(55.5, 'ray', 0.69, -0.61, 0.72)
hit(56.72, 'salvo', 0.46, 0.26, 0.72)
hit(63.98, 'ray', 0.32, -0.33, 0.71)
hit(cutStart, 'ray', 0.59, -0.2, 0.54)
hit(portBreak, 'break', 0.69, -0.18, 0.53)
hit(portBreak + 0.87, 'crack', 0.16, -0.29, 0.67)
hit(portBreak + 1.8, 'break', 0.38, -0.27, 0.63)
hit(portBreak + 2.3, 'crack', 0.13, -0.12, 0.74)
hit(portBreak + 4.03, 'break', 0.31, -0.36, 0.52, 7)
hit(80.21, 'ray', 0.17, -0.31, 0.55)
hit(83, 'ray', 0.64, -0.3, 0.43)
hit(84.6, 'salvo', 0.45, 0.24, 0.57)
hit(92.1, 'ray', 0.2, 0.36, 0.72)
hit(94, 'salvo', 0.52, 0.56, 0.52)
for (let i = 0; i < 5; i++) hit(95.2 + i * 0.531, 'break', 0.27, 0.4 - 0.21 * i, 1.34 - 0.12 * i, 7)
hit(105.53, 'ray', 0.25, -0.18, 0.47)
hit(108.52, 'ray', 0.33, 0, 0.53)
hit(towerBreak - coreFlight, 'ray', 0.74, -0.54, 0.47)
hit(towerBreak, 'break', 0.73, 0.32, 0.53)
// Distinct pressure lock, span, shoulders and the failing left spar.
hit(towerBreak + 0.95, 'crack', 0.18, 0.11, 0.69)
hit(towerBreak + 2.79, 'break', 0.37, -0.21, 0.52, 7)
hit(towerBreak + 3.69, 'break', 0.27, 0.39, 0.63)
hit(towerBreak + 4.62, 'crack', 0.12, 0.19, 0.71, 6)
hit(towerBreak + 8.27, 'break', 0.31, -0.59, 0.49, 14)
hit(towerBreak + 12.48, 'break', 0.24, -0.43, 0.47, 16)
cues.sort((a, b) => a.at - b.at)

export function sound(track, onError) {
  const active = new Set()
  let ctx,
    blast,
    enabled = false,
    previous = 0,
    playing = false
  function stop() {
    for (const node of active) node.stop()
    active.clear()
    track.pause()
  }
  function gain(t) {
    track.volume = 0.58 * Math.min(1, Math.max(0, (span - t) / 5))
  }
  function sync(t, running, rate) {
    previous = t - 0.001
    playing = running && enabled
    stop()
    if (!playing) return
    gain(t)
    ctx.resume().catch(onError)
    track.currentTime = t
    track.playbackRate = rate
    track.play().catch((error) => {
      if (enabled && playing && error.name !== 'AbortError') onError()
    })
  }
  function toggle(t, running, rate) {
    if (!ctx) {
      ctx = new AudioContext()
      const limiter = ctx.createDynamicsCompressor()
      limiter.connect(ctx.destination)
      blast = ordnance(ctx, limiter)
    }
    enabled = !enabled
    sync(t, running, rate)
    return enabled
  }
  function tick(t, rate) {
    if (!playing) return
    gain(t)
    if (!track.seeking && track.readyState >= 2 && Math.abs(track.currentTime - t) > 0.25)
      track.currentTime = t
    for (const event of cues) {
      if (event.at > t) break
      if (event.at <= previous || event.at < t - 0.32) continue
      const node = blast(
        event.kind,
        ctx.currentTime,
        event.level,
        event.pan,
        event.pitch * Math.sqrt(rate),
        event.distance,
      )
      active.add(node)
      node.onended = () => active.delete(node)
    }
    previous = t
  }
  return { sync, toggle, tick }
}
