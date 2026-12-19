// Shared geometry with the 160-unit pilot gauge in client.js. Screen y
// points downward. The arc begins at lower left and travels clockwise.
const start = 129
const sweep = (322 * 180) / (Math.PI * 66)
export const markerAngle = (percent) => start + 90 + (sweep * percent) / 100

export function dialPercent(x, y, coarse = false, grabbing = false) {
  const r = Math.hypot(x, y)
  // Leave the centre and the hull/shield gauges to their original stop
  // command. Widen the acquisition area for small finger targets.
  if (r < (grabbing ? 32 : coarse ? 48 : 60) || r > (grabbing ? 155 : 82)) return null
  const a = ((Math.atan2(y, x) * 180) / Math.PI - start + 360) % 360
  const tolerance = grabbing ? 25 : coarse ? 10 : 6
  if (a > 360 - tolerance) return 0
  if (a > sweep + tolerance) return null
  return Math.min(100, Math.max(0, Math.round((a * 100) / sweep)))
}

export function flightDial(ring, canAdjust, limit, commit, draft) {
  const svg = ring.querySelector('svg')
  const pointer = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  pointer.id = 'throttle-pointer'
  pointer.setAttribute('d', 'M74.8 -3.5L80 5.4 85.2 -3.5Z M80 6.5V18')
  pointer.setAttribute('stroke', '#fff4d7')
  pointer.setAttribute('stroke-width', '1.5')
  pointer.setAttribute('fill', '#f6b14e')
  pointer.style.display = 'none'
  svg.append(pointer)
  const hint = document.createElement('span')
  hint.className = 'thrust-readout'
  hint.setAttribute('aria-hidden', 'true')
  hint.hidden = true
  ring.append(hint)
  let held = null,
    preview = null,
    suppress = 0
  function read(e, grab = false) {
    const box = ring.getBoundingClientRect()
    if (!box.width || !box.height) return null
    return dialPercent(
      ((e.clientX - box.left) * 160) / box.width - 80,
      ((e.clientY - box.top) * 160) / box.height - 80,
      e.pointerType === 'touch',
      grab,
    )
  }
  function display(value) {
    preview = value
    if (value == null) {
      hint.hidden = true
      pointer.style.display = 'none'
      delete ring.dataset.setting
      return
    }
    const speed = Math.round((limit() * value) / 100)
    const text = value ? value + '%  ·  ' + speed + ' m/s' : '0%  ·  切断推力'
    hint.hidden = false
    if (hint.textContent !== text) hint.textContent = text
    ring.dataset.setting = value
    pointer.setAttribute('transform', 'rotate(' + markerAngle(value) + ' 80 80)')
    pointer.style.display = ''
  }
  function prevent(e) {
    e.stopPropagation()
    e.preventDefault()
  }
  function dismiss() {
    const id = held
    held = null
    if (id != null && ring.hasPointerCapture(id)) ring.releasePointerCapture(id)
    if (preview !== null) display(null)
    if (id !== null) draft?.(null)
  }
  ring.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary || held !== null) return
    // A newly-started centre click is never the trailing click from a
    // cancelled touch/drag, even when it comes just a few ms later.
    suppress = 0
    if (!canAdjust()) return
    const value = read(e)
    if (value == null) return
    prevent(e)
    held = e.pointerId
    ring.setPointerCapture(held)
    display(value)
    draft?.(value)
  })
  ring.addEventListener('pointermove', (e) => {
    if (!e.isPrimary || !canAdjust()) return
    if (held != null) {
      if (e.pointerId !== held) return
      prevent(e)
    } else if (e.buttons || e.pointerType === 'touch') return
    const value = read(e, held != null)
    const changed = held != null && value !== preview
    display(value)
    if (changed) draft?.(value)
  })
  ring.addEventListener('pointerleave', () => {
    if (held === null) display(null)
  })
  ring.addEventListener('pointerup', (e) => {
    if (e.pointerId !== held) return
    prevent(e)
    const value = read(e, true)
    suppress = performance.now() + 600
    dismiss()
    if (value != null && canAdjust()) commit(value)
  })
  for (const name of ['lostpointercapture', 'pointercancel'])
    ring.addEventListener(name, (e) => {
      if (e.pointerId === held) {
        suppress = performance.now() + 600
        dismiss()
      }
    })
  // A pointerup produces a native button click even with preventDefault
  // in some browsers. Always keep keyboard activation of the centre.
  ring.addEventListener(
    'click',
    (e) => {
      if (e.detail === 0) return
      if (performance.now() < suppress) {
        suppress = 0
        prevent(e)
        return
      }
      if (!canAdjust()) return
      const value = read(e)
      if (value == null) return
      prevent(e)
      commit(value)
    },
    true,
  )
  function abort() {
    if (held !== null) suppress = Infinity
    dismiss()
  }
  window.addEventListener('blur', abort)
  window.addEventListener(
    'keydown',
    (e) => {
      if (held === null || e.isComposing || e.altKey || e.metaKey) return
      if (e.key === 'Escape' || e.code === 'Space') {
        e.stopImmediatePropagation()
        e.preventDefault()
        abort()
        if (e.code === 'Space' && !e.repeat && canAdjust()) commit(0)
      }
    },
    true,
  )
  return () => {
    if (!canAdjust()) dismiss()
    else if (preview != null) display(preview)
  }
}
