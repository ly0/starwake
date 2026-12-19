// Centre at first contact for the 88.993 m starter, 164° true,
// 1,200 m below the control light. The old track is now above the lip.
const bearing = 16400
const yaw = bearing * Math.PI / 18000
export const x = Math.sin(yaw)
export const y = Math.cos(yaw)
export const inbound = km => ({
  X: -8.224805 - km * x,
  Y: 9.271402 - km * y,
  Z: -1.2,
  Face: [bearing, 0],
})
