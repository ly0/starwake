import { V, smooth, span } from './course.js'

// Eye, aim, vertical field and horizon roll. No object changes scale
// across the cuts. All positions are kilometres in the same orbit.
const shots = [
  [5.4, [-56, 4.1, -5.4, -30, 1, -11.4, 46, 0.047], [-43, 4.24, -9.7, -26, 1, -12.6, 47, -0.055]],
  [11, [-22, 9, 28, -14, 1, -3, 43, -0.056], [-14, 4, 25, -7, 1, 1, 51, 0.071]],
  [13.33, [-25.9, 2.8, 9.7, -21, 1.33, 8, 48, -0.18], [-17, 2, 6, 1, 1.9, 11, 51, 0.126]],
  [15.9, [-15.26, 8.61, 26, -14, 1, 9, 49, -0.095], [-3.32, 5.82, 21, -4, 1, 9, 52, 0.11]],
  [20.1, [-4, 4.1, 20, 4, 2.5, 11, 45, -0.13], [-3, 2.1, 14, 4, 1.6, 11, 49, 0.016]],
  [25, [-11, 1.4, 10, 4, 1.5, 10, 46, 0.11], [-9, -1.2, 13.4, 4, 1, 9, 49, 0.022]],
  [30.1, [-26, 1.8, 4.6, -16, 0, 1.9, 43, 0.13], [-22, 1, 4.7, -13, -0.3, 1.2, 47, -0.055]],
  [33.08, [-10, 6.5, 17, -9, -1, 0.8, 45, -0.13], [-7, 2.4, 14, -7, -1, 1, 42, 0.021]],
  [37, [-4, 1.3, 10.4, 1, -1.8, 0, 44, 0.099], [5, -2.9, 17, 1, -1.8, 0, 48, -0.081]],
  [42.5, [13, 8, 23, 23, 1, 5, 49, -0.046], [15, 5, 14.37, 21.53, 2, 4.8, 44, 0.124]],
  [46.34, [-6, 11, 27, 6, 1, 1, 51, 0.132], [-12, 8, 17, 3, 1, 0, 55, -0.102]],
  [49, [-18, 1.5, 3, -5, 1, -4, 49, -0.087], [-20, 3, 1, -4, 1, -6, 45, 0.054]],
  [54.8, [-26, 3, -8, -37, 1.6, -16, 48, -0.123], [-28, 0.74, -10, -34, 1.6, -16, 46, 0.095]],
  [58.68, [-26, 5.3, 21, -14, 1.6, -16, 43, 0.112], [-18, 1.3, 14, 1, 1.6, -16, 44, -0.045]],
  [62, [-5, -1, -6.5, 8, 1.6, -16, 45, -0.08], [5, 6, -2, 11, 1.6, -16, 43, 0.064]],
  [65.96, [-43, 7.2, 24, -21, 4, 16, 44, 0.043], [-34, 6.4, 24, -10, 4, 14, 47, 0.111]],
  [71.48, [-7, 11, 34, 24, 0, 5, 42, 0.12], [5, 14.5, 40, 24, 1, 5, 46, -0.032]],
  [77, [8, 2, 16, 24, 2, 6, 49, -0.14], [1, -2, 34, 24, 0, 5, 52, 0.116]],
  [82.8, [49, 9, 18, 82, 0, -6, 44, 0.065], [71, 2, 1, 82, 0, -6, 44, -0.095]],
  [89, [62, 7, 15, 85, 0, -6, 44, -0.086], [69, 4, 18, 96, -1, -7, 48, 0.033]],
  [95, [105, 4.8, 8.5, 120, 2, -6, 42, 0.06], [110, 3.1, 4.35, 121, 2, -6, 43, -0.04]],
  [101, [97, 11, 25, 104, 1, -6, 48, -0.083], [86, -5, 24, 97, 2, -5, 51, 0.094]],
  [106.3, [100, 9, 31, 117, 5, 16, 41, 0.102], [116, 7, 30, 130, 5, 13, 44, -0.102]],
  [110.23, [143, 9.4, 27, 121, 6, 20, 46, 0.114], [136, 4, 31, 124, 5, 18, 51, -0.105]],
  [114.58, [99, 13, 51, 160, -0.1, 2, 51, 0.067], [114, 9, 47, 199, -8, -13, 53, -0.038]],
  [120.38, [71, 46, 45, 286, -25, -42, 63, 0.093], [26, 11, 47, 286, -21, -42, 54, -0.045]],
  [124.68, [174, 15, -21, 278, -19, -49, 66, 0.118], [116, -39, 7, 286, -28, -49, 61, 0.043]],
  [span, [-82, 69, 131, 264, -20, -38, 44, -0.067], [-129, 41, 138, 268, -23, -43, 47, 0.032]],
]

export function dolly(camera, t, orbit, followMissile) {
  const i = shots.findIndex((k) => t < k[0] || k[0] === span)
  const [end, a, b] = shots[i]
  const start = shots[i - 1]?.[0] || 0
  const u = (t - start) / (end - start)
  const k = 0.53 * u + 0.47 * smooth(u, 0, 1)
  const p = a.map((v, j) => v + (b[j] - v) * k)
  const target = V(p[3], p[4], p[5])
  const eye = camera.position.set(p[0], p[1], p[2])
  if (t >= 11 && t < 13.33) {
    const { eye: point, aim } = followMissile(Math.max(t, 11.12))
    const first = smooth(t, 11, 11.59)
    target.lerp(aim, first)
    eye.lerp(point, first)
  }
  const v = eye.sub(target)
  const aspect = camera.aspect
  // On a tall phone preserve the horizontal composition by opening the
  // lens. Pulling the dolly back through this fleet would enter a hull.
  const angle = Math.tan((p[6] * Math.PI) / 360)
  camera.fov = (Math.atan(Math.min(1.52, angle * Math.max(1, 1.46 / aspect))) * 360) / Math.PI
  if (orbit) {
    v.applyAxisAngle(V(0, 1, 0), orbit.yaw)
    const lateral = V(0, 1, 0).cross(v).normalize()
    const pitch = Math.asin(v.y / v.length())
    v.applyAxisAngle(lateral, -Math.max(-1.51 - pitch, Math.min(1.51 - pitch, orbit.pitch)))
    v.multiplyScalar(orbit.range)
  }
  camera.focus = v.length()
  if (i === 0) camera.focus *= 0.761
  if (i === 2) camera.focus *= 0.702
  eye.add(target)
  camera.up.set(0, 1, 0)
  camera.lookAt(target)
  camera.rotateZ(p[7])
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return i
}
