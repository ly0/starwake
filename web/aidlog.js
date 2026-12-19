// The log belongs to the current temporary fleet. A pilot leaving and
// joining again never inherits a call from the old membership.
export const kinds = new Map([
  ['shield', ['护盾', 'shield']],
  ['armor', ['装甲', 'armor']],
  ['hull', ['结构', 'hull']],
  ['power', ['电容', 'energy']],
])
export const outcome = new Map([
  ['clear', '已解除'],
  ['expired', '已过期'],
  ['left', '已退队'],
  ['changed', '已改呼'],
  ['unavailable', '已结束'],
])

export function aidLog() {
  const live = new Map()
  const known = new Map()
  const calls = []
  let high = 0

  function close(row, reason) {
    row.end = reason
    row.until = 0
    if (live.get(row.id) === row) live.delete(row.id)
  }
  function message(fleet, m, now, localTime) {
    if (
      !fleet.code ||
      m.code !== fleet.code ||
      !kinds.has(m.kind) ||
      !Number.isSafeInteger(m.ref) ||
      m.ref < 1 ||
      (m.end && !outcome.has(m.end))
    )
      return
    const pilot = fleet.members.find((q) => q.id === m.id)
    if (!pilot) return
    const old = known.get(m.ref)
    const first = !old
    if (first && (m.end || m.ref <= high)) return
    if (old && (old.end || old.id !== m.id || old.kind !== m.kind)) return
    if (!m.end && !(Number.isInteger(m.left) && m.left > 0 && m.left <= 60000)) return
    const row = old || { ref: m.ref, id: m.id, kind: m.kind, name: pilot.name, when: localTime, crew: [] }
    if (first) {
      high = m.ref
      const prior = live.get(m.id)
      if (prior) close(prior, 'changed')
      live.set(m.id, row)
      known.set(m.ref, row)
      calls.unshift(row)
    }
    const last = row.crew
    const crew = Array.isArray(m.crew) ? m.crew : []
    row.crew = [...new Set(crew.filter((id) => id !== m.id && fleet.members.some((q) => q.id === id)))]
    if (m.end) close(row, m.end)
    else row.until = Math.min(row.until ?? Infinity, now + m.left)
    if (calls.length > 48) {
      // Floods must never evict an outstanding request by another pilot.
      const i = calls.findLastIndex((c) => c.end)
      if (i >= 0) known.delete(calls.splice(i, 1)[0].ref)
    }
    return { row, first, joined: row.crew.filter((id) => !last.includes(id)) }
  }
  function sync(fleet, now) {
    const ids = new Set(fleet.members.map((q) => q.id))
    for (const r of live.values()) {
      if (!ids.has(r.id)) close(r, 'left')
      else if (now >= r.until) close(r, 'expired')
      else if (r.crew.some((id) => !ids.has(id))) r.crew = r.crew.filter((id) => ids.has(id))
    }
  }
  function clear(all = false) {
    if (all) {
      live.clear()
      high = 0
    }
    for (let i = calls.length - 1; i >= 0; i--) {
      if (all || calls[i].end) known.delete(calls.splice(i, 1)[0].ref)
    }
  }
  return { live, calls, message, sync, clear }
}
