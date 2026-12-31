import * as T from 'three'
import { hull } from '../hulls.js'
import { V, dice, smooth, altar } from './course.js'

// Timetabled combatants in the exhibition. Each group uses the same hull
// lengths, fitted armour, windows and engines as the flight renderer.
export const classLength = new Map([
  [70, 0.388],
  [95, 0.471],
  [112, 0.773],
  [130, 1.71],
  [170, 3.47],
  [186, 3.59],
  [202, 8.15],
  [206, 13.68],
  [210, 14.24],
  [213, 17.46],
])

// Calibrated exit planes on the six principal hulls. Local coordinates
// are fractions of hull length. The emitter and target tracks below
// use these same dimensions.
export const optics = {
  beam: { x: 0.46, y: -0.0114, bore: 0.018, radius: 14.1, hue: 0xff6431 },
  lance: { x: 0.508, y: 0.048, bore: 0.015, radius: 13.6, hue: 0x62ccff },
  cone: { x: 0.508, y: 0.048, bore: 0.015, radius: 13.6, hue: 0xff883e },
  pulse: { x: 0.268, y: -0.00897, bore: 0.01, radius: 24.1, hue: 0x648aff },
  spool: { x: 0.268, y: -0.00897, bore: 0.01, radius: 24.1, hue: 0xff4836 },
  end: { x: 0.513, y: 0, bore: 0.018, radius: 14.15, hue: 0xbb90ff },
}
const axialPort = (id, size, side = 1) => {
  const { x, y } = optics[id]
  return V(x * side, y).multiplyScalar(classLength.get(size))
}

export const frontLine = [
  V(-4, 2, 7),
  V(1, 2.4, 3),
  V(3, 1, -2),
  V(0.5, 0.1, -7),
  V(-5, -0.34, -11),
  V(-11, 0.1, -9),
]
export const column = [V(-3, 1.6, -16), V(5, 1.6, -16), V(11, 1.6, -16), V(19, 1.6, -16)]
export const emitter = V(119, 2, -6)
export const focus = V(62, 2, -6)
// The pressure front and the delayed break-up have one speed and axis.
export const fanReach = emitter.distanceTo(focus)
export const fanSpeed = fanReach * 0.19
export const patrols = Array.from({ length: 12 }, (_, i) => {
  const f = (37 - 6 * (i % 5)) / 57
  const r = f * (10 + 12 * dice(i + 91))
  return emitter
    .clone()
    .lerp(focus, f)
    .add(V(0, r * Math.cos(i * 2.4), r * Math.sin(i * 2.4)))
})
export const volleyTargets = [V(4, 3.8, 15), V(5, 1.86, 12), V(4.1, 0.1, 8), V(6.5, -2.3, 4)]
export const carrier = V(-28.1, 1.3, 8)
export const flankingRacks = [
  V(-27.21, 4.93, 1.26),
  V(-31.7, -2.34, 11),
  V(-25.3, 4.47, 15.7),
  V(-21.5, -3.72, 6.1),
]
export const intercept = V(80, 0, -6)
export const anchor = V(1, -1.8, 0)
export const dread = V(-22, 0.25, 2)
export const thunder = V(-39, 1.6 - optics.lance.y * classLength.get(206), -16)
export const origin = thunder.clone().add(axialPort('lance', 206))
export const contactTime = (p) => 55.5 + p.distanceTo(origin) / 42
export const blade = V(-33, 4.8, 19)
export const siege = V(118, 6, 20)
export const siegeAttitude = new T.Quaternion().setFromUnitVectors(V(1), altar.clone().sub(siege).normalize())
export const suppressor = intercept.clone().sub(axialPort('pulse', 170))
export const fanShip = emitter.clone().sub(axialPort('cone', 206, -1))

export async function flotilla(scene) {
  const ships = new Map(),
    loads = []
  function add(id, code, p, side = 1, high = false, death = Infinity, run) {
    const solid = hull(code, true, { flight: true })
    const size = classLength.get(code)
    loads.push(
      solid.userData.detail.then((ok) => {
        if (!ok) throw Error('舰体资源载入失败')
        if (high)
          return solid.userData.inspect().then((ready) => {
            if (!ready) throw Error('舰体精细模型载入失败')
          })
      }),
    )
    const obj = new T.Group()
    obj.name = id
    obj.scale.setScalar(size)
    obj.position.copy(p)
    obj.rotation.order = 'YZX'
    obj.rotation.y = side > 0 ? 0 : Math.PI
    solid.scale.setScalar(0.1)
    obj.add(solid)
    obj.userData.solid = solid
    scene.add(obj)
    const actor = {
      model: code,
      obj,
      size,
      high,
      death,
      side,
      run,
      start: p,
      fixed: true,
      exhaust: [0.71, 0, 0],
      prior: { kind: side === 1 ? 'guard' : 'pirate', wake: [side * 2200, 0, 0, 1], action: 'attack' },
    }
    ships.set(id, actor)
    return actor
  }
  add('lance', 206, thunder, 1, true)
  add('beam', 210, blade, 1, true)
  add('spool', 170, dread, 1, true)
  add('mark', 202, anchor, -1, true, 33.18)
  add('salvo', 202, carrier, 1, true)
  for (const [i, p] of flankingRacks.entries()) add('tube' + i, 186, p, 1, true)
  add('pulse', 170, suppressor, 1, true)
  add('cone', 206, fanShip, -1, true)
  const flagship = add('end', 213, siege, 1, true)
  flagship.obj.quaternion.copy(siegeAttitude)
  for (const [i, p] of volleyTargets.entries()) add('screen' + i, 186, p, -1, true, 24.7 + i * 0.32)
  for (const [i, p] of frontLine.entries())
    add('arc' + i, i % 2 ? 130 : 170, p, 1, i % 2 === 0, 43.28 + i * 0.336)
  for (const [i, p] of column.entries())
    add('column' + i, i % 2 ? 170 : 186, p, -1, i % 2 === 1, contactTime(p))
  for (const [i, p] of patrols.entries())
    add('guard' + i, [130, 170, 186][i % 3], p, -1, i === 2, 94 + (emitter.x - p.x) / fanSpeed)
  for (let i = 0; i < 48; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const p = V(-7 - side * (13 + dice(i + 41) * 13), (dice(i + 330) - 0.5) * 19, (dice(i + 713) - 0.5) * 39)
    const code = [70, 95, 112, 130, 170, 112, 95][i % 7]
    add('flank' + i, code, p, side, false, Infinity, (o, t) => {
      o.position.copy(p)
      o.position.x += side * (t * 0.213 + 1.37 * Math.sin(t * 0.095 + i))
      o.position.z += Math.sin(t * 0.16 + i) * 1.03
      o.rotation.x = 0.21 * Math.sin(t * 0.25 + i)
    })
  }
  // Fast escorts pass below the lenses at actual scale.
  for (let i = 0; i < 12; i++) {
    const p = V(-50 - i * 0.91, 3.2 + Math.sin(i * 1.31) * 1.8, -10 + (i % 5) * 0.96)
    add('escort' + i, i % 3 ? 70 : 112, p, 1, i < 2, Infinity, (o, t) => {
      o.position.copy(p)
      o.position.x += 3.1 * t
      o.position.y += 0.3 * Math.sin(0.75 * t + i)
      o.position.z += 0.53 * t
      o.rotation.y = -0.17
      o.rotation.x = 0.31 * Math.sin(0.76 * t + i)
    })
  }
  for (let i = 0; i < 11; i++) {
    const p = V(128 + 23 * dice(i + 70), 1 + 21 * (dice(i + 87) - 0.5), -4 + 42 * (dice(i + 219) - 0.5))
    add('wing' + i, [170, 186, 130, 202][i % 4], p, 1, false, Infinity, (o, t) => {
      o.position.copy(p)
      o.position.x += (t - 105) * 0.45
      o.position.z -= (t - 105) * 0.12
      o.position.y += i % 2 ? 8 : -9
      o.rotation.y = 0.26
    })
  }
  await Promise.all(loads)
  return {
    ships,
    pose(t, camera, simple) {
      for (const [id, a] of ships) {
        const o = a.obj
        const time = Math.min(t, a.death)
        a.run?.(o, time)
        o.visible = t < a.death
        if (o.visible) {
          const arrive = 83 + o.position.distanceTo(intercept) / 10.18
          const cut = id.startsWith('guard') ? smooth(t, arrive, arrive + 0.22) : 0
          const power = (0.45 + 0.17 * Math.sin(t * 0.78 + o.position.x)) * (1 - cut)
          a.exhaust[0] = power
          const skin = o.userData.solid.userData
          if (a.high) {
            const near =
              a.rack ||
              !simple ||
              a.size * camera.projectionMatrix.elements[5] > 0.19 * o.position.distanceTo(camera.position)
            if (near && !skin.detailed()) skin.inspect()
            else if (!near && skin.detailed()) skin.standOff()
          }
          skin.showExhaust(cut < 0.995)
          skin.animate(t, power, 0)
        }
      }
    },
  }
}
