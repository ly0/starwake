import { icon, dist } from './icons.js'
import { shipImg } from './ui.js'
import { condition, reserve, layerNames } from './plating.js'
import { publicMode } from './capitalstate.js'
import { shelter } from './tether.js'
import { aidLog, kinds, outcome } from './aidlog.js'
import { aidOptic } from './aidoptic.js'
import { aidGear } from './aidgear.js'

const text = (n, value) => {
  if (n.textContent !== value) n.textContent = value
}
const pressed = (button, on) => button.setAttribute('aria-pressed', String(!!on))
const clock = (now) => new Date(now).toLocaleTimeString('zh-CN', { hour12: false })
const left = (r, now) => Math.max(0, Math.ceil((r.until - now) / 1000)) + 's'
const button = (op, hint, symbol, body = '') =>
  `<button type="button" data-aw="${op}" title="${hint}" aria-label="${hint}">${symbol ? icon(symbol, 14) : ''}${body}</button>`
const canSee = (p) => p && !p.docked && p.action !== 'cross' && p.action !== 'slip'
const legend = '护盾、装甲、结构 · 由上至下'
const help = '单击选中　Ctrl / ⌘ + 单击锁定　右键操作'
const pinIcon =
  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m12 2.8 2.9 5.8 6.5 1-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-1Z"/></svg>'

function base() {
  const box = document.createElement('section')
  box.id = 'aidwatch'
  box.className = 'glass'
  box.hidden = true
  box.setAttribute('aria-label', '舰队支援')
  box.innerHTML = `<header class="aw-head">${icon('rescue', 16)}<strong>舰队支援</strong><output></output>
      ${button('fold', '收起支援窗口', 'minus')}${button('hide', '关闭舰队支援 [Shift+J]', 'close')}
    </header>
    <div class="aw-content">
      <section class="aw-call" aria-label="为本舰请求支援">
        <div><b>呼叫支援</b><span class="aw-status" role="status"></span>${button('clear', '解除本舰求援', '', '解除')}</div>
        <div class="aw-kind">${[...kinds]
          .map(
            ([k, [tag, glyph]]) =>
              `<button type="button" data-call="${k}" data-kind="${k}">${icon(glyph, 13)}${tag}<i></i></button>`,
          )
          .join('')}</div>
      </section>
      <div class="aw-tabs">
        ${button('roster', '显示队友的护盾、装甲和结构', '', '监看 <b></b>')}
        ${button('history', '本次编队的支援广播', '', '广播 <b></b>')}
        ${button('priority', '只看星标队友和正在求援的队友', '', pinIcon)}
        ${button('prune', '仅清除已结束的广播', '', '清记录')}
      </div>
      <div class="aw-stream" role="region" aria-label="舰队支援列表">
        <div class="aw-people"></div><div class="aw-events"></div>
        <div class="aw-placeholder"></div>
      </div>
      <div class="aw-tools" hidden>
        <div class="aw-caption"></div>
        <div class="aw-rack"></div>
      </div>
      <footer>${icon('target', 13)}<span>Ctrl / ⌘ + 单击锁定</span>${button('group', '让同场队友与本舰一起入镜，不影响锁定', '', '编队同框')}${button('fleet', '打开舰队窗口 [F]', '', '舰队 ' + icon('right', 10))}</footer>
    </div>`
  document.body.appendChild(box)
  return box
}

function createRow(id) {
  const el = document.createElement('article')
  el.dataset.wingman = id
  el.innerHTML = `<div class="aw-main">
    ${button('star', '星标队友', '', pinIcon)}
    <button type="button" class="aw-pilot" data-aw="focus">
      <span class="aw-face"></span><span class="aw-title"><b></b><small></small></span>
      <span class="aw-right"><small></small><span class="aw-hp"><i></i><i></i><i></i></span></span>
    </button>
    ${button('lock', '锁定目标', 'target', '<small></small>')}</div>
    <div class="aw-signal" hidden><span></span><time></time><small></small>
      ${button('answer', '回应本次请求，不会自动锁定或启动设备', '', '接手')}</div>`
  const get = (q) => el.querySelector(q)
  return {
    el,
    face: get('.aw-face'),
    focus: get('.aw-pilot'),
    name: get('b'),
    detail: get('.aw-title small'),
    range: get('.aw-right small'),
    bars: get('.aw-hp'),
    star: get('[data-aw=star]'),
    lock: get('[data-aw=lock]'),
    indicator: get('[data-aw=lock] small'),
    signal: get('.aw-signal'),
    call: get('.aw-signal span'),
    timer: get('time'),
    crew: get('.aw-signal small'),
    answer: get('[data-aw=answer]'),
  }
}
function createEvent(row) {
  const el = document.createElement('article')
  el.dataset.wingman = row.id
  el.dataset.ref = row.ref
  el.dataset.kind = row.kind
  el.innerHTML = `<button type="button" data-aw="focus" class="aw-event"><time></time>
    ${icon(kinds.get(row.kind)[1], 14)}<b></b><em></em><small></small></button>`
  el.querySelector('time').textContent = clock(row.when)
  el.querySelector('b').textContent = row.name
  el.querySelector('em').textContent = kinds.get(row.kind)[0]
  return el
}

export function fleetAid(s, { windows, targets, select, send, read, panel, toast, line, view, makeSpace }) {
  const box = base()
  const invoke = document.querySelector('#open-aid')
  const get = (q) => box.querySelector(q)
  const op = (k) => get('[data-aw="' + k + '"]')
  const count = box.querySelector('output')
  const status = get('.aw-status')
  const stream = get('.aw-stream')
  const people = get('.aw-people')
  const events = get('.aw-events')
  const empty = get('.aw-placeholder')
  const nav = document.querySelector('button[data-page=fleet]')
  const requester = [...box.querySelectorAll('[data-call]')]
  const pins = new Set()
  const roster = new Map()
  const records = new Map()
  const vitals = new Map()
  const log = aidLog()
  const member = (id) => s.fleet?.members?.find((q) => q.id === id)
  const caller = (id) => member(id)?.name || '离队成员'
  const local = (id) => {
    if (!id || id === s.id || !canSee(s.self) || !member(id)) return
    return s.entities.find((e) => e.id === id && e.kind === 'player' && canSee(e))
  }
  const gear = aidGear(s, get('.aw-tools'), { send, read, panel, toast, local: id => local(id) || s.entities?.find(e => e.id===id && e.kind==='habitat' && [5348,5349].includes(e.variant)) })
  let geometry,
    code = '',
    history = false,
    priority = false,
    subscribed = false
  let fresh = 0,
    frame = '',
    lastCall = -Infinity,
    answering = -Infinity
  const included = (id) => !priority || pins.has(id) || log.live.has(id)
  const optic = aidOptic(s, {
    view,
    makeSpace,
    local,
    toolbar: op('group'),
    window: box,
    log,
    visible: included,
    toast,
  })
  function monitor(mode, extra = {}) {
    if (!code || s.fleet.code !== code) return false
    return read('fleetAid', { mode, note: code, ...extra })
  }
  function subscribe() {
    const on = !box.hidden && !box.classList.contains('collapsed') && !document.hidden && !!code
    if (on === subscribed) return
    if (monitor(on ? 'watch' : 'hide')) subscribed = on
    if (!on) {
      vitals.clear()
      fresh = 0
      gear.clear()
    }
  }
  function reset() {
    if (!code && box.hidden) return
    optic.reset()
    code = ''
    subscribed = false
    intended = null
    gear.clear()
    close()
    log.clear(true)
    priority = history = false
    lastCall = answering = -Infinity
    vitals.clear()
    roster.clear()
    records.clear()
    pins.clear()
    people.replaceChildren()
    events.replaceChildren()
    invoke.hidden = true
    nav.removeAttribute('data-distress')
    frame = ''
    fresh = 0
  }
  function join() {
    const next = s.features?.fleetAid ? s.fleet?.code || '' : ''
    if (code !== next) reset()
    if (!next) return
    code = next
    invoke.hidden = false
    for (const id of pins) if (!member(id)) pins.delete(id)
    for (const id of vitals.keys()) if (!member(id)) vitals.delete(id)
    for (const [id, row] of roster)
      if (!member(id)) {
        row.el.remove()
        roster.delete(id)
      }
    refresh()
  }
  function currentFrame() {
    return [s.scene?.sector?.id, s.scene?.sector?.orbit || 0, s.self?.class || 0, !!canSee(s.self)].join('/')
  }
  function receive(m) {
    if (!code || code !== m.code) return
    const now = performance.now()
    if (m.type === 'fleetVitals') {
      if (!subscribed) return
      vitals.clear()
      frame = currentFrame()
      for (const q of m.ships) if (member(q.id) && q.id !== s.id) vitals.set(q.id, q)
      fresh = now + 3600
    } else {
      const change = log.message(s.fleet, m, now, Date.now())
      if (!change) return
      const { row, first, joined } = change
      const type = kinds.get(row.kind)[0]
      if (first) {
        line('team', row.name, '请求' + type + '支援')
        if (row.id !== s.id && (box.hidden || box.classList.contains('collapsed')))
          toast(row.name + ' · 请求' + type + '支援　[Shift+J]', false)
      } else if (m.end === 'clear') line('team', row.name, '已解除' + type + '求援')
      else if (!m.end && joined.length) {
        for (const id of joined) line('team', caller(id), '接手 ' + row.name + ' 的' + type + '支援')
        if (row.id === s.id) toast(caller(joined.at(-1)) + ' 已接手' + type + '支援', false)
      }
    }
    refresh()
  }
  function memberRow(q, row, pulse, now) {
    const id = q.id
    const e = local(id)
    const hull = e?.class || 0
    const reading = e && vitals.get(id)
    const data = reading?.hull === hull ? reading : null
    const track = e && targets.track(id)
    const acquiring = !!track?.left
    const call = log.live.get(id)
    const ship = e && (s.catalog.hulls[hull]?.name || '太空舱')
    const mode = e && publicMode(s, e)
    const cover = e && shelter(s, id)
    const closed = !!(data?.closed || cover)
    const layer = data?.bands.map((v, i) => layerNames[i] + ' ' + v + '%').join(' · ')
    row.el.classList.toggle('aw-current', !!e && s.selected === id)
    row.el.classList.toggle('aw-far', !e)
    row.el.classList.toggle('aw-alarm', !!data && data.bands[2] < 100)
    row.el.classList.toggle('aw-called', !!call)
    row.el.classList.toggle('aw-ready', !!track && !acquiring)
    row.el.classList.toggle('aw-seeking', acquiring)
    row.el.dataset.kind = call?.kind || ''
    row.el.style.setProperty(
      '--scan',
      acquiring ? ((1 - track.left / Math.max(1, track.total)) * 100).toFixed(1) + '%' : '0%',
    )
    const face = e ? String(hull) : 'away'
    if (row.face.dataset.key !== face) {
      row.face.dataset.key = face
      row.face.innerHTML = e ? shipImg(hull) : icon('fleet', 17)
    }
    text(row.name, q.name)
    const off = s.self?.docked
      ? '本舰已停靠'
      : !canSee(s.self)
        ? '航行中'
        : q.moving
          ? '转场中'
          : q.sector !== s.scene?.sector?.id
            ? '其他星系'
            : '未在同场'
    const message = e ? cover || (closed ? (mode?.[0] || '暂停') + ' · 拒绝支援' : mode?.[0]) : ''
    const operating = pulse.get(id)
    text(row.detail, operating || message || ship || off)
    row.detail.classList.toggle('aw-busy', !!operating)
    row.detail.classList.toggle('aw-blocked', closed)
    text(row.range, e && Number.isFinite(e.distance) ? dist(e.distance) : '—')
    row.focus.title = [q.name, ship, layer, closed ? '暂不可接受外部支援' : '', e ? help : off]
      .filter(Boolean)
      .join('\n')
    row.focus.setAttribute('aria-label', row.focus.title)
    row.focus.disabled = !e
    pressed(row.star, pins.has(id))
    row.star.title = (pins.has(id) ? '取消星标' : '置顶监看') + ' · ' + q.name
    row.star.setAttribute('aria-label', row.star.title)
    row.bars.hidden = !data
    if (data) {
      row.bars.title = legend + '\n' + layer
      for (const [i, n] of data.bands.entries()) {
        const bar = row.bars.children[i]
        bar.style.setProperty('--reserve', n + '%')
        bar.classList.toggle('aw-low', n < 25)
      }
    }
    row.lock.disabled = !e || !!cover
    pressed(row.lock, !!track)
    row.lock.title = e ? targets.hint(id) : off
    row.lock.setAttribute('aria-label', q.name + ' · ' + row.lock.title)
    text(
      row.indicator,
      acquiring ? (track.waiting ? '等待' : (track.left / 5).toFixed(1)) : track ? '#' + track.channel : '',
    )
    row.signal.hidden = !call
    if (!call) return
    const picked = call.crew.includes(s.id)
    row.signal.dataset.ref = call.ref
    text(row.call, '求援 · ' + kinds.get(call.kind)[0])
    text(row.timer, left(call, now))
    const crew = call.crew.map(caller)
    text(row.crew, crew.length ? (crew.length === 1 ? crew[0] + ' 接手' : crew.length + ' 人接手') : '待回应')
    row.crew.title = crew.join('、')
    text(row.answer, picked ? '交还' : '接手')
    row.answer.title = picked
      ? '退出这次支援回应，正在运行的设备不会停止'
      : !e
        ? '需要在同一航区'
        : '回应本次请求，不会自动锁定或启动设备'
    row.answer.setAttribute('aria-label', row.answer.title)
    row.answer.disabled = !picked && (!e || closed)
    pressed(row.answer, picked)
  }

  function rosterRows(now) {
    const pulse = new Map()
    for (const r of s.self?.systems?.runs || []) {
      if (!r.target || r.cold || r.reloading || !r.left) continue
      const role = s.products?.articles?.[r.id - 5000]?.role
      const kind = role?.endsWith('Relay') && role.slice(0, -5)
      const name = kinds.get(kind)?.[0]
      if (name && !pulse.has(r.target)) pulse.set(r.target, name + ' · ' + (r.left / 5).toFixed(1) + 's')
    }
    // The server's map order can change at any roster refresh. Add new rows
    // at the bottom and only move a member on an explicit star action.
    for (const q of s.fleet.members) if (q.id !== s.id && !roster.has(q.id)) roster.set(q.id, createRow(q.id))
    let n = 0,
      visible = 0
    const list = [...roster].sort(([a], [b]) => Number(pins.has(b)) - Number(pins.has(a)))
    for (const [id, row] of list) {
      const q = member(id)
      if (!q) continue
      if (people.children[n] !== row.el) people.insertBefore(row.el, people.children[n] || null)
      n++
      row.el.hidden = !included(id)
      if (row.el.hidden) continue
      memberRow(q, row, pulse, now)
      visible++
    }
    return visible
  }
  function historyRows(now) {
    const present = new Set(log.calls.map((q) => q.ref))
    for (const [ref, el] of records)
      if (!present.has(ref)) {
        el.remove()
        records.delete(ref)
      }
    log.calls.forEach((r, i) => {
      if (!records.has(r.ref)) {
        const el = createEvent(r)
        records.set(r.ref, el)
        events.insertBefore(el, events.children[i] || null)
      }
      const node = records.get(r.ref)
      const el = node.querySelector('button')
      text(el.querySelector('small'), outcome.get(r.end) || (r.crew.length ? '✓ ' : '') + left(r, now))
      el.disabled = !local(r.id) || !!r.end
      el.classList.toggle('aw-past', !!r.end)
      node.title = [
        r.name,
        r.crew.length ? r.crew.map(caller).join('、') + ' 已回应' : '',
        r.end ? outcome.get(r.end) : el.disabled ? '未在同场' : help,
      ]
        .filter(Boolean)
        .join('\n')
    })
    return log.calls.length
  }
  function broadcastBar(now) {
    const mine = log.live.get(s.id)
    const hp = condition(s)
    const pct = hp.left.map((v, i) => reserve(v, hp.max[i]))
    pct.push(Math.max(0, Math.min(100, Math.floor(s.self.energy || 0))))
    const off = !canSee(s.self)
    const wait = now - lastCall < 1500
    const reason = s.self.docked ? '离港后可呼叫' : off ? '航行中' : wait ? '请稍候' : ''
    for (const [i, b] of requester.entries()) {
      const type = b.dataset.call
      const tag = kinds.get(type)[0]
      const value = pct[i]
      b.title = '请求' + tag + '支援 · 本舰剩余 ' + value + '%' + (reason ? ' · ' + reason : '')
      b.setAttribute('aria-label', b.title)
      b.disabled = !!reason
      b.style.setProperty('--reserve', value + '%')
      pressed(b, mine?.kind === type)
    }
    const crews = mine?.crew.map(caller) || []
    const title = crews.length ? crews.join('、') + ' 已接手' : '等待回应'
    text(
      status,
      mine
        ? (crews.length === 1 ? crews[0] + ' 接手' : crews.length ? crews.length + ' 人接手' : '待回应') +
            ' · ' +
            left(mine, now)
        : reason || '',
    )
    status.title = mine ? title : '向舰队广播本舰的需求，有效期 60 秒'
    op('clear').hidden = !mine
    op('clear').dataset.ref = mine?.ref || ''
  }

  function refresh() {
    if (!code || !s.self || code !== s.fleet.code) return
    const now = performance.now()
    log.sync(s.fleet, now)
    optic.refresh()
    const active = log.live.size - Number(log.live.has(s.id))
    const badge = active ? String(active) : ''
    if (badge) nav.dataset.distress = badge
    else nav.removeAttribute('data-distress')
    invoke.classList.toggle('aw-demand', !!badge)
    invoke.title = '舰队支援 [Shift+J]' + (badge ? ' · ' + badge + ' 人求援' : '')
    invoke.setAttribute('aria-label', invoke.title)
    if (box.hidden) return
    text(count, badge ? badge + ' 人求援' : s.fleet.members.length + ' 人')
    count.classList.toggle('aw-demand', !!badge)
    if (box.classList.contains('collapsed') || document.hidden) return
    if (fresh <= now || frame !== currentFrame()) vitals.clear()
    broadcastBar(now)
    text(op('roster').querySelector('b'), String(Math.max(0, s.fleet.members.length - 1)))
    text(op('history').querySelector('b'), String(log.calls.length))
    pressed(op('roster'), !history)
    pressed(op('history'), history)
    pressed(op('priority'), priority)
    op('priority').hidden = history
    op('prune').hidden = !history
    op('prune').disabled = !log.calls.some((c) => c.end)
    events.hidden = !history
    people.hidden = history
    const n = history ? historyRows(now) : rosterRows(now)
    empty.hidden = !!n
    if (!n)
      text(
        empty,
        history
          ? '本次编队尚无支援广播'
          : priority
            ? '暂无星标或求援中的队友'
            : '将舰队代号「' + code + '」告诉同伴，等他们加入',
      )
    gear.refresh(log.live.get(s.selected))
  }
  function collapse() {
    const down = box.classList.toggle('collapsed')
    text(op('fold'), down ? '＋' : '−')
    op('fold').title = down ? '展开支援窗口' : '收起支援窗口'
    op('fold').setAttribute('aria-label', op('fold').title)
    subscribe()
    refresh()
    geometry?.apply()
  }
  function close() {
    if (box.hidden) return
    geometry?.dispose()
    geometry = null
    box.hidden = true
    invoke.setAttribute('aria-expanded', 'false')
    subscribe()
  }
  function place() {
    const radio = document.getElementById('radio').getBoundingClientRect()
    const mission = document.getElementById(s.clinic ? 'clinicTag' : 'mission').getBoundingClientRect()
    const bottom = radio.top > innerHeight * 0.5 ? radio.top : innerHeight - 80
    const y = Math.max(52, Math.min(s.clinic ? mission.top : mission.bottom + 12, bottom - 300))
    return {
      x: Math.max(60, Math.min(mission.left || 66, radio.left || 66)),
      y,
      w: Math.round(Math.max(280, Math.min(360, innerWidth * 0.235))),
      h: null,
    }
  }
  function open(id) {
    if (!code || code !== s.fleet.code) return panel.open('fleet')
    if (id && id !== s.id && member(id)) {
      pins.add(id)
      history = false
      stream.scrollTop = 0
    }
    if (box.hidden) {
      box.hidden = false
      invoke.setAttribute('aria-expanded', 'true')
      geometry = windows.install('aidwatch', '.aw-head', '.aw-stream', collapse, place)
    }
    if (box.classList.contains('collapsed')) collapse()
    geometry.raise()
    subscribe()
    refresh()
    geometry.apply()
  }
  function toggle() {
    if (!box.hidden && !box.classList.contains('collapsed')) close()
    else open()
  }
  // A call may be replaced, the lock can finish or a running module can
  // stop while a button is held. Never turn that press into a new action.
  let intended
  function stamp(b) {
    if (b.dataset.socket !== undefined) return gear.intent(b)
    const id = b.closest('[data-wingman]')?.dataset.wingman
    if (b.dataset.aw === 'answer') {
      const c = log.live.get(id)
      return id + '/' + c?.ref + '/' + !!c?.crew.includes(s.id)
    }
    if (b.dataset.aw === 'clear') return b.dataset.ref
    if (b.dataset.aw === 'lock') return id + '/' + !!targets.track(id)
  }
  box.addEventListener(
    'pointerdown',
    (ev) => {
      const b = ev.target.closest('button')
      intended = b && ev.button === 0 ? { b, stamp: stamp(b) } : null
    },
    true,
  )
  box.addEventListener('pointercancel', () => (intended = null))
  function interact(ev) {
    const b = ev.target.closest('button')
    if (!b || b.disabled || b.dataset.act) return
    const action = b.dataset.aw
    const id = b.closest('[data-wingman]')?.dataset.wingman
    const call = log.live.get(id)
    const right = ev.type === 'contextmenu'
    if (right) ev.preventDefault()
    ev.stopPropagation()
    const down = intended
    intended = null
    if (!right && ev.detail && down && (down.b !== b || stamp(b) !== down.stamp))
      return toast('支援状态已变化，请重新确认', false)
    if (b.dataset.socket !== undefined) return gear.order(b, right || ev.shiftKey)
    if (action === 'focus' || action === 'lock') {
      if (!local(id)) return toast('尚未在同一航区发现这名队友', false)
      if (right && !ev.ctrlKey && !ev.metaKey) return targets.popup(id, ev, true)
      // Ctrl+click is idempotent. Never unlock a device in mid-cycle.
      if (ev.ctrlKey || ev.metaKey) {
        if (ev.shiftKey) targets.release(id)
        else targets.pin(id)
      } else if (action === 'lock') targets.pin(id, true)
      else {
        select(id, true)
        refresh()
      }
      return
    }
    if (right) return
    const now = performance.now()
    const type = b.dataset.call
    if (kinds.has(type)) {
      if (now - lastCall >= 1500 && monitor(type)) lastCall = now
    } else if (action === 'group') return optic.toggle()
    else if (action === 'fold') return collapse()
    else if (action === 'hide') return close()
    else if (action === 'fleet') return panel.open('fleet')
    else if (action === 'clear') {
      const ref = +b.dataset.ref
      if (ref && log.live.get(s.id)?.ref === ref) monitor('clear', { ref })
    } else if (action === 'priority') priority = !priority
    else if (action === 'star') {
      if (pins.has(id)) pins.delete(id)
      else pins.add(id)
    } else if (action === 'prune') log.clear()
    else if (action === 'history' || action === 'roster') {
      history = action === 'history'
      stream.scrollTop = 0
    } else if (
      action === 'answer' &&
      call &&
      +b.parentElement.dataset.ref === call.ref &&
      now - answering >= 350
    ) {
      if (monitor(call.crew.includes(s.id) ? 'release' : 'answer', { target: id, ref: call.ref }))
        answering = now
    }
    refresh()
    geometry?.apply()
  }
  box.addEventListener('click', interact)
  box.addEventListener('contextmenu', interact)
  invoke.addEventListener('click', toggle)
  document.addEventListener('visibilitychange', () => {
    if (code) {
      subscribe()
      refresh()
    }
  })
  // Size can change on a call, an equipment swap or arrival in a new grid.
  new ResizeObserver(() => {
    optic.moved()
    geometry?.apply()
    const narrow = innerWidth < 670 && !box.hidden && !box.classList.contains('collapsed')
    if (narrow) {
      const margin = Math.round(box.getBoundingClientRect().bottom) + 5
      document.body.style.setProperty('--aw-notice', Math.min(margin, innerHeight - 66) + 'px')
    } else document.body.style.removeProperty('--aw-notice')
  }).observe(box)
  return {
    join,
    receive,
    reset,
    open,
    toggle,
    refresh,
    optic,
    viewport: optic.viewport,
    escape: () => {
      if (box.hidden || (!box.contains(document.activeElement) && matchMedia('(min-width:900px)').matches))
        return false
      close()
      return true
    },
  }
}
