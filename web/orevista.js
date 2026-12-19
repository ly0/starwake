// Multi-ship industrial overview. The local hull, quarry and co-workers
// are represented in kilometres, in the same basis as the orbital camera.
// Use the inward planes of the frustum so a near worker does not get cut
// off just because the mining face is further from the lens.
export function industrialWindow(w, h, clean) {
  const slim = w < 900
  const left = clean ? w * 0.046 : slim ? w * 0.065 : Math.min(w * 0.214, 272)
  const right = clean ? w * 0.954 : slim ? w * 0.935 : w - Math.min(w * 0.296, 370)
  const top = clean ? h * 0.078 : slim ? h * 0.28 : Math.min(h * 0.26, 174)
  const bottom = clean ? h * 0.922 : slim ? h * 0.715 : h - Math.min(h * 0.24, 202)
  return {
    x: (left + right) * 0.5,
    y: (top + bottom) * 0.5,
    halfW: (right - left) * 0.5,
    halfH: (bottom - top) * 0.5,
  }
}

export function frameMiners(subjects, window, focal, yaw, pitch) {
  const a = Math.sin(yaw),
    b = Math.cos(yaw),
    c = Math.cos(pitch),
    d = Math.sin(pitch)
  const slopeX = window.halfW / focal,
    slopeY = window.halfH / focal
  const normX = Math.hypot(1, slopeX),
    normY = Math.hypot(1, slopeY)
  let left = Infinity,
    right = -Infinity,
    bottom = Infinity,
    top = -Infinity,
    near = Infinity,
    far = -Infinity
  for (const obj of subjects) {
    const { x, y, z, r } = obj
    const l = x * a - z * b
    obj.px = x * b + z * a
    obj.py = y * c + l * d
    obj.pz = l * c - y * d
    left = Math.min(left, obj.px - normX * r + slopeX * obj.pz)
    right = Math.max(right, obj.px + normX * r - slopeX * obj.pz)
    bottom = Math.min(bottom, obj.py - normY * r + slopeY * obj.pz)
    top = Math.max(top, obj.py + normY * r - slopeY * obj.pz)
    near = Math.min(near, obj.pz)
    far = Math.max(far, obj.pz)
  }
  const x = (left + right) * 0.5,
    y = (bottom + top) * 0.5,
    z = (near + far) * 0.5
  const range = Math.max(((top - bottom) * 0.5) / slopeY, ((right - left) * 0.5) / slopeX) + z + 0.035
  for (const obj of subjects) {
    const size = focal / (range + obj.pz - z)
    obj.u = (obj.px - x) * size
    obj.v = (obj.py - y) * size
    obj.size = obj.r * size
  }
  const along = y * d + z * c
  return { yaw, pitch, range, x: x * b + along * a, y: y * c - z * d, z: x * a - along * b }
}

// Pick a clear side once, when the pilot opens the view. Avoid camera
// flips as workers arrive, change power, drift or finish successive cuts.
export function chooseSide(objects, window, focal) {
  const [me, ore] = objects
  const yaw = Math.atan2(ore.x - me.x, me.z - ore.z)
  const pitch = Math.atan2(me.y - ore.y, Math.hypot(me.z - ore.z, me.x - ore.x))
  let winner,
    score = -Infinity
  for (const across of [-1.04, -0.77, -1.32, 1.07, 1.32, 0.77, -0.48, 0.48, -1.56, 1.56]) {
    for (const tilt of [0.21, -0.24, 0.53, -0.55, 0.86, -0.86]) {
      const head = frameMiners(
        objects,
        window,
        focal,
        yaw + across,
        Math.max(-1.29, Math.min(1.29, pitch * 0.56 + tilt)),
      )
      let rating = 0
      for (let i = 0; i < objects.length; i++) {
        const s = objects[i]
        for (let j = 0; j < i; j++) {
          const p = objects[j]
          const gap = Math.hypot(p.u - s.u, p.v - s.v) / Math.max(1, p.size + s.size)
          const weight = j === 0 ? 3 : 1
          rating += weight * (Math.min(1.8, gap) - 8 * Math.max(0, 1.04 - gap))
        }
      }
      rating += Math.min(2, (me.size / window.halfH) * 8)
      rating += Math.min(1, (0.85 * (ore.u - me.u)) / window.halfW)
      rating -= Math.abs(tilt - 0.29) * 1.42 + Math.abs(across + 1.01) * 0.38
      if (rating > score) {
        score = rating
        winner = head
      }
    }
  }
  return { yaw: winner.yaw, pitch: winner.pitch }
}

export function mineVista(canvas) {
  let id = '',
    shot
  const group = []
  const close = () => {
    if (!id) return
    shot = null
    id = ''
    delete canvas.dataset.oreView
  }
  const open = (target) => {
    close()
    id = target
  }
  function fit(s, actors, ship, length, w, h, fov, cy, aim) {
    if (!id) return
    const rock = actors.get(id)?.obj
    if (!rock?.visible || rock.position.distanceToSquared(ship.position) > 25) return
    let n = 0
    function include(obj, r) {
      const p = group[n] || {}
      p.x = obj.position.x
      p.y = obj.position.y
      p.z = obj.position.z
      p.r = r
      group[n++] = p
    }
    include(ship, length * 0.65)
    include(rock, rock.scale.x * 1.03)
    for (const wave of s.scene.cuts || []) {
      if (wave.ship === s.id || wave.rock !== id) continue
      const partner = actors.get(wave.ship)?.obj
      if (!partner?.visible || partner.position.distanceToSquared(rock.position) > 6.25) continue
      include(partner, partner.scale.x * 0.63)
      if (n === 13) break
    }
    group.length = n
    const box = industrialWindow(w, h, document.body.classList.contains('cinema'))
    const f = (0.5 * h) / Math.tan((fov * Math.PI) / 360)
    shot ??= chooseSide(group, box, f)
    const frame = frameMiners(group, box, f, shot.yaw, shot.pitch)
    aim.set(frame.x, frame.y, frame.z)
    const stamp = id + ' ' + (n - 1)
    if (canvas.dataset.oreView !== stamp) canvas.dataset.oreView = stamp
    return { ...frame, ox: box.x, oy: h * 0.5 + box.y - cy }
  }
  return { fit, close, open, current: () => id }
}
