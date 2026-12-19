import { capsuleClass, capsuleModel } from './capspec.js'
// Pilot, market and model numbers are distinct. The old 0..7 shipyard,
// 8..21 traffic hulls, books, packs and blueprints keep their identifiers.
export const shipKey = (i) => (!i || i >= capsuleClass ? 0 : i < 8 ? i : 256 + i - 8)
export const shipItem = (key) => (key > 0 && key < 8 ? key : key >= 256 && key < 256 + capsuleClass - 8 ? key - 256 + 8 : -1)
export const shipCeiling = (key) => (key >= 256 ? 999999999 : 1000000)
export const shipModel = (i) => (i === capsuleClass ? capsuleModel : i >= 200 ? i + 15 : i >= 8 ? i + 14 : i)
export const pilotHull = (id) => (id > capsuleModel && id < capsuleClass + 15 ? id - 15 : id >= 22 && id < capsuleModel ? id - 14 : id < 8 ? id : -1)
export const npcHull = (id) => id >= 8 && id < 22
// Ship chart rows carry a pilot class or the traffic vessel's artwork ID.
export const chartModel = (row) => (row.own || row.crew ? shipModel(row.hull) : row.hull)
// The capsule's asset slot is permanent even as more pilot classes are added.
export const modelCount = (catalog) => catalog.hulls.length + catalog.npcHulls.length + 1
export const shipArt = (i) => 'media/hulls/' + shipModel(i) + '.webp'
