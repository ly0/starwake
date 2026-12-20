// Fitting previews project values before the purchase. Flight status comes
// from the owner's live runs and the route receipt, never a local timeout.
export function fieldSettings(a, hull) {
  if (a?.role !== 'nullifier' && a?.role !== 'stabilizer') return null
  const spec = a.stats
  const f = a.flight.flags
  const enhanced = a.role === 'nullifier' && hull === f.fleetFrame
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

function counterClock(m, spec, capacity, products, role) {
  const pending = m.systems?.runs?.find(
    (q) =>
      q.slot === spec.slot ||
      products?.articles?.[q.id - 5000]?.role === role ||
      (role === 'nullifier' ? q.id >= 8117 && q.id <= 8120 : q.id >= 8121 && q.id <= 8128),
  )
  const active =
    pending?.id === spec.device && pending.slot === spec.slot && !!pending.left && !pending.cold
  const prior = pending && fieldSettings(products?.articles?.[pending.id - 5000], m.class)
  const timers = prior || spec
  const consumed = pending && !active
  const low = (((m.energy || 0) + (m.cellFraction || 0)) * capacity) / 100 + 1e-6 < spec.draw
  const dist = active ? pending.left : consumed ? (pending.left || 0) + (pending.cool || 0) : 0
  const t = dist > 0 ? (dist / 5).toFixed(1) + ' s' : ''
  const pct = active
    ? pending.left / spec.steps
    : consumed
      ? 1 - dist / (pending.left > 0 ? timers.steps + timers.cool : timers.cool)
      : 0
  return { active, consumed, low, t, pct, ready: !pending && !low }
}
export function fieldAdvice(m, spec, capacity, products) {
  const time = counterClock(m, spec, capacity, products, 'nullifier')
  const { active, consumed, low, pct } = time
  const held = m.waves?.held
  const applied = m.inbound?.screened
  const protectedRoute = applied || m.interdiction?.screened
  const after = inFlight(m) || m.slingMS > 0
  const t = time.t || (protectedRoute ? '已生效' : '')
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
  return { mode, label, text, t, pct, blocked: after || !time.ready }
}

export function coreAdvice(m, spec, capacity, products, base = 0) {
  const time = counterClock(m, spec, capacity, products, 'stabilizer')
  const { active, consumed, low, pct, t } = time
  // Engine suppression and area interception do not use this point contest.
  const w = m.waves
  const points = w?.points || 0
  const core = w?.core ?? base
  const delta = points - core
  const late = ['spool', 'slip', 'cross'].includes(m.action) || m.slingMS > 0
  const mode = active ? 'on' : consumed ? 'wait' : late ? 'late' : low ? 'low' : 'ready'
  const label = { ready: '稳芯 +2', on: '稳芯生效', wait: '稳芯冷却', late: '航行中', low: '电容不足' }[
    mode
  ]
  if(w?.focus)return {mode,label,text:'聚焦 ∞ / 稳定 '+core,t,pct,tip:'聚焦脚本不参与点数抵消。使对方失锁或驶出其作用范围才可解除。',held:true,blocked:late||!time.ready}
  const text = points
    ? '干扰 ' + points + ' / 稳定 ' + core
    : active
      ? '核心 ' + core + ' 点'
      : consumed
        ? '恢复中'
        : late
          ? '已过启动时机'
          : spec.draw + ' GJ'
  const tip = points
    ? delta > 0
      ? '还差 ' +
        delta +
        ' 点。' +
        (time.ready && !late ? (delta > 2 ? '启动后仍受阻。' : '稳芯可抵消当前点数。') : '')
      : '当前干扰已抵消。'
    : ''
  return { mode, label, text, t, pct, tip, held: delta > 0, blocked: late || !time.ready }
}

export function fieldStrip(root, s, core = false) {
  const m = s.self,
    b = s.brief?.batteries,
    x = core ? b?.stabilizer : b?.screen
  const slots = s.brief?.career?.equipment?.instruments?.[m?.class || 0]
  if (!x || !m || m.docked || !s.scene || b.hull !== (m.class || 0) || slots?.[x.slot] !== x.device) {
    root.hidden = true
    return
  }
  root.hidden = false
  const p = core
    ? coreAdvice(m, x, b.capacity, s.products, b.stability)
    : fieldAdvice(m, x, b.capacity, s.products)
  if (core) root.toggleAttribute('data-held', p.held)
  const put = (selector, t) => {
    const el = root.querySelector(selector)
    if (el.textContent !== t) el.textContent = t
  }
  put('b', p.label)
  put('small', p.text)
  put('output', p.t || x.steps / 5 + ' s')
  const keyName = (core ? 'Ctrl+F' : 'F') + ((x.slot % 8) + 1)
  put('kbd', keyName)
  if (root.dataset.phase !== p.mode) root.dataset.phase = p.mode
  const key = x.device + '-' + x.slot + '-' + s.brief.career.equipment.order
  if (root.dataset.binding !== key) root.dataset.binding = key
  root.disabled = p.blocked
  root.style.setProperty('--fill', Math.max(0, Math.min(100, 100 * p.pct)).toFixed(2) + '%')
  const shortcut = keyName.replace('Ctrl', 'Control')
  if (root.getAttribute('aria-keyshortcuts') !== shortcut)
    root.setAttribute('aria-keyshortcuts', shortcut)
  const tip =
    (core ? '低槽 ' : '高槽 ') +
    ((x.slot % 8) + 1) +
    ' · ' +
    x.draw +
    ' GJ · 生效 ' +
    x.steps / 5 +
    ' 秒 · 冷却 ' +
    x.cool / 5 +
    ' 秒。' +
    (core
      ? p.tip +
        '核心稳定值 +2，单体干扰不高于稳定值时可抵消。扰频对推进的压制及区域牵滞仍在。若航程已取消，请重新起跳。'
      : '先启动，再下达滑跃或折航指令。只免疫区域牵滞。')
  if (root.title !== tip) root.title = tip
}
