// Rigid heat exchangers and optical arms. One ship owns one bank of actuators, even
// while both optical levels are resident. Every moving vertex belongs
// to exactly one hinge. Hull and channels take two draws plus a single
// instanced glow batch while the bank is deployed.
import * as T from 'three'
import { lightPipes } from './finlight.js'
import { kilnLight } from './kilnlight.js'
import { projectorLight } from './projectorlight.js'
import { cutTail, submesh } from './rotors.js'

const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const { clamp } = T.MathUtils
export const strokeSeconds = 4.8
export function strokeAt(position, delay) {
  const t = clamp((position - delay) / 0.775, 0, 1)
  return t * t * (3 - 2 * t)
}
const vector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)

export function separateVanes(layers, parts, industrial = false) {
  if (!parts?.length) return null
  const wheelCount = parts.filter((p) => Object.hasOwn(p, 'period')).length
  if (wheelCount !== (industrial ? 2 : 0) || ![4, 6].includes(parts.length - wheelCount))
    throw Error('Wrong number of journals')
  if (industrial && parts.filter((p) => p.period > 0).length !== 1) throw Error('Invalid rotor directions')
  const names = new Set()
  const medical = parts.some((part) => Object.hasOwn(part, 'lens'))
  if (medical && industrial) throw Error('Conflicting mechanisms')
  const bearings = parts.map(({ name, axis, pivot, delay, sweep, lens, inlet, period, tint, reactor }) => {
    const wheel = industrial && period !== undefined
    if (
      !vector(axis) ||
      !vector(pivot) ||
      typeof name !== 'string' ||
      names.has(name) ||
      (wheel
        ? ![-16, -8, 8, 16].includes(period) ||
          inlet !== undefined ||
          sweep !== undefined ||
          delay !== undefined
        : !Number.isFinite(delay) ||
          delay < 0 ||
          delay > 0.225 ||
          !Number.isFinite(sweep) ||
          sweep <= 0 ||
          sweep > Math.PI / 2)
    )
      throw Error('Invalid journal')
    const u = new T.Vector3(...axis)
    const p = new T.Vector3(...pivot)
    if (Math.abs(u.lengthSq() - 1) > 0.000001 || p.length() >= 5.75) throw Error('Invalid journal coordinate')
    names.add(name)
    const b = { name, pivot: p, axis: u.normalize(), delay, sweep, box: new T.Box3(), pipe: new T.Box3() }
    if (reactor !== undefined && (!wheel || !Number.isFinite(reactor) || !(reactor > 0.1 && reactor < 0.72)))
      throw Error('Invalid reactor surface')
    if (wheel) {
      if (!Number.isSafeInteger(tint) || tint < 0 || tint > 0xffffff) throw Error('Invalid spindle lamp')
      Object.assign(b, { period, reactor, tint })
    } else if (industrial) {
      if (
        !Array.isArray(inlet) ||
        inlet.length !== 4 ||
        !inlet.every(Number.isFinite) ||
        !(inlet[3] > 0 && inlet[3] < 0.45) ||
        Math.abs(u.x) > 1e-6 ||
        Math.hypot(p.y, p.z) < 0.35 ||
        !Number.isSafeInteger(tint) ||
        tint < 0 ||
        tint > 0xffffff
      )
        throw Error('Invalid inlet')
      b.inlet = new T.Vector3().fromArray(inlet)
      b.radius = inlet[3]
      b.tint = tint
    }
    if (medical) {
      if (
        !Array.isArray(lens) ||
        lens.length !== 4 ||
        !lens.every(Number.isFinite) ||
        !(lens[3] > 0 && lens[3] < 0.6) ||
        Math.abs(u.x) > 1e-6
      )
        throw Error('Invalid aperture')
      b.lens = new T.Vector3().fromArray(lens)
      b.radius = lens[3]
    }
    return b
  })
  const entries = ['steel', 'light'].map((key, index) => {
    const source = layers[index]
    const cuts = parts
      .map((part, i) => {
        const a = part[key]
        if (!Array.isArray(a) || a.length !== 2 || a.some((v) => !Number.isSafeInteger(v) || v < 3 || v % 3))
          throw Error('Invalid radiator triangles')
        return { start: a[0], count: a[1], i }
      })
      .sort((a, b) => a.start - b.start)
    const first = cuts[0].start
    let cursor = first
    for (const { start, count } of cuts) {
      if (start !== cursor) throw Error('Overlapping or missing radiator surfaces')
      cursor += count
    }
    if (source.index.count !== cursor) throw Error('Truncated radiator')
    return { key, source, first, cuts, count: cursor - first }
  })
  const result = { bearings, medical, industrial }
  const point = new T.Vector3()
  for (const { key, source, first, cuts, count } of entries) {
    const mesh = submesh(source, first, count, new T.Vector3())
    const n = mesh.attributes.position.count
    const joints = new Uint16Array(4 * n)
    const weights = new Float32Array(4 * n)
    for (const { start, count: length, i } of cuts) {
      for (let j = start - first; j < start - first + length; j++) {
        const v = mesh.index.array[j] * 4
        if (weights[v] && joints[v] !== i) throw Error('Vertex spans independent hinges')
        if (!weights[v]) {
          bearings[i].box.expandByPoint(point.fromBufferAttribute(mesh.attributes.position, v / 4))
          if (key === 'light') bearings[i].pipe.expandByPoint(point)
        }
        joints[v] = i
        weights[v] = 1
      }
    }
    mesh.setAttribute('skinIndex', new T.BufferAttribute(joints, 4))
    mesh.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
    result[key] = mesh
  }
  if (medical && bearings.some((b) => !b.pipe.containsPoint(b.lens)))
    throw Error('Aperture lies outside its moving assembly')
  if (industrial && bearings.some((b) => b.inlet && !b.pipe.containsPoint(b.inlet)))
    throw Error('Inlet lies outside its arm')
  for (const { source, first } of entries) cutTail(source, first)
  return result
}

export function fitVanes(carrier, bank, metal, scale) {
  const frame = new T.Group()
  const joints = bank.bearings.map(({ name, pivot }) => {
    const bone = new T.Bone()
    bone.name = name
    bone.position.copy(pivot)
    // Keep bone textures in hull coordinates. Feeding the absolute
    // positions of two distant ships into float32 bones causes jitter.
    bone.updateMatrixWorld()
    return bone
  })
  const skeleton = new T.Skeleton(joints)
  const lamps = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const body = new T.SkinnedMesh(bank.steel, metal)
  const glow = new T.SkinnedMesh(bank.light, lamps)
  for (const m of [body, glow]) {
    m.name = bank.industrial
      ? m === body
        ? 'Core machinery'
        : 'Kiln conduits'
      : bank.medical
        ? m === body
          ? 'Triage arms'
          : 'Optical feeds'
        : m === body
          ? 'Radiator vanes'
          : 'Thermal strips'
    m.userData.moving = true
    m.bindMode = T.DetachedBindMode
    m.bind(skeleton, new T.Matrix4())
    // A view framed on the extended tips must not drop the closed mesh.
    m.boundingSphere = new T.Sphere(new T.Vector3(), 5.75)
    frame.add(m)
  }
  frame.scale.setScalar(scale)
  carrier.add(frame)
  const pipes = (bank.industrial ? kilnLight : bank.medical ? projectorLight : lightPipes)(
    frame,
    bank.bearings,
  )
  const extents = new Float32Array(24 * joints.length)
  const point = new T.Vector3()
  let last = -1,
    lastTurn = -1
  return {
    extents,
    sources: pipes.sources,
    setMetal(next) {
      body.material = next
    },
    display(position, turn = 0) {
      if (last === position && lastTurn === turn) return
      const jointsChanged = last !== position
      lastTurn = turn
      last = position
      for (let i = 0; i < joints.length; i++) {
        const b = bank.bearings[i]
        const joint = joints[i]
        if (!jointsChanged && !b.period) continue
        const angle = b.period ? turn * ((2 * Math.PI) / b.period) : b.sweep * strokeAt(position, b.delay)
        joint.quaternion.setFromAxisAngle(b.axis, angle)
        joint.updateMatrixWorld()
        // Eight corners of the local swept box enter the same camera
        // framing calculation as the fixed armour and nozzles.
        for (let k = 0; k < 8; k++) {
          const { min, max } = b.box
          point.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z)
          point.sub(b.pivot).applyQuaternion(joint.quaternion).add(b.pivot)
          point.multiplyScalar(scale).toArray(extents, 24 * i + k * 3)
        }
      }
      lamps.color.setScalar(
        bank.industrial
          ? 0.32 + 0.95 * position * position
          : bank.medical
            ? 0.18 + 0.71 * position
            : 0.19 + 2.56 * position * position,
      )
      pipes.display(position, joints, turn)
    },
    dispose() {
      skeleton.dispose()
      pipes.dispose()
      lamps.dispose()
    },
  }
}

export function radiatorCycle(industrial = false) {
  let turn = 0,
    frozen = false
  let position = 0,
    target = 0,
    last
  const groups = new Map()
  function refresh() {
    for (const rig of groups.values()) rig.display(position, turn)
  }
  return {
    link(group, parts) {
      groups.set(group, parts)
      parts.display(position, turn)
    },
    extents: (group) => groups.get(group)?.extents,
    sources: (group) => (position > 0.98 ? groups.get(group)?.sources : undefined),
    // Only the detached gallery camera uses an absolute playhead.
    seek(value, spin = 0, hold = false) {
      frozen = hold
      if (!Number.isFinite(value)) return
      const next = clamp(value, 0, 1)
      last = undefined
      target = next
      const nextTurn = industrial && Number.isFinite(spin) ? spin % 16 : 0
      if (position === next && turn === nextTurn) return
      turn = nextTurn
      position = next
      refresh()
    },
    material(group, m) {
      groups.get(group)?.setMetal(m)
    },
    set(extended, immediate = false, reduce = false) {
      frozen = !!reduce
      target = extended ? 1 : 0
      if (position !== target && (immediate || quiet?.matches)) {
        position = target
        last = undefined
        refresh()
      }
    },
    animate(seconds) {
      if (!Number.isFinite(seconds)) return
      const dt = last == null ? 0 : Math.max(0, seconds - last)
      last = seconds
      const running = industrial && !frozen && !quiet?.matches
      if (position === target && !(running && position && dt)) return
      const ramp = Math.min(dt, Math.abs(target - position) * strokeSeconds)
      const step = dt / strokeSeconds
      const previous = position
      position = quiet?.matches || frozen ? target : position + clamp(target - position, -step, step)
      // Integrate the speed ramp up to the stop. The rest of a long
      // frame is spent at the requested steady-state speed. 16 seconds
      // is a whole number of turns for every spindle and light filament.
      if (running) turn = (turn + 0.5 * (previous + position) * ramp + target * (dt - ramp)) % 16
      if (Math.abs(position - target) < 1e-7) position = target
      refresh()
    },
    position: () => position,
    turn: () => turn,
    moving: () => position !== target || (industrial && position > 0 && !frozen && !quiet?.matches),
    dispose() {
      for (const rig of groups.values()) rig.dispose()
      groups.clear()
    },
  }
}

const subjects = new WeakMap()
// The field comes from the authoritative sector snapshot. A player who
// enters the grid halfway through a battle sees the existing position.
export function siegeAppearance(art, fields, pilot, reduce) {
  if (!art?.userData?.setSiege) return
  const mode = art.userData.industrial ? 'core' : art.userData.medical ? 'triage' : 'fortify'
  const engaged = !!fields?.some((f) => f.kind === mode && f.ship === pilot)
  const newContact = subjects.get(art) !== pilot
  subjects.set(art, pilot)
  art.userData.setSiege(engaged, newContact || reduce, reduce)
}
