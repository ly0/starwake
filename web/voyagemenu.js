// A plan can open the same scale viewer as the system chart, without
// mutating pilot state or overwriting a saved route.
import { gateDest, stars } from './galaxy.js'
import { doorway, itinerary, shortestApproach } from './lightyear.js'

export function previewPlan({ id, origin, hull, report, gate }) {
  const example = !report?.legs?.length && !report?.landing
  let trace
  if (example) {
    const way = gate ?? shortestApproach(id, origin, hull)
    const target = gateDest(stars[id], way)
    if (target === null) return null
    trace = doorway(id, way, origin, hull)
  } else {
    trace = itinerary(id, origin, report, hull)
  }
  trace.example = example
  return trace
}
export async function openVoyage(node, opts) {
  if (!opts.catalog || !node?.isConnected || document.querySelector('dialog.voyage')) return
  const trace = previewPlan(opts)
  if (!trace) return
  const { mountVoyage } = await import('./voyage.js')
  if (node.isConnected && !document.querySelector('dialog.voyage')) mountVoyage(node, trace, opts)
}
