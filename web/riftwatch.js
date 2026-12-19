import { range3 } from './spatial.js'

// Signals are grid-wide. The bridge, viewpoint and soundscape only react
// within the same 31 km as the server's local pulse announcement.
export function nearbyRaid(scene, me) {
  const r = scene?.rift
  if (!r || !me || me.docked || me.action === 'cross') return false
  const beacon = scene.entities.find((e) => e.id === r.id)
  return !!beacon && range3(beacon, me) < 31
}
// No clock or alarm queue. On skipped snapshots derive only the most
// urgent current cue. A cancelled pulse has no nova event.
export function waveSound(last, scene, me) {
  if (!last || !scene || scene.frame <= last.frame || !nearbyRaid(scene, me)) return
  const r = scene.rift,
    old = last.rift?.id === r.id ? last.rift : null
  if (r.pulse) {
    if (range3(me, r) > r.radius) return
    const fresh = !old?.pulse || r.pulse > old.pulse
    if (r.pulse <= 8 && (fresh || old.pulse > 8)) return 'breachClose'
    if (fresh) return 'breachWarn'
    return
  }
  if (old?.pulse && scene.effects?.some((e) => e.effect === 'nova' && e.source === r.id)) return 'breachPeal'
  if (old?.wave === r.wave) return
  if (!r.wave) return 'breachOpen'
  return r.wave === 3 ? 'breachBoss' : 'breachNext'
}
