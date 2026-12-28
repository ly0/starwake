// Alternate watches belong only to planetary flight exercises.
// Rotate the subsolar meridian around the pole, keeping the latitude,
// map coordinates, terrain, controls and server survey unchanged.
export function exerciseSky(plan, light, pad = 0) {
  if (light !== 'dawn' && light !== 'dusk' && light !== 'night') return plan
  const { chart } = plan
  const [lat, lon] = chart.sites[pad].at
  const [tilt] = chart.sun
  // 7 degrees above the eastern horizon puts the low sun just over
  // the ridge at the cable yard. A polar site may only reach culmination.
  const dawn = light === 'dawn'
  const elevation = ((dawn ? 7 : -2) * Math.PI) / 180
  const setting =
    (Math.sin(elevation) - Math.sin(lat) * Math.sin(tilt)) /
    Math.max(1e-6, Math.cos(lat) * Math.cos(tilt))
  const angle = light === 'night' ? Math.PI : Math.acos(Math.max(-1, Math.min(1, setting)))
  const hour = dawn ? lon + angle : lon - angle
  const sun = [tilt, Math.atan2(Math.sin(hour), Math.cos(hour))]
  return { ...plan, chart: { ...chart, sun } }
}
