// A close view uses the standing plants in the current field. Remember
// the ground window the player picked, not a moving animal or a draw slot.
import { Matrix4, Vector3 } from 'three'
const { sin, cos, min, max, atan2, hypot } = Math

export function floweringPatches(shapes, rows, stride, frame, floor, radius) {
  const base = new Vector3()
  const lift = new Vector3()
  const matrix = new Matrix4()
  const inside = frame.clone().invert()
  const patches = [[], []]
  for (let i = 0; i < rows.length; i += 3) {
    const mesh = rows[i]
    for (let j = 0; j < mesh.length; j += stride) {
      const type = mesh[j + 19]
      if (type !== 4 && type !== 5) continue
      matrix.fromArray(mesh, j)
      matrix.elements[12] += rows[i + 1]
      matrix.elements[14] += rows[i + 2]
      const phase = matrix.elements[0] * 3.02 + matrix.elements[2] * 4.27
      matrix.premultiply(frame)
      base.setFromMatrixPosition(matrix)
      const distance = hypot(base.x, base.z)
      if (distance > 5.94 || distance < 1.88 || Math.abs(base.y) > 9) continue
      let point,
        top = -Infinity
      for (const head of shapes[type].userData.blooms) {
        const y = lift.fromArray(head).applyMatrix4(matrix).y - base.y
        if (y > top) {
          point = head
          top = y
        }
      }
      if (top < 0.22) continue
      patches[type - 4].push({
        type,
        point,
        distance,
        top,
        phase,
        matrix: matrix.clone(),
        soilX: mesh[j + 12] + rows[i + 1],
        soilZ: mesh[j + 14] + rows[i + 2],
      })
    }
  }
  // Alternate colours and keep close neighbours out of the same set.
  const options = []
  const neighbour = new Vector3()
  for (const group of patches) group.sort((a, b) => b.top - a.top || a.distance - b.distance)
  for (let j = 0; j < max(patches[0].length, patches[1].length) && options.length < 8; j++)
    for (const group of patches) {
      const item = group[j]
      if (!item || options.length === 8) continue
      base.setFromMatrixPosition(item.matrix)
      if (
        options.some(
          (other) =>
            other.type === item.type &&
            base.distanceTo(neighbour.setFromMatrixPosition(other.matrix)) < 0.66,
        )
      )
        continue
      options.push(item)
    }
  if (!options.length) return null
  const probe = new Vector3()
  function ground(pos) {
    probe.copy(pos).applyMatrix4(inside)
    const r = radius / (radius + probe.y)
    const x = probe.x * r,
      z = probe.z * r
    const y = floor.at(x, z, 2)
    return probe.set(x * (1 + y / radius), y, z * (1 + y / radius)).applyMatrix4(frame).y
  }
  return { options, ground }
}

export function flowerLens(field, anchor) {
  if (!field?.options?.length) return
  const { options, ground } = field
  let index = 0,
    look = 0,
    tilt = 0,
    scale = 1
  const portrait = { mode: 1 }
  const status = { current: 1, count: options.length, type: options[0].type }
  const root = new Vector3()
  const head = new Vector3()
  const view = new Vector3()
  function reset() {
    look = tilt = 0
    scale = 1
  }
  function step(change) {
    index = (index + options.length + change) % options.length
    status.current = index + 1
    status.type = options[index].type
    reset()
  }
  function frame(cam, target, t, rain) {
    const { point, matrix, phase, type } = options[index]
    root.setFromMatrixPosition(matrix)
    head.fromArray(point)
    const theta = t * 1.47 + phase
    const rattle = sin(theta) + 0.37 * sin(2.33 * theta + head.x * 6)
    const gust = rain * (0.76 + 0.24 * sin(0.79 * theta + t * 0.1))
    const d = head.y * head.y
    target.copy(head).applyMatrix4(matrix)
    head.x += d * ((0.15 + gust * 0.173) * rattle + 0.257 * gust)
    head.z += d * (0.082 * cos(theta * 1.61) + gust * 0.09)
    head.y -= d * gust * 0.101
    // Let a little wind motion pass across the frame.
    target.lerp(head.applyMatrix4(matrix), 0.72)
    const heading = atan2(root.x, root.z) - look
    const angle = min(1.5, max(-0.48, (type === 4 ? 0.47 : 0.13) + tilt))
    const range = max(0.72, min(2.25, 0.88 * scale))
    const offset = range * cos(angle)
    const eye = cam.position
    eye.set(offset * sin(heading), range * sin(angle), offset * cos(heading)).add(target)
    eye.y = max(eye.y, ground(eye) + 0.29)
    const distance = eye.distanceTo(target)
    portrait.plane = max(0.56, distance + head.sub(target).dot(view.subVectors(target, eye)) / distance)
    return (distance / (0.57 * scale)) * min(1, max(0.29, cam.aspect / 0.88))
  }
  return {
    anchor: { id: anchor.id, at: anchor.at.slice(), height: anchor.height },
    status,
    get selected() {
      return options[index]
    },
    portrait,
    reset,
    step,
    frame,
    drag(x, y) {
      look += x
      tilt = min(1.4, max(-0.93, tilt + y))
    },
    zoom(k) {
      scale = min(4, max(0.38, scale * k))
    },
  }
}
