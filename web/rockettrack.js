// The simulation advances in 200 ms steps. An XL missile is published at
// its current position. Its end tick is a lifetime limit, not an ETA.
// Never extrapolate past the next step or bend the trail to a new target.
export function rocketTrace(signal, age, frame = signal.start + 1) {
  const p = signal.from
  const d = signal.step || [0, 0, 0]
  const f = Math.min(1, Math.max(0, age * 5 || 0))
  const trail = Math.max(frame <= signal.start ? 0 : -1, f - 0.94)
  return {
    head: [p[0] + f * d[0], p[1] + f * d[1], p[2] + f * d[2]],
    tail: [p[0] + trail * d[0], p[1] + trail * d[1], p[2] + trail * d[2]],
  }
}

// A track is meaningful to this pilot when it is inbound or was
// launched at the selected contact. Resolve by sequence, not weapon:
// two identical launchers can be at different points in flight.
export function tacticalFlights(s, sample, now) {
  const { signals, frame } = s.scene
  if (!signals?.length) return []
  const outbound = [],
    incoming = []
  const age = now - s.received
  const target = sample.contact?.target
  for (const signal of signals) {
    const inbound = signal.mark === s.id
    if (!signal.unit || frame < signal.start || frame >= signal.end) continue
    if (!inbound && (signal.ship !== s.id || signal.mark !== target?.id)) continue
    const list = inbound ? incoming : outbound
    if (list.length >= 12) continue
    const { head, tail } = rocketTrace(signal, age, frame)
    const destination = inbound ? sample.me : sample.contact.position
    const rim = inbound ? sample.ownRim : (target.rimM || 0) * 0.001
    const gap = Math.max(
      0,
      Math.hypot(head[0] - destination.x, head[1] - destination.y, head[2] - (destination.z || 0)) - rim,
    )
    const slot = inbound
      ? undefined
      : s.self.systems?.runs?.find(
          (x) => x.launch === signal.seq && x.id === signal.unit && x.target === signal.mark,
        )?.slot
    list.push({
      inbound,
      slot,
      unit: signal.unit,
      seq: signal.seq,
      gap,
      head: { x: head[0], y: head[1], z: head[2] },
      tail: { x: tail[0], y: tail[1], z: tail[2] },
    })
  }
  return incoming.concat(outbound)
}
