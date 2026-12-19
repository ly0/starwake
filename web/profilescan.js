// Canvas-only instruments. Use the game meshes in their installed pose.
// The depth buffer is shared by the facility and the observed craft.
// No screenshots or pre-rendered plates can rotate into this view.
import * as T from 'three'
import { createStation, createGate } from './architecture.js'
import { objectScale } from './proportions.js'
import { commanded } from './quayprofile.js'
import { vesselID } from './vessels.js'
import { hull } from './hulls.js'

const keyLight = new T.Vector3(-0.42, 0.78, 0.68).normalize()
const dot = (n, a, b, c) => n[0] * a + n[1] * b + n[2] * c
const r = new T.Vector3()
const s = new T.Vector3()
const n = new T.Vector3()
const m = new T.Matrix4()
const sc = new T.Vector3()
const turn = new T.Quaternion()

// Work in camera space until near-plane clipping is complete. Use
// reciprocal depth at pixel centres, including the clipped seam.
export class Scan {
  constructor(w, h) {
    this.w = w
    this.h = h
    this.z = new Float32Array(w * h)
    this.color = new Uint8Array(w * h)
    this.panel = new Uint8Array(w * h)
    this.buffer = new Float64Array(0)
  }
  clear() {
    this.z.fill(0)
  }
  triangle(x0, y0, q0, x1, y1, q1, x2, y2, q2, c, k) {
    const w = this.w
    const a = Math.max(0, Math.ceil(Math.min(x0, x1, x2)))
    const b = Math.min(w - 1, Math.floor(Math.max(x0, x1, x2)))
    if (a > b) return
    const first = Math.max(0, Math.ceil(Math.min(y0, y1, y2)))
    const last = Math.min(this.h - 1, Math.floor(Math.max(y0, y1, y2)))
    if (first > last) return
    const x = x1 - x0,
      y = y1 - y0,
      u = x2 - x0,
      v = y2 - y0
    const det = x * v - y * u
    if (Math.abs(det) < 1e-8) return
    const sign = det < 0 ? -1 : 1
    const dz1 = (q1 - q0) / det,
      dz2 = (q2 - q0) / det
    // Bound each scanline by three half planes before touching any pixels.
    const slopes = [y * sign, (v - y) * sign, -v * sign]
    const edges = [
      (y * x0 - x * y0) * sign,
      ((v - y) * x1 - (u - x) * y1) * sign,
      (u * y2 - v * x2) * sign,
    ]
    const inc = [x * sign, (u - x) * sign, -u * sign]
    for (let j = first; j <= last; j++) {
      let start = a,
        end = b
      for (let d = 0; d < 3; d++) {
        const slope = slopes[d],
          edge = edges[d] + j * inc[d]
        if (slope > 0) end = Math.min(end, Math.floor(edge / slope + 1e-7))
        else if (slope < 0) start = Math.max(start, Math.ceil(edge / slope - 1e-7))
        else if (edge < -1e-8) end = -1
      }
      if (start > end) continue
      let p = j * w + start
      const dy = j - y0,
        dx = start - x0
      let q = q0 + (dx * v - dy * u) * dz1 + (x * dy - y * dx) * dz2
      const step = v * dz1 - y * dz2
      for (let i = start; i <= end; i++, p++, q += step) {
        if (q <= this.z[p]) continue
        this.z[p] = q
        this.color[p] = c
        this.panel[p] = k
      }
    }
  }
  piece(g, model, v, scale, k) {
    const pos = g.attributes.position,
      colors = g.attributes.color
    const index = g.index?.array
    const len = pos.count * 3
    if (this.buffer.length < len) this.buffer = new Float64Array(len)
    const buf = this.buffer
    const near = v.near || 0.003
    const ox = v.ox * scale - 0.5,
      oy = v.oy * scale - 0.5,
      f = v.focal * scale
    for (let i = 0, j = 0; i < pos.count; i++, j += 3) {
      r.fromBufferAttribute(pos, i).applyMatrix4(model)
      const x = r.x - v.eye[0],
        y = r.y - v.eye[1],
        z = r.z - v.eye[2]
      buf[j] = dot(v.X, x, y, z)
      buf[j + 1] = dot(v.Y, x, y, z)
      buf[j + 2] = -dot(v.Z, x, y, z)
    }
    const count = index ? index.length : pos.count
    for (let i = 0; i < count; i += 3) {
      const a = (index ? index[i] : i) * 3,
        b = (index ? index[i + 1] : i + 1) * 3,
        c = (index ? index[i + 2] : i + 2) * 3
      if (buf[a + 2] <= near && buf[b + 2] <= near && buf[c + 2] <= near) continue
      const x = buf[a],
        y = buf[a + 1],
        z = buf[a + 2]
      n.set(buf[b] - x, buf[b + 1] - y, z - buf[b + 2])
      s.set(buf[c] - x, buf[c + 1] - y, z - buf[c + 2])
      n.cross(s).normalize()
      if (n.z < 0) n.negate()
      const albedo = colors ? Math.min(1, Math.sqrt(Math.max(0, colors.getY(a / 3)))) : 0.54
      const tone = Math.min(
        255,
        Math.round(27 + 53 * albedo + 124 * Math.max(0, n.dot(keyLight)) + 38 * (1 - n.z)),
      )
      if (z > near && buf[b + 2] > near && buf[c + 2] > near) {
        const p = 1 / z,
          q = 1 / buf[b + 2],
          w = 1 / buf[c + 2]
        this.triangle(
          ox + x * f * p,
          oy - y * f * p,
          p,
          ox + buf[b] * f * q,
          oy - buf[b + 1] * f * q,
          q,
          ox + buf[c] * f * w,
          oy - buf[c + 1] * f * w,
          w,
          tone,
          k,
        )
      } else {
        const list = []
        const put = (x, y, z) => list.push(ox + (x * f) / z, oy - (y * f) / z, 1 / z)
        let u = c
        for (const t of [a, b, c]) {
          const za = buf[u + 2],
            zb = buf[t + 2]
          if (za > near !== zb > near) {
            const zt = (near - za) / (zb - za)
            put(buf[u] + zt * (buf[t] - buf[u]), buf[u + 1] + zt * (buf[t + 1] - buf[u + 1]), near)
          }
          if (zb > near) put(buf[t], buf[t + 1], zb)
          u = t
        }
        for (let j = 6; j < list.length; j += 3)
          this.triangle(...list.slice(0, 3), ...list.slice(j - 3, j + 3), tone, k)
      }
    }
  }
  paint(data, focal) {
    const { z, w, h } = this
    const jump = 4 / Math.max(focal, 40)
    for (let j = 0, i = 0; j < h; j++) {
      for (let x = 0; x < w; x++, i++) {
        const u = i * 4
        if (!z[i]) {
          data[u + 3] = 0
          continue
        }
        const threshold = z[i] * (1 - jump)
        const edge =
          (x && z[i - 1] < threshold) ||
          (x + 1 < w && z[i + 1] < threshold) ||
          (j && z[i - w] < threshold) ||
          (j + 1 < h && z[i + w] < threshold)
        const l = edge ? 245 : this.color[i] * (j % 3 === 1 ? 0.9 : 1)
        const ship = this.panel[i] === 1
        data[u] = ship ? l * 1.19 : Math.max(4, l * 0.86 - 29)
        data[u + 1] = ship ? l * 0.84 : l * 1.04
        data[u + 2] = ship ? l * 0.56 : l * 1.02 + 32
        data[u + 3] = edge ? 255 : 235
      }
    }
  }
}

// Local pose is always read from the reference data set used by the live
// camera. Even a gate with a nearly vertical axis retains its correct roll.
export function mapPose(site, center) {
  const k = objectScale(site.e, site.style)
  if (site.gate) {
    const t = site.axis.matrix
    return new T.Matrix4().set(
      t[0] * k,
      t[1] * k,
      t[2] * k,
      center[0],
      t[3] * k,
      t[4] * k,
      t[5] * k,
      center[1],
      t[6] * k,
      t[7] * k,
      t[8] * k,
      center[2],
      0,
      0,
      0,
      1,
    )
  }
  return new T.Matrix4()
    .makeRotationY(site.yaw)
    .scale(sc.setScalar(k))
    .setPosition(...center)
}
export function drawParts(scan, obj, pose, v, k, tag) {
  obj.updateMatrixWorld()
  obj.traverseVisible((part) => {
    if (!part.isMesh || part.material.transparent || part.material.uniforms?.jetColor) return
    scan.piece(part.geometry, m.multiplyMatrices(pose, part.matrixWorld), v, k, tag)
  })
}
let cache
export function releaseScan() {
  if (!cache) return
  cache.craft?.userData.release?.()
  cache = null
}
export function drawScan(ctx, f) {
  const { v, hub, other } = f
  if (cache?.hub !== hub) {
    releaseScan()
    const site = hub.site
    cache = {
      hub,
      base: site.gate ? createGate(site.style) : createStation(site.style, site.title),
      pose: mapPose(site, hub.center),
      id: -1,
    }
  }
  const st = cache
  const q = other !== hub && other
  const id = q ? vesselID(q.e) : -1
  if (id >= 0 && id !== st.id) {
    st.craft?.userData.release?.()
    st.id = id
    st.loaded = false
    const current = (st.craft = hull(id))
    current.userData.detail
      .then((ok) => {
        if (st.craft === current && ok !== false) st.loaded = true
      })
      .catch(() => {})
  }
  const k = Math.min(1, 1330 / Math.max(v.w, v.h))
  const w = Math.ceil(v.w * k),
    h = Math.ceil(v.h * k)
  const look = q ? commanded(q.e) : null
  const ship = q && st.loaded
  const stamp = [
    v.w,
    v.h,
    v.ox,
    v.oy,
    v.focal,
    ...v.X,
    ...v.Y,
    ...v.eye,
    id,
    ...(ship ? [...q.p, look.x, look.y, look.z, look.w] : []),
  ]
    .map((n) => n.toFixed(10))
    .join('/')
  if (!st.scan || st.scan.w !== w || st.scan.h !== h) {
    st.scan = new Scan(w, h)
    st.surface = document.createElement('canvas')
    st.surface.width = w
    st.surface.height = h
    st.c = st.surface.getContext('2d')
    st.img = st.c.createImageData(w, h)
  }
  if (st.stamp !== stamp) {
    const raster = st.scan
    raster.clear()
    drawParts(raster, st.base, st.pose, v, k, 0)
    if (ship) {
      const shipPose = new T.Matrix4().compose(
        r.fromArray(q.p),
        turn.copy(look),
        sc.setScalar(q.length / 10),
      )
      drawParts(raster, st.craft, shipPose, v, k, 1)
    }
    raster.paint(st.img.data, v.focal * k)
    st.c.putImageData(st.img, 0, 0)
    st.stamp = stamp
  }
  ctx.drawImage(st.surface, 0, 0, w / k, h / k)
  return !!ship
}
