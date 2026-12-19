// The flight deck and the cockpit read the same private, server-supplied
// roster. A tube is a transient assignment, not an equipment socket.
import { icon, escapeHTML as esc } from './icons.js'
import { updateDOM } from './controls.js'
import { flightFrame } from './flightframe.js'
import { when, dots, item, useWing } from './chartkit.js'

const pad = (i) => String(i).padStart(2, '0')
const roleNames = { heavy: '重型', light: '轻型', support: '支援' }
const stageNames = { slip: '跃迁返航', blocked: '跃迁受阻', align: '转向加速', approach: '进舱接近' }
export const recoveryText = (u) => stageNames[u.returnStage] || (u.launchTicks ? '离舰加速' : '')
const isPost = (a) => a?.stats?.bay === 1
export const tubeLabel = (u, a) => (u.tube ? (isPost(a) ? '城防' : '舰载') + ' ' + pad(u.tube) + ' 管' : '')
export function memberBar(u, a) {
  const cap = a?.stats?.count
  if (!cap || a.branch !== 'fighter') return ''
  const frame = Math.max(1, a.stats.hp + (a.stats.armor || 0))
  const shield = a.stats.shield || 0
  const slots = []
  for (let i = 0; i < cap; i++) {
    const health =
      i < u.count
        ? (Math.min(frame, Math.max(0, u.body - i * frame)) +
            Math.min(shield, Math.max(0, u.shield - i * shield))) /
          (frame + shield)
        : 0
    const condition = i >= u.count ? 'gone' : health < 0.27 ? 'danger' : health < 0.71 ? 'warn' : 'ready'
    slots.push(`<i data-health="${condition}" style="--survival:${Math.round(health * 100)}%"></i>`)
  }
  const tip = `现役 ${u.count} / ${cap} 架，护盾 ${u.shield} / ${u.maxShield}，机体 ${u.body} / ${u.max}`
  return `<span class="flight-members" title="${tip}" role="img" aria-label="${tip}">${slots.join('')}</span>`
}
export function deckBoard(s, q, current) {
  const units = q.crew || []
  const group = (count, station) => {
    if (!count) return ''
    const tubes = Array.from({ length: count }, (_, i) => {
      const u = units.find((x) => x.tube === i + 1 && isPost(item(s, x.model)) === station)
      const a = u && item(s, u.model)
      const t = pad(i + 1)
      if (!u) return `<span class="empty-tube"><em>${t}</em>空闲</span>`
      return `<button type="button" data-key="tube-${station ? 's' : 'c'}-${t}" data-do="ct" data-cmd="set"
        data-meta='{"serial":${u.serial},"newCraft":false,"roster":"all"}' aria-pressed="${current?.serial === u.serial}"
        title="${esc(tubeLabel(u, a) + ' · ' + u.label)}">
        <em>${t}</em>${roleNames[a.role]} × ${u.count}${memberBar(u, a)}</button>`
    })
    return `<div class="ct-tubes"><strong>${station ? '城防' : '本舰'}发射管</strong>${tubes.join('')}</div>`
  }
  // Releasing the chair may have removed authorization. Keep its tubes
  // visible until the last returning squad actually lands.
  const posts = Math.max(q.allow.posts[0], ...units.map((u) => (isPost(item(s, u.model)) ? u.tube || 0 : 0)))
  return group(q.allow.tubes, false) + group(posts, true)
}

export const vectorCaption = (u) =>
  u.destination ? '航点 ' + dots(u.remaining || 0, (u.remaining || 0) < 1 ? 3 : 1) + ' km' : ''

function deckRows(s, units) {
  const sorted = units
    .slice()
    .sort(
      (a, b) =>
        Number(isPost(item(s, a.model))) - Number(isPost(item(s, b.model))) ||
        (a.tube || 99) - (b.tube || 99) ||
        a.serial - b.serial,
    )
  return sorted
    .map((u) => {
      const a = item(s, u.model),
        cooling = u.rest > s.now(),
        ready = !u.vessel && !u.moor && !cooling
      const name = esc(u.label.split(' ')[0]),
        tag = tubeLabel(u, a)
      const speed = u.destination
        ? dots(u.remaining || 0, (u.remaining || 0) < 1 ? 3 : 1) + ' km'
        : u.returnTicks
          ? dots(u.returnTicks / 5, 1) + ' s'
          : u.vessel
            ? dots(u.gap, u.gap < 10 ? 2 : 1) + ' km'
            : ''
      const state = u.moor
        ? '失联'
        : cooling
          ? '整备 ' + when(s, u.rest)
          : ready
            ? '待命'
            : u.blocked
              ? '受干扰'
              : recoveryText(u) ||
                { engage: '交战', hold: '待命', circle: '绕飞', vector: '定点飞行' }[u.order] ||
                '外勤'
      const label = esc(u.label)
      const number = u.stock
        ? `<span class="sqctrl-ammo" title="副武器剩余 ${u.stock - (u.spent || 0)} / ${u.stock} 轮">◆ ${u.stock - (u.spent || 0)}</span>`
        : ''
      const glyph = tag ? (isPost(a) ? '城' : '') + pad(u.tube) : '#' + u.serial
      const key = `data-flight-id="${u.serial}"`
      // The private roster can arrive one sector frame before its vessel,
      // especially when a pilot reconnects. Never offer a dead camera or
      // target button during that interval. Recall only needs the roster.
      const visible =
        u.vessel && s.entities.some((e) => e.id === u.vessel && e.principal === s.id && e.variant === u.model)
      const track = u.vessel
        ? `<button type="button" data-flight="watch" ${key} ${visible ? '' : 'disabled'} title="${visible ? '跟随镜头 · ' + label : '正在同步中队位置'}" aria-label="跟随 ${label}">${icon('focus', 14)}</button>`
        : ''
      const point =
        u.vessel &&
        u.flightId &&
        !u.returnStage &&
        u.order !== 'recall' &&
        s.features.squadVector &&
        !s.tactical
          ? `<button type="button" data-flight="vector" ${key} ${visible ? '' : 'disabled'} title="${visible ? '中队定点 · 选中后也可按住 Q' : '正在同步中队位置'}" aria-label="中队定点 ${label}">Q</button>`
          : ''
      const command = u.moor ? 'link' : ready ? 'launch' : u.vessel ? 'recall' : ''
      const locked = !!(u.returnStage || (u.ready && ready))
      const action =
        command &&
        `<button type="button" data-flight="${command}" ${key} ${locked ? 'disabled' : ''} title="${esc(u.ready || tag || u.label)}">${u.moor ? '接回' : ready ? '放飞' : u.returnStage ? '返航' : '召回'}</button>`
      return `<div class="sqctrl-row" data-key="air-${u.serial}" ${u.vessel && s.selected === u.vessel ? 'data-selected="true"' : ''}>
      <button type="button" data-flight="orders" ${key} class="sqctrl-unit" title="${esc(tag)} · ${label}" aria-label="调度 ${label}">
        <strong>${glyph}</strong><span><b>${name} × ${u.count}</b>${number}${memberBar(u, a)}</span>
        <small>${state}<em>${speed}</em></small>
      </button>${point}${track}${action}</div>`
    })
    .join('')
}

// Keep the existing command and confirmation flow for engagement. The
// quick strip can fly or recover a flight, never authorize a hostile act.
export function flightControl(s, { panel, send, select, act, toast }) {
  const box = document.getElementById('flight-tubes')
  let last = 0,
    cache,
    folded = false,
    dirty = true,
    stamp = '',
    latest = 0
  const frame = flightFrame(box, () => {
    dirty = true
    refresh()
  })
  const matches = (q) =>
    q &&
    s.scene &&
    q.system === s.scene.sector.id &&
    q.way === (s.scene.sector.orbit || 0) &&
    q.ship === s.self?.class
  const open = (serial) => panel.open('ship', { tab: 'squadrons', serial, newCraft: false, roster: 'all' })
  const safe = () => s.self && !s.self.docked && !['slip', 'spool', 'cross'].includes(s.self.action)
  function selected() {
    if (!s.features?.squadVector || !s.selected) return null
    const entity = s.target()
    if (
      !entity ||
      entity.kind !== 'drone' ||
      entity.principal !== s.id ||
      entity.variant < 6713 ||
      entity.variant >= 6807
    )
      return null
    const unit =
      matches(cache) &&
      cache === s.wingStatus &&
      performance.now() - latest < 11000 &&
      cache.crew?.find((u) => u.vessel === entity.id && u.model === entity.variant)
    // A selected fighter with no usable ticket must not fall through to
    // a ship order just because the private reply has not arrived yet.
    if (!unit?.flightId || !unit.tube || unit.returnStage || unit.order === 'recall') return { blocked: true }
    const key = [unit.vessel, unit.serial, unit.flightId, unit.platform, unit.tube].join('/')
    return { key, unit, entity, label: tubeLabel(unit, item(s, unit.model)) }
  }
  function vector(ticket, offset) {
    const now = selected()
    if (!ticket?.key || ticket.key !== now?.key || !safe()) return
    const { serial, flightId } = now.unit
    useWing({ s, send }, 'vector', { slot: serial, runId: flightId, ...offset })
  }
  function point(id) {
    if (!id || !s.entities.some((e) => e.id === id && e.principal === s.id))
      return toast('正在同步中队位置', false)
    if (s.selected !== id) select(id)
    const flight = selected()
    if (s.selected !== id || !flight?.key || !s.pointHelm?.arm(true))
      return toast('暂时无法定点，请检查中队状态和三维视角', false)
    dirty = true
    refresh()
  }
  function receive(q) {
    if (!matches(q)) return
    cache = q
    latest = performance.now()
    dirty = true
    if (q.problem && !document.querySelector('#dialog[open]')) toast(q.problem, false)
    refresh()
  }
  function refresh() {
    if (!s.scene || !s.self || !s.features?.workshop || !safe() || !s.products) {
      box.hidden = true
      cache = null
      last = 0
      return
    }
    const now = performance.now()
    const here = [s.id, s.self.class, s.scene.sector.id, s.scene.sector.orbit || 0].join('/')
    if (here !== stamp || (!s.wingStatus && cache)) {
      last = 0
      cache = null
      box.hidden = true
      dirty = true
      stamp = here
    }
    const allowed = s.catalog?.hulls?.[s.self.class]?.tubes || s.self.class === 7
    const active = matches(cache) && (cache.crew || []).some((u) => u.vessel || u.rest > s.now())
    if (
      !allowed &&
      !active &&
      !s.entities.some(
        (e) => e.kind === 'drone' && e.principal === s.id && e.variant >= 6713 && e.variant < 6807,
      )
    ) {
      box.hidden = true
      return
    }
    const desk = document.querySelector('#dialog[open][data-tab="squadrons"]')
    const period = active ? (cache.crew.some((u) => u.returnTicks || u.launchTicks) ? 400 : 950) : 6500
    if (!desk && !document.hidden && (!last || now - last > period) && (!cache || now - latest >= period)) {
      last = now
      useWing({ s, send }, 'query')
    }
    if (!matches(cache) || now - latest > 11000) {
      box.hidden = true
      return
    }
    const units = (cache.crew || []).filter((u) => item(s, u.model)?.branch === 'fighter')
    const air = units.filter((u) => u.vessel)
    const queue = units.filter((u) => u.prepared).length
    if (!units.length) {
      box.hidden = true
      return
    }
    if (!dirty && !box.hidden && now - box.painted < 600) return
    dirty = false
    box.painted = now
    const radio = document.getElementById('radio').getBoundingClientRect()
    const mission = document.getElementById('mission').getBoundingClientRect()
    const path = document.getElementById('itinerary').getBoundingClientRect()
    const left = radio.width ? radio.left : Math.max(64, mission.left)
    const above = Math.max(100, mission.bottom, path.height ? path.bottom : 0)
    const bottom = radio.height ? innerHeight - radio.top + 10 : 18
    const room = Math.floor(innerHeight - bottom - above - 9)
    const space = frame.detached() ? innerHeight - 16 : room
    if (innerWidth < 1050 || space < 38 || document.body.classList.contains('cinema')) {
      box.hidden = true
      return
    }
    const wide = !folded && space >= 91
    updateDOM(
      box,
      `<div class="sqctrl-head">
      <button type="button" data-flight-grip aria-label="移动中队面板" title="拖动或用方向键移动 · 点击归位" aria-pressed="${frame.detached()}"><i></i></button>
      <button type="button" data-flight="orders" title="打开无人机与舰载机 [Shift+A]">${icon('drone', 16)}舰载机 <b>${air.length} / ${units.length}</b></button>
      ${s.features.squadVector ? `<button type="button" data-flight="scramble" ${queue ? '' : 'disabled'} title="放飞所有就绪中队，自动分配空闲发射管">放飞 ${queue}</button>` : ''}
      <button type="button" data-flight="all" ${air.length ? '' : 'disabled'} title="召回所有外勤机体">全体召回</button>
      <button type="button" data-flight="fold" aria-expanded="${wide}" aria-label="${wide ? '收起' : '展开'}中队" ${space < 91 ? 'disabled' : ''}>${icon(wide ? 'down' : 'up', 12)}</button>
    </div>${wide ? '<div class="sqctrl-flights">' + deckRows(s, units) + '</div>' : ''}`,
    )
    box.hidden = false
    frame.layout(left, bottom, room)
  }
  box.addEventListener('click', (ev) => {
    const el = ev.target.closest('button[data-flight]')
    if (!el || el.disabled) return
    const op = el.dataset.flight,
      slot = Number(el.dataset.flightId) || 0
    if (op === 'fold') {
      folded = !folded
      dirty = true
      refresh()
      return
    }
    if (!matches(cache) || !safe()) return
    const u = cache.crew.find((x) => x.serial === slot)
    if (op === 'orders') return open(slot)
    if (op === 'watch' && u?.vessel) {
      if (!s.entities.some((e) => e.id === u.vessel)) return toast('正在同步中队位置', false)
      select(u.vessel)
      if (s.selected === u.vessel) act('focusTarget')
      return
    }
    if (op === 'vector') return point(u?.vessel)
    if (op === 'scramble' && s.features.squadVector) return useWing({ s, send }, 'scramble')
    if (op === 'all') return useWing({ s, send }, 'recall')
    if (u && ['launch', 'link', 'recall'].includes(op)) useWing({ s, send }, op, { slot })
  })
  addEventListener('resize', () => {
    dirty = true
    refresh()
  })
  return { refresh, receive, selected, vector, point }
}
