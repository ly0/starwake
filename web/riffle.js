// The owner and the worker grow the same ranks of boulders on the
// surveyed cross sections. Offsets are rounded to millimetres before
// the spherical projection. Nothing is attached to a render tile.
import { mix, nearSquared, polar, smooth, unitPoint } from './geodesy.js'

export function riverBlocks(c, bed, random) {
  if (bed.rocks) return bed.rocks
  const { route: r, along, side, origin } = bed
  const rocks = []
  const seed = (c.seed + Math.imul(r.site + 1, 0x1d8e4e27)) >>> 0
  const mm = (x) => Math.floor(x * 1000 + 0.5) / 1000
  // Reserve the launch aprons and the approaches to mineral sites.
  function open(p) {
    for (const q of c.pads) if (nearSquared(q, ...p) < 145 ** 2) return false
    for (const q of c.cores) if (nearSquared(q, ...p) < 74 ** 2) return false
    return true
  }
  let first = 0
  const step = r.step
  for (let i = 5; i < r.nodes.length - 5; i += 3) {
    const k = (seed + Math.imul(i, 0x298623ad)) >>> 0
    const a = r.nodes[i - 4],
      b = r.nodes[i],
      d = r.nodes[i + 4]
    const grade = smooth(((a[1] - d[1]) / (d[3] - a[3]) - 0.009) / 0.106)
    const turn = (a[0] + d[0] - 2 * b[0]) / (step * 4)
    if (random(k + 2) > 0.01 + 0.76 * grade + 0.18 * Math.min(1, Math.abs(turn) * 3)) continue
    // On a bend favour the inner bank. In a steep reach some lines
    // continue out into the channel. Leave a trough on the other side.
    const flank = random(k + 3) < Math.min(0.58, Math.max(-0.58, turn * 1.8)) ? 1 : -1
    const arm = 0.68 + 0.27 * random(k + 4) - grade * 0.247
    const centre = r.start + step * (i + random(k + 5) * 0.95)
    // Ranks are separated along the stream. The furthest offset from
    // the centre is 22 m and a pair of radii adds at most 14 m.
    while (first < rocks.length && rocks[first].s < centre - 40) first++
    const big = (3.93 + 1.41 * random(k + 6) + grade * 1.24) * Math.min(1, b[2] / 19)
    const main = 5 + Math.floor(2.16 * (1 + random(k + 7)) + 4.94 * grade)
    const count = main + 11
    for (let j = 0; j < count; j++) {
      const salt = (k + Math.imul(1 + j, 0x9e3779b9)) >>> 0
      const shelf = j >= main
      const factor = shelf
        ? 0.216 + 0.145 * random(salt + 1)
        : j === 0
          ? 1
          : j === 1
            ? 0.719 + 0.174 * random(salt + 1)
            : 0.404 + 0.32 * random(salt + 1)
      const width = mm(big * factor)
      const ix = j === 0 ? 0 : j === 1 ? -0.29 : random(salt + 2)
      const iy = j === 0 ? 0 : j === 1 ? 1.42 : random(salt + 3) * 1.76 + 0.76
      const s = mm(centre + ix * big * (shelf ? 2.76 : 2.41) + iy * big * 0.21)
      const u = (s - r.start) / step,
        idx = Math.floor(u)
      if (idx < 1 || idx + 2 >= r.nodes.length) continue
      const l = r.nodes[idx],
        m = r.nodes[idx + 1],
        f = u - idx
      const scale = (m[3] - l[3]) / step
      const span = mix(l[2], m[2], f)
      const across = (shelf ? span - 1.2 + 4.4 * random(salt + 4) : arm * span + iy * big) * flank
      if (Math.abs(across) > span + 3.9) continue
      const t = mm(mix(l[0], m[0], f) + across * scale)
      let overlap = false
      for (let n = first; n < rocks.length; n++) {
        const q = rocks[n]
        if ((q.s - s) ** 2 + (q.t - t) ** 2 < ((shelf ? 0.71 : 0.815) * (width + q.width)) ** 2) {
          overlap = true
          break
        }
      }
      if (overlap) continue
      const stage = mix(l[1], m[1], f)
      const up = Math.sqrt(c.R * c.R - s * s - t * t)
      const at = polar(origin.map((v, n) => up * v + s * along[n] + t * side[n]))
      const p = unitPoint(at, c.R)
      if (!open(p)) continue
      const h = c.at(at)
      const depth = mm(stage - h)
      if (depth < -1.82 || depth > width * 1.67) continue
      const cap = width * (0.419 + 0.24 * random(salt + 7) + 0.106 * grade)
      const rise = mm(Math.min(width * 1.73, Math.max(width * 0.57, depth + cap)))
      rocks.push({ at, p, s, t, h, width, rise, salt, kind: 0, stage })
    }
  }
  return (bed.rocks = rocks)
}

// The worker already sends a 32-bit variation per instance. Reserve
// [2,4) for a stream stone. 12 bits of orientation and 11 of depth,
// in centimetres. Zero elevation and negative dry bank depths are valid.
export function riverCode(rock) {
  const d = Math.max(0, Math.min(2047, Math.round((rock.stage - rock.h) * 100) + 200))
  return 2 + ((rock.salt >>> 20) + d * 4096) / 4194304
}
