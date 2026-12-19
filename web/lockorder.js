// Order only live instruments, never the owner's sensor array. New contacts
// have no relationship to the pilot who formerly occupied the same channel.
export function reconcile(lines, ids) {
  const live = new Set(ids)
  const next = lines.map((line) => line.filter((id) => live.delete(id))).filter((line) => line.length)
  if (!next.length) return ids.length ? [ids.slice()] : []
  next[0].push(...live)
  return next
}

export function placeDial(lines, id, row, index) {
  if (!lines.some((slot) => slot.includes(id)) || row < 0 || row > 1) return lines
  const next = lines.map((line) => line.filter((other) => other !== id))
  const list = (next[row] ??= [])
  list.splice(Math.max(0, Math.min(index, list.length)), 0, id)
  return next.filter((line) => line.length)
}

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const chord = (e) => e.ctrlKey || e.metaKey || e.shiftKey || e.altKey
const serial = (lines) => JSON.stringify(lines)
const key = 'sw.sight-fixed.1'

// The first lock is normally at the right. Insertion follows that same
// direction. A drop at a neighbour's centre moves through it in either
// direction, without making the pilot aim at a one-pixel gap.
export function dropAt(lines, frames, id, x, y, stack) {
  const areas = lines.map((line) => line.map((k) => frames.get(k)))
  const all = areas.flat()
  if (!all.length || all.some((a) => !a)) return
  const left = Math.min(...all.map((b) => b.left)),
    right = Math.max(...all.map((b) => b.right))
  const top = Math.min(...all.map((b) => b.top)),
    bottom = Math.max(...all.map((b) => b.bottom))
  if (x < left - 48 || x > right + 24 || y < top - 24) return
  const newLine = stack && areas.length === 1 && all.length > 1
  if (y > bottom + (newLine ? 112 : 28)) return
  const split = areas[1]
    ? (areas[1][0].top + Math.max(...areas[0].map((b) => b.bottom))) / 2
    : bottom + 9
  const row = (areas[1] || newLine) && y >= split ? 1 : 0
  const line = lines[row] || []
  let index = 0
  const current = line.indexOf(id)
  for (const [i, sibling] of line.entries()) {
    if (sibling === id) continue
    const b = frames.get(sibling)
    if (x < (b.left + b.right) / 2 + (current >= 0 && i > current ? 7 : -7)) index++
  }
  const other = line.filter((k) => k !== id)
  const col = index === 0 ? right : frames.get(other[index - 1]).left - 1.5
  const barTop = areas[row]?.[0].top ?? bottom + 12
  const barEnd = areas[row] ? Math.max(...areas[row].map((b) => b.bottom)) : barTop + 47
  return {
    next: placeDial(lines, id, row, index),
    row,
    index,
    left,
    right,
    col,
    top: barTop,
    height: barEnd - barTop,
    create: !line.length,
  }
}

const stop = (ev) => {
  ev.preventDefault()
  ev.stopImmediatePropagation()
}
const keys = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 1, ArrowUp: -1 }

export function dialOrder(s, box, toast, blocked) {
  const tall = matchMedia('(min-width:900px) and (min-height:670px)')
  const canMove = () =>
    box.parentNode === document.body &&
    innerWidth >= 900 &&
    !document.body.matches('.range-open,.cinema,.moored') &&
    !s.commandRose?.active()
  const tiles = () => [...box.children].filter((n) => n.dataset.contact)
  let layout = null,
    press = null,
    suppress = false,
    fixed = false,
    overlay
  let membership = []
  try {
    fixed = localStorage.getItem(key) === '1'
  } catch {}
  box.toggleAttribute('data-fixed', fixed)
  const active = () => (layout && tall.matches ? layout : [membership])
  const hint = () =>
    fixed
      ? '已固定布局 · 右键手柄解除'
      : '拖动排序 · Shift 加方向键移动' + (s.roseDelay ? ' · 长按打开轮盘' : '')
  function arrange(lines) {
    layout = lines
    const nodes = tiles()
    const byId = new Map(nodes.map((n) => [n.dataset.contact, n]))
    membership = lines
      ? lines.flat()
      : nodes.sort((a, b) => a.dataset.channelSlot - b.dataset.channelSlot).map((n) => n.dataset.contact)
    const stack = lines?.length > 1
    box.toggleAttribute('data-split', stack)
    if (stack) box.style.setProperty('--lock-count', Math.max(...lines.map((l) => l.length)))
    else box.style.removeProperty('--lock-count')
    const widest = stack && (lines[0].length >= lines[1].length ? lines[0] : lines[1])
    let before = box.firstElementChild
    for (const id of membership) {
      const node = byId.get(id)
      if (node !== before) {
        if (box.moveBefore) box.moveBefore(node, before)
        else box.insertBefore(node, before)
      }
      before = node.nextElementSibling
      node.toggleAttribute('data-handle', stack && widest.at(-1) === id)
      if (stack) {
        const row = lines[0].includes(id) ? 0 : 1
        node.style.gridRow = String(row + 1)
        node.style.gridColumn = String(-2 - lines[row].indexOf(id))
      } else {
        node.style.removeProperty('grid-row')
        node.style.removeProperty('grid-column')
      }
      const grip = node.querySelector('.sight-handle')
      grip.title = fixed
        ? '已固定布局 · 右键或 Shift+F10 解除'
        : '拖动整栏 · 右键固定 · 双击或 Home 还原位置和顺序'
      grip.setAttribute('aria-label', grip.title)
    }
  }
  function sync() {
    const all = tiles().map((n) => n.dataset.contact)
    if (all.length === membership.length && all.every((k, i) => membership[i] === k)) return
    if (press) cancel()
    // Default order is by channel. Once manually arranged, retain order
    // across losses and let the primary row accept fresh sensor results.
    arrange(all.length && layout ? reconcile(layout, all) : null)
  }
  function toggle() {
    cancel()
    fixed = !fixed
    box.toggleAttribute('data-fixed', fixed)
    try {
      localStorage.setItem(key, fixed ? '1' : '0')
    } catch {}
    arrange(layout)
    toast(fixed ? '已固定锁定栏 · 右键手柄解除' : '可以拖动锁定肖像或整体移动', false)
  }
  function reset() {
    if (!fixed) {
      cancel()
      arrange(null)
    }
  }
  function cancel() {
    const p = press
    if (!p) return
    press = null
    if (!p.dragging) return
    delete box.dataset.sorting
    delete p.node.dataset.moving
    overlay?.remove()
    if (box.hasPointerCapture(p.pointer)) box.releasePointerCapture(p.pointer)
  }
  function frames() {
    return new Map(tiles().map((n) => [n.dataset.contact, n.getBoundingClientRect()]))
  }
  function preview(ev) {
    const { id, lines, node } = press
    const plan = dropAt(lines, frames(), id, ev.clientX, ev.clientY, tall.matches)
    if (!overlay) {
      overlay = document.createElement('div')
      overlay.id = 'dial-drop'
      overlay.setAttribute('aria-hidden', 'true')
      overlay.innerHTML = '<i></i><span></span><div><b></b><small></small></div>'
    }
    if (!overlay.isConnected) {
      overlay.querySelector('b').textContent =
        '通道 ' + node.dataset.channelSlot + '　' + node.querySelector('.sight-info b').textContent
      document.body.append(overlay)
    }
    const [bar, lane, card] = overlay.children
    card.style.transform =
      'translate(' +
      clamp(ev.clientX + 14, 6, innerWidth - 208) +
      'px,' +
      clamp(ev.clientY + 20, 6, innerHeight - 63) +
      'px)'
    card.lastChild.textContent = !plan
      ? '松开取消'
      : plan.create
        ? '拖到第二排'
        : serial(plan.next) === serial(lines)
          ? '保持原位'
          : '第 ' + (plan.row + 1) + ' 排 · 从右数第 ' + (plan.index + 1) + ' 个'
    lane.hidden = !plan?.create
    bar.hidden = !plan
    if (!plan) return
    bar.style.transform = 'translate(' + Math.round(plan.col) + 'px,' + Math.round(plan.top) + 'px)'
    bar.style.height = Math.round(plan.height) + 'px'
    if (plan.create) {
      lane.style.transform = 'translate(' + Math.round(plan.left) + 'px,' + Math.round(plan.top) + 'px)'
      lane.style.width = Math.round(plan.right - plan.left) + 'px'
      lane.style.height = plan.height + 'px'
    }
    return plan
  }
  window.addEventListener(
    'pointerdown',
    (ev) => {
      if (press) {
        const dragging = press.dragging
        cancel()
        if (dragging) {
          stop(ev)
          return
        }
      }
      suppress = false
      const node = ev.target.closest?.('#locks .subject')?.closest('[data-contact]')
      if (
        !node ||
        !ev.isPrimary ||
        ev.button ||
        chord(ev) ||
        ev.defaultPrevented ||
        blocked(ev) ||
        !canMove() ||
        fixed ||
        membership.length < 2 ||
        ev.pointerType === 'touch'
      )
        return
      press = {
        pointer: ev.pointerId,
        node,
        id: node.dataset.contact,
        x: ev.clientX,
        y: ev.clientY,
        lines: active(),
      }
    },
    true,
  )
  box.addEventListener('dragstart', (ev) => {
    if (press) ev.preventDefault()
  })
  window.addEventListener(
    'pointermove',
    (ev) => {
      if (ev.pointerId !== press?.pointer) return
      if (!canMove() || blocked(ev) || chord(ev) || !(ev.buttons & 1)) return cancel()
      if (!press.dragging) {
        if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < 7) return
        s.commandRose?.close()
        press.dragging = true
        suppress = true
        box.setPointerCapture(ev.pointerId)
        box.dataset.sorting = ''
        press.node.dataset.moving = ''
      }
      stop(ev)
      preview(ev)
    },
    true,
  )
  window.addEventListener(
    'pointerup',
    (ev) => {
      if (ev.pointerId !== press?.pointer) return
      if (!press.dragging) return cancel()
      stop(ev)
      const plan = ev.button === 0 && !chord(ev) && canMove() && !blocked(ev) && preview(ev)
      const prior = press.lines
      cancel()
      if (plan && serial(plan.next) !== serial(prior)) arrange(plan.next)
    },
    true,
  )
  for (const name of ['click', 'dblclick']) {
    window.addEventListener(
      name,
      (ev) => {
        if (suppress && ev.detail) stop(ev)
      },
      true,
    )
  }
  // A focus change from the overview to the pressed button also emits a
  // capturing blur. Only a loss of the browser window should end this drag.
  for (const name of ['pagehide', 'blur', 'resize']) window.addEventListener(name, cancel)
  window.addEventListener('pointercancel', cancel, true)
  box.addEventListener('lostpointercapture', (ev) => {
    if (press?.pointer === ev.pointerId) cancel()
  })
  document.addEventListener('visibilitychange', cancel)
  window.addEventListener(
    'contextmenu',
    (ev) => {
      if (press?.dragging) {
        cancel()
        stop(ev)
        return
      }
      if (ev.target.closest?.('#locks .sight-handle') && canMove()) {
        stop(ev)
        toggle()
      }
    },
    true,
  )
  window.addEventListener(
    'keydown',
    (ev) => {
      if (press?.dragging) {
        stop(ev)
        if (ev.key === 'Escape' || chord(ev)) cancel()
        return
      }
      if (ev.isComposing || ev.repeat || !canMove()) return
      if (
        ev.target.closest?.('#locks .sight-handle') &&
        (ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10'))
      ) {
        stop(ev)
        return toggle()
      }
      const node = ev.target.closest?.('#locks .subject')?.closest('[data-contact]')
      if (!node || !ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey || !keys[ev.key] || blocked(ev))
        return
      stop(ev)
      if (fixed || membership.length < 2) return
      const lines = active(),
        id = node.dataset.contact,
        row = lines.findIndex((line) => line.includes(id))
      if (row < 0) return
      const column = lines[row].indexOf(id)
      let next
      if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
        const dest = row + keys[ev.key]
        if (!tall.matches || dest < 0 || dest > 1) return
        next = placeDial(lines, id, dest, column)
      } else {
        next = placeDial(lines, id, row, column + keys[ev.key])
      }
      arrange(next)
      node.querySelector('.subject').focus({ preventScroll: true })
    },
    true,
  )
  return { sync, reset, hint, order: () => membership }
}
