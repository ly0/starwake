import { stationFamilies } from './stationgauge.js'
import { tides } from './receivers.js'
import { interchange, slipway } from './builders.js'
import { academy, collector, freezer } from './researchports.js'
import { outpost, windward } from './outerports.js'
const plans = [interchange, academy, collector, freezer, slipway, outpost, windward, tides]
export const stationDesignCount = stationFamilies.length
export function harbour(y, type) {
  const plan = plans[type - 5]
  if (!plan) return false
  plan(y)
  return true
}
