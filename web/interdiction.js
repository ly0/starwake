const distance = (n) =>
  Math.abs(n) < 1000 ? Math.abs(n) + ' m' : (Math.abs(n) * 0.001).toFixed(2) + ' km'
export function diverted(v) {
  return v.shift === 0 ? '场界与落点重合' : (v.shift < 0 ? '提前截停 ' : '越点牵引 ') + distance(v.shift)
}

export function netPanel(root, s) {
  const m = s.self
  const v = m?.interdiction
  const wake=v&&s.scene?.hazards?.find(h=>h.shape==='rippleField'&&h.sender===v.source)
  const field = wake?{ship:wake.sender,kind:wake.shape,left:wake.remain,radius:wake.radius}:v && s.scene?.fields?.reduce((best,q) =>
    (q.kind === 'interdiction' || q.kind === 'movingField') && q.ship === v.source &&
    (!best || q.radius > best.radius) ? q : best, null)
  const own=field&&field.ship===s.id
  const obj = wake?{name:'跃迁封锁场'}:field && (own ? m : s.entities.find((e) => e.id === field.ship))
  // A scene and its owner can change in adjacent messages at a gate.
  // Wait for both records. Always use the server decision at the rim.
  if (!obj || m.docked || m.action === 'cross' || m.action === 'slip') {
    root.hidden = true
    return
  }
  root.hidden = false
  const blocked = v.depth > 0 && !v.immune
  const outer = v.depth === 0
  const mode = v.immune ? 'immune' : blocked ? 'held' : 'near'
  const caption = own?'随舰场':v.immune ? '牵滞免疫' : outer ? '牵滞场外' : '牵滞中'
  const count = v.depth > 1 ? ' ×' + v.depth : ''
  const edge = outer ? '距场界' : v.depth > 1 ? '最深处' : '场内'
  const description = outer
    ? '当前位于场外'
    : v.depth > 1
      ? '同时位于 ' + v.depth + ' 个场内，显示穿入最深的场'
      : '位于场界以内'
  const radius = (field.radius / 1000).toLocaleString('zh-CN', { maximumFractionDigits: 3 })
  const moving = field.kind === 'movingField'
  const lifespan = (wake || moving || obj.kind === 'fieldProbe') && field.left ? Math.ceil(field.left / 5) + ' s' : ''
  const title =
    (lifespan ? (moving ? '随舰场本轮剩余 ' : wake?'跃迁封锁剩余 ':'探针剩余 ') + lifespan + '。' : '') +
    description +
    '。半径 ' +
    radius +
    ' km，从发生器中心量起。' +
    (v.immune
      ? '免疫区域牵滞，仍可能被单体干扰。'
      : outer
        ? '场界可能改变滑跃或折航的落点。'
        : own?'场随本舰移动，停止发生器后方可离场。':'不能起跳。可以用常规推力驶出。')
  const select = root.querySelector('[data-act="fieldSource"]')
  select.title = (own?'本舰发生器':wake?'固定跃迁封锁场':'选中 '+obj.name) + ' · ' + title
  select.disabled=!!own||!!wake
  select.setAttribute('aria-label', select.title)
  select.setAttribute('aria-pressed', String(v.source === s.selected))
  if (root.dataset.mode !== mode) root.dataset.mode = mode
  const label = root.querySelector('strong')
  if (label.textContent !== caption + count) label.textContent = caption + count
  const size = root.querySelector('[data-radius]')
  size.textContent = 'R ' + radius + ' km' + (lifespan ? ' · ' + lifespan : '')
  const meter = root.querySelector('output')
  meter.textContent = edge + ' ' + distance(v.margin)
  meter.title = title
  const leave = root.querySelector('[data-act="leaveField"]')
  leave.hidden = !blocked||!!own
  const dot = root.querySelector('[data-radial]')
  const ratio = Math.max(0, 1 + v.margin / field.radius)
  const fraction = ratio > 1 ? 1 + 0.45 * (1 - 1 / ratio) : ratio
  dot.setAttribute('cx', String(13 + 10 * fraction))
  dot.setAttribute('cy', String(16 - 6 * fraction))
  root.dataset.source = field.ship
}
