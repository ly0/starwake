// Only the mounted device and the owner's matching stop button can make
// a pair. Neither the current selection nor an idle gun is an assignment.
import { leaderPath, padBox, strokePath } from './leaderpath.js'

const blockers = [
  '#rack-meter:not([hidden])',
  '#banner',
  '#overview',
  '.aux-overview',
  '#mission',
  '#incident',
  '#underfire:not([hidden])',
  '#receivers',
  '#radio',
  '.viewtools',
  '#safety-button',
  '#toasts>div',
  '#course-settings:not([hidden])',
  '#locks .sight-orders button',
  '#locks .lockThumb',
  '#locks .contact-bands:not([hidden])',
  '#modules .fc-cell',
  '#modules .fc-hole',
].join(',')
const bounds = (n) => {
  const r = n.getBoundingClientRect()
  return r.width > 0 &&
    r.height > 0 &&
    r.right > 0 &&
    r.bottom > 0 &&
    r.left < innerWidth &&
    r.top < innerHeight
    ? r
    : null
}
function obstacles(cell, key) {
  const list = []
  const face = key.closest('[data-contact]').querySelector('.lockThumb')
  for (const el of document.querySelectorAll(blockers)) {
    if (el === cell || el === key || el === face) continue
    const r = bounds(el)
    if (!r) continue
    const dense = el.matches('#locks *,#modules *')
    list.push(padBox(r, dense ? 1 : 4))
  }
  // The container spans the entire slot. Only the inked part of each
  // caption obstructs the route to a device, leaving clear side channels.
  const range = document.createRange()
  for (const span of document.querySelectorAll('#locks .sight-info')) {
    const box = bounds(span)
    if (!box) continue
    range.selectNodeContents(span)
    for (const line of range.getClientRects()) {
      if (line.width > 0 && line.width < box.width - 2 && line.height > 0) list.push(padBox(line, 2))
    }
  }
  return list
}

function pair(control, lit) {
  const slot = control.dataset.flight ?? control.dataset.stopGroup
  if (slot == null) return
  let cell, lock
  for (const n of lit) {
    if (n.dataset.flight === slot) cell = n
    if (n.hasAttribute('data-contact')) lock = n
  }
  const key =
    lock && [...lock.querySelectorAll('[data-stop-group]')].find((n) => n.dataset.stopGroup === slot)
  if (!key || !cell || (control !== key && control !== cell)) return
  return { cell, key }
}

const svgNS = 'http://www.w3.org/2000/svg'
export function orderTrace(s) {
  let root, current, frame, drawing
  const size = matchMedia('(min-width:900px)')
  function overlay() {
    if (root) return root
    root = document.createElementNS(svgNS, 'svg')
    root.id = 'order-trace'
    root.setAttribute('aria-hidden', 'true')
    root.setAttribute('focusable', 'false')
    root.innerHTML =
      '<path class="trace-rim"/><path class="trace-stroke"/><path class="trace-pulse"/>' +
      '<circle class="trace-plug" r="2.6"/><circle class="trace-plug" r="2.6"/>'
    // Projected captions move every frame. Layer the route underneath
    // them instead of making its corners follow a flying ship.
    document.getElementById('markers').before(root)
    return root
  }
  function hide() {
    if (!drawing) return
    root.removeAttribute('data-lit')
    current.cell.removeAttribute('data-coupled')
    current.key.removeAttribute('data-coupled')
    drawing = ''
  }
  function clear() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    observer.disconnect()
    hide()
    current = null
  }
  function markEnds(cell, key, state) {
    root.toggleAttribute('data-still', !!s.saver)
    if (cell.dataset.coupled !== state) cell.dataset.coupled = state
    if (key.dataset.coupled !== state) key.dataset.coupled = state
  }
  function paint() {
    frame = 0
    if (!current) return
    const { cell, key } = current
    if (
      !size.matches ||
      !cell.isConnected ||
      !key.isConnected ||
      document.hidden ||
      !cell.hasAttribute('data-linked') ||
      !key.closest('[data-contact][data-linked]')
    )
      return clear()
    const a = bounds(cell),
      b = bounds(key)
    if (!a || !b) return hide()
    const blocks = obstacles(cell, key)
    const state = key.dataset.state
    const stamp =
      [a, b, ...blocks]
        .map((r) => [r.left, r.right, r.top, r.bottom].map(Math.round).join(','))
        .join('/') +
      '/' +
      innerWidth +
      '/' +
      innerHeight +
      '/' +
      state
    if (stamp === drawing) {
      markEnds(cell, key, state)
      return
    }
    const route = leaderPath(a, b, blocks, innerWidth, innerHeight)
    if (!route.length) return hide()
    const svg = overlay()
    const d = strokePath(route)
    for (const path of svg.querySelectorAll('path')) path.setAttribute('d', d)
    svg.querySelectorAll('circle').forEach((dot, i) => {
      const edge = i ? route.at(-1) : route[0]
      dot.setAttribute('cx', edge.x)
      dot.setAttribute('cy', edge.y)
    })
    svg.dataset.lit = state
    markEnds(cell, key, state)
    drawing = stamp
  }
  function schedule() {
    if (current && !frame) frame = requestAnimationFrame(paint)
  }
  const observer = new ResizeObserver(schedule)
  document.addEventListener('scroll', schedule, true)
  window.addEventListener('resize', schedule)
  function show(control, lit) {
    if (!control || !size.matches) return clear()
    const next = pair(control, lit)
    if (!next) return clear()
    if (current?.key !== next.key || current.cell !== next.cell) {
      clear()
      current = next
      for (const node of [
        next.cell,
        next.key,
        document.querySelector('#rack-meter'),
        document.querySelector('#banner'),
      ])
        if (node) observer.observe(node)
    } else if (drawing) {
      // The rack reconciles all its button attributes on a telemetry
      // update. Restore the two endpoints before the browser can paint.
      markEnds(next.cell, next.key, root.dataset.lit)
    }
    schedule()
  }
  return { show, clear }
}
