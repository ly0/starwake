// SI vacuum light-time, evaluated from the unrounded separation.
// This is a length comparison, not a wall clock for a warp or gate jump.
// Constants: https://ssd.jpl.nasa.gov/astro_par.html
export const LIGHT_KM_S = 299792.458
export function lightTime(km) {
  if (!Number.isFinite(km) || km < 0) return '—'
  const t = km / LIGHT_KM_S
  if (t === 0) return '0 秒'
  if (t < 0.001) return +(t * 1e6).toFixed(2) + ' 微秒'
  if (t < 1) return +(t * 1e3).toFixed(1) + ' 毫秒'
  if (t < 59.995) return +t.toFixed(2) + ' 秒'
  const n = Math.round(t)
  if (n >= 365.25 * 86400) return +(t / (365.25 * 86400)).toFixed(3) + ' 年'
  const days = Math.floor(n / 86400),
    hours = Math.floor(n / 3600) % 24,
    minutes = Math.floor(n / 60) % 60
  if (days) return days + ' 天 ' + hours + ' 小时 ' + minutes + ' 分'
  return (hours ? hours + ' 小时 ' : '') + minutes + ' 分 ' + (n % 60) + ' 秒'
}
