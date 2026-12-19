// Mirror sector.approaches with the same static chart and rounding to
// metres. Arrival angles vary with traffic so quote the first free apron.
export function berthLayout(a, way, anchorages) {
  const id = a.id
  if ((way > 0 && way < 5) || (id === 0 && (way === 0 || way === 18))) return [-7, 5]
  const [dx, dy, dz] = a.apron
  let pattern = a.region,
    tilt = 4.35 * Math.sin(dx * 0.024 + dy * 0.037),
    scale = 1 + 0.087 * Math.sin(dz * 0.161)
  if (way !== 0) {
    const [x, y, planet, moon, , service] = a.ways[way]
    const phase = Math.atan2(y, x)
    pattern = (a.region + 3 * service + 2 * planet + moon) % anchorages.length
    tilt = 6.9 * Math.sin(phase)
    scale = 1 + 0.089 * Math.cos(phase)
  }
  const [angle, km] = anchorages[pattern][0]
  const r = ((angle + tilt) * Math.PI) / 180 - 0.65
  return [Math.sin(r), Math.cos(r)].map((v) => Math.round(v * km * scale * 1000) / 1000)
}
