// Sky silhouettes use the critical impact parameter as unit length.
// In horizon units (Rs = 1), u = 1/r obeys u'' = 1.5u² - u.
// See Bruneton, Real-time High-Quality Rendering of Non-Rotating Black
// Holes, section 3.3. We only need observers very far from the compact object.
// Here a single table holds the incident branch and the escape phase.
export const critical = Math.sqrt(27) / 2
export const bands = 512
export const arcs = 384
export const stride = 3 * bands + 1
const pi = Math.PI
const maxU = 0.56
let data
export const impact = (col) => 1 + (col / bands - 1) ** 3
export const column = (b) => (1 + Math.cbrt(Math.max(0, Math.min(9, b)) - 1)) * bands

export function rays() {
  if (data) return data
  data = new Float32Array(stride * (arcs + 2))
  for (let j = 0; j < stride; j++) {
    const b = Math.max(0, impact(j))
    // Resolve an arbitrarily small captured foreground path without
    // losing its first crossing. Only b > 1 has an outgoing branch.
    const scale = Math.min(1, b)
    const divisions = b > 1 && b < 1.0003 ? 8 : 1
    const step = pi / (arcs * divisions)
    const e = 1 / (Math.max(1, b) * critical)
    const acc = (u) => scale * scale * u * (1.5 * u - 1)
    let u = 0,
      v = e
    let sweep = 0
    let filled = 0
    for (let i = 1; i < arcs * 6 * divisions; i++) {
      // Fourth order integration with respect to longitude / scale.
      const a = acc(u)
      const k2 = v + step * 0.5 * a
      const a2 = acc(u + step * 0.5 * v)
      const k3 = v + step * 0.5 * a2
      const a3 = acc(u + step * 0.5 * k2)
      const k4 = v + step * a3
      const a4 = acc(u + step * k3)
      const dv = (step / 6) * (a + 2 * (a2 + a3) + a4)
      u += (step / 6) * (v + 2 * k2 + 2 * k3 + k4)
      if (i <= arcs * divisions && i % divisions === 0) {
        filled = i / divisions
        data[filled * stride + j] = Math.min(u, maxU)
      }
      if (b <= 1 && u > maxU) break
      if (b > 1 && v + dv <= 0) {
        sweep = 2 * step * (i - 1 - v / dv)
        break
      }
      v += dv
    }
    const cap = Math.min(u, maxU)
    for (let row = filled + 1; row <= arcs; row++) data[row * stride + j] = cap
    // Remove the logarithmic divergence before interpolating the
    // scattering angle. The residual is smooth even at small offsets.
    data[stride * (arcs + 1) + j] = sweep ? sweep + Math.log(b - 1) : 0
  }
  // At the limiting column continue only the finite residual.
  data[(arcs + 1) * stride + bands] = data[(arcs + 1) * stride + bands + 1]
  return data
}
export function pathAt(b) {
  if (!(b >= 0 && b <= 9)) throw new RangeError('Impact outside the optical field')
  const arr = rays(),
    x = column(b),
    i = Math.min(stride - 2, Math.floor(x)),
    f = x - i
  function row(r) {
    const l = r * stride + i
    return arr[l] + f * (arr[l + 1] - arr[l])
  }
  const end = b > 1 ? row(arcs + 1) - Math.log(b - 1) : 0
  function sample(phi) {
    const angle = b > 1 ? Math.min(phi, end - phi) : phi
    if (angle < 0 || angle > pi || b <= 0) return 0
    const y = Math.min(1, angle / (pi * Math.min(1, b))) * arcs
    const j = Math.min(arcs - 1, Math.floor(y))
    return row(j) + (y - j) * (row(j + 1) - row(j))
  }
  return { end, sample }
}

// Each primary has a fixed angular momentum in the same inertial basis
// used by the orbits and chart. No camera-time rotation or per-port seed.
export function diskAxes(id) {
  const a = id === 64 ? 0.89 : ((id * 0.754877666) % 1) * 2 * pi
  const tilt = id === 64 ? 0.103 : 0.061 + 0.94 * ((id * 0.569840291 + 0.18) % 1) ** 2
  const c = Math.cos(a),
    s = Math.sin(a)
  const t = Math.sin(tilt),
    q = Math.cos(tilt)
  const right = [c, 0, -s],
    up = [-q * s, t, -q * c],
    pole = [s * t, q, c * t]
  return { right, up, pole }
}
export function diskLatitude(id, ray) {
  const { pole } = diskAxes(id)
  return Math.asin(Math.min(1, Math.max(-1, -pole.reduce((v, x, i) => v + x * ray[i], 0))))
}
