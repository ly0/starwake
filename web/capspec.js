// Vehicles use pilot-class numbers. The life capsule has no deed, market
// key, fitting or bit in the 214-hull roster.
export const capsuleClass = 214
export const capsuleModel = 214
export const capsuleHull = Object.freeze({
  code: 'SP-01',
  name: '归鸟',
  family: '太空舱',
  group: '个人载具',
  role: '单人航行',
  length: 4,
  beam: 2.64,
  height: 2.66,
  radiusMM: 2000,
  speed: 150,
  armor: 306,
  shield: 63,
  hold: 0,
  slots: 0,
  sockets: 0,
  noLock: true,
  power: 1,
  mine: 0,
  damage: 0,
  scan: 0,
  range: 0,
  capital: 0,
  receiver: { signature: 25, resolution: 0, range: 0 },
  drive: { mass: 32000, inertia: 2, addition: 0, thrust: 0, bonus: 0 },
  lore: '六片护壳环绕独立的生命维持舱。只载驾驶员，可通过星门并停靠获准的空间站和城塞。',
})
export const capsuleFrame = Object.freeze({
  role: 'capsule',
  slots: [0, 0, 0, 0],
  cpu: 1,
  pg: 1,
  turrets: 0,
  launchers: 0,
  bay: 0,
  bandwidth: 0,
  size: 1,
  calibration: 0,
})
export function vehicleSpec(catalog, id) {
  return id === capsuleClass ? capsuleHull : catalog?.hulls[id]
}
export function vehicleFrame(catalog, id) {
  return id === capsuleClass ? capsuleFrame : catalog?.frames[id]
}
export const pilotingPod = (s) => s?.self?.class === capsuleClass
