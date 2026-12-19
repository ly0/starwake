// Use logarithmic focal length to give each doubling the same travel.
// Ratios, not pixels, survive a resized window or an interrupted move.
export function zoomDrive() {
  let request, last
  function clear() {
    request = last = null
  }
  function sample(time, key, stop, power, instant = false) {
    const pair = stop < 0 ? 1 : 0
    if (request?.key !== key || request?.stop !== stop) {
      const same = request?.key === key
      const start = same ? last.zoom : 1
      const mix = same ? last.mix : pair
      const octaves = Math.abs(Math.log2(power / start))
      const duration = instant
        ? 0
        : Math.min(1540, 260 + 100 * octaves + 140 * Math.abs(pair - mix))
      request = { key, stop, start, mix, time, duration }
    }
    const end =
      instant || !request.duration
        ? 1
        : Math.min(1, Math.max(0, (time - request.time) / request.duration))
    const q = end * end * (3 - 2 * end)
    const zoom =
      end === 1 ? power : Math.exp(Math.log(request.start) * (1 - q) + Math.log(power) * q)
    return (last = { zoom, mix: request.mix + (pair - request.mix) * q, moving: end < 1 })
  }
  return { clear, sample }
}
export function centredFrame(site, wide, sample, ordinary) {
  const target = sample.zoom * ordinary
  if (!wide) return { n: site.n, focal: target }
  const { gap, body, up, right, n } = wide
  const alpha = Math.atan(-wide.diskX / wide.focal)
  const delta = (gap - alpha) * (1 - sample.mix)
  const line = n.map((x, i) => x * Math.cos(delta) + right[i] * Math.sin(delta))
  const d = alpha + delta
  const pair =
    sample.mix > 0
      ? {
          ...wide,
          zoom: Math.round(sample.zoom),
          diskX: -Math.tan(d) * target,
          siteX: Math.tan(gap - d) * target,
          radius:
            (target * Math.sin(body.half)) / Math.sqrt(Math.cos(d) ** 2 - Math.sin(body.half) ** 2),
        }
      : null
  return { n: line, up, pair, focal: target }
}
