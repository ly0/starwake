import { reachKind } from './reach.js'

// The receiver may outlive its collapsed exit. Only the server chooses the
// berth and ends its protection. Both entry points bind the confirmation
// to the same arrival, even if the dialog stays open across a reconnect.
export const byPassage = (s) => reachKind(s.scene?.sector?.orbit) === 9
export const byRelay = (s) => [12,20].includes(reachKind(s.scene?.sector?.orbit))
export const graceTicks = (s) => s.scene?.reception?.[s.id] || 0
export function arrivalOrder(s) {
  const ticks = graceTicks(s)
  const gate = byPassage(s) ? 'aperture' : byRelay(s) ? 'relay' : s.entities.find((e) => e.kind === 'gate' && !e.remote)?.id
  if (!ticks || !gate || !s.scene.frame) return
  const {
    id,
    scene: {
      frame,
      sector: { id: star, orbit = 0 },
    },
  } = s
  return (send) => {
    const next = s.scene?.sector,
      left = graceTicks(s)
    if (
      s.id !== id ||
      !left ||
      left > ticks ||
      next?.id !== star ||
      (next.orbit || 0) !== orbit ||
      s.scene.frame < frame ||
      s.scene.frame - frame >= ticks
    )
      return false
    send('revealAtGate', { origin: star + 1, item: orbit, target: gate, ref: s.scene.frame })
    return true
  }
}
