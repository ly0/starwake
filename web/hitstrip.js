import { escapeHTML as esc, icon, num } from './icons.js'
import { amount, channels, direction, flow } from './salvos.js'
import { layerNames, layerSummary } from './plating.js'
import { matchesHit, closingDamage, sameLoss } from './targetloss.js'

const clamp = (v, max = 1) => Math.max(0, Math.min(max, v))
const lifetime = 4100
const line = 27,
  top = 42,
  bottom = 45,
  height = 3 * line
const modes = ['auto', 'custom', 'space']
const key = (id) => 'sw.hitstrip.1.' + id

export function placement(value) {
  const position = Number.isFinite(value?.x) && Number.isFinite(value?.y)
  return {
    mode: modes.includes(value?.mode) && (position || value.mode !== 'custom') ? value.mode : 'auto',
    x: position ? clamp(value.x) : 0,
    y: position ? clamp(value.y) : 1,
    incoming: value?.incoming === true,
  }
}

// Keep actual firing channels on the receipt. An incoming event never
// borrows the player's weapon or a newly assigned lock slot.
export function printHit(row) {
  const n = amount(row)
  const role = flow(row)
  const incoming = row.way === -1
  const self = !row.way
  const slot = !incoming && channels(row.fire?.group)
  const tag = slot
    ? slot.replaceAll(' + ', '·')
    : row.effect === 'link'
      ? direction(row)
      : incoming
        ? '来袭'
        : self
          ? '自身'
          : row.device || '火力'
  const target = row.name || '未知信号'
  const peer = target.split(' · ').at(-1) || target
  const label = incoming && row.device ? peer + ' → ' + row.device : peer
  const band = row.hp.findLastIndex((h) => h > 0)
  const value = n ? (role === 'aid' ? '+' : '−') + num(n) : direction(row)
  const parts = row.hp
    .map((h, i) => (h ? '<i data-part="' + i + '" style="flex-grow:' + h + '"></i>' : ''))
    .join('')
  const side = self ? '·' : incoming ? '‹' : '›'
  return `<div class="hit-row" data-flow="${role}" data-way="${row.way}" data-part="${band}">
    <bdi>${esc(tag)}</bdi><i aria-hidden="true">${side}</i><bdi>${esc(label)}</bdi>
    <small>${layerNames[band] || ''}</small>
    <strong>${esc(value)}</strong><span>${parts}</span></div>`
}

// Displace a fixed strip only while a warning is crossing it. Keep the
// saved anchor intact, including when the notice wraps to several lines.
export function avoidNotices(x, y, width, bottom, notices) {
  const zones = notices.filter((b) => b.width && b.height && b.right > x && b.left < x + width)
  const free = (at) => zones.every((b) => at >= b.bottom + 7 || at + height <= b.top - 7)
  if (free(y)) return y
  const choices = zones.flatMap((b) => [Math.ceil(b.bottom) + 7, Math.floor(b.top) - height - 7])
  return (
    choices
      .filter((at) => at >= 5 && at + height <= bottom && free(at))
      .sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0] ?? null
  )
}

export function combatStrip(s) {
  const live = document.createElement('div')
  live.id = 'hit-strip'
  live.setAttribute('aria-hidden', 'true')
  live.hidden = true
  const edit = document.createElement('dialog')
  edit.id = 'hit-editor'
  edit.setAttribute('aria-label', '伤害提示位置')
  edit.innerHTML = `<header>${icon('battle', 16)}<b>伤害提示</b><span>拖动或用方向键移动</span></header>
    <section></section><footer>
    <button data-mode="auto" title="有空间时在通讯窗上方显示，空间不足时恢复舰旁数字">自动</button>
    <button data-mode="space" title="将伤害数字放回舰船旁边">舰旁</button>
    <button data-incoming aria-pressed="false" title="逐次显示敌方打来的伤害和未命中">逐次受击</button>
    <button data-cancel title="取消 [Esc]">取消</button><button data-save>完成</button>
    </footer>`
  document.body.append(live, edit)
  const preview = edit.querySelector('section')
  const menu = document.getElementById('mission')
  const fire = document.getElementById('underfire')
  const chat = document.getElementById('radio')
  const notices = [document.getElementById('toasts'), document.getElementById('banner')]
  const obstacles = [
    menu,
    fire,
    document.getElementById('jurisdiction'),
    document.getElementById('overview'),
  ]
  const desktop = matchMedia('(min-width: 1100px) and (min-height: 660px)')
  let pilot = '',
    pref = placement(),
    draft,
    drag,
    anchor,
    restore,
    zone,
    timer,
    revision = ''
  let queue = [],
    showing = []
  const here = () =>
    [s.id, s.scene?.sector?.id, s.scene?.sector?.orbit || 0, s.scene?.rift?.objective?.id].join('/')
  const flying = () =>
    pilot &&
    s.ownerReady &&
    !s.minimal &&
    !s.self?.docked &&
    s.self?.action !== 'cross' &&
    s.scene?.sector &&
    !document.hidden &&
    !document.body.classList.contains('cinema')

  // Measure other panels on layout changes, never in the render loop.
  function arrange() {
    const radio = chat.getBoundingClientRect()
    const rail = menu.getBoundingClientRect()
    const width = Math.min(innerWidth - 12, 328, Math.max(296, Math.round(radio.width)))
    const autoY = Math.round(radio.top - 12 - height)
    const spanX = Math.max(0, innerWidth - 12 - width)
    const spanY = Math.max(0, innerHeight - top - bottom - height)
    const x = 6 + clamp(Math.round(radio.left) - 6, spanX)
    let last = 0
    for (const el of obstacles) {
      const box = el.getBoundingClientRect()
      if (box.width && box.right > x && box.left < x + width && box.top < radio.top - 12)
        last = Math.max(last, box.bottom)
    }
    anchor = {
      notices: notices.map((el) => el.getBoundingClientRect()),
      width,
      spanX,
      spanY,
      x,
      y: top + clamp(autoY - top, spanY),
      available:
        desktop.matches && !!radio.width && !!rail.width && radio.top > top + line + 12
          ? clamp(Math.floor((radio.top - Math.max(last + 8, top) - 12) / line), 3)
          : 0,
    }
    if (edit.open && !queue.length) paintEditor()
    refresh()
  }
  const resize = new ResizeObserver(arrange)
  // Dragging a panel changes its position without changing its dimensions.
  // Coalesce style mutations so a group drag only needs one measurement.
  let request = 0
  const shift = new MutationObserver(() => {
    if (!request)
      request = requestAnimationFrame(() => {
        request = 0
        arrange()
      })
  })
  function watch(el) {
    resize.observe(el)
    shift.observe(el, { attributes: true, attributeFilter: ['style'] })
  }
  for (const el of [chat, ...obstacles, ...notices]) watch(el)
  window.addEventListener('resize', arrange)
  function position(el, cfg, count = 3) {
    const { x, y, width, spanX, spanY } = anchor
    const custom = cfg.mode === 'custom'
    const left = custom ? 6 + Math.round(cfg.x * spanX) : x
    const base = custom ? top + Math.round(cfg.y * spanY) : y
    const at = el === edit ? base - 36 : avoidNotices(left, base, width, innerHeight - 5, anchor.notices)
    if (at === null || (el === live && !custom && at !== base)) return false
    const style = el.style
    style.width = width + 'px'
    style.left = left + 'px'
    style.top = at + (3 - count) * line + 'px'
    return true
  }
  function hide() {
    revision = ''
    showing = []
    if (!live.hidden) {
      live.hidden = true
      live.replaceChildren()
    }
  }
  function clear() {
    clearTimeout(timer)
    queue = []
    hide()
  }
  const rows = (cfg) => queue.filter(({ r }) => cfg.incoming || r.way !== -1 || r.effect === 'link')
  function refresh() {
    if (!queue.length) return
    if (zone !== here() || !flying()) return clear()
    const now = performance.now()
    while (queue.length && queue[0].until <= now) queue.shift()
    clearTimeout(timer)
    if (edit.open) paintEditor()
    if (!queue.length) return hide()
    timer = setTimeout(refresh, Math.ceil(queue[0].until - now))
    const count = pref.mode === 'custom' ? 3 : pref.mode === 'auto' ? anchor?.available : 0
    if (!count || edit.open) return hide()
    showing = rows(pref).slice(-count)
    if (!showing.length) return hide()
    if (!position(live, pref, showing.length)) return hide()
    const stamp = showing.map((v) => v.r.key).join(',')
    if (stamp !== revision) {
      revision = stamp
      // Preserve previous DOM nodes. Only the new receipt flashes.
      for (const hit of showing) {
        if (!hit.node) {
          const t = document.createElement('template')
          t.innerHTML = printHit(hit.r)
          hit.node = t.content.firstElementChild
        }
      }
      const nodes = showing.map((hit) => hit.node)
      for (const child of [...live.children]) if (!nodes.includes(child)) child.remove()
      for (const [i, node] of nodes.entries())
        if (live.children[i] !== node) live.insertBefore(node, live.children[i] || null)
    }
    // Battle and scene packets may arrive in either order. Annotate only
    // the newest matching receipt, keeping its original timer and node.
    for (const loss of s.ruptures || []) {
      if (!sameLoss(s, loss)) continue
      const hit = showing.findLast(({ r }) => matchesHit(loss, r))
      if (!hit || hit.node.hasAttribute('data-destroyed')) continue
      hit.node.setAttribute('data-destroyed', '')
      hit.node.querySelector('small').textContent = '已毁'
      hit.node.setAttribute('aria-label', hit.r.name + '已毁，本舰造成 ' + layerSummary(hit.r.hp))
    }
    live.hidden = false
  }
  function receive(fresh) {
    if (!flying()) return clear()
    if (zone !== here()) {
      clear()
      zone = here()
    }
    const until = performance.now() + lifetime
    for (const r of fresh) {
      if (r.system !== s.scene.sector.id || r.orbit !== (s.scene.sector.orbit || 0)) continue
      queue.push({ r, until })
    }
    if (queue.length > 64) queue.splice(0, queue.length - 64)
    if (!anchor) arrange()
    else refresh()
  }
  function shown(fx) {
    return showing.some(
      ({ r }) =>
        r.n === fx.seq && r.effect === fx.effect && r.peer === (r.way === -1 ? fx.source : fx.victim),
    )
  }
  function disconnect() {
    clear()
    if (edit.open) finish(false)
  }
  function bind(id) {
    disconnect()
    const aid = document.getElementById('aidwatch')
    if (aid && !obstacles.includes(aid)) {
      obstacles.push(aid)
      watch(aid)
    }
    pilot = id
    pref = placement()
    if (pilot)
      try {
        pref = placement(JSON.parse(localStorage.getItem(key(id))))
      } catch {}
  }

  function paintEditor() {
    position(edit, draft)
    for (const b of edit.querySelectorAll('[data-mode]'))
      b.setAttribute('aria-pressed', String(b.dataset.mode === draft.mode))
    const incoming = edit.querySelector('[data-incoming]')
    incoming.disabled = draft.mode === 'space'
    incoming.setAttribute('aria-pressed', String(draft.incoming))
    const active = draft.mode === 'auto' ? anchor.available : draft.mode === 'space' ? 0 : 3
    const hits = active ? rows(draft).slice(-active) : []
    const msg =
      draft.mode === 'space'
        ? '伤害数字跟随舰船，拖动可改为固定位置'
        : !active
          ? '这里空间不足，自动使用舰旁数字'
          : draft.mode === 'auto'
            ? '通讯窗上方 · 最多显示 ' + active + ' 条'
            : '提示固定在这里 · 最多显示 3 条'
    const html = active && hits.length ? hits.map((h) => printHit(h.r)).join('') : '<p>' + msg + '</p>'
    if (preview.innerHTML !== html) preview.innerHTML = html
  }
  function finish(save) {
    if (!edit.open) return
    if (save) {
      pref = placement(draft)
      try {
        localStorage.setItem(key(pilot), JSON.stringify(pref))
      } catch {}
    }
    edit.close()
    drag = null
    draft = null
    restore?.()
    restore = null
    refresh()
  }
  function start(resume) {
    if (
      !pilot ||
      edit.open ||
      document.querySelector('dialog:modal,.ct-veil') ||
      document.body.classList.contains('cinema')
    )
      return false
    draft = { ...pref }
    restore = resume
    edit.showModal()
    arrange()
    return true
  }
  function move(x, y) {
    draft.mode = 'custom'
    draft.x = clamp((x - 6) / Math.max(1, anchor.spanX))
    draft.y = clamp((y + 36 - top) / Math.max(1, anchor.spanY))
    position(edit, draft)
  }
  edit.addEventListener('cancel', (ev) => {
    ev.preventDefault()
    finish(false)
  })
  edit.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation()
    if (ev.button !== 0 || drag || ev.target.closest('button')) return
    const box = edit.getBoundingClientRect()
    if (
      ev.clientX < box.left ||
      ev.clientX > box.right ||
      ev.clientY < box.top ||
      ev.clientY > box.bottom
    )
      return
    drag = { id: ev.pointerId, dx: ev.clientX - box.left, dy: ev.clientY - box.top }
    edit.setPointerCapture(ev.pointerId)
  })
  edit.addEventListener('pointermove', (ev) => {
    if (drag?.id !== ev.pointerId) return
    const repaint = draft.mode !== 'custom'
    move(ev.clientX - drag.dx, ev.clientY - drag.dy)
    if (repaint) paintEditor()
  })
  edit.addEventListener('lostpointercapture', () => {
    drag = null
  })
  edit.addEventListener('click', (ev) => {
    ev.stopPropagation()
    const ctl = ev.target.closest('button')?.dataset
    if (!ctl) return
    if (ctl.save !== undefined || ctl.cancel !== undefined) return finish(ctl.save !== undefined)
    if (ctl.mode) draft.mode = ctl.mode
    if (ctl.incoming !== undefined) draft.incoming = !draft.incoming
    paintEditor()
  })
  for (const key of ['wheel', 'dblclick', 'contextmenu'])
    edit.addEventListener(key, (ev) => {
      ev.stopPropagation()
      ev.preventDefault()
    })
  // The editor is modal. A key pressed here cannot become a flight order
  // (including a modifier tap released while the editor is still open).
  window.addEventListener(
    'keydown',
    (ev) => {
      if (!edit.open || !edit.matches(':modal') || !edit.contains(ev.target)) return
      ev.stopImmediatePropagation()
      if (ev.key === 'Tab' || ev.key === 'Enter' || ev.key === ' ') return
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
        ev.key
      ]
      if (ev.key === 'Escape') {
        ev.preventDefault()
        return finish(false)
      }
      if (/^F\d+$/.test(ev.key)) ev.preventDefault()
      if (!delta) return
      ev.preventDefault()
      const box = edit.getBoundingClientRect(),
        step = ev.shiftKey ? 1 : 10
      move(box.x + step * delta[0], box.y + step * delta[1])
      paintEditor()
    },
    true,
  )
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clear()
  })
  const damage = (loss) => (zone === here() && flying() ? closingDamage(loss, queue) : undefined)
  return { bind, clear, receive, refresh, disconnect, shown, start, damage }
}
