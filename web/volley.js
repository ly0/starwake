import { amount, direction } from './salvos.js'
import { layerSummary } from './plating.js'

// Aggregate only one simulation step from one peer in one direction.
// Shield restoration and damage never cancel each other in the readout.
export function volleys(rows) {
  const list = []
  const groups = new Map()
  for (const row of rows) {
    const key = JSON.stringify([row.system, row.orbit, row.frame, row.way, row.peer])
    let volley = groups.get(key)
    if (!volley) {
      volley = { first: row, loss: 0, repair: 0, blocked: 0, reasons: new Map(), details: [], rows: [] }
      groups.set(key, volley)
      list.push(volley)
    }
    volley.rows.push(row)
    const count = amount(row)
    if (!count) {
      const reason = direction(row)
      volley.reasons.set(reason, (volley.reasons.get(reason) || 0) + 1)
      volley.blocked++
    } else if (row.effect === 'link') volley.repair += count
    else volley.loss += count
    volley.details.push(direction(row) + (count ? ' ' + layerSummary(row.hp) : ''))
  }
  return list
}

export function shortReason(v) {
  if (!v.blocked) return ''
  const name = v.reasons.size > 1 ? '未生效' : v.reasons.keys().next().value
  return name + (v.blocked > 1 ? ' ×' + v.blocked : '')
}
