import * as T from 'three'

// Cockpit contact sonification. Choose one audible event from each group
// of simultaneous arrivals, spatialised in the current camera. Own guns,
// damage alerts and reactor breaks already have dedicated channels.
export function gunEcho() {
  const seen = new WeakSet()
  const drives = new WeakMap()
  let nextDrive = 0
  const path = new T.Vector3(),
    near = new T.Vector3(),
    emitter = new T.Vector3()
  let best,
    volume,
    ready = 0
  const clamp = T.MathUtils.clamp
  function pan(p) {
    return clamp(p.x / Math.max(1, 0.65 * Math.abs(p.z)), -0.91, 0.91)
  }
  return {
    start() {
      best = null
      volume = 0
    },
    listen(s, camera, b, src, target, age) {
      if (
        !s.fieldSound ||
        !camera ||
        age > 0.16 ||
        seen.has(b) ||
        b.detached ||
        !b.amount ||
        b.victim === s.id ||
        b.ring
      )
        return
      seen.add(b)
      if (b.source === s.id && !(s.scene?.armada && document.body.classList.contains('cinema'))) return
      if (s.sound === false || document.hidden || s.tactical || s.self?.docked) return
      const blast = b.effect === 'tide'
      if (!blast && (!src || !['pulse', 'shard', 'prism'].includes(b.effect))) return
      emitter.copy(blast ? target : src.position).applyMatrix4(camera.matrixWorldInverse)
      near.copy(target).applyMatrix4(camera.matrixWorldInverse)
      path.subVectors(near, emitter)
      const phase = clamp(-path.dot(emitter) / Math.max(0.000001, path.lengthSq()), 0, 1)
      const to = pan(near)
      near.copy(emitter).addScaledVector(path, phase)
      const range = near.length()
      if (range > 88 || (near.z > 0 && range > 26)) return
      const skim = !blast && phase > 0.08 && phase < 0.92 && range < 6
      const size = Math.min(1, Math.sqrt(b.amount / 100))
      const energy = ((0.24 + 0.76 * size) * (skim ? 1.28 : 1)) / (1 + range * 0.036)
      if (energy <= volume) return
      volume = energy
      best = { weapon: b.effect, from: pan(emitter), to, skim, range, level: Math.min(1, energy) }
    },
    pass(s, camera, actors, t) {
      if (
        !camera ||
        !s.fieldSound ||
        s.sound === false ||
        s.tactical ||
        s.self?.docked ||
        document.hidden ||
        t < nextDrive ||
        !s.features?.wakes
      )
        return
      // Only a nearby attacking craft under thrust can produce a pass.
      // Predict closest approach from its public velocity in lens space.
      let gain = 0,
        sample,
        craft
      for (const { prior: e, obj } of actors.values()) {
        if (
          !obj.visible ||
          e?.action !== 'attack' ||
          !e.wake?.[3] ||
          (drives.get(obj) || 0) > t ||
          obj.position.distanceToSquared(camera.position) > 30
        )
          continue
        path.set(e.wake[0], e.wake[2], -e.wake[1]).multiplyScalar(0.0001)
        const speed = path.length()
        if (speed < 0.46) continue
        emitter.subVectors(obj.position, camera.position)
        const time = -emitter.dot(path) / (speed * speed)
        if (time < -0.01 || time > 0.92) continue
        const distance = near.copy(emitter).addScaledVector(path, time).length()
        const value = clamp(1 - distance / 4.7, 0, 1) * Math.min(1, speed * 0.94)
        if (value < 0.065 || value <= gain) continue
        gain = value
        emitter.copy(obj.position).applyMatrix4(camera.matrixWorldInverse)
        near.copy(obj.position).addScaledVector(path, 1.55).applyMatrix4(camera.matrixWorldInverse)
        sample = { weapon: 'drive', from: pan(emitter), to: pan(near), level: value }
        craft = obj
      }
      if (sample) {
        nextDrive = t + 1.84
        drives.set(craft, t + 7)
        s.fieldSound(sample)
      }
    },
    finish(s, t) {
      if (!best || t < ready) return
      s.fieldSound(best)
      ready = t + (best.skim || best.weapon === 'tide' ? 0.49 : best.weapon === 'prism' ? 0.34 : 0.23)
    },
  }
}
