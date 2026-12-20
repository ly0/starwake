// Fitting previews project values before the purchase. Flight status comes
// from the owner's live runs and the route receipt, never a local timeout.
export function fieldSettings(a, hull) {
  if (a?.role !== 'nullifier') return null
  const spec = a.stats
  const f = a.flight.flags
  const enhanced = hull === f.fleetFrame
  const base = enhanced ? 100 - f.fleetRelief : 100
  return {
    enhanced,
    range: (spec.rangePenalty * base) / 100,
    scan: (spec.scanPenalty * base) / 100,
    band: spec.dronePenalty,
    steps: (spec.cycleMS * (enhanced ? 100 + f.fleetSeconds : 100)) / 20000,
    cool: (spec.recastMS * base) / 20000,
  }
}
export const inFlight = (m) => ['align', 'spool', 'slip', 'cross'].includes(m.action)

export function fieldAdvice(m, spec, capacity, products) {
  const pending = m.systems?.runs?.find((q) => q.slot === spec.slot || (q.id >= 8117 && q.id <= 8120))
  const active =
    pending?.id === spec.device && pending.slot === spec.slot && !!pending.left && !pending.cold
  const prior = pending && fieldSettings(products?.articles?.[pending.id - 5000], m.class)
  const timers = prior || spec
  const held = m.waves?.held
  const applied = m.inbound?.screened
  const protectedRoute = applied || m.interdiction?.screened
  const consumed = pending && !active
  const low = (((m.energy || 0) + (m.cellFraction || 0)) * capacity) / 100 + 1e-6 < spec.draw
  const after = inFlight(m)
  const dist = active ? pending.left : consumed ? (pending.left || 0) + (pending.cool || 0) : 0
  const t = dist > 0 ? (dist / 5).toFixed(1) + ' s' : protectedRoute ? '已生效' : ''
  const pct = active
    ? pending.left / spec.steps
    : consumed
      ? 1 - dist / (pending.left > 0 ? timers.steps + timers.cool : timers.cool)
      : 0
  const mode = protectedRoute
    ? 'set'
    : after
      ? 'late'
      : active
        ? 'on'
        : consumed
          ? 'wait'
          : low
            ? 'low'
            : 'ready'
  let label = {
    ready: '启动反拦截器',
    low: '电容不足',
    set: '航线已保护',
    late: '航线已确定',
    on: '反拦截生效',
    wait: '反拦截冷却',
  }[mode]
  let text = protectedRoute
    ? consumed
      ? '装置冷却'
      : '保留原落点'
    : after
      ? '须先于起跳启动'
      : active
        ? '现在起跳'
        : consumed
          ? '恢复中'
          : spec.draw + ' GJ'
  if (held && !applied && !after) text = '单体干扰仍生效'
  if (held && active && !after) label = '仅免疫牵滞场'
  return { mode, label, text, t, pct, blocked: after || pending != null || low }
}

export function fieldStrip(root, s) {
  const m = s.self,
    b = s.brief?.batteries,
    x = b?.screen
  const slots = s.brief?.career?.equipment?.instruments?.[m?.class]
  if (!x || !m || m.docked || !s.scene || b.hull !== m.class || slots?.[x.slot] !== x.device) {
    root.hidden = true
    return
  }
  root.hidden = false
  const p = fieldAdvice(m, x, b.capacity, s.products)
  const put = (selector, t) => {
    const el = root.querySelector(selector)
    if (el.textContent !== t) el.textContent = t
  }
  put('b', p.label)
  put('small', p.text)
  put('output', p.t || x.steps / 5 + ' s')
  put('kbd', 'F' + (x.slot + 1))
  if (root.dataset.phase !== p.mode) root.dataset.phase = p.mode
  const key = x.device + '-' + x.slot + '-' + s.brief.career.equipment.order
  if (root.dataset.binding !== key) root.dataset.binding = key
  root.disabled = p.blocked
  root.style.setProperty('--fill', Math.max(0, Math.min(100, 100 * p.pct)).toFixed(2) + '%')
  const keyName = 'F' + (x.slot + 1)
  root.setAttribute('aria-keyshortcuts', keyName)
  const tip =
    '高槽 ' +
    (x.slot + 1) +
    ' · ' +
    x.draw +
    ' GJ · 生效 ' +
    x.steps / 5 +
    ' 秒 · 冷却 ' +
    x.cool / 5 +
    ' 秒。先启动，再下达滑跃或折航指令。只免疫区域牵滞。'
  if (root.title !== tip) root.title = tip
}
