import { MathUtils } from 'three'

// Orbit the director's current aim instead of rotating around the origin.
// At rest there is no camera input and the original shot is exact.
export function gimbal(canvas, onChange, onTap) {
  const orbit = { yaw: 0, pitch: 0, range: 1 }
  const fingers = new Map()
  let moved = false,
    gap = 0
  function zoom(scale) {
    orbit.range = MathUtils.clamp(orbit.range * scale, 0.32, 3.8)
    onChange(true)
  }
  function distance() {
    const [a, b] = fingers.values()
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
  function reset() {
    orbit.yaw = orbit.pitch = 0
    orbit.range = 1
    onChange(false)
  }
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      zoom(Math.exp(0.0013 * MathUtils.clamp(event.deltaY * (event.deltaMode ? 24 : 1), -360, 360)))
    },
    { passive: false },
  )
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || fingers.size >= 2) return
    canvas.setPointerCapture(event.pointerId)
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    moved = fingers.size === 2
    if (moved) gap = distance()
  })
  canvas.addEventListener('pointermove', (event) => {
    const p = fingers.get(event.pointerId)
    if (!p) return
    const dx = event.clientX - p.x,
      dy = event.clientY - p.y
    if (!moved && Math.hypot(dx, dy) < 4) return
    moved = true
    p.x = event.clientX
    p.y = event.clientY
    if (fingers.size > 1) {
      const next = distance()
      zoom(gap / next)
      gap = next
    } else {
      const scale = 3.45 / Math.max(350, Math.min(innerWidth, innerHeight))
      orbit.yaw -= dx * scale
      orbit.pitch = MathUtils.clamp(orbit.pitch + dy * scale, -1.46, 1.46)
      onChange(true)
    }
  })
  canvas.addEventListener('pointerup', (event) => {
    if (fingers.delete(event.pointerId) && !moved) onTap()
  })
  canvas.addEventListener('lostpointercapture', (event) => fingers.delete(event.pointerId))
  return { orbit, reset }
}
