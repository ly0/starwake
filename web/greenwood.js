// A tree keeps its neighbours, temperature and heading when the local
// chart moves. Evaluate vegetation patches once in planet coordinates,
// before the worker converts mount positions to single precision.
import { jitter, rockNoise } from './crust.js'

const { min, max, floor } = Math
const unit = (k) => 0.5 + 0.5 * jitter(k)
const clamp = (x) => max(0, min(1, x))

// Island trees occupy [-2,-1], ordinary salts occupy [0,1].  The top
// half of [1,2) has 22 exact binary32 bits available for a mixed stand.
// One word travels in the existing seed slot for all three branch sets.
const base = 1.5
const steps = 8388608
export function groveCode(seed, specimen, point) {
  const { salt, h, rise } = specimen
  const [x, y, z] = point
  const district = rockNoise(seed + 215, x, y, z, 169)
  const pocket = rockNoise(seed + 1237, x, y, z, 56)
  const hill = clamp((h - 143) / 233)
  // Small groves of yellow crowns occupy sheltered ground together.
  // Neither the prevailing local colour nor the crown family selects
  // the azimuth of an individual tree.
  const young = rise < 18
  const warmth = 0.51 * district + 0.74 * pocket - 0.44 * hill + 0.086
  const chance = unit(salt + 4219)
  const broad = 0.38 + 0.89 * warmth
  let kind
  if (young && chance < broad) {
    kind = unit(salt + 4563) < 0.31 + 0.83 * warmth ? 4 : 5
  } else {
    const edge = 0.75 * district + 0.25 * pocket + 0.43 * hill
    const u = jitter(salt + 1917) + 0.64 * edge
    kind = u < -0.5 ? 0 : u < 0 ? 3 : u < 0.54 ? 2 : 1
  }
  // Coppice occupies sheltered clearings. Long-lived, storm-broken tops
  // belong to the high canopy. Keep all four island trees in their own
  // biome: these four slots are shared only in the instance buffer.
  const form = unit(salt + 18643)
  if (kind >= 4) {
    if (form < 0.34 + 0.23 * pocket - 0.044 * hill) kind = 8
  } else if (!young && form < 0.056 + 0.026 * hill) kind = 9
  else if (!young && form < 0.328 - 0.065 * hill) kind = 6
  else if (form > 0.76 - 0.176 * hill - 0.143 * district) kind = 7
  const heading = floor(unit(salt + 9223) * 512)
  const light = min(
    15,
    floor(16 * clamp(0.48 + 0.387 * jitter(salt + 6121) + 0.21 * pocket + 0.14 * district)),
  )
  const tint = min(31, floor(32 * clamp(0.51 + 0.28 * jitter(salt + 9787) + 0.507 * warmth)))
  const code = kind + (heading << 4) + (light << 13) + (tint << 17)
  return base + code / steps
}
export function groveBits(key) {
  return key >= base ? (key - base) * steps : -1
}
export function tintTree(colors, i, word) {
  const family = word & 15
  const value = 0.679 + (0.671 * ((word >> 13) & 15)) / 15
  const warmth = (word >> 17) / 31 - 0.5
  const b = family === 4 ? -0.56 : -0.41
  colors[i] = value * (0.974 + 0.524 * warmth)
  colors[i + 1] = value * (0.986 + 0.105 * warmth)
  colors[i + 2] = value * (1.024 + b * warmth)
}

// Set the lowland flag before the tangent frame and float32 conversion.
// A coastal summit on the edge of the biome must keep its species on a
// rebase. Keep the server salt in [0,1) for every other placement.
export function treeSeed(terrain, feature) {
  const seed = feature.salt / 4294967296
  if (terrain === 0 && feature.h < 123 + 71 * jitter(feature.salt + 10047)) return -1 - seed
  return seed
}

// The survey salt advances by a fixed step across neighbouring cells.
// Separating these channels prevents rows of identical, aligned slabs.
export const skerry = (seed, channel) => 0.5 + 0.5 * jitter(Math.trunc(seed * 4294967296) + channel)
// Support-root groves give way to tall palms, then spreading hardwoods.
// The island colour and azimuth are decorrelated from the species.
function islandTree(seed, height) {
  const coin = skerry(seed, 439)
  if (height < 12.1 || (height < 18 && coin < 0.26)) return 6
  if (height < 23 || (height < 29 && coin < 0.56)) return 7
  return coin < 0.57 ? 8 : 9
}

// The ground chart and all three levels of the stand share the same
// float32 keys. Reuse the rounded height, too, near a species boundary.
export function treeVariety(seed, height) {
  const bits = groveBits(seed)
  if (bits >= 0) return bits & 15
  if (seed <= -1) return islandTree(-1 - seed, height)
  if (height < 18) return seed >= 0.5 ? 4 + Number(seed >= 0.75) : floor(seed * 7.9999)
  return floor(seed * 3.9999)
}
export function treeTurn(seed, height, bits) {
  if (bits >= 0) return ((bits >> 4) & 511) / 512
  if (seed <= -1) return skerry(seed, 607)
  return height < 18 ? seed * 6 : seed
}
export function treeDepth(bits) {
  return bits < 0 ? 1 : 0.893 + 0.107 * jitter(bits + 8821)
}
