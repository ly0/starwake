import { followVolley } from './singularity.js'
import { V, smooth, span, ringAngle, port, fortress } from './course.js'
import { blade, classLength, dread, fanShip, siege, siegeAttitude, suppressor, thunder } from './ships.js'

// Anchor the tracking shots in the structure frame, not in screen
// space. Along the damaged spoke +X points towards the berth.
const radial = (x, y, z) =>
  V(x, y, z)
    .applyAxisAngle(V(0, 0, 1), (14 * Math.PI) / 12)
    .applyQuaternion(ringAngle)
    .add(port)
const gate = (x, y, z) => fortress(x, z, -y)
const lens = (frame, x, y, z, a, b, c, fov, roll) => [
  ...frame(x, y, z).toArray(),
  ...frame(a, b, c).toArray(),
  fov,
  roll,
]

// Track along the fixed armour, keeping the optical train and its
// surrounding structure in the same shot. Coordinates are hull lengths.
const aboard = (centre, model, rotation) => (x, y, z) => {
  const local = V(x, y, z).multiplyScalar(classLength.get(model))
  if (rotation) local.applyQuaternion(rotation)
  return local.add(centre)
}
const forks = aboard(dread, 170)
const pulse = aboard(suppressor, 170)
const lance = aboard(thunder, 206)
const keel = aboard(blade, 210)
const fan = (x, y, z) => V(-x, y, -z).multiplyScalar(classLength.get(206)).add(fanShip)
const crown = aboard(siege, 213, siegeAttitude)

// Eye, aim, vertical field and horizon roll. No object changes scale
// across the cuts. All positions are kilometres in the same orbit.
const shots = [
  [5.4, [-56, 4.1, -5.4, -30, 1, -11.4, 46, 0.047], [-43, 4.24, -9.7, -26, 1, -12.6, 47, -0.055]],
  [10, [-22, 9, 28, -14, 1, -3, 43, -0.056], [-14, 4, 25, -7, 1, 1, 51, 0.071]],
  [13.33, [-25.9, 2.8, 9.7, -21, 1.33, 8, 48, -0.18], [-17, 2, 6, 1, 1.9, 11, 51, 0.126]],
  [15.9, [-15.26, 8.61, 26, -14, 1, 9, 49, -0.095], [-3.32, 5.82, 21, -4, 1, 9, 52, 0.11]],
  [20.1, [-4, 4.1, 20, 4, 2.5, 11, 45, -0.13], [-3, 2.1, 14, 4, 1.6, 11, 49, 0.016]],
  [25, [-11, 1.4, 10, 4, 1.5, 10, 46, 0.11], [-9, -1.2, 13.4, 4, 1, 9, 49, 0.022]],
  [
    27.44,
    lens(forks, 0.486, -0.051, 0.085, 0.262, -0.009, 0, 34, 0.097),
    lens(forks, 0.409, -0.118, 0.127, 0.298, -0.009, 0, 33, -0.063),
  ],
  [30.1, [-23.67, 1.55, 5.3, -14.67, 0, 1.3, 43, 0.064], [-22, 1, 4.7, -13, -0.3, 1.2, 47, -0.055]],
  [33.08, [-10, 6.5, 17, -9, -1, 0.8, 45, -0.13], [-7, 2.4, 14, -7, -1, 1, 42, 0.021]],
  [37, [-4, 1.3, 10.4, 1, -1.8, 0, 44, 0.099], [5, -2.9, 17, 1, -1.8, 0, 48, -0.081]],
  [42.5, [13, 8, 23, 23, 1, 5, 49, -0.046], [15, 5, 14.37, 21.53, 2, 4.8, 44, 0.124]],
  [46.34, [-6, 11, 27, 6, 1, 1, 51, 0.132], [-12, 8, 17, 3, 1, 0, 55, -0.102]],
  [49, [-18, 1.5, 3, -5, 1, -4, 49, -0.087], [-20, 3, 1, -4, 1, -6, 45, 0.054]],
  [53.74, [-26, 3, -8, -37, 1.6, -16, 48, -0.123], [-28, 0.74, -10, -34, 1.6, -16, 46, 0.095]],
  [
    55.94,
    lens(lance, 0.673, 0.071, 0.186, 0.439, 0.048, 0, 36, 0.043),
    lens(lance, 0.569, 0.025, 0.125, 0.509, 0.041, 0, 39, -0.117),
  ],
  [58.68, [-26, 5.3, 21, -14, 1.6, -16, 43, 0.112], [-18, 1.3, 14, 1, 1.6, -16, 44, -0.045]],
  [62, [-5, -1, -6.5, 8, 1.6, -16, 45, -0.08], [5, 6, -2, 11, 1.6, -16, 43, 0.064]],
  [63.51, [-44, 8, 27, -21, 4, 15, 44, 0.063], [-33, 6.87, 25.51, -14, 3.61, 14.74, 47, 0.104]],
  [
    65.04,
    lens(keel, 0.628, -0.103, 0.044, 0.432, -0.011, 0, 29, -0.108),
    lens(keel, 0.564, -0.067, 0.091, 0.447, -0.013, 0, 32, 0.064),
  ],
  [
    66.13,
    [-32.4, 6.28, 26.21, -16.84, 2.4, 16.21, 46, -0.042],
    [-31.49, 3.92, 24.31, -16.08, 2.38, 16.39, 43, 0.048],
  ],
  [
    67.98,
    [13.95, 1.671, 10.92, 14.86, -2.25, 5.41, 39, 0.083],
    [18.86, 4.1, 12.63, 20.786, 0.22, 5.24, 42, -0.122],
  ],
  [
    70.32,
    lens(radial, 7.31, 5.51, 3.13, 3.07, 0, 0.776, 41, 0.033),
    lens(radial, 8.36, 5.04, 3.16, 4.61, 0, 0.649, 45, -0.013),
  ],
  [
    74.75,
    lens(radial, 14.31, 4.96, 5.28, 7.47, 0, 0.48, 39, 0.063),
    lens(radial, 13.19, 3.544, 4.338, 10.17, -0.13, 0.13, 47, -0.031),
  ],
  [
    77,
    lens(radial, 13.774, 17.471, 7.31, 5.62, 0, 0.81, 43, 0.089),
    lens(radial, 9.9, 21.17, 9.182, 4.436, 0, 1.202, 44, 0.043),
  ],
  [80.43, [49, 9, 18, 82, 0, -6, 44, 0.065], [71, 2, 1, 82, 0, -6, 44, -0.095]],
  [
    83.04,
    lens(pulse, 0.638, -0.048, -0.231, 0.241, -0.01, 0, 35, -0.123),
    lens(pulse, 0.568, 0.011, -0.047, 0.261, -0.009, 0, 25, 0.083),
  ],
  [89, [62, 7, 15, 85, 0, -6, 44, -0.086], [69, 4, 18, 96, -1, -7, 48, 0.033]],
  [
    94.31,
    lens(fan, 0.797, 0.221, -0.285, 0.303, 0.041, 0, 39, 0.073),
    lens(fan, 0.646, 0.028, -0.172, 0.475, 0.048, 0, 37, -0.044),
  ],
  [101, [97, 11, 25, 104, 1, -6, 48, -0.083], [86, -5, 24, 97, 2, -5, 51, 0.094]],
  [
    103.16,
    lens(crown, 0.567, 0.028, 0.059, 0.502, 0.001, 0, 35, 0.076),
    lens(crown, 0.689, 0.065, 0.178, 0.578, 0.008, 0, 43, -0.082),
  ],
  [108.1, [125, 5, 11, 160, -1, 9, 49, 0.11], [180, -5, 22, 199, -8, 2, 54, -0.07]],
  [110.93, [149, -3, 19, 224, -30, -20, 54, 0.12], [177, -8, 13, 242, -38, -26, 51, -0.08]],
  [114.58, [99, 13, 51, 160, -0.1, 2, 51, 0.067], [114, 9, 47, 199, -8, -13, 53, -0.038]],
  [
    119.12,
    lens(gate, -36.31, -60.83, -33.491, -1.9, -30, -29, 45, -0.097),
    lens(gate, -31.44, -65.13, -21.711, -0.7, -29, -29, 49, 0.017),
  ],
  [
    125.71,
    lens(gate, 34.438, -65.76, -16.17, 0, -27, -29, 47, 0.058),
    lens(gate, 26.31, -79.22, -26.88, 1.3, -24, -29, 43, -0.047),
  ],
  [
    span,
    lens(gate, 6.771, -114.61, -25, 0, -19, -27, 53, -0.059),
    lens(gate, 28.81, -151.61, 6.71, 0, -12, -19, 59, 0.024),
  ],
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
  const final = t >= 103.16 && t < 108.1
  if (final || (t >= 10 && t < 13.33)) {
    const { eye: point, aim } = final ? followVolley(t) : followMissile(t)
    target.copy(aim)
    eye.copy(point)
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
  if (i === 2) camera.focus *= 0.813
  eye.add(target)
  camera.up.set(0, 1, 0)
  camera.lookAt(target)
  camera.rotateZ(p[7])
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return i
}
