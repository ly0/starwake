import * as T from 'three'
import { pose, tracer, finish as m, Z } from './foundry.js'
import { V, span } from './course.js'

// Sliding supply lines are light fittings on the massive decks. Both
// pins pivot while there is overlap. At full stroke the two ends lock
// to their own carriers. Only then does the relief port start venting.
export function pipelines(w) {
  const cast = tracer(w)
  const inv = new T.Quaternion()
  const a = V(),
    b = V(),
    diff = V()
  const world = (part, p, out) => out.copy(p).applyQuaternion(part.rotation).add(part.offset)
  function pin(part, guess, normal, width) {
    const ray = guess.clone().addScaledVector(normal, width * 20)
    const hit = cast(ray, normal.clone().negate(), 40 * width, part.id)
    if (!hit) throw Error('Missing supply connection ' + part.name)
    return hit.point.clone().addScaledVector(normal, width * 0.646)
  }
  return (from, p, to, q, normal, width, radius) => {
    const x = pin(from, p, normal, width),
      y = pin(to, q, normal, width)
    const axis = y.clone().sub(x).normalize()
    const length = x.distanceTo(y),
      stroke = length * 1.741
    function distance(t) {
      pose(from, t)
      pose(to, t)
      return world(from, x, a).distanceTo(world(to, y, b))
    }
    let at = w.score.start
    while (at < span && distance(at) < stroke) at += 1 / 60
    if (at >= span) return
    let lo = at - 1 / 60
    for (let i = 0; i < 24; i++) {
      const mid = (at + lo) * 0.5
      if (distance(mid) >= stroke) at = mid
      else lo = mid
    }
    distance(at)
    const lock = new T.Quaternion().setFromUnitVectors(axis, b.clone().sub(a).normalize())
    const tip = 0.866 * length
    const carrier = inv.copy(from.rotation).invert().multiply(lock).clone()
    // Short relief socket on the outside of the wider tube. Use its
    // position relative to the moving deck for all subsequent parcels.
    const elbow = normal.clone().addScaledVector(axis, -axis.dot(normal)).normalize()
    const seat = x.clone().addScaledVector(axis, 0.74 * length)
    const nozzle = seat.clone().addScaledVector(elbow, 0.916 * width)
    if (radius) {
      const port = nozzle.clone().sub(x).applyQuaternion(carrier).add(x)
      const jet = elbow.clone().applyQuaternion(carrier)
      w.marks.push({
        p: port,
        axis: jet,
        at,
        radius,
        part: from.id,
        serial: w.marks.length,
        exact: true,
        cold: true,
      })
    }
    for (const socket of [true, false]) {
      const part = socket ? from : to,
        anchor = socket ? x : y
      const fixed = inv.copy(part.rotation).invert().multiply(lock).clone()
      // The joint texture already carries the current carrier transforms.
      // Seek to any time directly, without integrating a spring or a trail.
      w.fitting(part.name, (s, t) => {
        world(from, x, a)
        world(to, y, b)
        if (t < at) s.rotation.setFromUnitVectors(axis, diff.subVectors(b, a).normalize())
        else s.rotation.multiplyQuaternions(part.rotation, fixed)
        s.offset
          .copy(anchor)
          .applyQuaternion(s.rotation)
          .negate()
          .add(socket ? a : b)
        return s
      })
      const u = w.frame(
        anchor,
        new T.Quaternion().setFromUnitVectors(Z, socket ? axis : axis.clone().negate()),
      )
      u.tank(0, 0, 0, width * 1.561, width * 1.561, width * 1.73, m.deck)
      u.hoop(0, 0, 0.429 * width, width * 1.571, width * 1.571, width * 0.324, m.nickel)
      if (socket) {
        u.lip(0, 0, 0.5 * tip, width, width, tip, m.iron)
        u.lip(0, 0, tip - 0.062 * length, width * 1.32, width * 1.32, 0.124 * length, m.nickel)
        w.beam(seat, nozzle, 0.472 * width, m.copper, true)
        for (let j = 0; j < 7; j++)
          u.hoop(
            0,
            0,
            (0.269 + j * 0.083) * length,
            width * 1.081,
            width * 1.081,
            0.021 * length,
            j === 4 ? m.safety : m.plate,
          )
      } else {
        const reach = stroke - tip
        u.lip(0, 0, 0.5 * reach, 0.681 * width, 0.681 * width, reach, m.nickel)
        for (let j = 0; j < 12; j++)
          u.hoop(
            0,
            0,
            (0.131 + j * 0.062) * length,
            0.698 * width,
            0.698 * width,
            0.008 * length,
            j % 3 ? m.iron : m.copper,
          )
      }
    }
    w.lines.push({ from, to, x, y, stroke, at })
  }
}
