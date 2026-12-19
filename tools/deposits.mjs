// Economic map overlay. Put new extraction fields on existing uninhabited
// orbital survey fixes. Never mutate a fix, a gate edge or its stable address.
import assert from 'node:assert/strict'
const km = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[6] - b[6])
const orbit = (w) => Math.hypot(w[0], w[1], w[6])
const excludeKM = 100000

export function prospects(s) {
  // The freight gantry is an existing point above the second giant.
  const ice = 2,
    iron = 1,
    sand = 0,
    dark = 3
  const out = [[2, ice]],
    used = new Set([s.ways[2][2]])
  const fixtures = s.ways.filter((w, i) => w[5] || i >= s.gates[0])
  const available = s.bodies.flatMap((body, j) => {
    const way = j + 5,
      w = s.ways[way]
    if (w[5] || fixtures.some((p) => km(p, w) < excludeKM)) return []
    return [{ way, w, au: orbit(w) / 149597870.7, radius: body[3] }]
  })
  function select(ore, grades, radial) {
    // Large ore hosts with favourable geology lead. Break up close-packed
    // deposits by preferring a different planetary system for each resource.
    const weight = (v) => grades[v.w[4]] + radial(v) + Math.min(1, v.radius / 12000)
    const candidates = available
      .filter((v) => grades[v.w[4]] > 0)
      .sort((u, v) => weight(v) - weight(u) || u.way - v.way)
    const found = candidates.find((v) => !used.has(v.w[2])) || candidates[0]
    if (!found) return
    used.add(found.w[2])
    out.push([found.way, ore])
    available.splice(available.indexOf(found), 1)
  }
  // Prefer the metal-rich inner systems, then cold outer bodies. Night
  // iridium only forms an industrial concentration on low-security routes.
  select(iron, [0, 0, 10, 0, 7, 5, 0, 0], (v) => 4 / (1 + v.au))
  select(sand, [2, 0, 0, 7, 8, 9, 3, 2], (v) => Math.min(3, Math.log1p(v.au)))
  if (s.security < 0.5)
    select(dark, [0, 0, 6, 7, 5, 0, 10, 0], (v) => Math.min(3, Math.log1p(v.au)))
  assert(new Set(out.map(([i]) => i)).size === out.length)
  assert(out.every(([i]) => !s.ways[i][5] && i < s.gates[0]))
  return out
}
