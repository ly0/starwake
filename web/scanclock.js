// The owner channel controls both endpoints. A visual sweep consumes only
// elapsed ticks and stops on the latest sample when the stream goes quiet.
export const sweepDuration = 200
export function scanFraction(t) {
  if (!t || t.waiting) return 0
  if (!t.left) return 1
  return t.total > 0 ? Math.max(0, Math.min(1, 1 - t.left / t.total)) : 0
}

export function readingAt(bar, time) {
  const f = Math.min(1, Math.max(0, (time - bar.time) / sweepDuration))
  return bar.from + f * (bar.to - bar.from)
}

export function sampleScan(t, old, time, quiet = false) {
  if (!t.id || t.waiting || !t.left || !t.total) return null
  const to = scanFraction(t)
  const continuous =
    !quiet &&
    old?.id === t.id &&
    old.slot === t.channel &&
    old.total === t.total &&
    old.to <= to &&
    time >= old.time
  if (continuous && old.to === to) return old
  const from = continuous ? readingAt(old, time) : to
  return { id: t.id, slot: t.channel, total: t.total, time, from, to }
}

// Attach to the actual nodes by contact identity. Menus may open or close,
// the same row may appear in multiple overviews and a slot can be reused.
const selectors = [
  '#locks > [data-acquiring]',
  '#local-scope [data-scanning]',
  '#markers .marker.acquiring',
  ':is(#rows,.aux-rows) .row.acquiring',
  '#mission-contact .cc-meter',
  '#incident .op-quick .op-scanning',
  '#helm-rose[data-sensor="acquiring"]',
].join(',')

const identity = (d) => d.contact || d.entity || d.select || d.meter || d.opTarget || d.target

export function scanClock() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let samples = new Map(),
    attached = new Map(),
    requested = false
  function reset() {
    settle()
    attached.clear()
    samples.clear()
  }
  function paint() {
    requested = false
    if (!samples.size) return
    const next = new Map()
    for (const node of document.querySelectorAll(selectors)) {
      const snap = samples.get(identity(node.dataset))
      if (!snap) continue
      const old = attached.get(node)
      attached.delete(node)
      if (old?.snap === snap) {
        next.set(node, old)
        continue
      }
      old?.animation?.cancel()
      // Private sensor updates may arrive before the next world snapshot.
      // Don't wait for an overview sort to bring its icon up to date.
      if (node.classList.contains('row') || node.matches('#local-scope [data-scanning]'))
        node.style.setProperty('--scan-end', String(snap.to))
      let animation
      if (
        !reduce.matches &&
        snap.from < snap.to &&
        document.timeline.currentTime - snap.time < sweepDuration
      ) {
        animation = node.animate(
          [{ '--scan-phase': String(snap.from) }, { '--scan-phase': String(snap.to) }],
          { duration: sweepDuration, easing: 'linear' },
        )
        animation.startTime = snap.time
      }
      next.set(node, { animation, snap })
    }
    for (const cell of attached.values()) cell.animation?.cancel()
    attached = next
  }
  function read(tracks, quiet) {
    if (!samples.size && !tracks.some((t) => t.left && !t.waiting)) return
    const now = document.timeline.currentTime ?? performance.now()
    const next = new Map()
    for (const t of tracks) {
      const snap = sampleScan(t, samples.get(t.id), now, quiet || reduce.matches || document.hidden)
      if (snap) next.set(t.id, snap)
    }
    if (!next.size) return reset()
    samples = next
    align()
  }
  function align() {
    // Start before the next paint. An animation-frame callback exposes the
    // endpoint to other observers for one frame, then appears to rewind.
    if (samples.size && !requested) {
      requested = true
      queueMicrotask(paint)
    }
  }
  function settle() {
    for (const cell of attached.values()) cell.animation?.cancel()
  }
  reduce.addEventListener('change', settle)
  document.addEventListener('visibilitychange', settle)
  return { read, align, reset }
}
