import { dist, icon } from './icons.js'

// The beam is public. Authorization, repair eligibility and denial reasons
// arrive in the private record only, never inferred from the flight path.
export function shelter(s, id) {
  const beam = s.scene?.tethers?.[id]
  return beam?.departure ? '离港保护' : beam?.guard ? '跳跃保护' : beam?.source ? '城塞系留' : ''
}

const denials = {
  access: ['无权系留', '需要这座城塞的停靠权限。'],
  offline: ['系留离线', '城塞仍在准备、解除锚定或已废弃。'],
  hull: ['无法系留', '这座城塞的泊位无法接纳本舰。'],
  weapons: ['交战计时', '武器计时结束前不能系留或停靠。'],
  pursuit: ['因追缉暂停', '本舰在当前辖区受到追缉，城塞不能提供系留保护。'],
  lock: ['已脱离系留', '解除全部目标锁定后可重新系留。'],
  fighter: ['舰载机在外', '收回或放弃所有在外的舰载机后可重新系留。'],
  control: ['系留暂停', '请结束当前的建筑控制或转接操作。'],
  held: ['受到牵制', '需要摆脱跃迁干扰才能重新系留。'],
  range: ['系留范围外', '接近泊位边界至 10 km 内可以系留。'],
  delay: ['等待系留', '跳跃保护已结束。等待期间仍能申请停靠。'],
  arrival: ['跳跃保护', '主动操作将结束保护，随后有 30 秒系留延迟。'],
}

// Only an observer's own berth report from this very frame resolves
// public 10 m cells to metres. A zero gap is omitted in the private
// record. Never move a contact or reuse the report for another berth.
export function berthDistance(owner, me, site, measured) {
  const link = owner?.tether
  if (
    !link?.source || link.source !== site.id || site.kind !== 'habitat' ||
    owner.id !== me.id || owner.docked || me.docked
  ) return measured
  const metres = link.gap === undefined ? 0 : link.gap
  // Two endpoints, three axes, half a cell each, plus metre rounding.
  if (!Number.isInteger(metres) || metres < 0 || Math.abs(metres - measured * 1000) > 18) return measured
  return metres / 1000
}

// Server durations are in simulation steps. Parallel jobs end when the
// slowest service finishes. The plate estimate includes its wait for frame.
export function serviceLeft(work) {
  return Math.max(0,...['shield','plate','frame','cell','gear','bay'].map(k=>work?.[k]||0))
}
export function shoreReading(s) {
  const t = s.self?.tether
  if (!t || s.self.docked || !s.scene || s.self.action === 'cross') return null
  const site = t.source && s.entities?.find((e) => e.id === t.source && e.kind === 'habitat')
  if (!site && !t.until) return null
  const time = Math.max(0, (t.guard || t.until || 0) - Math.floor(s.scene.sampled / 1000))
  const left = 10000 - (t.gap || 0)
  const caution = t.active && left <= 2000
  const [title, note] = t.active
    ? [t.repair ? '系留维修' : '系留保护', '无法被锁定或受到伤害。主动锁定或飞出边界会中断保护。']
    : denials[t.block] || ['等待系留', '尚未建立保护。']
  const steps = t.active && t.repair && serviceLeft(t.work)
  const eta = steps ? '约 '+Math.ceil(steps/5)+' s' : ''
  const range = t.block === 'range' || caution ? dist(Math.abs(left) / 1000) : time ? time + ' s' : eta
  const detail = site
    ? t.active
      ? '距保护边界 ' + dist(Math.max(0, left) / 1000)
      : left < 0
        ? '还需接近 ' + dist(-left / 1000)
        : '距泊位 ' + dist((t.gap || 0) / 1000)
    : ''
  const service = t.repair ? (eta ? '剩余时间'+eta+'。' : '正在维修。')+'按 Alt+S 查看各项进度。' : ''
  return {
    site,
    title,
    range,
    detail,
    note,
    service,
    state: caution ? 'edge' : t.repair ? 'repair' : t.active ? 'active' : t.block,
  }
}

export function shoreIndicator(s, select, line) {
  const item = document.querySelector('#shore-link')
  const dial = document.querySelector('.vitals .speed')
  const hint = item.querySelector('aside')
  const [badge, short, amount] = item.querySelector('button').children
  const btn = item.querySelector('button')
  const [title, range, caption, fix] = hint.children
  let previous = '',
    source = '',
    prior = '',
    frame
  const text = (el, value) => {
    if (el.textContent !== value) el.textContent = value
  }
  const updatePosition = () => {
    frame = 0
    if (item.hidden) return
    const r = dial.getBoundingClientRect()
    if (!r.width) return
    const cx = r.left + r.width * 0.5
    let y = r.top - 8
    const w = btn.offsetWidth,
      h = btn.offsetHeight
    const x = Math.round(Math.max(6, Math.min(innerWidth - 6 - w, cx - w * 0.5)))
    const boxes = [
      ...document.querySelectorAll(
        '.viewtools,#safety-button,#dc-open,.stats,#modules,#drive-tab,#keel-readout:not([hidden]),#equipment,#bearing,.chat,#incident,#overview',
      ),
    ].map((el) => el.getBoundingClientRect())
    for (let i = 0; i < boxes.length; i++) {
      const hit = boxes.find(
        (b) =>
          b.width && b.height && b.left < x + w + 3 && b.right > x - 3 && b.top < y + 2 && b.bottom > y - h - 2,
      )
      if (!hit || hit.top < innerHeight * 0.45) break
      y = hit.top - 5
    }
    item.style.left = x + 'px'
    item.style.top = Math.max(4, Math.round(y - h)) + 'px'
    hint.style.left =
      Math.round(
        Math.max(4 - x, Math.min(innerWidth - 4 - x - hint.offsetWidth, w * 0.5 - hint.offsetWidth * 0.5)),
      ) + 'px'
  }
  const arrange = () => {
    if (!item.hidden && !frame) frame = requestAnimationFrame(updatePosition)
  }
  const ro = new ResizeObserver(arrange)
  for (const el of [btn, dial, document.querySelector('.vitals'), document.querySelector('#modules')])
    if (el) ro.observe(el)
  window.addEventListener('resize', arrange)
  btn.addEventListener('click', (ev) => {
    // A pointer click selects the site. Do not keep a focus tooltip
    // open over the flight view on the pilot's next keyboard command.
    if (ev.detail) btn.blur()
    if (source && s.entities.some((x) => x.id === source && x.kind === 'habitat')) select(source)
  })
  btn.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') btn.blur()
  })
  return () => {
    const v = shoreReading(s)
    if (!v) {
      if (!item.hidden) item.hidden = true
      source = prior = previous = ''
      return
    }
    const link = v.site?.id || ''
    const state = v.state
    const active = state === 'active' || state === 'edge' || state === 'repair'
    const next = active ? 'safe' : state
    if (source !== link || prior !== next) {
      if (active && v.site) line('log', '系留', v.site.name + ' · 已连接')
      if (!active && prior === 'safe') line('log', '系留', v.title + ' · ' + v.note)
      prior = next
      source = link
    }
    if (item.hidden) {
      item.hidden = false
      arrange()
    }
    if (previous !== state) {
      item.dataset.state = state
      badge.innerHTML = icon(
        state === 'repair' ? 'repair' : state === 'arrival' ? 'shield' : active ? 'mooring' : 'mooringOff',
        17,
      )
      previous = state
      arrange()
    }
    text(short, v.title)
    text(amount, v.range)
    text(title, v.site?.name || '跳跃引擎')
    text(range, v.detail)
    text(caption, v.note)
    text(fix, v.service)
    const label = [
      v.title,
      v.range,
      v.site?.name,
      v.detail,
      v.note,
      v.service,
      source ? '点击选中系留城塞' : '',
    ]
      .filter(Boolean)
      .join(' · ')
    if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label)
    if (btn.disabled !== !source) btn.disabled = !source
  }
}
