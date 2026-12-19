import { portAt, edgeLength, stars, gateWay, gridOf, systemOf } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
import { travelKind } from '../web/traveldata.js'
import { courseReport, route } from '../web/graph.js'

export const passage = (id, start, end) => ({
  from: portAt(id, start),
  to: portAt(id, end),
  au: leg(id, start, end).au,
})
export const jump = (a, b) => ({
  from: portAt(a, gateWay(a, b)),
  to: portAt(b, gateWay(b, a)),
  ly: edgeLength(stars[a], stars[b]),
})
export function lines(id, way, path) {
  const out = []
  for (const e of courseReport(id, way, path).legs) {
    if (e.origin !== e.gate) out.push(passage(e.from, e.origin, e.gate))
    out.push(jump(e.from, e.id))
  }
  return out
}
export function travelBook(rows) {
  const started = 1796752168712
  const book = { folds: 0, jumps: 0, ly: 0, au: 0, started, first: Array(7).fill(null), legs: [] }
  const seen = new Set()
  for (const [i, source] of rows.entries()) {
    const row = { ...source, hull: 0, at: started + i * 18900 }
    const endpoints = [row.from, row.to]
    for (const key of endpoints) {
      const a = stars[systemOf(key)]
      if (a.feederSurvey?.includes(gridOf(key))) row.currentGate = true
      if (!row.ly && a.formerHub && !gridOf(key)) row.currentHub = true
      seen.add(a.id)
    }
    if (row.ly) {
      book.jumps++
      book.ly += row.ly
      if (!(row.ly <= book.longJump?.ly)) book.longJump = row
    } else {
      book.folds++
      book.au += row.au
      if (!(row.au <= book.longFold?.au)) book.longFold = row
    }
    const k = travelKind(row)
    if (k >= 0 && !book.first[k]) book.first[k] = row
    book.legs.unshift(row)
  }
  book.seen = [...seen].sort((a, b) => a - b)
  book.legs.length = Math.min(18, book.legs.length)
  return book
}
export function projectJourney(rows) {
  const travel = travelBook(rows)
  const end = travel.legs[0].to
  return { Sector: systemOf(end), Orbit: gridOf(end), Career: { travel } }
}
export const trip = lines(0, 0, route(0, 240))
export const moon = [
  passage(0, 0, 18),
  passage(0, 18, 0),
  passage(0, 0, 34),
  passage(0, 34, 35),
  passage(0, 35, 0),
]
