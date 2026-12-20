// The detachable canvas belongs to the hull viewer. Keep all pointer state
// and callbacks scoped to one inspection, including an interrupted drag.
export function castTouch(stage, holder, canvas, signal) {
  const caption = document.createElement('div')
  caption.className = 'ct-pointer'
  caption.hidden = true
  caption.setAttribute('aria-hidden', 'true')
  const tag = document.createElement('b')
  const name = document.createElement('span')
  caption.append(tag, name)
  holder.append(caption)
  const title = canvas.title,
    label = canvas.getAttribute('aria-label')
  canvas.removeAttribute('title')
  canvas.setAttribute(
    'aria-label',
    holder.dataset.aircraft
      ? '单击选择组件或查看单机，拖动旋转，滚轮缩放，双击复位'
      : '单击选择组件，拖动旋转，滚轮缩放，双击复位',
  )
  let point,
    press,
    last = 0
  const listen = (event, callback) => canvas.addEventListener(event, callback, { signal })
  function hide() {
    point = null
    caption.hidden = true
    canvas.style.cursor = ''
  }
  function pick(clientX, clientY) {
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height || !holder.isConnected) return
    const x = ((clientX - box.left) * holder.clientWidth) / box.width
    const y = ((clientY - box.top) * holder.clientHeight) / box.height
    if (x < 0 || y < 0 || x >= holder.clientWidth || y >= holder.clientHeight) return
    const role = stage.pick(x, y)
    return { x, y, role }
  }
  function track(now) {
    if (!point || press || now - last < 110) return
    last = now
    const hit = pick(point.x, point.y)
    if (!hit?.role) {
      canvas.style.cursor = ''
      caption.hidden = true
      return
    }
    const member = typeof hit.role === 'number'
    const index = member ? hit.role - 1 : holder.partNames.indexOf(hit.role)
    if (index < 0) return hide()
    canvas.style.cursor = 'pointer'
    const text = member ? (index ? '僚机 · 查看单机' : '长机 · 查看单机') : hit.role
    const ordinal = String(index + 1).padStart(2, '0')
    if (name.textContent !== text || tag.textContent !== ordinal) {
      tag.textContent = ordinal
      name.textContent = text
    }
    caption.hidden = false
    const x =
      hit.x + caption.offsetWidth + 27 > holder.clientWidth
        ? hit.x - caption.offsetWidth - 15
        : hit.x + 15
    const y = hit.y < caption.offsetHeight + 19 ? hit.y + 14 : hit.y - caption.offsetHeight - 12
    caption.style.transform = `translate(${Math.round(Math.max(4, x))}px,${Math.round(y)}px)`
  }
  listen('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) {
      press = null
      return
    }
    hide()
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp }
  })
  listen('pointermove', (e) => {
    if (press) {
      if (e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4)
        press.moved = true
      return
    }
    if (e.buttons || e.pointerType === 'touch') return
    point = { x: e.clientX, y: e.clientY }
    last = 0
  })
  listen('pointerup', (e) => {
    const from = press
    press = null
    if (
      !from ||
      from.id !== e.pointerId ||
      from.moved ||
      e.timeStamp - from.time > 650 ||
      Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4
    )
      return
    const hit = pick(e.clientX, e.clientY)
    if (hit) {
      if (typeof hit.role === 'number') holder.inspectMember?.()
      else if (!+holder.dataset.formation) holder.selectPart?.(hit.role)
    }
  })
  listen('pointercancel', () => {
    press = null
    hide()
  })
  listen('lostpointercapture', () => {
    press = null
  })
  listen('pointerleave', hide)
  signal.addEventListener(
    'abort',
    () => {
      hide()
      caption.remove()
      canvas.title = title
      if (label) canvas.setAttribute('aria-label', label)
    },
    { once: true },
  )
  return track
}
