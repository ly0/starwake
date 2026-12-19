import * as T from 'three'
import { tidewatch } from './tidewatch.js'
import { wakeCloud } from './astralfog.js'

const ink = ['#70b8fc', '#68e0ff', '#b890ff', '#ffc279']
export function resonance(id, r) {
  if (!r || r.id !== id) return { state: 'signal', wave: 0, pressure: 0, charge: 0, alarm: 0 }
  const wave = Math.max(0, Math.min(3, r.wave || 0))
  const charge = (r.next || 0) / (wave === 0 ? 15 : 20)
  const alarm = r.pulse ? 1 - Math.min(1, r.pulse / 21) : 0
  return {
    state: r.pulse ? 'pulse' : r.next ? (wave ? 'pause' : 'opening') : 'wave',
    wave,
    pressure: 0.52 + 0.096 * wave + (r.next ? 0.24 * (1 - charge) : 0),
    charge,
    alarm,
  }
}

// The array is attached to the server's survey beacon. In a raid the
// separate rift XYZ fields describe a moving point of danger, not its centre.
export function fracture() {
  const root = new T.Group()
  const vector = () => ({ value: new T.Vector3() })
  const value = () => ({ value: 0 })
  const uniforms = {
    centre: vector(),
    subject: vector(),
    illuminant: vector(),
    sunlight: { value: new T.Color() },
    spectrum: { value: new T.Color() },
    clock: value(),
    ignition: value(),
    caution: value(),
    hue: value(),
    shelter: value(),
  }
  const station = tidewatch(root, uniforms)
  const mist = wakeCloud(root, uniforms)
  root.userData.frame = ({ id, raid, saver, quiet, cam, ship, key, t, cover }) => {
    const m = resonance(id, raid)
    root.getWorldPosition(uniforms.centre.value)
    uniforms.subject.value.copy(ship.position)
    uniforms.shelter.value = cover
    uniforms.illuminant.value.copy(key.position).normalize()
    uniforms.sunlight.value.copy(key.color).multiplyScalar(Math.min(1.8, Math.max(0.22, key.intensity * 0.33)))
    uniforms.spectrum.value.set(ink[m.wave])
    uniforms.clock.value = quiet || saver ? 0 : t
    uniforms.ignition.value = m.pressure
    uniforms.caution.value = m.alarm
    uniforms.hue.value = m.charge > 0 ? 1 - m.charge : -1
    const d = uniforms.centre.value.distanceTo(cam.position)
    station.frame(d, saver)
    mist.frame(d, saver)
    return root.visible && station.ready() ? m.state + '-' + m.wave : 'loading'
  }
  root.userData.release = () => {
    station.dispose()
    mist.dispose()
  }
  return root
}

export function exposeArray(s, canvas, actors, cam, ship, key, t, cover, muted, quiet) {
  const target = !muted && s.entities.find((e) => e.kind === 'breach')
  let phase
  if (target) {
    const body = actors.get(target.id)?.obj.userData.solid
    phase = body?.userData.frame?.({
      id: target.id,
      raid: s.scene.rift,
      saver: s.saver,
      quiet,
      cam,
      ship,
      key,
      t,
      cover,
    })
  }
  if (phase) {
    if (canvas.dataset.rift !== phase) canvas.dataset.rift = phase
  } else if (canvas.dataset.rift) delete canvas.dataset.rift
}
