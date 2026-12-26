import { jitter } from './crust.js'
import { skerry } from './greenwood.js'

// A sandstone window needs a long enough lintel and sound piers.
// Most of the remaining, narrow formations are unbroken fins.
export function remnantSeed(feature) {
  const a = feature.salt / 4294967296
  if (a < 0.5 || a >= 0.75) return a
  const ratio = feature.rise / feature.width
  if (a >= 0.67 && a < 0.71 && ratio >= 1.23 && ratio <= 2.74) return 0.504 + 0.242 * ((a - 0.67) / 0.04)
  const pick = jitter(feature.salt + 135792)
  const slot = pick < -0.673 ? 0 : pick > 0.39 ? 3 : 1
  return (slot + 0.016 + 0.968 * ((a - 0.5) * 4)) / 4
}

// The same salt drives the low-flight instance, shadow and map. A
// negative channel code is an overhanging ledge, never a tidal rock.
export function rockVariety(kind, tag, shore) {
  const stream = kind === 0 && Math.abs(tag) >= 2
  const seed = stream
    ? (((Math.abs(tag) - 2) * 4194304) % 4096) / 4096
    : shore && kind === 0
      ? skerry(tag, 93)
      : tag
  return kind === 4
    ? Math.min(4, Math.floor(seed * 5))
    : stream && tag < 0
      ? 8 + Number(seed >= 0.5)
      : (stream ? 4 : 0) + Math.floor(seed * (stream ? 4 : 3.9999))
}
export function rockTurn(kind, tag, shore) {
  if (kind === 0 && Math.abs(tag) >= 2) return (((Math.abs(tag) - 2) * 4194304) % 1024) / 1024
  if (kind === 0 && shore) return skerry(tag, 607)
  return kind === 4 ? tag * 5 : tag
}
