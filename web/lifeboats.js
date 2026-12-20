import { northY } from './gridnorth.js'
// Render the rescue broadcast in the native km frame. Pilots do not
// send motion, connection status, or capsule positions to one another.
import * as T from 'three'
import { flightPaths } from './motion.js'

const tau = Math.PI * 2
const tints = [0x56edca, 0x82cfff, 0xffb76c]
const vector = () => new T.Vector3()
const accent = () => new T.MeshBasicMaterial({ color: 0xc2f8ff, toneMapped: false })
const enamel = (color) => new T.MeshStandardMaterial({ color, metalness: 0.38, roughness: 0.52 })

function capsule(tint) {
  // 43 m pressure hull, fore glazing, segmented collars, four actuator
  // booms and amber running lights. Local +Z faces the receiving bay.
  const vessel = new T.Group()
  const alloy = enamel(0xe5e2d7),
    rubber = enamel(0x203344),
    paint = enamel(0xff9b33)
  const lamps = accent()
  const add = (g, m, x, y, z) => {
    const obj = new T.Mesh(g, m)
    obj.position.set(x, y, z)
    vessel.add(obj)
    return obj
  }
  const barrel = (z, a, b, len, m) =>
    (add(new T.CylinderGeometry(a, b, len, 12), m, 0, 0, z).rotation.x = Math.PI / 2)
  barrel(0, 0.009, 0.008, 0.029, alloy)
  barrel(0.015, 0.0054, 0.0091, 0.006, rubber)
  barrel(0.019, 0.003, 0.0054, 0.0026, alloy)
  barrel(-0.016, 0.0085, 0.005, 0.0062, rubber)
  barrel(-0.0195, 0.0041, 0.0042, 0.0011, lamps)
  for (const sign of [-1, 1]) {
    barrel(0.009 * sign, 0.0093, 0.0093, 0.0035, paint)
    barrel(0.012 * sign, 0.0092, 0.0092, 0.0009, rubber)
  }
  const strut = new T.BoxGeometry(0.0033, 0.0045, 0.021)
  const led = new T.BoxGeometry(0.0035, 0.0047, 0.0032)
  for (let i = 0; i < 4; i++) {
    const theta = (i * tau) / 4 + Math.PI / 4
    const x = 0.009 * Math.cos(theta),
      y = 0.009 * Math.sin(theta)
    add(strut, rubber, x, y, -0.0004).rotation.z = theta
    add(led, lamps, x, y, 0.004).rotation.z = theta
  }
  const lens = new T.Sprite(
    new T.SpriteMaterial({
      map: glow(),
      depthWrite: false,
      transparent: true,
      toneMapped: false,
      blending: T.AdditiveBlending,
      color: tint,
    }),
  )
  lens.position.z = -0.021
  vessel.add(lens)
  return { vessel, lens }
}
let haze
function glow() {
  if (haze) return haze
  const size = 64,
    pixels = new Uint8Array(size * size * 4)
  for (let j = 0, k = 0; j < size; j++)
    for (let i = 0; i < size; i++, k += 4) {
      const r = Math.hypot((i + 0.5) / 32 - 1, (j + 0.5) / 32 - 1)
      pixels[k] = pixels[k + 1] = pixels[k + 2] = 255
      pixels[k + 3] = Math.floor(255 * Math.max(0, 1 - r) ** 3)
    }
  haze = new T.DataTexture(pixels, size, size)
  haze.magFilter = T.LinearFilter
  haze.needsUpdate = true
  return haze
}

function corridor(hex) {
  const group = new T.Group()
  const color = new T.Color(hex)
  const points = new Float32Array(65 * 3)
  const lineGeo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(points, 3)
  pos.setUsage(T.DynamicDrawUsage)
  lineGeo.setAttribute('position', pos)
  const line = new T.Line(
    lineGeo,
    new T.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.39,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  line.frustumCulled = false
  group.add(line)
  // Sparse range bars in the path frame point at the destination.
  const rail = new T.BufferGeometry()
  const samples = new T.BufferAttribute(new Float32Array(18 * 4 * 3), 3)
  samples.setUsage(T.DynamicDrawUsage)
  rail.setAttribute('position', samples)
  const arrows = new T.LineSegments(
    rail,
    new T.LineBasicMaterial({
      color,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
      blending: T.AdditiveBlending,
    }),
  )
  arrows.frustumCulled = false
  group.add(arrows)
  const { vessel, lens } = capsule(hex)
  group.add(vessel)
  const flash = new T.Sprite(
    new T.SpriteMaterial({
      map: glow(),
      color,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  group.add(flash)
  const ring = new T.Mesh(
    new T.RingGeometry(0.964, 1, 48),
    new T.MeshBasicMaterial({
      color,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  group.add(ring)
  const delta = vector(),
    normal = vector(),
    side = vector(),
    path = vector(),
    look = vector(),
    head = vector(),
    tail = vector()
  const across = (at, f) =>
    at
      .copy(head)
      .addScaledVector(delta, f)
      .addScaledVector(normal, 4 * f * (1 - f))
  let key = '',
    prevOwner = '',
    delivered = 0
  function draw(b, i, k, plot, from, to, up, forward, now, camera, muted) {
    if (key !== k) {
      key = k
      prevOwner = ''
      delivered = 0
    }
    const docking = b.done && to && b.owner === prevOwner
    if (docking && !delivered) delivered = now
    const end = docking ? Math.min(1, (now - delivered) / 0.85) : 0
    const returning = !!b.back
    group.visible = !!((to && b.owner && !b.done) || (returning && plot) || (docking && end < 1))
    if (!group.visible) {
      prevOwner = ''
      return false
    }
    if (!b.done) prevOwner = b.owner
    head
      .copy(from)
      .addScaledVector(forward, (1 - i) * 0.098)
      .addScaledVector(up, 0.045)
    if (plot) vessel.position.set(plot.x, plot.z || 0, -plot.y)
    tail.copy(returning ? vessel.position : to)
    delta.subVectors(tail, head)
    side.crossVectors(delta, up)
    if (side.lengthSq() < 0.0001) side.crossVectors(delta, forward)
    side.normalize()
    normal
      .copy(up)
      .multiplyScalar(returning ? 0 : 0.42)
      .addScaledVector(forward, returning ? 0 : (1 - i) * 0.25)
    const waiting = !plot && !b.done
    // Do not draw a beam through an arriving ship's interior. Depth test
    // the range ticks and the capsule against opaque plating and structures.
    for (let u = 0; u <= 64; u++) {
      across(path, u / 64)
      pos.setXYZ(u, path.x, path.y, path.z)
    }
    pos.needsUpdate = true
    line.material.opacity = (muted ? 0.22 : waiting ? 0.19 : 0.35) * (1 - end)
    arrows.visible = !muted && !returning && !b.done
    if (arrows.visible) {
      const cy = (now * 0.82) % 1
      const arrowWidth = Math.min(0.021, delta.length() * 0.006)
      for (let u = 0; u < 18; u++) {
        const f = (u + cy) / 18
        across(path, f)
        across(look, Math.max(0, f - 0.011))
        for (let h = 0; h < 2; h++) {
          const sign = h ? 1 : -1
          samples.setXYZ(4 * u + h * 2, path.x, path.y, path.z)
          samples.setXYZ(
            4 * u + h * 2 + 1,
            look.x + side.x * sign * arrowWidth,
            look.y + side.y * sign * arrowWidth,
            look.z + side.z * sign * arrowWidth,
          )
        }
      }
      samples.needsUpdate = true
    }
    vessel.visible = !!plot
    if (plot) {
      if (returning) look.copy(head)
      else
        across(
          look,
          Math.min(1, Math.max(0.04, vessel.position.distanceTo(head) / Math.max(0.01, delta.length()) + 0.08)),
        )
      vessel.lookAt(look)
      lens.scale.setScalar(0.148)
      lens.material.opacity = muted ? 0.57 : 0.79 + 0.21 * Math.sin(now * 8)
      lens.material.color.setHex(returning ? 0xff7c38 : hex)
    }
    flash.visible = !muted && !returning
    flash.position.copy(b.done ? tail : head)
    flash.scale.setScalar(b.done ? 0.68 * (0.3 + end) : 0.26)
    flash.material.opacity = b.done ? 1 - end : 0.62 + 0.3 * Math.sin(now * 8)
    ring.visible = !muted && (waiting || !!plot || docking)
    if (ring.visible) {
      ring.position.copy(b.done ? tail : plot ? vessel.position : head)
      ring.quaternion.copy(camera.quaternion)
      const size = waiting ? 0.11 + (0.45 - (now % 0.45)) * 0.13 : b.done ? 0.11 + end * 0.24 : 0.046
      ring.scale.setScalar(size)
      ring.material.opacity = b.done ? 1 - end : waiting ? 0.6 : 0.85
      ring.material.color.setHex(returning ? 0xff9358 : hex)
    }
    return true
  }
  return { group, draw }
}

export function podFrames() {
  let batch,
    samples = []
  const path = flightPaths()
  return (state, t) => {
    const rescue = state?.rescue
    if (state !== batch) {
      batch = state
      samples = (rescue?.pods || []).map((b, i) => {
        if (!b.point) return null
        const [x, y, z] = b.point
        return {
          id: rescue.id + '-' + i,
          kind: 'pod',
          action: 'move',
          x: x * 0.0001,
          y: y * 0.0001,
          z: z * 0.0001,
        }
      })
      path.receive({ frame: state.frame, sector: state.sector, entities: samples.filter(Boolean) }, t)
    }
    return samples.map((q) => (q ? path.at(q, t) : null))
  }
}
export function rescueFlight(scene, canvas) {
  const root = new T.Group()
  const sample = podFrames()
  const up = vector(),
    front = vector(),
    arm = vector()
  const slots = []
  root.name = 'Whalelight'
  root.visible = false
  const clear = () => {
    root.visible = false
    if (canvas.dataset.lifeboats) delete canvas.dataset.lifeboats
  }
  return function (s, t, actors, own, camera, blocked, muted, portId) {
    const r = s.scene?.rescue
    if (!r || blocked) return clear()
    const source = actors.get(r.id)?.obj,
      base = actors.get(portId)?.obj
    if (!source || !base) return clear()
    const pods = sample(s.scene, t * 1000)
    const any = r.pods.some((b) => b.owner || b.back)
    if (!any) return clear()
    if (!slots.length) {
      for (const tint of tints) {
        const a = corridor(tint)
        root.add(a.group)
        slots.push(a)
      }
      scene.add(root)
    }
    front.set(1, 0, 0).applyQuaternion(source.quaternion)
    arm.subVectors(source.position, base.position)
    up.crossVectors(arm, front).normalize()
    let shown = 0
    for (let i = 0; i < slots.length; i++) {
      const b = r.pods[i]
      const target = b.owner === s.id ? own : actors.get(b.owner)?.obj
      if (slots[i].draw(b, i, r.id, pods[i], source.position, target?.position, up, front, t, camera, muted))
        shown |= 1 << i
    }
    if (!shown) return clear()
    root.visible = true
    if (canvas.dataset.lifeboats !== String(shown)) canvas.dataset.lifeboats = String(shown)
  }
}

// In pair mode the camera origin is the midpoint of the two ship
// centres. The signal remains on the same side of the local horizon as
// the altitude component of the server's inclined orbit.
export function rescueCorridors(delta, ship, port) {
  const front = vector().set(1, 0, 0).applyQuaternion(ship.quaternion)
  const up = vector().subVectors(ship.position, port.position).cross(front).normalize()
  return sightLines(delta, front.toArray(), up.toArray())
}
export function sightLines(delta, front, up) {
  return [-1, 0, 1].map((bank) =>
    Array.from({ length: 17 }, (_, k) => {
      const u = k / 16
      return delta.map(
        (d, j) =>
          d * (0.5 - u) +
          (1 - u) * (0.098 * bank * front[j] + 0.045 * up[j]) +
          4 * u * (1 - u) * (0.42 * up[j] + 0.25 * bank * front[j]),
      )
    }),
  )
}

// The low-power and non-WebGL plot uses the very same samples. The
// two-dimensional chart only projects XY. Show the signed height beside
// the marker so a pod on another deck is not mistaken for one at rest.
export function rescuePlot() {
  const at = podFrames()
  return (ctx, s, ms, cx, cy, k) => {
    const r = s.scene?.rescue
    if (!r || s.self.docked || !s.features?.rescue) return
    const source = s.entities.find((e) => e.id === r.id)
    if (!source) return
    const pods = at(s.scene, ms)
    s.rescue?.drawInset(pods)
    ctx.save()
    ctx.font = '11px ui-monospace, monospace'
    ctx.lineWidth = 1.4
    for (let i = 0; i < pods.length; i++) {
      const q = r.pods[i],
        p = pods[i]
      if (q.done || (!q.owner && !q.back)) continue
      const peer = s.entities.find((e) => e.id === q.owner)
      const col = q.back ? '#ffad67' : '#' + tints[i].toString(16)
      ctx.strokeStyle = col
      ctx.beginPath()
      ctx.moveTo(cx + source.x * k, northY(cy, source.y, k))
      if (p) ctx.lineTo(cx + p.x * k, northY(cy, p.y, k))
      if (peer) ctx.lineTo(cx + peer.x * k, northY(cy, peer.y, k))
      ctx.setLineDash([4, 4])
      ctx.stroke()
      ctx.setLineDash([])
      if (!p) continue
      const x = cx + p.x * k,
        y = northY(cy, p.y, k)
      const altitude = Math.round(((p.z || 0) - (s.me.z || 0)) * 1000)
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, tau)
      ctx.fillStyle = '#102334'
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = col
      ctx.fillRect(x - 2, y - 2, 4, 4)
      ctx.shadowBlur = 4
      ctx.shadowColor = '#000'
      ctx.fillText('0' + (i + 1) + '  ' + (altitude > 0 ? '+' : '') + altitude + ' m', x + 7, y - 7)
      ctx.shadowBlur = 0
    }
    ctx.restore()
  }
}
