// A live slot is a visual label, never an action key. The monotonic server
// reference also fences off late packets after a slot or target ID is reused.
export function callBook() {
  const active = new Map()
  const history = []
  let high = 0
  function finish(row, reason) {
    if (!active.delete(row.ref)) return
    row.end = reason
    history.unshift(row)
    if (history.length > 32) history.pop()
  }
  function reset() {
    active.clear()
    history.length = high = 0
  }
  function roster(fleet) {
    const ids = new Set(fleet.members.map((v) => v.id))
    for (const r of active.values()) {
      if (!ids.has(r.id)) finish(r, 'left')
      else r.crew = r.crew.filter((v) => ids.has(v))
    }
  }
  function expire(now) {
    for (const r of active.values()) if (r.until <= now) finish(r, 'expired')
  }
  function receive(m, fleet, now, stamp) {
    if (!fleet.code || m.code !== fleet.code || !Number.isSafeInteger(m.ref) || m.ref < 1) return
    const old = active.get(m.ref)
    if (old && (old.id !== m.id || old.target !== m.target || old.slot !== m.slot ||
        old.origin !== m.origin || old.orbit !== m.orbit)) return
    if (m.end) {
      if (old) finish(old, m.end)
      return
    }
    const caller = fleet.members.find((v) => v.id === m.id)
    if (!caller || !m.target || !m.kind || !Number.isInteger(m.slot) || m.slot < 1 || m.slot > 12 ||
        !(m.left > 0 && m.left <= 60000) || (!old && m.ref <= high)) return
    if (!old) {
      high = m.ref
      for (const v of active.values()) {
        if (v.slot === m.slot || v.target === m.target) finish(v, 'lost')
      }
    }
    const row = old || {
      ref: m.ref, slot: m.slot, target: m.target, id: m.id, issuer: caller.name, name: m.name || m.kind,
      class: m.class || 0, kind: m.kind, origin: m.origin, orbit: m.orbit, stamp, until: now + m.left,
    }
    row.crew = [...new Set((m.crew || []).filter((id) => id !== row.id && fleet.members.some((v) => v.id === id)))]
    row.until = Math.min(row.until, now + m.left)
    active.set(row.ref, row)
    if (!old) return row
  }
  return { active, history, receive, reset, expire, roster, finish }
}

// Deliberately exclude private waypoints, docked guests and distant rows.
// Wait for the local scene before letting a click act on a network message.
export function radioTarget(s, row) {
  const area = s.scene?.sector
  if (!area || !s.self || s.self.docked || ['slip', 'cross'].includes(s.self.action) ||
      row.origin !== area.id + 1 || row.orbit !== (area.orbit || 0)) return
  return s.entities.find((e) => e.id === row.target && e.kind === row.kind && (e.class || 0) === row.class &&
    !e.docked && e.action !== 'slip' && e.action !== 'cross')
}
