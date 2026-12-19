// A vertical field angle would change perceived magnification on rotation.
// Define unity as 50 degrees along the shorter, full sensor dimension.
const rad = Math.PI / 180
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const diff = (a, b) => a.map((x, i) => x - b[i])
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a) => a.map((x, i, b) => x / Math.hypot(...b))
const combine = (a, w, b, v) => a.map((x, i) => x * w + b[i] * v)
const turn = (a, b, t) => combine(a, Math.cos(t), b, Math.sin(t))
export const lensLimit = 512

// Measure from the chosen transponder. A service point and the actual
// structure's mesh centre can be kilometres apart. Do not move either.
export function longGlass(eye, target, box, axis = {}, power = null) {
  const { w, h, left, right, top, bottom } = box
  const center = target.center || target.p
  const delta = diff(eye, center)
  const d = Math.hypot(...delta)
  const back = d < 1e-7 ? [0, 0, 1] : unit(delta)
  const up = Math.abs(back[1]) < 0.94 ? [0, 1, 0] : [0, 0, -1]
  // Parallel-transport right through the zenith. Fixed world up would
  // send the crosshair into a half-roll over an almost vertical track.
  const right0 =
    axis.east && Math.abs(dot(axis.east, back)) < 0.96
      ? unit(cross(cross(back, axis.east), back))
      : unit(cross(up, back))
  const up0 = cross(back, right0)
  const x = axis.yaw || 0,
    y = axis.pitch || 0
  const X = turn(right0, back, -x)
  const look = turn(back, right0, x)
  const Y = turn(up0, look, -y)
  const Z = turn(look, up0, y)
  const ox = (left + right) * 0.5,
    oy = (top + bottom) * 0.5
  const fx = (right - left) * 0.41,
    fy = (bottom - top) * 0.41
  const base = (Math.min(w, h) * 0.5) / Math.tan(25 * rad)
  const min = Math.max(0.32, (Math.max(w, h) * 0.5) / Math.tan(78 * rad) / base)
  const near = 0.009
  let fit = lensLimit * base
  let a = Infinity,
    b = -Infinity,
    c = Infinity,
    e = -Infinity
  // Exact tangent to the bounding ball of each calibrated point.
  // |x|+r*sqrt(1+k^2)<=k*z for slope k to the side plane.
  function side(coordinate, depth, radius) {
    const u = Math.abs(coordinate)
    return (
      (u * depth + radius * Math.sqrt(depth * depth + u * u - radius * radius)) /
      ((depth - radius) * (depth + radius))
    )
  }
  function take(p, r) {
    const q = diff(p, eye),
      depth = -dot(q, back)
    if (depth <= near + r) {
      fit = 0
      return
    }
    const tx = dot(q, right0),
      ty = dot(q, up0)
    fit = Math.min(fit, fx / side(tx, depth, r), fy / side(ty, depth, r))
    a = Math.min(a, Math.atan2(tx, depth))
    b = Math.max(b, Math.atan2(tx, depth))
    c = Math.min(c, Math.atan2(ty, depth))
    e = Math.max(e, Math.atan2(ty, depth))
  }
  if (target.points) for (const pt of target.points) take(pt.p, pt.r)
  else take(target.p, target.length * 0.64)
  const zoom = Math.max(min, Math.min(lensLimit, power ?? fit / base))
  const focal = base * zoom
  const fov = (Math.atan((h * 0.5) / focal) * 2) / rad
  const aim = diff(eye, Z)
  function project(p) {
    const q = diff(p, eye),
      z = -dot(q, Z),
      k = focal / Math.max(0.00001, z)
    return { x: ox + k * dot(q, X), y: oy - k * dot(q, Y), z, k }
  }
  return {
    w,
    h,
    ox,
    oy,
    X,
    Y,
    Z,
    eye,
    aim,
    project,
    fov,
    focal,
    near,
    center,
    d,
    zoom,
    min,
    east: right0,
    // Padding alone does not mean part of the target is outside the frame.
    limited: fit < min * base * 0.82,
    width: target.points && fit > 0 ? (b - a) / rad : null,
    height: target.points && fit > 0 ? (e - c) / rad : null,
    sensor: (Math.atan((right - ox) / focal) + Math.atan((ox - left) / focal)) / rad,
  }
}
