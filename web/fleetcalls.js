import { icon, dist } from './icons.js'
import { callBook, radioTarget } from './callbook.js'

const put = (node, value) => {
  if (node.textContent !== value) node.textContent = value
}
const outcomes = { left: '报靶人离队', lost: '信号中断', clear: '已撤回', expired: '已到时' }
const surfaces = [
  '#markers .marker[data-entity]', '#rows .row[data-select]', '.aux-rows .row[data-select]',
  '#locks > [data-contact]', '#incident .op-pins [data-op-target]:not(.op-cycle)',
  '#contact-stack [data-select]',
].join(',')
const sign = (r) => 'B' + r.slot
const stamp = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })

// No tactical action is triggered by a notification, including our own.
// The only paths to selection and lock are explicit, current user gestures.
export function fleetCalls(s, { windows, toast, select, targets, transmit, line }) {
  const book = callBook()
  const bar = document.createElement('div')
  bar.id = 'fleet-bar'
  bar.hidden = true
  bar.setAttribute('role', 'group')
  bar.setAttribute('aria-label', '最新舰队报靶')
  bar.innerHTML = `<button data-call="desk" aria-controls="fleet-calls">
    ${icon('fleet', 16)}<b></b>${icon('down', 11)}</button>
    <button data-call="pick"><strong></strong><span></span></button>
    <button data-call="answer"></button>`
  document.getElementById('messages').before(bar)
  const team = document.querySelector('#radio [data-channel="team"]')
  const box = document.createElement('aside')
  box.id = 'fleet-calls'
  box.className = 'glass'
  box.hidden = true
  box.setAttribute('aria-label', '舰队报靶')
  box.innerHTML = `<header>${icon('fleet', 16)}<b>舰队报靶</b><small></small>
    <button data-call="fold" aria-label="收起或展开报靶">${icon('minus', 13)}</button>
    <button data-call="hide" aria-label="关闭报靶">${icon('close', 14)}</button></header>
    <div class="cb-nav"><button data-call="live">当前 <b></b></button>
    <button data-call="past">已结束 <b></b></button>
    <button data-call="post" aria-keyshortcuts="Shift+Z">${icon('flag', 13)} 报靶 <kbd>⇧Z</kbd></button></div>
    <div class="cb-list"></div>
    <footer>单击选中 · Ctrl + 单击锁定 · 回执仅确认收到</footer>`
  document.body.append(box)
  const list = box.querySelector('.cb-list')
  const empty = document.createElement('p')
  const cards = new Map()
  let code = '', geometry, past = false, intent = null, timer
  let painted = false

  function decorate(active) {
    if (!painted && !active.size) return
    for (const el of document.querySelectorAll(surfaces)) {
      const d = el.dataset
      const name = active.get(d.entity || d.select || d.contact || d.opTarget)
      if (d.fleetMark === name) continue
      if (name) {
        if (d.entity && !el.querySelector('.cb-marker')) {
          const flag = document.createElement('span')
          flag.className = 'cb-marker'
          flag.setAttribute('aria-hidden', 'true')
          el.append(flag)
        }
        d.fleetMark = name
        el.style.setProperty('--fleet-mark', '"' + name + '"')
      } else {
        if (d.entity) el.querySelector('.cb-marker')?.remove()
        delete d.fleetMark
        el.style.removeProperty('--fleet-mark')
      }
    }
    painted = !!active.size
  }
  function place() {
    const radio = document.getElementById('radio').getBoundingClientRect()
    const mission = document.getElementById('mission').getBoundingClientRect()
    const w = Math.round(Math.max(306, Math.min(372, innerWidth * .232)))
    const bottom = radio.top > innerHeight * .5 ? radio.top : innerHeight - 92
    const gap = Math.floor(bottom - mission.bottom - 14)
    // The 16-ship room can move its objectives from the left rail to the
    // lower centre. Keep the receipt list away from that action strip.
    if (gap >= 178 || innerWidth < 1100 || innerHeight < 680) {
      const h = Math.min(264, Math.max(162, gap))
      return { x: Math.max(54, radio.left), y: Math.max(48, bottom - h - 5),
        w: Math.min(w, Math.max(249, radio.width)), h }
    }
    const x = Math.max(mission.right, radio.right) + 12
    const status = document.getElementById('banner').getBoundingClientRect()
    const top = status.width && status.left < x + w ? status.bottom + 8 : 54
    return { x, y: Math.max(top, mission.top + 4), w, h: 254 }
  }
  function fold() {
    box.classList.toggle('collapsed')
    geometry?.apply()
  }
  function close() {
    if (box.hidden) return false
    box.hidden = true
    geometry?.dispose()
    geometry = null
    bar.querySelector('button').setAttribute('aria-expanded', 'false')
    return true
  }
  function open() {
    if (!code) return toast('加入舰队后可查看报靶', false)
    past = !book.active.size && !!book.history.length
    box.hidden = false
    box.classList.remove('collapsed')
    bar.querySelector('button').setAttribute('aria-expanded', 'true')
    geometry ||= windows.install('fleet-calls', 'header', '.cb-list', fold, place, [
      document.getElementById('mission'), document.getElementById('radio'),
    ])
    geometry.raise()
    list.scrollTop = 0
    refresh()
    geometry.apply()
  }
  function reset() {
    close()
    code = ''
    clearInterval(timer)
    timer = null
    intent = null
    book.reset()
    cards.clear()
    list.replaceChildren()
    bar.hidden = true
    delete team.dataset.report
    decorate(new Map())
  }
  function join() {
    const next = s.features?.fleetCalls && s.fleet?.code || ''
    if (next !== code) reset()
    code = next
    if (!code) return
    book.roster(s.fleet)
    refresh()
  }
  function receive(m) {
    if (!code || code !== s.fleet.code) return
    const first = book.receive(m, s.fleet, performance.now(), stamp())
    if (first) {
      line('team', first.issuer, '报靶 ' + sign(first) + ' · ' + first.name)
      timer ||= setInterval(refresh, 500)
    }
    refresh()
  }
  function post(id) {
    if (!s.features?.fleetCalls) return transmit('broadcast', { target: id })
    if (!code || code !== s.fleet.code) return toast('请先加入舰队', false)
    const e = s.entities.find((v) => v.id === id)
    if (!s.self || !s.scene || !e || e.id === s.id || e.docked || s.self.docked ||
        [e.action, s.self.action].some((a) => a === 'slip' || a === 'cross'))
      return toast('请先选中同场可见的其他目标', false)
    const live = [...book.active.values()].find((r) => r.target === id)
    if (live) {
      open()
      cards.get(live.ref)?.scrollIntoView({ block: 'nearest' })
      return
    }
    const area = s.scene.sector
    return transmit('fleetCall', { mode: 'post', target: id, note: code, origin: area.id + 1, item: area.orbit || 0 })
  }
  function verb(r) {
    return r.id === s.id ? 'clear' : r.crew.includes(s.id) ? 'release' : 'ack'
  }
  function labelAnswer(button, r) {
    const mode = verb(r)
    const label = mode === 'clear' ? '撤回' : mode === 'release' ? '已回' : '收到'
    const names = r.crew.map((id) => s.fleet.members.find((m) => m.id === id)?.name).filter(Boolean)
    const info = mode === 'clear' ? '撤回本次报靶' : mode === 'release' ? '取消我的回执' : '回复收到，不会锁定或开火'
    button.title = info + '\n' + (names.length ? '已回执 · ' + names.join('、') : '暂无回执')
    if (button.dataset.mode !== mode) button.dataset.mode = mode
    put(button, label + ' ' + r.crew.length)
  }
  function describe(button, r, e) {
    button.disabled = !e || e.id === s.id
    if (e && button.dataset.callTarget !== e.id) button.dataset.callTarget = e.id
    if (!e && button.dataset.callTarget) delete button.dataset.callTarget
    const where = e ? dist(e.distance) : '等待目视确认'
    button.title = sign(r) + ' · ' + r.name + ' · ' + where + '\n' + r.issuer +
      ' 报靶 · 单击选中，Ctrl + 单击锁定'
    put(button.querySelector('strong'), sign(r))
    put(button.querySelector('span'), r.name)
    return where
  }
  function card(r, e, now) {
    let item = cards.get(r.ref)
    if (!item) {
      item = document.createElement('article')
      item.dataset.ref = r.ref
      item.innerHTML = `<div class="cb-info"><time></time><span></span><em></em></div>
        <div class="cb-main"><button data-call="pick"><i aria-hidden="true"></i><strong></strong><span></span></button>
          <button data-call="lock" title="申请锁定，不切换当前选择">${icon('target', 16)}</button>
          <button data-call="answer"></button></div><div class="cb-status"><span></span><small></small></div>`
      put(item.querySelector('time'), r.stamp)
      put(item.querySelector('.cb-info span'), r.issuer + (r.id === s.id ? ' · 我' : ''))
      item.querySelector('i').innerHTML = e && s.contactPortrait?.(e) || icon('target', 20)
      cards.set(r.ref, item)
    }
    const pick = item.querySelector('[data-call=pick]')
    const lock = item.querySelector('[data-call=lock]')
    const answer = item.querySelector('[data-call=answer]')
    const tracked = e && targets.track(r.target)
    const remaining = r.until - now
    const where = describe(pick, r, e)
    put(item.querySelector('em'), r.end ? outcomes[r.end] || '已结束' : Math.ceil(remaining / 1000) + ' s')
    if (!r.end) item.style.setProperty('--left', Math.max(0, remaining / 60000))
    item.toggleAttribute('data-over', !!r.end)
    item.toggleAttribute('data-picked', !!e && r.target === s.selected)
    lock.hidden = answer.hidden = !!r.end
    lock.disabled = pick.disabled || !!tracked
    lock.classList.toggle('cb-locked', !!tracked)
    if (!r.end) labelAnswer(answer, r)
    const track = tracked ? targets.acquiring(r.target) ? '锁定中' : '已锁定' : ''
    put(item.querySelector('.cb-status span'), r.end ? '回执 ' + r.crew.length : [where, track].filter(Boolean).join(' · '))
    const replies = r.crew.map((id) => s.fleet.members.find((m) => m.id === id)?.name).filter(Boolean).join('、')
    const small = item.querySelector('.cb-status small')
    put(small, replies || (r.end ? '' : '等待回执'))
    small.title = replies
    return item
  }
  function refresh() {
    if (!code || (!timer && !book.active.size && bar.hidden && box.hidden)) return
    const now = performance.now()
    book.expire(now)
    const active = [...book.active.values()].reverse()
    const first = active[0]
    if (bar.hidden !== !first) bar.hidden = !first
    const marks = new Map()
    for (const r of active) if (radioTarget(s, r)) marks.set(r.target, sign(r))
    decorate(marks)
    if (first) {
      if (team.dataset.report !== String(active.length)) team.dataset.report = active.length
      if (bar.dataset.ref !== String(first.ref)) bar.dataset.ref = first.ref
      const desk = bar.querySelector('[data-call=desk]')
      desk.title = '舰队报靶 · ' + active.length + ' 个指示，打开全部及历史'
      put(desk.querySelector('b'), String(active.length))
      describe(bar.querySelector('[data-call=pick]'), first, radioTarget(s, first))
      labelAnswer(bar.querySelector('[data-call=answer]'), first)
      bar.style.setProperty('--left', Math.max(0, (first.until - now) / 60000))
    } else {
      if (team.dataset.report) delete team.dataset.report
      clearInterval(timer)
      timer = null
    }
    if (box.hidden) return
    put(box.querySelector('header small'), code)
    put(box.querySelector('[data-call=live] b'), String(active.length))
    put(box.querySelector('[data-call=past] b'), String(book.history.length))
    for (const key of ['live','past'])
      box.querySelector('[data-call=' + key + ']').setAttribute('aria-pressed', String((key === 'past') === past))
    const post = box.querySelector('[data-call=post]')
    post.disabled = !s.selected || s.self?.docked
    post.title = '向同场队友报靶 · ' + (s.target()?.name || '未选中') + ' [Shift+Z]'
    const rows = past ? book.history : active
    const items = rows.map((r) => card(r, r.end ? null : radioTarget(s, r), now))
    if (!items.length) {
      put(empty, past ? '本次编队还没有已结束的报靶' : '选中目标后按 Shift + Z，向同场队友报靶。每个标记保留 60 秒。')
      items.push(empty)
    }
    // Reconcile by reference. Preserve focus, held controls and scroll position.
    const wanted = new Set(items)
    for (const [ref, node] of cards) {
      if (wanted.has(node)) continue
      cards.delete(ref)
      node.remove()
    }
    if (items[0] !== empty) empty.remove()
    for (const [i, node] of items.entries()) {
      if (list.children[i] !== node) list.insertBefore(node, list.children[i] || null)
    }
  }
  function binding(b) {
    const ref = Number(b.closest('[data-ref]')?.dataset.ref || 0)
    const action = b.dataset.call
    return { ref, action, mode: b.dataset.mode, current: action === 'post' ? s.selected : '' }
  }
  function interact(ev) {
    const b = ev.target.closest('[data-call]')
    if (!b || b.disabled) return
    ev.preventDefault()
    const { ref, action, mode, current } = binding(b)
    const down = ev.detail === 0 && ev.type === 'click' ? null : intent
    intent = null
    if (down?.handled) return
    if (down && (down.button !== b || down.ref !== ref || down.mode !== mode || down.current !== current)) return
    if (action === 'desk') return open()
    if (action === 'hide') return close()
    if (action === 'fold') return fold()
    if (action === 'live' || action === 'past') {
      past = action === 'past'
      list.scrollTop = 0
      return refresh()
    }
    if (action === 'post') {
      if (post(current)) past = false
      return
    }
    const r = book.active.get(ref)
    if (!r || r.until <= performance.now() || !code || s.fleet.code !== code) return refresh()
    if (action === 'answer' && mode === verb(r))
      return transmit('fleetCall', { mode, note: code, target: r.target, ref })
    const e = radioTarget(s, r)
    if (!e || e.id === s.id) return
    if (action === 'pick' && !(ev.ctrlKey || ev.metaKey || down?.lock)) return select(e.id)
    if (action === 'pick' && (ev.shiftKey || down?.release)) targets.release(e.id)
    else if (action === 'lock' || action === 'pick') targets.pin(e.id)
  }
  for (const root of [bar, box]) {
    root.addEventListener('pointerdown', (ev) => {
      const button = ev.target.closest('[data-call]')
      intent = button && ev.button === 0 ? { button, ...binding(button), pointer: ev.pointerId,
        lock: ev.ctrlKey || ev.metaKey, release: ev.shiftKey } : null
    }, true)
    // Chrome on macOS may dispatch contextmenu instead of click on Ctrl.
    // Bind the original reference and resolve once on release in either case.
    root.addEventListener('pointerup', (ev) => {
      const press = intent
      if (!press?.lock || press.action !== 'pick' || press.pointer !== ev.pointerId ||
          press.button !== ev.target.closest('[data-call]')) return
      interact(ev)
      press.handled = true
      intent = press
    })
    root.addEventListener('pointercancel', () => { intent = null })
    root.addEventListener('click', interact)
    root.addEventListener('contextmenu', (ev) => {
      if (ev.target.closest('[data-call=pick]') && ev.ctrlKey) ev.preventDefault()
    })
  }
  return { join, reset, refresh, receive, post, open, escape: close }
}
