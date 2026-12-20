import { num, icon, escapeHTML as esc } from './icons.js'
import { items, syncTimes } from './ui.js'
import { herePort } from './galaxy.js'
import { updateDOM } from './controls.js'
import { holdWindow } from './holdfloat.js'
import { holdDrag } from './holddrag.js'
import { attachPressMenu, openPress, pressMenu, pressSource } from './pressmenu.js'
import { holdConfirm } from './holdconfirm.js'
import { holdInfo, holdPane, holdTools } from './holdview.js'
import { freeUnits, maxUnits, selection, stillCurrent, inventoryRows } from './holdplan.js'

const preference = 'swHoldView.1'
const input = 'input,textarea,select,[contenteditable]'
const tabs = { ship: 'hold', vault: 'vault' }
const chooseSide = (tab) => (tab === 'vault' ? 'vault' : 'ship')
const fields = ['index', 'units', 'value', 'family']

// A single view and command queue travel with the cargo window. No polling
// of exchange.item is performed here: a pinned inventory must not replace
// a live order book while the player is typing a price.
export function stowage(s, { panel, send, act, toast, cue, line }) {
  const root = document.createElement('div')
  root.className = 'hold-board'
  const workspace = document.querySelector('#dialog')
  let v,
    view,
    pending,
    requestAt = -Infinity,
    lastExchange,
    lastBill,
    lastParcel,
    lastBooks,
    lastEquipment,
    openingRecipe
  let pinned = false,
    serial = 0,
    owner = null,
    flash,
    inline
  const d = {
    selection: 0,
    side: 'ship',
    item: 0,
    ids: [],
    filter: '',
    list: false,
    empty: false,
    multi: false,
    sort: 'index',
    explicit: false,
  }
  try {
    const pref = JSON.parse(localStorage.getItem(preference))
    if (pref) {
      d.list = pref.list === true
      d.empty = pref.empty === true
      if (fields.includes(pref.sort)) d.sort = pref.sort
    }
  } catch {}
  const save = () => {
    try {
      localStorage.setItem(preference, JSON.stringify({ list: d.list, empty: d.empty, sort: d.sort }))
    } catch {}
  }
  const frame = holdWindow({ expand, close: closeFloat, resized: paint })
  const sheet = holdConfirm(s, submit)
  const drag = holdDrag(root, () => ({ v, d, busy: !!pending }), {
    drop(g) {
      if (!check(g.order)) return
      choose(g.side, g.ids, g.i)
      if (g.split) return sheet.open(g.base, { split: { side: g.side, i: g.i } })
      approve(g.order)
    },
    message: (msg) => notify(msg, true),
    finish: paint,
  })
  const available = () => s.features?.stores && s.self && s.scene && s.me?.id === s.id
  const here = () =>
    available() && v?.port === herePort(s) && v.class === (s.self.class || 0) && v.docked === !!s.self.docked
  const wants = () => inline || pinned || openingRecipe || sheet.active() || pending
  function fetch(force = false) {
    if (!available() || !s.request) return
    const now = performance.now()
    if (now - requestAt < (force ? 70 : 560)) return
    requestAt = now
    s.request('stores')
  }
  function notify(msg, error = false) {
    clearTimeout(flash?.timer)
    flash = {
      msg,
      error,
      timer: setTimeout(() => {
        flash = null
        paint()
      }, 3500),
    }
    if (!root.isConnected || (pinned && frame.collapsed() && !inline)) toast(msg)
    else {
      line('log', '装卸', msg)
      paint()
    }
  }
  function selectDefault(item) {
    if (!v) return
    const rows = inventoryRows(v, s.catalog, d.side, d.filter, d.sort, item ?? -1, d.empty)
    const n =
      rows.find((r) => r.i === item)?.i ??
      rows.find((r) => r.available > 0)?.i ??
      rows.find((r) => r.count)?.i ??
      -1
    d.selection++
    d.item = n < 0 ? 0 : n
    d.ids = n < 0 ? [] : [n]
    d.explicit = n >= 0 && item === n
    d.anchor = d.item
  }
  function choose(side, ids, item, explicit = false) {
    d.selection++
    d.side = side
    d.ids = ids
    d.item = item
    d.explicit = explicit
    if (inline && view) {
      view.item = item
      view.focusItem = explicit
      if (view.tab !== tabs[side]) panel.cargoSide(tabs[side])
    }
    paint()
  }
  function paint() {
    if (!root.isConnected || drag.moving()) return
    if (frame.el.open && s.self) frame.meter(num(items(s.self)) + ' / ' + num(s.self.capacity) + ' m³')
    if (!here() || !s.catalog || !s.brief) {
      updateDOM(
        root,
        `<div class="hold-sync">${icon('cargo', 26)}正在核对库存…<button data-store="reload">刷新</button></div>`,
      )
      return
    }
    if (!inline && frame.collapsed()) return
    const msg = pending
      ? '正在确认装卸…'
      : flash?.msg ||
        (v.docked
          ? matchMedia('(pointer: coarse)').matches
            ? '点选货物，填写数量后装卸　·　✓ 多选'
            : '拖动整组转移　·　Shift 拖动拆分　·　Ctrl 或 ⌘ 多选'
          : '航行中　·　停靠后可存取本港物资')
    const status = `<div class="hold-status${flash?.error ? ' hold-error' : flash ? ' hold-success' : ''}" role="status">
      ${icon(pending ? 'repeat' : flash ? (flash.error ? 'info' : 'check') : v.docked ? 'dock' : 'ship', 14)}
      <span>${esc(msg)}</span><button type="button" data-store="reload" title="刷新库存" aria-label="刷新库存">${icon('reset', 14)}</button></div>`
    updateDOM(
      root,
      holdTools(d, !inline, v.docked && s.lift?.can()) +
        `<div class="hold-pair">${holdPane(s, v, d, 'ship')}${holdPane(s, v, d, 'vault')}</div>` +
        holdInfo(s, v, d, pending) +
        status,
    )
    lastBooks = s.brief.career.books?.order
    lastEquipment = s.brief.career.equipment?.order
    lastBill = s.freight?.active?.id
    lastParcel = s.brief.career.task?.ports?.ticket ?? s.brief.career.task?.until
    syncTimes(s, root)
    preview()
  }
  function preview() {
    const qty = root.querySelector('#moveQty')
    const label = root.querySelector('.hold-next')
    if (!qty || qty.disabled || !v || !label) return
    const n = qty.valueAsNumber
    const valid = qty.checkValidity() && Number.isSafeInteger(n)
    const order = valid && selection(v, d.side, d.ids, n)
    label.classList.toggle('hold-error', !valid || !!order.reason)
    label.textContent = !valid
      ? '请输入 1 至 ' + qty.max + ' 的整数'
      : order.reason || '装卸后　' + num(order.after) + ' / ' + num(v.capacity) + ' m³'
    const b = root.querySelector('[data-store=move]')
    b.disabled = !valid || !!order.reason
  }
  function check(order) {
    if (pending) return false
    if (!here() || !stillCurrent(order, v)) {
      notify('库存或停靠位置已变化，请重新核对', true)
      fetch(true)
      return false
    }
    return true
  }
  function submit(order) {
    if (!check(order)) return
    if (order.reason) return notify(order.reason, true)
    const ref = ++serial
    if (!send('stow', { ref, origin: order.origin, stow: order.stow })) return
    pending = { ref, order, at: performance.now() }
    clearTimeout(flash?.timer)
    flash = null
    paint()
  }
  function approve(order) {
    if (!check(order)) return
    if (order.reason) return notify(order.reason, true)
    if (order.stow.lines.length > 1) sheet.open(v, { order })
    else submit(order)
  }
  function refreshBills() {
    s.request()
    panel.syncBills()
  }
  function receive(m) {
    if (!available() || !Array.isArray(m.ship) || !Array.isArray(m.vault)) return
    const prior = v
    v = m
    if (m.ref && pending?.ref === m.ref) {
      const { order } = pending
      pending = null
      if (m.error) notify(m.error + '，本单未执行', true)
      else {
        const msg = [
          order.unload ? '存入本港 ' + num(order.unload) + ' m³' : '',
          order.load ? '已装船 ' + num(order.load) + ' m³' : '',
        ]
          .filter(Boolean)
          .join('　·　')
        s.lift?.record(m, order)
        notify(msg)
        cue('click')
        d.multi = false
        d.explicit = false
        d.ids = d.ids.filter((i) => v[d.side][i] > 0)
        if (!d.ids.length) selectDefault()
        else {
          d.selection++
          d.item = d.ids[0]
        }
      }
      refreshBills()
    } else if (pending?.uncertain && !m.ref) {
      pending = null
      notify('已重新核对库存，请查看两侧数量', true)
      refreshBills()
    }
    if (here()) {
      if (!prior || prior.port !== m.port || prior.class !== m.class || prior.docked !== m.docked) {
        d.multi = false
        selectDefault(inline && view?.focusItem ? view.item : null)
      } else if (!d.ids.length && !d.multi && !d.filter && v[d.side].some(Boolean)) selectDefault()
      else if (!d.explicit && d.ids.some((i) => !v[d.side][i])) {
        // A fill may remove a selected stack between two input events.
        // Clear the selection instead of submitting a smaller basket.
        d.selection++
        d.ids = []
        d.multi = true
        notify('选中的库存已变化，请重新选择', true)
      }
      if (openingRecipe) {
        const job = openingRecipe
        openingRecipe = null
        if (m.port === job.port && m.class === job.hull && m.docked && panel.recipeOpen(job.id, job.count))
          sheet.open(v, { recipe: job })
      }
    }
    sheet.sync(here() ? m : null)
    paint()
  }
  function needsRead() {
    return s.self.rev > v.rev || items(s.self) !== v.used || (s.me.units || 0) !== v.reserved
  }
  function tick() {
    if (!s.features?.stores || !wants() || !available()) return
    if (!here()) {
      sheet.sync(null)
      if (drag.active()) drag.cancel()
      paint()
      fetch()
      return
    }
    if (needsRead()) fetch()
    // The private bill and brief can arrive after inventory, including in
    // a detached hold. Refresh the address even if no stack has changed.
    const task = s.brief?.career?.task
    if (
      lastEquipment !== s.brief?.career?.equipment?.order ||
      lastBooks !== s.brief?.career?.books?.order ||
      lastBill !== s.freight?.active?.id ||
      lastParcel !== (task?.ports?.ticket ?? task?.until)
    )
      paint()
  }
  function poll() {
    if (!s.features?.stores || !wants() || !available()) return
    const now = performance.now()
    if (pending && now - pending.at > 5000 && !pending.uncertain) {
      pending.uncertain = true
      fetch(true)
    }
    if (openingRecipe && now - openingRecipe.at > 6000) {
      openingRecipe = null
      toast('本港库存还未同步，请稍后重试')
    }
    if (!here() || now - requestAt > (document.hidden || (!inline && frame.collapsed()) ? 12000 : 3800))
      fetch()
    if (s.exchange && s.exchange !== lastExchange) {
      lastExchange = s.exchange
      if (here() && lastExchange.sector === v.port && lastExchange.vault?.some((n, i) => n !== v.vault[i]))
        fetch(true)
    }
  }
  function connect(next) {
    const changed = owner !== next
    owner = next
    drag.cancel()
    sheet.close()
    v = pending = openingRecipe = lastExchange = null
    requestAt = -Infinity
    clearTimeout(flash?.timer)
    flash = null
    if (changed) {
      pinned = false
      d.filter = ''
      d.item = 0
      d.side = 'ship'
      d.ids = []
      d.explicit = d.multi = false
      frame.hide()
      if (view) {
        view.item = 0
        view.focusItem = false
      }
    }
    root.replaceChildren()
    root._template = null
  }
  // Coming back to the same berth and class does not imply the stacks
  // are unchanged. Never paint a previous trip while a fresh read is in flight.
  function reopen() {
    if (!pending && (!here() || needsRead())) v = null
  }
  function mount(container, page) {
    if (container === inline && view === page) {
      if (!drag.active()) paint()
      return
    }
    reopen()
    frame.hide()
    inline = container
    view = page
    d.side = chooseSide(view.tab)
    d.multi = false
    d.filter = ''
    d.ids = []
    if (here()) selectDefault(view.focusItem ? view.item : null)
    inline.append(root)
    paint()
    fetch(true)
  }
  function float() {
    if (!s.features?.stores || !pinned || inline) return
    reopen()
    frame.seat.append(root)
    frame.show()
    paint()
    fetch(true)
  }
  function unmount() {
    openingRecipe = null
    if (!inline) return
    drag.cancel()
    inline = view = null
    if (pinned) float()
    else root.remove()
  }
  function detach() {
    if (!s.features?.stores || !s.self) return
    pinned = true
    if (inline) panel.close()
    float()
    if (innerWidth < 1030 && workspace.open) panel.close()
    frame.reveal()
    paint()
  }
  function closeFloat() {
    pinned = false
    if (!inline) {
      drag.cancel()
      frame.hide()
      root.remove()
    }
  }
  function expand() {
    const tab = tabs[d.side]
    const item = d.ids.length ? d.item : undefined
    closeFloat()
    panel.open('cargo', { tab, item }, true)
  }
  function toggle() {
    if (sheet.active() || !s.features?.stores || !document.querySelector('#checkAction').hidden) return
    if (frame.el.open && !inline) closeFloat()
    else detach()
  }
  function recipe(id, count) {
    if (
      !available() ||
      !s.self.docked ||
      !s.catalog.recipes[id] ||
      pending ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 25
    )
      return
    openingRecipe = { id, count, hull: s.self.class || 0, port: herePort(s), at: performance.now() }
    requestAt = -Infinity
    fetch(true)
  }
  function selectItems(side, i, e) {
    const add = d.multi || e.ctrlKey || e.metaKey
    let ids = [i]
    if (side === d.side && e.shiftKey && !add) {
      const shown = visible(side)
      const a = shown.indexOf(d.anchor),
        b = shown.indexOf(i)
      if (a >= 0 && b >= 0) ids = shown.slice(Math.min(a, b), Math.max(a, b) + 1)
    } else {
      d.anchor = i
      if (add && side === d.side) ids = d.ids.includes(i) ? d.ids.filter((k) => k !== i) : [...d.ids, i]
    }
    if (ids.length > 1) ids = ids.filter((k) => freeUnits(v, side, k) > 0)
    choose(side, ids, ids.includes(i) ? i : (ids.at(-1) ?? i), ids.length === 1 && !v[side][ids[0]])
  }
  function visible(side) {
    return [...root.querySelectorAll('[data-bin=' + side + '] .hold-stack')]
      .map((b) => +b.dataset.item)
      .filter((i) => freeUnits(v, side, i) > 0)
  }
  function transfer() {
    const qty = root.querySelector('#moveQty')
    if (qty && (!qty.reportValidity() || !Number.isSafeInteger(qty.valueAsNumber))) return
    if (!d.ids.length || !here() || pending) return
    approve(selection(v, d.side, d.ids, qty?.valueAsNumber))
  }
  function go(page, opts) {
    if (pinned && !inline && innerWidth < 1030) frame.el.classList.remove('hold-back')
    panel.open(page, opts, true)
  }
  function fly(op) {
    if (inline) panel.close()
    if (frame.el.open && innerWidth < 900) closeFloat()
    act(op)
  }
  function clearFilter() {
    d.filter = ''
    const field = root.querySelector('#holdSearch')
    if (field) field.value = ''
    paint()
  }
  function pressRows(i) {
    if (!here() || pending || sheet.active() || !s.features?.workshop || !document.querySelector('#checkAction').hidden) return {}
    const row=pressSource('cargo',i,freeUnits(v,'ship',i))
    const picked = row && d.side==='ship' && d.ids.includes(i) && d.ids.length>1 &&
      d.ids.every(id=>id<=3 && freeUnits(v,'ship',id)>0)
      ? Object.fromEntries(d.ids.map(id=>[id,freeUnits(v,'ship',id)])):null
    return {row,picked}
  }
  attachPressMenu(s,workspace,go)
  function click(e) {
    e.stopPropagation()
    const b = e.target.closest('button')
    if (!b || b.disabled || sheet.active()) return
    const op = b.dataset.store
    if (op === 'reload') return fetch(true)
    if (!here() || !op || !document.querySelector('#checkAction').hidden) return
    cue('click')
    const side = b.closest('[data-bin]')?.dataset.bin
    const item = d.item
    switch (op) {
      case 'drawings':
        return go('cargo', { tab: 'press', listKind: 'own', smallView: 'list' })
      case 'refraction':
        return go('ship',{tab:'shipSystems',sysTab:'prism',psMode:'vault',psId:+b.dataset.serial})
      case 'standard':
        return go('cargo',{tab:'parcel',parcelKey:+b.dataset.product,section:'assets',small:'trade'})
      case 'gear':
        return go('cargo', { tab: 'parts', item: +b.dataset.gear, view: 'assets' })
      case 'book': {
        const skill = +b.dataset.skill
        const stash = side === 'ship' ? 'hold' : 'depot'
        const review = e.type === 'contextmenu' && (v.docked || side === 'ship')
        return go('cargo', {
          tab: 'books',
          item: skill,
          explicitBook: true,
          stash: review ? stash : null,
          port: v.port,
        })
      }
      case 'lift':
        if (!v.docked || !s.lift?.can()) return
        if (inline) detach()
        return act('bay-lift')
      case 'detach':
        return detach()
      case 'clear':
        return clearFilter()
      case 'empty':
      case 'list':
      case 'multi':
        d[op] = !d[op]
        if (op === 'multi' && !d.multi && d.ids.length > 1) d.ids = [d.item]
        if (op === 'multi' && d.multi) d.ids = []
        if (op === 'empty' && !d.empty && !d.explicit) d.ids = d.ids.filter((i) => v[d.side][i])
        save()
        return paint()
      case 'clearSelection':
        d.multi = false
        return choose(d.side, [], d.item)
      case 'focus': {
        const n = visible(side)[0]
        return choose(side, n == null ? [] : [n], n ?? 0)
      }
      case 'all': {
        const ids = visible(side)
        if (ids.length) choose(side, ids, ids[0])
        return
      }
      case 'select':
        return selectItems(side, +b.dataset.item, e)
      case 'unload': {
        const ids = v.ship.flatMap((_, i) => (freeUnits(v, 'ship', i) > 0 ? [i] : []))
        return approve(selection(v, 'ship', ids))
      }
      case 'move':
        return transfer()
      case 'full': {
        const q = root.querySelector('#moveQty')
        q.value = q.max
        return preview()
      }
      case 'issue':
        return go('tasks', { tab: 'freight', desk: 'issue', item })
      case 'assets':
        return go('cargo', { tab: 'assets' })
      case 'task':
        return go('tasks', { tab: 'active' })
      case 'freight':
        return go('tasks', { tab: 'freight', desk: 'active' })
      case 'listGoods':
        return go('market', { tab: 'book', item, side: 'sell', orderSource: 'vault' })
      case 'compress': {
        const { row, picked } = pressRows(item)
        if (row && d.side==='ship') return openPress(s,go,row,picked)
        return
      }
      case 'market':
        return go('market', { tab: 'desk', item: s.catalog.goods[item].tradable ? item : 0 })
      case 'design':
        return go('industry', { tab: 'design', item: +b.dataset.index })
      case 'quay':
        return go('market', { tab: 'quay' })
      case 'mine':
        return fly('assay')
      case 'dock':
        return fly('dock')
      case 'consume':
      case 'reserve':
      case 'settle':
        if (send(op, op === 'consume' ? { item } : {})) {
          requestAt = -Infinity
          fetch(true)
          refreshBills()
        }
    }
  }
  // A macOS Control-click can dispatch just contextmenu (Chromium), just
  // click (Firefox), or both (WebKit). Bind the toggle to the physical
  // press. A timeout would swallow a quick second selection of the same
  // item. Keyboard activation has no pointerdown or click count.
  let controlPick = ''
  root.addEventListener(
    'pointerdown',
    () => {
      controlPick = ''
    },
    true,
  )
  function pickOnce(e) {
    const context = e.type === 'contextmenu'
    if (context && !(e.ctrlKey && e.button === 0)) {
      const goods = e.target.closest('[data-bin="ship"] .hold-stack')
      if (goods) {
        const { row, picked } = pressRows(Number(goods.dataset.item))
        if (row && pressMenu(e,s,go,[row],picked)) return
      }
    }
    if (context && e.target.closest('.hold-book')) {
      e.preventDefault()
      return click(e)
    }
    const stack = e.button === 0 && e.target.closest('.hold-stack')
    if (context && (!stack || !e.ctrlKey)) return
    if (context) e.preventDefault()
    if (stack && (context || e.detail)) {
      if (controlPick && controlPick !== e.type) {
        controlPick = ''
        e.stopPropagation()
        return
      }
      if (e.ctrlKey) controlPick = e.type
    }
    click(e)
  }
  root.addEventListener('click', pickOnce)
  root.addEventListener('contextmenu', pickOnce)
  root.addEventListener('input', (e) => {
    e.stopPropagation()
    if (e.target.id === 'moveQty') return preview()
    if (e.target.id === 'holdSearch') {
      d.filter = e.target.value
      paint()
      // Hidden items may not be moved by a visible selection.
      const ids = visible(d.side)
      const selected = d.ids.filter((i) => ids.includes(i))
      if (selected.length !== d.ids.length) choose(d.side, selected, selected[0] ?? 0)
    }
  })
  root.addEventListener('change', (e) => {
    e.stopPropagation()
    if (e.target.id === 'holdSort' && fields.includes(e.target.value)) {
      d.sort = e.target.value
      save()
      paint()
    }
  })
  root.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    const tile = e.target.closest('.hold-stack')
    const key = e.key
    if (e.target.id === 'holdSearch' && key === 'Escape' && d.filter) {
      e.preventDefault()
      e.stopPropagation()
      return clearFilter()
    }
    if (e.target.id === 'moveQty' && key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) transfer()
    }
    if (!tile) return
    const side = tile.closest('[data-bin]').dataset.bin
    if ((e.metaKey || e.ctrlKey) && e.code === 'KeyA') {
      e.preventDefault()
      e.stopPropagation()
      const ids = visible(side)
      if (ids.length) choose(side, ids, ids[0])
    } else if (key === 'Enter' && e.shiftKey && !e.repeat && here() && v.docked) {
      e.preventDefault()
      e.stopPropagation()
      const i = +tile.dataset.item
      if (maxUnits(v, side, i) > 0) sheet.open(v, { split: { side, i } })
    }
  })
  function key(e) {
    if (sheet.active()) return true
    if (drag.active() && e.key === 'Escape') {
      e.preventDefault()
      drag.cancel()
      return true
    }
    if (
      !e.isComposing &&
      e.code === 'Space' &&
      !e.metaKey &&
      !e.altKey &&
      !s.self?.docked &&
      frame.el.open &&
      !workspace.open &&
      frame.el.contains(e.target) &&
      e.target.matches('button')
    ) {
      e.preventDefault()
      if (!e.repeat) act('stop')
      return true
    }
    if (e.isComposing || e.repeat || !s.features?.stores) return false
    if (e.altKey && e.shiftKey && e.code === 'KeyC' && !e.metaKey && !e.ctrlKey && !e.target.matches(input)) {
      e.preventDefault()
      toggle()
      return true
    }
    if (frame.el.open && !inline) {
      if (e.key === 'Escape' && (frame.el.contains(e.target) || !workspace.open)) {
        e.preventDefault()
        closeFloat()
        return true
      }
      if (frame.el.contains(e.target) && e.target.matches('button') && ['Enter', ' '].includes(e.key))
        return true
    }
    return false
  }
  function minimize() {
    if (frame.el.open && !inline && !frame.collapsed()) frame.fold()
  }
  function forLift() {
    if (frame.el.open && !inline) {
      if (frame.collapsed()) {
        frame.reveal()
        paint()
      } else closeFloat()
    } else detach()
  }
  return {
    connect,
    mount,
    unmount,
    tick,
    poll,
    receive,
    key,
    toggle,
    recipe,
    minimize,
    forLift,
    disconnect: () => connect(owner),
  }
}
