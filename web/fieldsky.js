// The two alternate watches belong only to planetary flight exercises.
// Rotate the subsolar meridian around the pole, keeping the latitude,
// map coordinates, terrain, controls and server survey unchanged.
export function exerciseSky(plan, light, pad = 0) {
  if (light !== 'dusk' && light !== 'night') return plan
  const { chart } = plan
  const [lat, lon] = chart.sites[pad].at
  const [tilt] = chart.sun
  const setting =
    (Math.sin(-Math.PI / 90) - Math.sin(lat) * Math.sin(tilt)) /
    Math.max(1e-6, Math.cos(lat) * Math.cos(tilt))
  const angle = light === 'dusk' ? Math.acos(Math.max(-1, Math.min(1, setting))) : Math.PI
  const hour = lon - angle
  const sun = [tilt, Math.atan2(Math.sin(hour), Math.cos(hour))]
  return { ...plan, chart: { ...chart, sun } }
}
