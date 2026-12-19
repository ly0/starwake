// Centre at first contact for the 88.993 m starter, 164° true,
// 1,200 m below the control light, across the aft cargo gallery.
const bearing = 16400
const yaw = bearing * Math.PI / 18000
export const x = Math.sin(yaw)
export const y = Math.cos(yaw)
export const inbound = km => ({
  X: -7.03140844 - km * x,
  Y: 12.548747442 - km * y,
  Z: -1.2,
  Face: [bearing, 0],
})
