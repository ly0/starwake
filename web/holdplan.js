// All quantities are integral cubic metres. Ship totals include sealed
// consignments and open quay offers. Only loose goods enter a transfer.
export const sum = (list) => list.reduce((a, b) => a + b, 0)
export const freeUnits = (v, side, i) => v[side][i] - (side === 'ship' && i === 0 ? v.reserved : 0)

export function maxUnits(v, side, i) {
  const room = side === 'ship' ? v.limit - v.vault[i] : v.capacity - v.used
  return Math.max(0, Math.min(room, freeUnits(v, side, i)))
}

export function selection(v, side, ids, qty) {
  const changes = Array(v.ship.length).fill(0)
  for (const i of ids) {
    const n = ids.length === 1 && qty != null ? qty : freeUnits(v, side, i)
    changes[i] = side === 'ship' ? -n : n
  }
  return plan(v, changes)
}

// Neither insufficient capacity nor a short stack implies consent to
// a partial transfer. Keep the invalid preview so the shortage is visible.
export function plan(v, changes) {
  const { rev, capacity, used, reserved } = v
  let load = 0,
    unload = 0,
    reason = ''
  const lines = []
  for (let item = 0; item < changes.length; item++) {
    const move = changes[item]
    if (move === 0) continue
    const ship = v.ship[item],
      vault = v.vault[item]
    if (!Number.isSafeInteger(move) || !Number.isSafeInteger(ship)) reason = '请填写整数数量'
    else if (move > vault || -move > freeUnits(v, 'ship', item)) reason = '可用库存不足'
    else if (move < 0 && vault - move > v.limit) reason = '超出本港仓储上限'
    if (move > 0) load += move
    else unload -= move
    lines.push({ item, ship, vault, move })
  }
  const after = used + load - unload
  if (!v.docked) reason = '停靠后可装卸'
  else if (!lines.length) reason = '没有可转移的货物'
  else if (!reason && after > capacity) reason = '还需 ' + (after - capacity) + ' m³ 舱位'
  const stow = { rev, capacity, used, reserved, class: v.class, lines }
  return { origin: v.port + 1, stow, load, unload, after, reason }
}

// Use free cargo first. A surplus may leave the ship only after the pilot
// has explicitly selected that option and approved the itemized swap.
export function recipePlan(v, recipe, count, returnSurplus = false) {
  const needs = v.ship.map((_, i) => (recipe.inputs[i] || 0) * count)
  const gaps = needs.map((n, i) => n - freeUnits(v, 'ship', i))
  const changes = gaps.map((n) => (returnSurplus ? n : Math.max(0, n)))
  const result = plan(v, changes)
  const missing = changes.map((n, i) => Math.max(0, n - v.vault[i]))
  if (v.docked && sum(missing)) result.reason = '本港原料不足'
  return { ...result, needs, missing, ready: !gaps.some((n) => n > 0) }
}

// Freeze both endpoints for a drag, a quantity dialog or a production plan.
// A provisional amount never follows a new ship or warehouse automatically.
export function stillCurrent(order, v) {
  const b = order.stow
  return (
    v.docked &&
    order.origin === v.port + 1 &&
    v.class === b.class &&
    v.rev === b.rev &&
    v.used === b.used &&
    v.capacity === b.capacity &&
    v.reserved === b.reserved &&
    b.lines.every((l) => v.ship[l.item] === l.ship && v.vault[l.item] === l.vault)
  )
}

export function inventoryRows(v, catalog, side, term = '', sort = 'index', focus = -1, all = false) {
  const q = term.trim().toLowerCase()
  const rows = []
  for (const [i, g] of catalog.goods.entries()) {
    const count = v[side][i]
    if (!count && !all && i !== focus) continue
    if (q && !g.name.includes(q) && !g.family.includes(q)) continue
    rows.push({ i, g, count, available: freeUnits(v, side, i), value: v.bid[i] * count })
  }
  return rows.sort(
    (a, b) =>
      Number(!a.count) - Number(!b.count) ||
      (sort === 'units'
        ? b.count - a.count
        : sort === 'value'
          ? b.value - a.value
          : sort === 'family'
            ? a.g.family.localeCompare(b.g.family, 'zh')
            : 0) ||
      a.i - b.i,
  )
}
