// Two rigid leaves per flight tube. Group all the moving faces into
// just two draws. Each vertex has exactly one translational track, so
// rivets and lamp housings retain their dimensions for the entire move.
import * as T from 'three'
import { cutTail, submesh } from './rotors.js'

const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')

export function separateDoors(layers, panels) {
  if (!panels?.length) return null
  const tubes = panels.length / 2
  if (tubes !== 4 && tubes !== 5) throw Error('Unexpected tube count')
  const gates = Array.from({ length: tubes }, () => [])
  for (const { tube, travel } of panels) {
    if (
      !Number.isInteger(tube) ||
      tube < 1 ||
      tube > tubes ||
      travel?.length !== 3 ||
      !travel.every(Number.isFinite)
    )
      throw Error('Invalid shutter')
    gates[tube - 1].push(new T.Vector3(...travel))
  }
  for (const sides of gates) {
    if (sides.length !== 2 || sides[0].length() < 0.1 || sides[0].clone().add(sides[1]).length() > 1e-5)
      throw Error('Unbalanced shutters')
  }
  const cuts = ['steel', 'light'].map((key, i) => {
    const ranges = panels.slice().sort((a, b) => a[key][0] - b[key][0])
    const first = ranges[0][key][0]
    let cursor = first
    if (!Number.isInteger(first) || first < 3 || first % 3) throw Error('Misaligned hatch')
    for (const row of ranges) {
      const [start, count] = row[key]
      if (start !== cursor || !Number.isInteger(count) || count <= 0 || count % 3)
        throw Error('Invalid shutter range')
      cursor += count
    }
    const src = layers[i]
    if (cursor !== src.index.count) throw Error('Non-terminal shutter range')
    const mesh = submesh(src, first, cursor - first, new T.Vector3())
    const n = mesh.attributes.position.count
    const moves = Array.from({ length: tubes }, () => new T.BufferAttribute(new Float32Array(n * 3), 3))
    const used = new Uint8Array(n)
    for (const [j, row] of ranges.entries()) {
      const [dx, dy, dz] = row.travel
      const [start, count] = row[key]
      for (let k = start - first; k < start - first + count; k++) {
        const p = mesh.index.array[k]
        if (used[p] && used[p] !== 1 + j) throw Error('Shared shutter vertex')
        used[p] = 1 + j
        moves[row.tube - 1].setXYZ(p, dx, dy, dz)
      }
    }
    mesh.morphTargetsRelative = true
    mesh.morphAttributes.position = moves
    mesh.computeBoundingBox()
    mesh.computeBoundingSphere()
    return { src, first, mesh }
  })
  for (const { src, first } of cuts) cutTail(src, first)
  return { steel: cuts[0].mesh, light: cuts[1].mesh }
}

export function fitDoors(root, doors, metal, lamps, scale) {
  const steel = new T.Mesh(doors.steel, metal)
  const light = new T.Mesh(doors.light, lamps)
  for (const m of [steel, light]) {
    m.scale.setScalar(scale)
    m.userData.moving = true
    m.name = m === light ? 'Flight door lights' : 'Flight doors'
    root.add(m)
  }
  const phase = new Float32Array(steel.morphTargetInfluences.length)
  let last,
    moving = false
  return {
    setMetal(next) {
      steel.material = next
    },
    moving: () => moving,
    pose(i, travel) {
      steel.morphTargetInfluences[i] = light.morphTargetInfluences[i] = travel
    },
    animate(t, signals) {
      const dt = last === undefined || t < last ? 0 : Math.min(0.12, t - last)
      last = t
      moving = false
      for (let i = 0; i < phase.length; i++) {
        const goal = Math.abs(signals[i]) > 0.5 ? 1 : 0
        if (quiet?.matches) phase[i] = goal
        else phase[i] += T.MathUtils.clamp(goal - phase[i], -dt / 0.82, dt / 0.52)
        if (phase[i] !== goal) moving = true
        const travel = phase[i] * phase[i] * (3 - 2 * phase[i])
        steel.morphTargetInfluences[i] = light.morphTargetInfluences[i] = travel
      }
    },
  }
}
