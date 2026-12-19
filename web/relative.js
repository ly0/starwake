import { difference } from './waketrack.js'
// Distances in km, elapsed in ms. A stationary landmark can use the
// instantaneous private velocity of this pilot. Other ships publish
// end velocity. Legacy tracks and scheduled traffic fall back to
// simultaneous position differences and a midpoint sight line. Taking
// the dot product with just one end of a chord would report fictitious
// closing speed in a circular orbit.
const fixedKinds = new Set(['station', 'gate', 'landmark', 'asteroid', 'beacon'])
export function components(x, y, z, vx, vy, vz) {
  const speed = Math.hypot(vx, vy, vz),
    range = Math.hypot(x, y, z)
  if (range < 0.001) return { speed }
  const radial = (vx * x + vy * y + vz * z) / range
  const cross = Math.hypot(y * vz - z * vy, z * vx - x * vz, x * vy - y * vx) / range
  return { speed, radial, cross, angular: cross / (range * 1000) }
}
export function encounter(e, me, old, before, dt, owner, hasWakes = false) {
  const x = e.x - me.x,
    y = e.y - me.y,
    z = (e.z || 0) - (me.z || 0)
  if (['cross', 'slip'].includes(me.action) || ['cross', 'slip'].includes(e.action)) return null
  const observed = difference(e, me, old, owner)
  if (observed) return components(x, y, z, ...observed)
  if (
    (fixedKinds.has(e.kind) || (hasWakes && e.kind === 'player' && !e.docked)) &&
    owner?.id === me.id &&
    owner.helm?.motion &&
    me.action === owner.action
  ) {
    const v = owner.helm.motion
    return components(x, y, z, -v[0] * 0.001, -v[1] * 0.001, -v[2] * 0.001)
  }
  if (
    !old ||
    !before ||
    dt <= 0 ||
    old.action === 'slip' ||
    before.action === 'slip' ||
    old.action === 'cross' ||
    before.action === 'cross'
  )
    return null
  const dx = x - (old.x - before.x),
    dy = y - (old.y - before.y),
    dz = z - ((old.z || 0) - (before.z || 0))
  const k = 1e6 / dt
  return components(x - dx * 0.5, y - dy * 0.5, z - dz * 0.5, dx * k, dy * k, dz * k)
}

export const motionFields = [
  ['speed', '速度', '相对速度', '三维相对速度的大小', 'm/s'],
  ['driveSpeed', '航速', '目标航速', '目标相对航区的实际航速', 'm/s'],
  ['speedChange', '变速', '航速变化率', '正值提速，负值减速', 'm/s²'],
  ['radial', '径向', '径向速度', '负值接近，正值远离', 'm/s'],
  ['cross', '横向', '横向速度', '垂直于视线的相对速度', 'm/s'],
  ['angular', '角速', '角速度', '横向速度除以目标距离', 'rad/s'],
]
const fields = motionFields
export function rate(sample, mode) {
  const v = sample?.[mode]
  if (!Number.isFinite(v)) return '—'
  if (mode === 'angular') return v < 10 ? v.toFixed(3) : v.toFixed(v >= 100 ? 1 : 2)
  const n = Math.round(v)
  return ((mode === 'radial' || mode === 'speedChange') && n > 0 ? '+' : '') + n
}
export function motionColumn(refresh, { signal, heading = document.getElementById('motion-column'), suffix = '', rate: preferred, onRate } = {}) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.id = 'rate-select' + suffix
  btn.className = 'rate-select'
  btn.setAttribute('aria-controls', 'rate-menu' + suffix)
  btn.setAttribute('aria-expanded', 'false')
  heading.replaceChildren(btn)
  const menu = document.createElement('section')
  menu.id = 'rate-menu' + suffix
  menu.className = 'rate-menu'
  menu.hidden = true
  menu.setAttribute('role', 'group')
  menu.setAttribute('aria-label', '本地速度列')
  menu.innerHTML =
    '<header>本地速度列</header>' +
    fields
      .map(
        ([id, , name, desc, unit]) =>
          `<button type="button" data-rate="${id}"><b>${name}</b><small>${desc}</small><i>${unit}</i></button>`,
      )
      .join('')
  document.body.append(menu)
  let field = fields.find((v) => v[0] === (preferred ?? localStorage.swRate)) || fields[0]
  const options = [...menu.querySelectorAll('button')]
  function hide(focus = false) {
    if (menu.hidden) return false
    btn.setAttribute('aria-expanded', 'false')
    menu.hidden = true
    if (focus) btn.focus({ preventScroll: true })
    return true
  }
  function position() {
    if (menu.hidden) return
    const rect = btn.getBoundingClientRect()
    if (!rect.width || rect.bottom < 0) return hide()
    menu.style.right = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, innerWidth - rect.right)) + 'px'
    menu.style.top = Math.max(8, Math.min(innerHeight - menu.offsetHeight - 8, rect.bottom + 5)) + 'px'
  }
  btn.onclick = () => {
    if (hide()) return
    for (const opt of options) opt.setAttribute('aria-pressed', String(opt.dataset.rate === field[0]))
    menu.hidden = false
    btn.setAttribute('aria-expanded', 'true')
    position()
    options[fields.indexOf(field)].focus({ preventScroll: true })
  }
  menu.onclick = (event) => {
    const selection = event.target.closest('[data-rate]')
    if (!selection) return
    field = fields.find((f) => f[0] === selection.dataset.rate)
    if (onRate) onRate(field[0])
    else localStorage.swRate = field[0]
    hide(true)
    refresh()
  }
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !heading.contains(e.target)) hide()
    },
    { capture: true, signal },
  )
  window.addEventListener('resize', position, { signal })
  document.addEventListener('focusin', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) hide()
  }, { signal })
  signal?.addEventListener('abort', () => menu.remove(), { once: true })
  menu.onkeydown = (e) => {
    const delta = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (delta) {
      e.preventDefault()
      const i = options.indexOf(document.activeElement)
      options[(i + delta + options.length) % options.length].focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      hide(true)
    }
    e.stopPropagation()
  }
  function title(minerals, far) {
    const [id, short, name, desc, unit] = field
    if (minerals) hide()
    const label = minerals ? '储量/用时' : far ? short + '/用时' : id === 'speed' ? unit : short
    if (btn.textContent !== label || btn.disabled !== minerals) {
      btn.textContent = label
      const help = minerals
        ? '本地矿脉为储量，远处矿带为预计折航用时 (s)'
        : name + ' (' + unit + ') · ' + desc + (far ? '。远处为预计折航用时 (s)' : '') + '。点击切换'
      heading.title = help
      btn.setAttribute('aria-label', help)
      btn.disabled = minerals
    }
    return unit
  }
  return {
    title,
    value: (e) => rate(field[0] === 'driveSpeed' || field[0] === 'speedChange' ? e : e.vector, field[0]),
    note: () => field[2] + ' (' + field[4] + ') · ' + field[3],
  }
}
