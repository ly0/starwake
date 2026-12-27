import { hasLanding } from './geodesy.js'
// Shared physical model with downrange.go. Positions use metres in a
// right-handed planet frame, plus geodetic lat/lon angles in radians.
// Chunks use an orthonormal tangent at their origin, never flat chart km.
import { concourse, waysides } from './yardroads.js'
import { reliefField as alpine } from './cirques.js'
import { mesaField } from './mesas.js'
import { iceField } from './icefall.js'
import { coastField } from './pali.js'
import { polarField } from './shackleton.js'
import { craterField } from './caldera.js'
import {
  tau,
  deckRise,
  padRadius,
  saturate,
  mix,
  smooth,
  basis,
  unitPoint,
  nearSquared,
  strandHeading,
  offsetPoint,
} from './geodesy.js'
import { springFrame, springCut } from './overfall.js'
import { riverBlocks } from './riffle.js'
import { spillStones } from './spillbank.js'
import { channelSearch, reach, carve, bankLevel } from './river.js'
export * from './geodesy.js'

// Two intersecting families of fractures and a thinner, tilted bed.
// Interpolate within a triangle so its diagonal stays a sharp ridge.
// All offsets are in metres in the district basis, never a view grid.
function joints(seed, x, y) {
  const i = floor(x),
    j = floor(y)
  const a = x - i,
    b = y - j
  const key = seed + imul(i, 0x1f123bb5) + imul(j, 0x6ad75239)
  const west = jitter(key),
    east = jitter(key + 0x1f123bb5 + 0x6ad75239)
  return a < b
    ? west + a * (east - west) + (b - a) * (jitter(key + 0x6ad75239) - west)
    : west + b * (east - west) + (a - b) * (jitter(key + 0x1f123bb5) - west)
}
// The shore and its submarine terrace come from the same survey.
// Keep the three approaches in one local east/north chart. Each headland
// faces its own strait; the old island, stream and port remain at the core.
function strand(seed, site, e, n, d, home, region, coast, small, fine, high, grain) {
  const turn = strandHeading(seed, site)
  const along = e * sin(turn) + n * cos(turn)
  const side = e * cos(turn) - n * sin(turn)
  const dx = [334, 392, 432][site] + ((seed & 15) - 7) * 1.11
  const dy = [352, 321, 277][site] + (((seed >>> 14) & 15) - 7) * 1.6
  const plait = joints(seed + 2147, 0.00297 * along - 0.00191 * side, 0.00338 * side)
  const crack = joints(seed + 2148, 0.0083 * along + 0.0031 * side, 0.0123 * side - 0.00134 * along)
  const fault = joints(seed + 2149, 0.0203 * along, 0.0219 * side)
  const breakline = 0.85 * plait + 0.19 * crack + 0.077 * fault
  const head = along + 0.45 * side + 111 * coast + 57 * small
  const water = -max(5.2, 38 + region * 37 + coast * 21 + small * 6) - smooth((d - 2304) / 2876) * 192
  // Shoals on the seaward side of the bay. The reef never entirely
  // closes: one passage cuts across the bank, another along its axis.
  const oval = d + 0.127 * side + 0.37 * along + 121 * coast + 63 * small + 18 * fine + 11 * plait
  const run = abs(oval - 1731 - 119 * region)
  const reach = 1 - smooth((run - 41) / 384)
  const crown = 1 - smooth((run - 12) / 86)
  const opening =
    smooth((abs(side + 204 + 84 * small) - 52) / 196) * smooth((abs(head + 653 + 98 * small) - 57) / 155)
  const shelf = 1 - smooth((oval - 1623) / 566)
  const lagoon = -13.9 + 5.71 * plait + 3.7 * small + 4.2 * fine
  const trench = mix(water, lagoon, shelf)
  const gap = 3.86 * small + 1.78 * fine + 2.91 * plait + 1.62 * high + 0.463 * grain + 0.847 * crack
  const reef = mix(trench, -6.71 + gap + 4.69 * crown, reach * opening)
  const grid = coastField()
  const fwd = along * 0.066 + region * 5.71 + small * 1.62 + breakline * 0.573
  const arc = side * 0.066 + coast * 6.11 + fine * 0.96 + crack * 0.16
  const x = dx + 0.546 * fwd + 0.838 * arc
  const y = dy + 0.838 * fwd - 0.546 * arc
  const ledge = cirque(x, y, grid)
  const dry = smooth((ledge + 4) / 73)
  const seam = smooth((x - 169) / 99) * smooth((y - 195) / 91) * (1 - smooth((x - 697) / 76))
  const cape =
    seam *
    smooth((along - 173 + 347 * coast + 48 * small) / 791) *
    (1 - smooth((abs(side) - 2079 - 461 * region) / 1781))
  const spine = smooth((abs(plait + 0.29 * crack) - 0.048) / 0.48)
  const flutes = 7.13 * crack + 7.81 * plait + 17 * (spine - 0.824) + 4.63 * high + 2.16 * grain
  const bed = ledge + dry * (small * 18.4 + fine * 12.86 + flutes) + 0.39 * gap
  const main = mix(reef, bed, cape)
  // Two coastal stacks, cut from separate folds of the same heights.
  const sx = side + 1583 + 188 * coast
  const sy = along + 1028 + 312 * region
  const bay = sx + 0.471 * sy + 219 * small + 89 * fine + 42 * plait + 9 * crack
  const point = sqrt(bay * bay + 0.318 * sy * sy) + 91 * region + 18 * high
  const west = 1 - smooth((point - 137) / 713)
  const tx = side - 2783 - 217 * coast
  const ty = along + 1267 - 286 * small
  const spur = ty - 0.241 * tx + 316 * small + 71 * fine + 85 * plait + 23 * crack
  const toe = sqrt(0.329 * tx * tx + spur * spur) + 191 * region + 21 * high
  const east = 1 - smooth((toe - 256) / 1024)
  const wave = cirque(514 + 0.185 * sx + 8.2 * small, 524 - 0.149 * sy + 4.7 * fine, grid)
  const rift = cirque(312 + 0.113 * tx + 7 * region, 577 + 0.162 * ty + 4.9 * plait, grid)
  // Break up the ridge itself, including where a spur meets the sea.
  const ribs = abs(bay + 94 * plait + 21 * crack - 0.166 * sy)
  const notch = abs(spur + 173 * plait - 46 * crack + 0.342 * tx)
  const gouge = 19.1 * crack + 33 * plait + 9.18 * fault + flutes
  const reefTop = 0.308 * wave + gouge - 91 - 0.221 * ribs + 81 * (1 - smooth(ribs / 95))
  const headland = mix(main, reefTop, west)
  const pillar = 0.539 * rift + gouge - 103 - 0.258 * notch + 107 * (1 - smooth(notch / 194))
  const silhouette = mix(headland, pillar, east)
  const coastHeight = fluting(seed, e, n, silhouette, 0.573 + spine * 0.31, high, grain, ledge)
  const blend = smooth((d - 741) / 628) * (1 - smooth((d - 6816) / 4548))
  // Two intersecting lava dikes run out from the old caldera.
  // They taper at the waterline and leave the base and its track clear.
  const rim = side + 0.57 * along - 139 * small - 38 * plait - 21 * fine - 8 * crack
  const eastWall = along - 0.263 * side + 73 * small + 47 * plait + 12 * crack
  const sill = 1 - smooth((abs(rim) - 13) / 221)
  const notchWall = 1 - smooth((abs(eastWall) - 5) / 148)
  const dike =
    sill * (117 + 43 * small) +
    notchWall * 79 +
    55 * plait +
    42 * fine +
    15 * crack +
    5.8 * fault +
    9.1 * high
  const core = smooth((d - 370) / 178) * (1 - smooth((d - 683) / 528))
  return mix(home + core * dike, coastHeight, blend)
}

function fluting(seed, u, v, h, exposure, high, grain, comb) {
  if (h <= 330) return h
  const weight = smooth((h - 330) / 384) * exposure
  const x = u + 0.341 * v + high * 6.6 + grain * 1.9
  const y = v - 0.304 * u + comb * 0.018
  const spur = joints(seed + 690, x * 0.00316 + 0.00289 * y, y * 0.00576 - 0.00173 * x)
  const cliff = joints(seed + 702, x * 0.01212 - 0.00151 * y + 0.00096 * h, y * 0.00548 + 0.00076 * x)
  const fault = joints(seed + 749, (y + 0.524 * x) * 0.0185, (x - 0.719 * y) * 0.04111)
  const edge = joints(seed + 758, (x - 0.411 * y) * 0.0679, (y + 0.51 * x) * 0.0499)
  const cut = max(0, 1 - abs(cliff - 0.055) * 2.73)
  const chute = max(0, 1 - abs(fault + 0.052) * 2.1)
  const b = (h + u * 0.072 + v * 0.083 + cliff * 4 + grain * 1.58) / 34
  const stratum = b - floor(b)
  const ledge = max(0, stratum - smooth((stratum - 0.46) / 0.54))
  const ribs = abs(edge - 0.088) * 4.81
  const buttress = abs(spur - 0.11) * 0.778 + abs(cliff + 0.21) * 0.19
  const gully = smooth((h - 389) / 590) * (100.1 * buttress)
  return h - weight * (gully + cut * cut * 38.6 + chute * (8.71 + 5.2 * abs(spur)) + ribs + ledge * 21.5)
}
// Jointed granite in temperate flight districts. The river planner still
// surveys the uncut massif. Recess the dry face afterwards, tapering the
// displacement to zero at pads, survey benches and the chart boundary.
function planeDistance(x, spacing) {
  return abs(x - spacing * floor(x / spacing + 0.5))
}
export function graniteFace(seed, u, v, h, weight) {
  const x = 0.802 * u + 0.597 * v
  const z = 0.802 * v - 0.597 * u
  const seam = joints(seed + 4922, x / 225, z / 271)
  const chip = joints(seed + 4923, x / 49, z / 63)
  const slew = joints(seed + 4924, (z + x * 0.685) / 117, (x - z * 0.326) / 143)
  const face = x + z * 0.263 + seam * 26 + slew * 6
  const cross = z - 0.41 * x - 0.16 * h - 22 * slew + 11 * seam
  // Two intersecting steep joint sets split up the ridge. The narrow
  // incision lies inside a broader break. Their throw changes along strike.
  const gap = planeDistance(face, 123)
  const span = planeDistance(cross, 174)
  const rift = 1 - smooth((gap - 1.7) / 21.6)
  const canyon = 1 - smooth((span - 2.6) / 32.8)
  const opening = rift * (20 + 12 * slew) + canyon * (24 - 13 * seam)
  const lip = 1 - smooth(planeDistance(face + cross * 0.457 + chip * 3.6, 48.4) / 11.8)
  const notch = lip * (6.9 - 4.3 * chip)
  // Sheet joints can form benches below a vertical scarp. Recess
  // gradually across the shelf and meet the next course on a bevel.
  const bed = (h - opening * 0.65 + u * 0.089 + v * 0.122 + chip * 3.5 + seam * 13) / 54
  const layer = bed - floor(bed)
  const step = max(0, layer - smooth((layer - 0.56) / 0.44))
  const ledge = step * (32 + 10.5 * seam)
  return h - weight * (opening + notch + ledge)
}
function districtFace(c, site, x, y, z, h, water) {
  const r = c.pads[site]
  const d = sqrt(nearSquared(r, x, y, z))
  if (d <= 728 || d >= 11128) return h
  let weight = smooth((d - 728) / 427) * (1 - smooth((d - 7936) / 3192))
  weight *= smooth((h - 124) / 210) * smooth((h - water - 36) / 128)
  for (const core of c.cores) {
    const q = nearSquared(core, x, y, z)
    if (q < 378 * 378) weight *= smooth((sqrt(q) - 78) / 300)
  }
  if (weight <= 0) return h
  const { e, n } = c.stoneAxes[site]
  const dx = x - r[0],
    dy = y - r[1],
    dz = z - r[2]
  const u = dx * e[0] + dy * e[1] + dz * e[2] + (c.seed & 8191) + site * 4870
  const v = dx * n[0] + dy * n[1] + dz * n[2] + ((c.seed >>> 13) & 8191) - site * 3193
  return graniteFace(c.seed, u, v, h, weight)
}
function cirque(x, y, heights = alpine) {
  const ix = floor(x),
    iy = floor(y),
    u = x - ix,
    v = y - iy
  const left = ((ix % 768) + 768) % 768,
    right = left === 767 ? 0 : left + 1
  const a = (((iy % 768) + 768) % 768) * 768,
    b = a === 767 * 768 ? 0 : a + 768
  return (
    mix(mix(heights[a + left], heights[a + right], u), mix(heights[b + left], heights[b + right], u), v) / 16
  )
}
// Sample sheltered cirques and valley mouths in the relief field. Translate
// each landing district independently and turn it toward a different pass.
const iceAxes = [
  [477, 237],
  [536, 151],
  [159, 327],
  [480, 714],
  [247, 439],
  [603, 343],
  [325, 146],
  [641, 730],
]
// The longitudinal axis is shared by the bed and the thermal flow.
export const calderaAzimuth = (seed, site) =>
  (((((seed >>> 12) & 15) + site * 5) % 16) + 0.631) * 0.39269908169872414

// Follow the survey valleys from the apron to the outlying samples.
// Constrain the upper envelope before grading the last 31 m or a survey
// patch on a mountain can leave a kilometre-deep circular shaft.
function surveyValleys(c) {
  return c.stoneAxes.map(({ e, n }, site) => {
    const a = c.pads[site],
      valleys = []
    for (let i = 1; i < c.cores.length; i++) {
      const b = c.cores[i]
      if (nearSquared(b, ...a) > 5500 * 5500) continue
      const x = b[0] - a[0],
        y = b[1] - a[1],
        z = b[2] - a[2]
      const east = x * e[0] + y * e[1] + z * e[2],
        north = x * n[0] + y * n[1] + z * n[2]
      const length = sqrt(east * east + north * north)
      if (length > 0) valleys.push({ length, x: east / length, y: north / length, h: c.chart.samples[i].h })
    }
    return valleys
  })
}
function incise(arms, h, e, n, apron, coast, small, fine, high, grain, patch, scallop, rib) {
  for (const v of arms) {
    const run = e * v.x + n * v.y
    const t = saturate(run / v.length)
    const tail = run - v.length * t
    const edge = e * v.y - n * v.x
    const bend = smooth((min(t, 1 - t) * v.length) / 731) * (coast * 241 + small * 94 + fine * 18)
    const side = edge - bend
    const length = sqrt(side * side + tail * tail * 1.14)
    const width = smooth((length - 33) / 628)
    const shoulder = length * (0.518 + 0.47 * smooth((length - 285) / 887)) - 83 * smooth(length / 322)
    const relief =
      coast * 142 +
      small * 102 +
      fine * 32 +
      high * 8.17 +
      grain * 2.57 +
      patch * 75 +
      scallop * 16 +
      smooth((length - 448) / 462) * rib
    const floor = 22 + mix(apron, v.h, smooth(t)) + max(0, shoulder) + width * relief
    const contact = max(0, 1 - abs(h - floor) / 123)
    h = min(h, floor) - 30.75 * contact * contact
  }
  return h
}
// Three families of secondary impacts. The lip flattens into its own
// floor and decays completely before the boundary of the host cell.
// Positions and dimensions are metres in the district's tangent plane.
function pock(seed, x, y, pitch, hit) {
  const u = x / pitch
  const v = y / pitch
  const i = floor(u)
  const j = floor(v)
  const k = seed + imul(i, 0x1f123bb5) + imul(j, 0x6ad75239)
  const dx = u - i - 0.5 - 0.122 * jitter(k)
  const dy = v - j - 0.5 - 0.118 * jitter(k + 5)
  const r = 0.154 + 0.092 * jitter(k + 11)
  const q = dx * dx + dy * dy
  if (q >= 2.25 * r * r) return 0
  const dist = sqrt(q) / r
  const age = 0.646 + 0.345 * jitter(k + 14)
  const lip = 0.088 + 0.035 * jitter(k + 17)
  const debt = 0.224 + 0.091 * jitter(k + 21)
  const bowl = 1 - smooth((dist - 0.184) / 0.768)
  const rim = smooth((dist - 0.699) / 0.27) * (1 - smooth((dist - 0.969) / 0.528))
  if (hit) hit.ash += age * min(1, pitch * 0.004) * (0.537 * rim - 0.189 * bowl)
  return pitch * r * age * (lip * rim - debt * bowl)
}
// Two main strings of blocks and a weaker interrupted fan across the rim.
// Keep each ray's physical width in the crater's own frame, even where
// the bearing crosses the seam of a longitude tile.
function rays(seed, x, y) {
  const r = sqrt(x * x + y * y)
  if (r < 0.611 || r > 3.21) return 0
  const wobble = joints(seed + 1936, x * 3.83, y * 3.83) * 0.039
  const first = abs(0.832 * x + 0.554 * y + wobble + 0.076)
  const second = abs(0.166 * x - 0.986 * y + wobble - 0.012)
  const fan = abs(0.481 * x - 0.876 * y - wobble - 0.194)
  const lead = (1 - smooth((first - 0.039) / (0.078 + 0.084 * r))) * smooth((y + 0.3) * 2.71)
  const tail = (1 - smooth((second - 0.028) / (0.063 + 0.044 * r))) * smooth((0.27 - x) * 3.34)
  const scattering = (1 - smooth((fan - 0.013) / (0.069 + 0.036 * r))) * smooth((x + 0.43) * 2.92)
  const damping = smooth((r - 0.611) / 0.334) * (1 - smooth((r - 1.07) / 2.14))
  return damping * min(1, lead + tail * 0.796 + scattering * 0.706)
}
// Only obstacle candidates call this extra projection. In a terrain
// sample the same local coordinates are already needed to cut the bowl.
function ejecta(seed, site, e, n) {
  const course = (((seed >>> 9) & 31) + 9 * site + 17.5) * 0.19634954084936207
  const scale = 159 + 3 * ((seed >>> 16) & 15)
  const x = (e * sin(course) + n * cos(course) - 822) / scale
  const y = (e * cos(course) - n * sin(course)) / scale
  const lip = 1 - smooth((abs(sqrt(x * x + y * y) - 1.075) - 0.031) / 0.263)
  return max(lip * 0.673, rays(seed, x, y))
}
// The closest satellite crater in the survey sequence. Its lip, two
// fallen shelves and smaller scours all refer to the same oblique axis.
// Keep the rim discontinuous where impacts overlap; fade the ejecta to
// zero before it reaches either the unmodified apron or district edge.
function shell(seed, site, e, n, grainLine, high, grain, hit) {
  const course = (((seed >>> 9) & 31) + 9 * site + 17.5) * 0.19634954084936207
  const axis = e * sin(course) + n * cos(course)
  if (axis < 174 || axis > 1455) return 0
  const wing = e * cos(course) - n * sin(course)
  if (wing > 603 || wing < -635) return 0
  const scale = 159 + 3 * ((seed >>> 16) & 15)
  const u = (axis - 822) / scale
  const v = wing / scale
  const x = u + 0.023 * v + 0.011 * grainLine + 0.006 * high
  const y = v * 1.034 + 0.007 * high + 0.013 * grainLine
  const q = x * x + y * y
  const r = sqrt(q)
  const east = x / max(0.33, r)
  const north = y / max(0.33, r)
  const flutes = joints(
    seed + 1917,
    east * 3.728 + grainLine * 0.32 + x * 0.451,
    north * 3.73 + high * 0.279 + y * 0.692,
  )
  const rill = joints(seed + 1918, east * 12.34 + north * 0.93 + v * 3.221, north * 12.27 + u * 2.824)
  const spur = rays(seed, u, v)
  const wall = r - 0.018 * flutes - 0.008 * rill
  const halo = 1 - smooth((wall - 0.89) / 1.86)
  const bound =
    smooth((axis - 210) / 201) * (1 - smooth((axis - 1288) / 121)) * (1 - smooth((abs(wing) - 449) / 99))
  const carve = smooth((wall - 0.284) / 0.764)
  const bowl = (1 - carve) * 0.67 + (1 - smooth((wall - 0.15) / 0.852)) * 0.33
  const shelf = smooth((wall - 0.53) / 0.088) * (1 - smooth((wall - 0.632) / 0.084))
  const lip = smooth((wall - 0.79) / 0.219) * (1 - smooth((wall - 1.009) / 0.309))
  const skirt = smooth((wall - 0.91) / 0.194) * (1 - smooth((wall - 1.023) / 0.797))
  const fresh = 0.721 + 0.209 * flutes + 0.057 * rill - 0.164 * north
  const ramp = 0.113 + 0.054 * north + 0.079 * flutes
  const main =
    scale *
    (0.108 * lip * fresh +
      0.018 * skirt +
      (0.012 * spur + 0.006 * rill + 0.008 * grainLine) * halo * smooth((wall - 0.45) / 0.52) -
      0.382 * bowl +
      shelf * ramp * 0.139)
  const dx = x - 0.491
  const dy = y + 1.33
  const cut = sqrt(dx * dx + dy * dy)
  const flank = smooth((cut - 0.218) / 0.087) * (1 - smooth((cut - 0.305) / 0.127))
  const gouge = 1 - smooth((cut - 0.044) / 0.268)
  const secondary = scale * (0.031 * flank - 0.081 * gouge)
  const sliver = smooth((wall - 0.66) / 0.418) * halo
  if (hit)
    hit.ash =
      bound *
      (lip * 0.719 +
        skirt * 0.346 +
        spur * 1.121 +
        sliver * (0.156 + 0.25 * flutes + 0.146 * rill) +
        flank * 0.641 -
        gouge * 0.427 -
        bowl * 0.147)
  return bound * (main + secondary + grain * 1.047 * halo)
}
function impact(c, site, e, n, d, old, region, coast, small, fine, high, grain, hit) {
  const seed = c.seed
  const ax = [455, 581, 521][site] + ((seed & 15) - 7.5) * 1.9
  const ay = [468, 462, 597][site] + (((seed >>> 5) & 15) - 7.5) * 1.5
  const turn = (((((seed >>> 15) % 24) + 7 * site) % 24) + 0.849) * 0.2617993877991494
  const along = e * sin(turn) + n * cos(turn)
  const across = e * cos(turn) - n * sin(turn)
  const patch = joints(seed + 1901, 0.00371 * along - 0.0021 * across, 0.00431 * across)
  const grainLine = joints(seed + 1902, 0.0134 * along, 0.0115 * across + along * 0.0167)
  const x = ax + 0.0504 * along + region * 3.45 + small * 1.44 + patch * 0.268
  const y = ay + 0.0504 * across + coast * 4.76 + fine * 0.67 + grainLine * 0.083
  const grid = polarField()
  const sample = cirque(x, y, grid)
  // At the scale of a landing zone the inner escarpment has lost
  // most of its smaller impacts to mass wasting. Read the regional
  // grade independently of the much steeper slopes of the new bowls.
  const gx = cirque(x + 1.86, y, grid) - cirque(x - 1.86, y, grid)
  const gy = cirque(x, y + 1.86, grid) - cirque(x, y - 1.86, grid)
  const scarp = smooth((gx * gx + gy * gy - 322) / 3458)
  const apron = c.chart.sites[site].h
  const dx = x - 524
  const dy = y - 498
  const radius = sqrt(dx * dx + dy * dy)
  const out = smooth((radius - 122) / 113)
  const flank = smooth((radius - 68) / 88) * (1 - smooth((radius - 204) / 64))
  const radial = 4381 / max(2271, radius * 19.841)
  const spray = joints(seed + 1904, dx * radial * 0.084 + coast * 0.55, dy * radial * 0.089 + small * 0.225)
  const plane = sample + 1042 + small * 32 + fine * 10 + high * 2.74 + grain * 0.517
  const facet = smooth((0.416 * spray + 0.521 * patch + 0.071 * high + 0.023 * grain) / 0.387)
  const slip = scarp * (14.8 * facet + 4.34 * grainLine + 2.16 * high)
  const grooves = flank * (36.2 * spray + 12.98 * patch + 4.28 * grainLine) + slip
  const cut = incise(
    c.valleys[site],
    plane + grooves,
    e,
    n,
    apron,
    coast,
    small,
    fine,
    high,
    grain,
    0.29 * patch,
    0.42 * grainLine,
    14 * spray,
  )
  const near = shell(seed, site, e, n, grainLine, high, grain, hit)
  const large = pock(
    seed + 1913,
    along + 51 * region + 14 * small + 508,
    across + 28 * coast + 3 * fine + 131,
    927,
    hit,
  )
  const next = pock(seed + 1914, across + 2 * high - 32, along + small * 24 - 2 * grain + 67, 188, hit)
  const tiny = pock(
    seed + 1915,
    along * 0.798 - across * 0.602 + 27,
    across * 0.798 + along * 0.602 + 14,
    46,
    hit,
  )
  const survival = 1 - 0.793 * scarp
  const floorBed = cut + survival * ((large + next) * (0.862 + 0.246 * out) + tiny) + 0.642 * grainLine
  const blend = smooth((d - 362) / 795) * (1 - smooth((d - 7060) / 4272))
  const floorMask = smooth((d - 362) / 287) * (1 - smooth((d - 1587) / 466))
  if (hit) {
    hit.ash *= max(0.89 * floorMask, blend) * mix(1, survival, smooth((d - 1465) / 373))
    hit.lines =
      blend * (flank * (spray * 0.642 + patch * 0.343) + grainLine * 0.264 + scarp * (0.64 * facet - 0.211))
  }
  return mix(old, max(19, floorBed), blend) + near * floorMask
}

function icefall(arms, seed, site, e, n, apron, old, d, high, grain, region, coast, small, fine) {
  const at = iceAxes[((seed & 7) + site) % 8]
  const ax = at[0] + ((seed & 31) - 15.5) * 1.14,
    ay = at[1] + (((seed >>> 5) & 31) - 15.5) * 0.88
  const shift = (((seed >>> 10) & 15) + site * 5) % 16
  const az = (shift - 15.15) * 0.39269908169872414
  const c = Math.cos(az),
    s = Math.sin(az)
  const along = e * s - n * c,
    across = e * c + n * s
  const weave = joints(seed + 971, across * 0.0023 + along * 0.0018, along * 0.0029)
  const patch = joints(seed + 972, across * 0.0052 - along * 0.00167, along * 0.0041)
  const scallop = joints(seed + 973, across * 0.0143 + along * 0.011, along * 0.0177 - across * 0.0097)
  const field = iceField()
  const x = ax + across * 0.0524 + region * 7.7 + weave * 1.6 + high * 0.18
  const y = ay + along * 0.0524 + coast * 4.4 + patch * 0.98 + grain * 0.099
  const relief = cirque(x, y, field) - cirque(ax, ay, field)
  const rim = smooth((relief - 51) / 585)
  // Turn the steep flanks into spurs and shallow avalanche chutes.
  const shoulder = cirque(612 - y * 3.11, x * 3.56 - 217, field)
  const shelf = relief * (0.932 - rim * 0.13) + rim * (shoulder * 0.056 + region * 58 + small * 77)
  const rib = 1 - smooth(abs(weave + patch * 0.33 + scallop * 0.09) * 3.79)
  const wash = 1 - smooth(abs(scallop + grain * 0.12) * 4.82)
  const flank =
    shelf +
    coast * 40 +
    small * 24 +
    fine * 11.87 +
    high * 3.69 +
    grain * 0.887 -
    rim * (rib * 53 + wash * 7.13 + 19 * abs(patch + 0.43 * scallop))
  // Hanging valleys cut into the dark ribs. Warp the ridge line with
  // independent folds so it cannot form a set of parallel ramparts.
  const foot = across + along * 0.625 + weave * 44 + high * 4
  const run = along - across * 0.321 + small * 84
  const bed = joints(seed + 979, foot * 0.00139, run * 0.00188)
  const spur = joints(seed + 980, foot * 0.0044 + bed * 0.39, run * 0.00363)
  const split = joints(seed + 981, foot * 0.0183 + run * 0.0071, run * 0.00525 - high * 0.059)
  const tooth = max(0, 0.83 - abs(bed + spur * 0.36 + patch * 0.119 + split * 0.073) * 1.35)
  const crown = smooth((relief - 93) / 871)
  const arete =
    (tooth * tooth * 266 + 103 * abs(spur + split * 0.28) + 34 * abs(scallop + grain * 0.35) - 112) * crown
  // Two sizes of pressure folds follow the bend of the main valley.
  const channel = across + along * 0.219 + coast * 299 + small * 105 + fine * 41 + high * 3
  const band = joints(seed + 974, channel * 0.0079, along * 0.00104 + weave * 0.17)
  const crack = joints(seed + 975, channel * 0.00531, along * 0.0253 + patch * 0.65 + high * 0.057)
  const seam = 1 - smooth(abs(crack + scallop * 0.19 + grain * 0.07) * 4.75)
  const apronBed = -29 + small * 20 + coast * 74 + fine * 9.86 + high * 2.18 + grain * 0.54
  const support = apronBed + smooth((flank - apronBed) / 120) * max(0, flank - apronBed)
  const ridge = (1 - smooth(abs(band + 0.091) * 3.45)) * (17.89 + fine * 6.8)
  const floor = apron + support + arete * 0.612 + (1 - rim) * (ridge - 6.81 * seam)
  const rise = smooth((d - 358) / 836) * (1 - smooth((d - 7473) / 3854))
  const graded = incise(
    arms,
    floor,
    e,
    n,
    apron,
    coast,
    small,
    fine,
    high,
    grain,
    patch,
    scallop,
    arete * 0.727,
  )
  return mix(old, graded, rise)
}
function basin(seed, u, v, old, d, high, grain, region, coast, small, fine) {
  const bend = joints(seed + 815, u * 0.00206, v * 0.00296)
  const notch = joints(seed + 819, u * 0.01363 + v * 0.0082, v * 0.0143 - u * 0.0061)
  const flow = joints(seed + 820, u * 0.0407 - v * 0.028, v * 0.022 + u * 0.008)
  const rx = (0.63 * u - 0.777 * v) * 0.075 + 589 + region * 4 + bend * 1.29 + high * 0.43
  const ry = 908 - (0.777 * u + 0.63 * v) * 0.075 + coast * 5.4 + notch * 0.614 + grain * 0.21
  const field = mesaField()
  const raw = cirque(rx, ry, field)
  const ledge = cirque(ry * 4.54 + 179, -rx * 4.54 + 461, field)
  const cap = smooth((raw - 104) / 191)
  const steps = raw * 1.98 - 212 + 36 * small + 16 * fine + 18 * region
  const rock = steps + cap * ((ledge - 346) * 0.084 + 17 * high + 6 * grain)
  const folded = rock + 0.041 * u - 0.019 * v + notch * 5 + grain * 0.84
  const plane = folded / 67.6
  const line = plane - floor(plane)
  const rim = (smooth((line - 0.298) / 0.405) - line) * 21.25
  const trough = max(0, 1 - abs(bend + notch * 0.24) * 2.84)
  const split = max(0, 1 - abs(notch + flow * 0.255) * 3.6)
  const shelf = rock + cap * (rim - 53 * trough * trough - 19 * split * split - 4 * abs(flow))
  const erosion = max(0, 1 - abs(flow) * 2.5)
  const bank = old + high * 1.47 + grain * 0.721 + notch * 4.19 - erosion * 0.91
  const extent = smooth((d - 346) / 437) * (1 - smooth((d - 7720) / 3653))
  const channel = 36 + small * 11.63 + fine * 8.23 + coast * 71 + high * 1.56 + grain * 0.38
  const floorWash = mix(channel, max(channel, shelf), smooth((shelf - channel) / 75))
  const arid = mix(bank, floorWash, smooth((d - 629) / 1051))
  return mix(old, arid, extent)
}
const { sin, cos, abs, sqrt, floor, PI, imul, min, max } = Math
const desertBasinStart = 117

const X = 0x9e3779b9,
  Y = 0x68e31da4,
  Z = 0x85ebca6b
export function jitter(k) {
  k = imul(k ^ (k >>> 16), 0x7feb352d)
  k = imul(k ^ (k >>> 15), 0x846ca68b)
  return ((k ^ (k >>> 16)) >>> 0) / 2147483648 - 1
}
function band(i, u, w) {
  const a = mix(jitter(i), jitter(i + X), u)
  const b = mix(jitter(i + Y), jitter(i + Y + X), u)
  return mix(a, b, w)
}
export function rockNoise(s, x, y, z, r) {
  x /= r
  y /= r
  z /= r
  const a = floor(x),
    b = floor(y),
    c = floor(z)
  const k = (s + imul(a, X) + imul(b, Y) + imul(c, Z)) | 0
  const u = smooth(x - a),
    w = smooth(y - b),
    t = smooth(z - c)
  return mix(band(k, u, w), band(k + Z, u, w), t)
}
export function impactRim(s, x, y, z, scale) {
  x *= 1 / scale
  y *= 1 / scale
  z *= 1 / scale
  const a = floor(x),
    b = floor(y),
    c = floor(z)
  const k = (s + imul(a, X) + imul(b, Y) + imul(c, Z)) | 0
  const dx = x - a - 0.5 - 0.1 * jitter(k),
    dy = y - b - 0.5 - 0.1 * jitter(k + 1),
    dz = z - c - 0.5 - 0.1 * jitter(k + 2)
  const r = 0.312 + 0.081 * jitter(k + 3)
  const t = (dx * dx + dy * dy + dz * dz) / (r * r)
  if (t >= 1) return 0
  return (
    scale *
    r *
    (0.132 * smooth((t - 0.39) / 0.27) -
      0.132 * smooth((t - 0.66) / 0.34) -
      0.41 * (1 - smooth((t - 0.075) / 0.55)))
  )
}
export function rockDepth(s, t, x, y, z, radius = Math.hypot(x, y, z), footprint = 0) {
  // A 20 km orbital texel contains thousands of individual gullies.
  // Suppress subpixel octaves here, leaving the exact flight mesh at zero.
  const weight = (span) => (footprint ? 1 - smooth((footprint / span - 0.28) * 0.68) : 1)
  const plate = rockNoise(s + 82, x, y, z, radius * 0.229) + 0.47 * rockNoise(s + 83, x, y, z, radius * 0.061)
  const base = weight(27940) * rockNoise(s, x, y, z, 27940)
  const hill = weight(4160) * rockNoise(s + 1, x, y, z, 4160)
  const ridge = mix(0.606, 1 - abs(rockNoise(s + 2, x, y, z, 1780)), weight(1780))
  const cliff = ridge * ridge
  const ledge = weight(582) * rockNoise(s + 3, x, y, z, 582)
  const fine = footprint
    ? 0
    : rockNoise(s + 4, x, y, z, 131) * 9.6 +
      rockNoise(s + 5, x, y, z, 37) * 1.56 +
      rockNoise(s + 6, x, y, z, 13) * 0.27
  const m = smooth(0.48 + hill * 0.97 + 0.21 * base)
  const rough = (cliff * 494 + ledge * 86 + fine) * m
  switch (t) {
    case 0:
      return 887 * plate - 325 + base * 394 + hill * 365 + rough + fine * 0.55
    case 2:
      return 337 * plate + 98 + base * 197 + hill * 215 + rough + fine - 268 * smooth((ridge - 0.817) * 7.6)
    case 3: {
      let h = 19 + base * 180 + hill * 141 + rough * 1.97 + fine * 0.55
      if (h < 4) h = 3.1 + h * 0.006 + fine * 0.16
      return h + smooth(plate * 0.9 + 0.074) * 560
    }
    case 4: {
      const f = weight(4270) * abs(rockNoise(s + 9, x, y, z, 4270))
      return (
        weight(5240) * impactRim(s + 11, x, y, z, 5240) +
        weight(1492) * impactRim(s + 15, x, y, z, 1492) +
        weight(317) * impactRim(s + 17, x, y, z, 317) +
        328 +
        base * 216 +
        hill * 141 +
        rough * 0.65 +
        fine +
        151 * smooth((f - 0.47) * 9) -
        234 * smooth((f - 0.627) * 7)
      )
    }
    case 5: {
      const q = base * 333 + hill * 464 + ledge * 62
      return (
        plate * 367 +
        254 +
        q * 0.46 +
        floor(q / 67) * 29 +
        29 * smooth((q / 67 - floor(q / 67) - 0.75) * 4) +
        rough * 0.47 +
        fine * 0.78
      )
    }
    case 7:
      return 983 * plate + 54 + base * 327 + hill * 242 + rough + fine * 0.62
    default:
      return 0
  }
}
// The approach follows a breached caldera toward a sunken lake. The
// higher bench is folded against the outer scarp. The exit channel and
// its raised edges continue downstream after the large pool runs out.
function volcano(c, site, e, n, d, old, region, coast, small, fine, high, grain) {
  const seed = c.seed
  const az = calderaAzimuth(seed, site)
  const cs = Math.cos(az),
    sn = Math.sin(az)
  const along = e * sn + n * cs,
    across = e * cs - n * sn
  const bend = joints(seed + 1611, along * 0.00177, across * 0.00061)
  const cut = joints(seed + 1612, across * 0.0043 - along * 0.00182, along * 0.00374)
  const edge = joints(seed + 1613, across * 0.0173 + along * 0.0083, along * 0.01387)
  const axis = along - 1781
  const cross = across + 72 + 99 * bend + 54 * small + 23 * cut + 18 * fine + 4.7 * high
  const grid = craterField()
  const shift = (seed & 31) - 15.5
  const source = cirque(
    554 + shift * 0.891 + across * 0.0664 + 8.9 * coast + 3.03 * cut,
    502 - axis * 0.0777 + 5.6 * small + 2.38 * edge,
    grid,
  )
  const flank = cirque(373 + along * 0.0473 + across * 0.053, 459 + across * 0.061 - along * 0.0232, grid)
  const bench = cirque(504 + across * 0.258 - along * 0.089, 389 + along * 0.174 + across * 0.123, grid)
  const arc =
    sqrt(axis * axis * 0.617 + cross * cross * 1.225) +
    167 * coast +
    103 * small +
    39 * cut +
    23 * fine +
    9 * high +
    4 * edge
  const wear = 8.62 * high + 3.55 * grain + 8.36 * edge
  const plate = 0.54 * flank + 0.25 * source + 0.072 * bench + small * 76 + fine * 29 + cut * 17
  const lake = max(0, arc - 532)
  const crescent = 1 - smooth((abs(arc - 1226 + 123 * region) - 139) / 760)
  const back = smooth((along + 53) / 1477)
  const buttress = smooth((abs(across) - 473) / 1337)
  const raw = smooth((d - 417) / 2822)
  const bare = max(0, 132 + plate + 67 * coast + 65 * region)
  const drop = c.chart.sites[site].h + 0.54 * plate - 31
  const mountains = raw * (max(0, source + 52) * 1.51 + bare * 0.873 + 72.3)
  const apron = drop + mountains + wear
  const lip = back * (0.67 + 0.33 * buttress)
  const basin = -44 + max(-40, min(69, source + 29)) * 0.603 + fine * 24 + 6 * cut + wear
  const broken = max(0, 0.52 + 0.34 * region + 0.31 * coast + 0.089 * small + 0.079 * edge)
  const caldera = apron + crescent * lip * (102 + 391 * broken + 86 * cut + 16 * edge + 26 * fine)
  const shelf = basin + lake * (0.656 + smooth(lake / 1240) * 0.33)
  let height = min(caldera, shelf) - max(0, 81 - abs(caldera - shelf)) ** 2 / 324
  // A sinuous young flow takes the low side of the rift. The flank
  // furthest from the opening has a wider, partly collapsed levee.
  const feed = across - 107 * bend - 98 * coast - 69 * small - 23 * cut - 11 * fine - 4 * high
  const lobe = abs(feed) - 54 - 37 * small - 17 * fine - 8 * edge
  const levee = 1 - smooth((abs(lobe - 33) - 9) / 53)
  const margins = max(0, lobe)
  const side = smooth((feed + 183) / 696)
  const add = 29 * levee + margins * (0.304 + 0.335 * side + 0.16 * smooth(margins / 713))
  const bed = -24 + 11 * fine + 8 * cut + 4.8 * edge + 2.9 * high + 1.4 * grain
  const ends = max(0, 771 - along, along - 3811)
  const flow = bed + add + ends * 0.547 + 54 * smooth(margins / 288)
  height = min(height, flow) - max(0, 64 - abs(height - flow)) ** 2 / 256
  // Half-buried clinker islands extend from one bank into the melt.
  // Their broad roots merge into the floor below the liquid surface.
  const front = along - 1556 - 147 * region
  const crack = across + 148 + front * 0.62 + 16 * fine + 7 * high + 26 * cut
  const left =
    67 + 47 * cut + 22 * small + 6 * edge + 6 * grain - sqrt(front * front * 0.263 + crack * crack * 0.822)
  const rib = along - 2114 + 81 * coast
  const notch = across - 132 - rib * 0.38 + 31 * cut + 17 * fine + 6 * high
  const right =
    88 + 31 * cut + 16 * edge + 14 * fine + 3.7 * grain - sqrt(rib * rib * 0.117 + notch * notch * 0.307)
  height = max(height, left, right)
  // Two spatter rims. The younger one has a low margin facing the
  // breached wall. The broader cone is open toward the lava lake.
  const x = along - 1342 + 93 * small + 26 * fine
  const y = across + 986 + 114 * coast + 23 * cut + 6 * high
  const r = sqrt(0.68 * x * x + y * y) + 16 * small + 13 * cut + 3.1 * edge
  const cinder =
    528 +
    78 * coast +
    46 * small +
    17 * fine +
    wear -
    0.532 * max(0, r - 129) -
    0.213 * max(y, 0) -
    0.935 * max(0, 166 - r)
  const u = along - 2690 + 63 * small + 27 * cut
  const v = across - 751 - 83 * region + 31 * fine + 5 * high
  const radius = sqrt(u * u * 0.861 + v * v) + 18 * cut + 9 * edge
  const cone =
    532 +
    123 * region +
    37 * small +
    13 * cut +
    wear -
    0.761 * max(0, radius - 156) -
    1.38 * max(0, 166 - radius) -
    0.269 * max(-v, 0)
  const mound = max(cinder, cone)
  height = max(height, mound) + max(0, 94 - abs(height - mound)) ** 2 / 376
  // Lamination in the steep sides and small slump blocks in the scree.
  const seam = (height + 13 * coast + 9 * cut + 3 * edge) / 55
  const seamU = seam - floor(seam)
  height +=
    smooth((height - 38) / 284) * ((smooth((seamU - 0.22) / 0.5) - seamU) * 14.7 + 4.37 * edge + 6.31 * high)
  const amount = smooth((d - 373) / 449) * (1 - smooth((d - 7494) / 3791))
  const vent = incise(
    c.valleys[site],
    height,
    e,
    n,
    c.chart.sites[site].h,
    coast,
    small,
    fine,
    high,
    grain,
    cut,
    edge,
    9 * bench * 0.031,
  )
  const clinker = smooth((vent + 6) / 52) * (1 - smooth((vent - 156) / 420))
  const fold = abs(joints(seed + 1616, along * 0.041 + cut * 0.62, across * 0.038 + fine * 0.39))
  const rubble = clinker * (6.64 * (fold - 0.37) + 3.42 * edge + 2.13 * grain)
  return mix(old, vent + rubble, amount)
}
export class Crust {
  constructor(chart) {
    this.chart = chart
    this.R = chart.radius
    this.seed = chart.seed
    this.terrain = chart.terrain
    this.liquid = [0, 2, 7].includes(this.terrain)
    this.solid = ![1, 6].includes(this.terrain) && !chart.broken
    this.stoneAxes =
      (this.terrain === 3 || this.terrain === 4 || this.terrain === 5 || this.liquid) &&
      chart.sites.map((b) => basis(b.at))
    this.pads = chart.sites.map((b) => unitPoint(b.at, this.R))
    this.cores = chart.samples.map((b) => unitPoint(b.at, this.R))
    this.spring = springFrame(chart)
    if (this.terrain === 3 || this.terrain === 2 || this.terrain === 4) this.valleys = surveyValleys(this)
    if (chart.streams?.length) {
      this.channels = []
      for (const r of chart.streams) this.channels[r.site] = reach(chart, r)
    }
  }
  faults(h, d, x, y, z, site, hit) {
    const s = this.seed
    const region = rockNoise(s + 41, x, y, z, 1871)
    const coast = rockNoise(s + 42, x, y, z, 827)
    const small = rockNoise(s + 43, x, y, z, 365)
    const fine = rockNoise(s + 44, x, y, z, 123)
    const crack = abs(region + 0.34 * coast + 0.123 * small + 0.033 * fine)
    const wall = 1 - smooth((crack - 0.018) / 0.467)
    const core = 1 - smooth(crack / 0.195)
    const peak = smooth((0.9 + coast) * 0.81)
    const relief = (0.54 * wall + 0.38 * core + 0.07 * small + 0.038 * fine) * (0.23 + peak * 0.93)
    let rise = smooth((d - 705) / 1378) * (1 - smooth((d - 7050) / 4387))
    if (this.terrain === 0) {
      const surge = smooth((d - 348) / 229) * (173 * small + 69 * fine)
      const bay = smooth((d - 348 + surge) / 503) * (1 - smooth((d - 1778) / 1855))
      h = mix(h, -54 + 52 * coast + 32 * small + 14 * fine, bay)
      h -= smooth((d - 1413) / 727) * (1 - smooth((d - 4529) / 3932)) * 93
    } else if (this.terrain === 7) h += rise * (small * 147 + fine * 40 - 157)
    else if (this.terrain === 5) {
      h -= smooth((d - desertBasinStart) / 638) * (1 - smooth((d - 2245) / 1463)) * 74
      rise *= 0.35 + 0.84 * smooth((wall - 0.33) / 0.2)
    }
    const scale = [971, 0, 1270, 1270, 620, 923, 0, 1577][this.terrain]
    // Preserve the dry apron, survey track and first shoreline. Blend
    // the glacial district into the global spherical relief at its rim.
    if (this.liquid || this.terrain === 3 || this.terrain === 4 || this.terrain === 5) {
      const old = h + rise * scale * relief
      if (
        d <= (this.terrain === 5 ? 346 : this.terrain === 3 ? 358 : this.terrain === 4 ? 362 : 370) ||
        d >= 11434
      )
        return min(2690, old)
      const frame = this.stoneAxes[site]
      const a = frame.e,
        b = frame.n,
        r = this.pads[site]
      const e = (x - r[0]) * a[0] + (y - r[1]) * a[1] + (z - r[2]) * a[2]
      const n = (x - r[0]) * b[0] + (y - r[1]) * b[1] + (z - r[2]) * b[2]
      if (this.terrain === 4) {
        if (d <= 362 || d >= 11332) return min(2690, old)
        const high = rockNoise(s + 1905, x, y, z, 38.91)
        const grain = rockNoise(s + 1906, x, y, z, 9.67)
        return min(2690, impact(this, site, e, n, d, old, region, coast, small, fine, high, grain, hit))
      }
      if (this.terrain === 2) {
        if (d >= 11285) return min(2690, old)
        const high = rockNoise(s + 1614, x, y, z, 36.75)
        const grain = rockNoise(s + 1615, x, y, z, 12.2)
        return min(2690, volcano(this, site, e, n, d, old, region, coast, small, fine, high, grain))
      }
      if (this.terrain === 3) {
        if (d >= 11327) return min(2690, old)
        const high = rockNoise(s + 976, x, y, z, 37.91)
        const grain = rockNoise(s + 977, x, y, z, 11.46)
        return min(
          2690,
          icefall(
            this.valleys[site],
            s,
            site,
            e,
            n,
            this.chart.sites[site].h,
            old,
            d,
            high,
            grain,
            region,
            coast,
            small,
            fine,
          ),
        )
      }
      const u = e + (s & 8191) + site * 4870
      const v = n + ((s >>> 13) & 8191) - site * 3193
      if (this.terrain === 5) {
        if (d >= 11373) return min(2690, old)
        const high = rockNoise(s + 821, x, y, z, 37.7)
        const grain = rockNoise(s + 822, x, y, z, 13.4)
        return min(2690, basin(s, u, v, old, d, high, grain, region, coast, small, fine))
      }
      const source = cirque(u * 0.05 - 49 + region * 6, v * 0.05 + 85 + coast * 5)
      const comb = cirque(-v * 0.223, u * 0.223)
      const chips = cirque(u * 0.937, v * 0.937)
      const high = rockNoise(s + 49, x, y, z, 42)
      const grain = rockNoise(s + 50, x, y, z, 18.7)
      const rim = 1 - smooth((d - 7660) / 3774)
      const exposure = smooth((d - 370) / 684) * rim
      const tooth = high * 5.4 + grain * 2.4 + chips * 0.029
      const grade = source * 1.23 + 370 + comb * 0.119 + fine * 33 + small * 74 + tooth
      const valley =
        smooth((d - 1460) / 1314) * rim * (this.terrain === 7 ? 1 : 0.49 * smooth((old - 45) / 484))
      const wear = exposure * smooth((old - 7) / 174)
      const strata = old + comb * 0.077 + fine * 76
      const a1 = strata / 81,
        a2 = a1 - floor(a1)
      const near =
        old +
        wear *
          (comb * 0.071 + fine * 21 + tooth + (smooth((a2 - 0.22) / 0.41) - a2) * 37 - old * 0.368 * rise)
      const height = mix(
        old > 7 ? max(old * 0.2, near) : old,
        this.terrain === 7 ? grade : max(old * 0.23, grade),
        valley,
      )
      const home = fluting(s, u, v, height, exposure, high, grain, comb)
      if (this.terrain === 0 && d > 370 && d < 11364)
        return min(2690, strand(s, site, e, n, d, home, region, coast, small, fine, high, grain))
      return min(2690, home)
    }
    return min(2690, h + scale * rise * relief)
  }
  height(x, y, z, footprint = 0, hit) {
    let bed,
      district = -1
    if (hit) {
      hit.water = 0
      if (this.terrain === 4) {
        hit.ash = 0
        hit.lines = 0
      }
    }
    let h = rockDepth(this.seed, this.terrain, x, y, z, this.R, footprint)
    for (let i = 0; i < 3; i++) {
      const f = nearSquared(this.pads[i], x, y, z)
      if (f > 11500 * 11500) continue
      if (this.channels && f < channelSearch * channelSearch) bed = this.channels[i]
      if (this.terrain === 7) district = i
      const d = sqrt(f),
        around = this.chart.sites[i].h
      if (d > 2650) {
        h = this.faults(h, d, x, y, z, i, hit)
        continue
      }
      if (this.terrain === 0) h = mix(h, -95 + min(51, h * 0.32), 1 - smooth((d - 1320) / 1330))
      const corrugation =
        rockNoise(this.seed + 21, x, y, z, 333) * 84 + rockNoise(this.seed + 22, x, y, z, 73) * 9
      h = mix(h, around + corrugation * smooth((d - 122) / 374), 1 - smooth((d - 209) / 1190))
      h = mix(h, around, 1 - smooth((d - 104) / 106))
      if (this.terrain === 0 && d > 162 && d < 819) {
        const plate = rockNoise(this.seed + 2171, x, y, z, 239)
        const branch = rockNoise(this.seed + 2172, x, y, z, 108)
        const vein = rockNoise(this.seed + 2173, x, y, z, 47)
        const rib = 1 - smooth(abs(plate + 0.23 * branch + 0.078 * vein) / 0.418)
        const spur = rockNoise(this.seed + 2174, x, y, z, 341)
        const crest = smooth((d - 162) / 208) * (1 - smooth((d - 407) / 412))
        h += crest * (rib * (66 + 37 * spur) + 47 * branch + 22 * vein + 123 * spur - 9)
      }
      // The dry basin starts inside the 348 m shoreline used by islands.
      if (d > 348 || (this.terrain === 5 && d > desertBasinStart)) h = this.faults(h, d, x, y, z, i, hit)
    }
    for (let i = 0; i < 5; i++) {
      const f = nearSquared(this.cores[i], x, y, z)
      if (f > 485 * 485) continue
      const d = sqrt(f)
      // Keep the coring rig's flat apron. Outside it, curve individual
      // fingers of the islet and vary the crest as well as the waterline.
      const bench = this.chart.samples[i].h
      let w = (d - 31) / (i === 0 ? 196 : 454)
      if (this.terrain === 0 && i > 0 && w > 0) {
        const t = smooth(w) * (1 - smooth(w))
        const point = rockNoise(this.seed + 2157, x, y, z, 175)
        const rib = rockNoise(this.seed + 2158, x, y, z, 63)
        const cut = rockNoise(this.seed + 2159, x, y, z, 24)
        const reach = 1 - smooth((abs(h - bench) - 94) / 181)
        w += t * (1.14 * point + 0.61 * rib + 0.219 * cut) * reach
        h += t * (46 * point + 66 * rib + 24 * cut)
      }
      h = mix(h, bench, 1 - smooth(w))
    }
    if (nearSquared(this.pads[0], x, y, z) < 550 * 550) {
      const a = this.pads[0],
        b = this.cores[0]
      const dx = x - a[0],
        dy = y - a[1],
        dz = z - a[2]
      const ex = b[0] - a[0],
        ey = b[1] - a[1],
        ez = b[2] - a[2]
      const u = saturate((dx * ex + dy * ey + dz * ez) / (ex * ex + ey * ey + ez * ez))
      const d = sqrt((dx - u * ex) ** 2 + (dy - u * ey) ** 2 + (dz - u * ez) ** 2)
      if (d < 112)
        h = mix(h, this.chart.sites[0].h + 18 * smooth((u - 0.33) / 0.55), 1 - smooth((d - 16) / 96))
    }
    if (bed) {
      if (district >= 0) hit ??= { water: 0 }
      h = carve(bed, x, y, z, h, this.seed, rockNoise, hit)
    }
    if (district >= 0 && h > 124) h = districtFace(this, district, x, y, z, h, hit?.water || 0)
    return this.spring ? springCut(this.spring, x, y, z, h, hit, joints) : h
  }
  surface(p) {
    const hit = { water: 0 }
    const h = this.height(...unitPoint(p, this.R), 0, hit)
    return { h, water: hit.water, wet: this.liquid && h <= hit.water }
  }
  bank(at, h) {
    return bankLevel(this, at, h, rockNoise)
  }
  at(p) {
    return this.height(...unitPoint(p, this.R))
  }
  level(p) {
    return this.levelXYZ(...unitPoint(p, this.R))
  }
  levelXYZ(x, y, z) {
    for (let i = 0; i < 3; i++)
      if (hasLanding(this.chart, i) && nearSquared(this.pads[i], x, y, z) <= padRadius * padRadius)
        return this.chart.sites[i].h + deckRise
    const hit = { water: 0 }
    const h = this.height(x, y, z, 0, hit)
    return this.liquid ? max(h, hit.water) : h
  }
}

const stepMetres = 31
function feature(c, p, k) {
  const v = unitPoint(p, c.R)
  for (const u of c.pads) if (nearSquared(u, ...v) < 123 ** 2) return
  for (const u of c.cores) if (nearSquared(u, ...v) < 52 ** 2) return
  const a = 0.5 + jitter(k + 2) * 0.5,
    b = 0.5 + jitter(k + 3) * 0.5
  let kind = 0,
    rise = 2.1 + 8.6 * b * b,
    width = rise * 0.79
  const wooded = c.terrain === 7 || c.terrain === 0
  let h,
    water = 0
  if (wooded) {
    const hit = { water: 0 }
    h = c.height(...v, 0, hit)
    water = hit.water
    if (h >= water - 5 && h < water + 15 && (h < water + 4 || a > 0.27)) {
      if (water > 0 && h < water - 1.4) return
      if (a > 0.87) return
      if (c.terrain === 0 && water === 0) {
        const ledge = rockNoise(c.seed + 2163, ...v, 136)
        if (a > 0.27 + 0.54 * ledge + 0.016 * h) return
      }
      rise = 1.73 + b * b * 6.47
      width = rise * (1.48 + 0.34 * jitter(k + 65))
      return { at: p, kind: 0, h, rise, width, salt: k }
    }
    if (rockNoise(c.seed + 28, ...v, 349) > -0.31 && a < 0.87) {
      kind = 1
      rise = 18 + b * 31
      width = 8.8 + 5.1 * b
    } else if (a > 0.19) return
  } else if (c.terrain === 4) {
    // Keep the operating apron intact. Farther out, groups lie along
    // the outer lip and the same bright rays used by the ground shader.
    if (a > 0.79) return
    let facing = 0
    for (let i = 0; i < 3; i++) {
      const u = c.pads[i]
      const sq = nearSquared(u, ...v)
      if (sq >= 1580 * 1580) continue
      if (sq <= 362 * 362) {
        if (a > 0.235) return
        return { at: p, kind: 0, h: c.height(...v), rise, width, salt: k }
      }
      const { e, n } = c.stoneAxes[i]
      const x = v[0] - u[0],
        y = v[1] - u[1],
        z = v[2] - u[2]
      facing = ejecta(c.seed, i, x * e[0] + y * e[1] + z * e[2], x * n[0] + y * n[1] + z * n[2])
      break
    }
    const band = rockNoise(c.seed + 1937, ...v, 227)
    const chip = rockNoise(c.seed + 1938, ...v, 58)
    const loose = smooth((0.691 * band + 0.677 * chip - 0.096) / 0.487)
    const bank = max(facing, 0.423 * loose)
    if (a > 0.018 + 0.77 * bank) return
    const scale = 0.372 + 0.773 * bank
    rise = (2.3 + 9.7 * b * b) * scale
    width = min(15.65, rise * (1.063 + 0.215 * jitter(k + 845)))
    h = c.height(...v)
    const across = min(10, width)
    const dx = c.at(offsetPoint(p, across, 0, c.R)) - h
    const dz = c.at(offsetPoint(p, 0, across, c.R)) - h
    if (dx * dx + dz * dz > across * across * (0.336 + 0.227 * bank)) return
  } else if (c.terrain === 3) {
    // Long pressure fronts interrupted by pockets of gentler ice.
    // Evaluate on the sphere, including the join at the antimeridian.
    if (a > 0.173 && a < 0.703) return
    const stress = rockNoise(c.seed + 861, ...v, 419)
    const breakage = rockNoise(c.seed + 862, ...v, 98)
    const front = 1 - smooth((abs(stress + 0.27 * breakage - 0.086) - 0.031) / 0.213)
    if (a >= 0.703) {
      if (a < 0.98 - 0.261 * front) return
      kind = 2
      rise = (8.7 + b * b * 48.5) * (0.348 + 0.652 * front)
      width = (10.6 + b * 10.7) * (0.664 + 0.336 * front)
    } else {
      if (a > 0.027 + 0.117 * front + 0.029 * breakage) return
      rise = (1.03 + 7.43 * b * b) * (0.66 + 0.34 * front)
      width = rise * (1.24 + 0.431 * jitter(k + 963))
    }
    h = c.height(...v)
    const u = min(width, 12)
    const sx = c.at(offsetPoint(p, u, 0, c.R)) - h
    const sz = c.at(offsetPoint(p, 0, u, c.R)) - h
    if (sx * sx + sz * sz > u * u * (kind === 2 ? 0.236 : 0.416)) return
  } else if (c.terrain === 2) {
    // Overturned plates and spatter ridges form broken lines along
    // cooling fronts. The height is measured above the local footing.
    if (a > 0.139 && a < 0.813) return
    const stream = rockNoise(c.seed + 1401, ...v, 357)
    const breaks = rockNoise(c.seed + 1402, ...v, 86)
    const d = abs(stream + 0.34 * breaks - 0.123)
    const ledge = 1 - smooth((d - 0.049) / 0.228)
    let grade = 0.351
    if (a >= 0.813) {
      if (a < 0.994 - 0.181 * ledge) return
      kind = 3
      const style = floor((k / 4294967296) * 3.9999)
      const scale = 0.671 + 0.329 * ledge
      width = (11.4 + 9.41 * b) * scale
      const r = 0.5 + 0.5 * jitter(k + 914)
      if (style === 0) {
        if (ledge < 0.313) return
        rise = width * (1.074 + 0.897 * r)
        grade = 0.207
      } else if (style === 1) {
        rise = width * (0.586 + 0.628 * r)
        grade = 0.155
      } else if (style === 2) {
        rise = width * (0.571 + 0.487 * r)
        grade = 0.08
      } else {
        rise = width * (0.367 + 0.574 * r)
        grade = 0.063
      }
    } else {
      if (a > 0.043 + 0.092 * ledge + 0.031 * breaks) return
      rise = (1.03 + 6.72 * b * b) * (0.7 + 0.3 * ledge)
      width = rise * (1.384 + 0.364 * jitter(k + 963))
    }
    h = c.height(...v)
    const u = min(width, 13)
    const sx = c.at(offsetPoint(p, u, 0, c.R)) - h
    const sz = c.at(offsetPoint(p, 0, u, c.R)) - h
    if (sx * sx + sz * sz > u * u * grade) return
  } else if (c.terrain === 5 && a > 0.918) {
    kind = 3
    rise = 7.8 + b * 32
    width = 6.6 + b * 4.1
  } else if (a > 0.235) return
  h ??= c.height(...v)
  if (c.terrain === 5) {
    // Retain the approach and close survey course. Farther afield,
    // eroded caprock survives in bands; keep loose pieces off cliffs.
    const local = c.pads.some((q) => nearSquared(q, ...v) < 276 * 276)
    if (!local) {
      const band = rockNoise(c.seed + 501, ...v, 277)
      const fringe = rockNoise(c.seed + 504, ...v, 83)
      const bank = smooth((0.79 * band + 0.51 * fringe + 0.084) / 0.57)
      if (kind === 3) {
        if (bank < 0.69 || a < 0.961 - 0.048 * bank) return
        rise *= 0.59 + 0.38 * bank
        width *= 0.91 + 0.3 * bank
      } else {
        if (a > 0.026 + bank * 0.216) return
        rise *= 0.61 + 0.39 * bank
        width *= 0.92 + 0.38 * bank
      }
      const across = min(9, width)
      const ix = c.at(offsetPoint(p, across, 0, c.R)) - h
      const iz = c.at(offsetPoint(p, 0, across, c.R)) - h
      if (ix * ix + iz * iz > across * across * 0.593) return
    }
  }
  if ((c.liquid && h < water + 2.5) || (kind === 1 && h > 640)) return
  // A tree requires soil on both axes, not just an isolated flat point.
  // Avoid conspicuous deposits of loose boulders on exposed summits.
  if ((c.terrain === 7 || c.terrain === 0) && kind === 0 && h > 565 && a > 0.033) return
  if (kind === 1) {
    const ix = c.at(offsetPoint(p, 9, 0, c.R)) - h
    const iz = c.at(offsetPoint(p, 0, 9, c.R)) - h
    if (ix * ix + iz * iz > (5.3 + b * 3.2) ** 2) {
      if (a > 0.17 || ix * ix + iz * iz > 231) return
      kind = 0
      rise = 2.1 + 8.6 * b * b
      width = rise * 0.87
    }
  }
  return { at: p, kind, h, rise, width, salt: k }
}
// A younger cohort grows along sheltered edges. Read a halo around
// each survey so a stem can be visible with its parent just outside.
function companion(c, f, k) {
  const damp = f.h < 36 || f.h < c.bank(f.at, f.h) + 29
  if (f.kind !== 1 && !damp) return
  const score = jitter(k + 27)
  if (score > (damp ? 0.89 : 0.48)) return
  const a = PI * jitter(k + 28),
    distance = 15.9 + 3.4 * jitter(k + 29)
  const p = offsetPoint(f.at, distance * Math.sin(a), distance * Math.cos(a), c.R)
  const v = unitPoint(p, c.R)
  for (const u of c.pads) if (nearSquared(u, ...v) < 139 ** 2) return
  for (const u of c.cores) if (nearSquared(u, ...v) < 61 ** 2) return
  const hit = { water: 0 }
  const h = c.height(...v, 0, hit)
  const { water } = hit
  if (h < water - 4.5 || (water > 0 && h < water - 1.4) || h > 565) return
  const b = 0.5 + 0.5 * jitter(k + 30)
  let salt = imul(k ^ 0xbb67ae85, 0x6c8e9cf5) >>> 0
  if (h < water + 6.8 || (h < water + 19 && score > 0.28)) {
    const rise = 1.25 + b * b * 4.7
    return { at: p, kind: 0, h, rise, width: rise * (1.74 + 0.39 * jitter(k + 31)), salt }
  }
  if (abs(h - f.h) > distance * 0.67) return
  const grove = rockNoise(c.seed + 188, ...v, 87)
  if (!damp && grove < -0.27 && score > -0.45) return
  const broad = (h < 120 && grove > -0.32) || (h < 400 && grove > 0.14)
  // The upper bit selects a leaf type on saplings. Lower bits
  // distribute the crown and its orientation within that cohort.
  salt = ((salt >>> 1) + (broad ? 2147483648 : 0)) >>> 0
  return { at: p, kind: 1, h, rise: 5.3 + 12.6 * b, width: (broad ? 3.75 : 2.75) + 3.7 * b, salt }
}
// A companion of another cell can reach up to 19.3 m from its own
// centre. Check its possible footprint even if that cell is outside
// the caller's survey. This decision cannot depend on visit order.
function crowded(c, at, arc, rows, parent) {
  const R = c.R,
    lng = at[1] + PI,
    lat = at[0] + 0.5 * PI,
    scale = R * cos(at[0])
  const near = floor(lat / arc)
  // Converging meridians make the inexpensive tangent test unreliable
  // inside a few hundred metres of a pole.
  const polar = min(near, rows - near - 1) < 24
  const unit = polar ? unitPoint(at, R) : null
  for (let y = max(0, near - 1); y <= min(rows - 1, near + 1); y++) {
    const count = max(1, Math.round((tau * R * sin((y + 0.5) * arc)) / stepMetres))
    const step = tau / count,
      x = min(count - 1, floor(lng / step))
    const first = polar ? 0 : x - 1,
      last = polar ? count - 1 : x + 1
    for (let i = first; i <= last; i++) {
      const col = i < 0 ? i + count : i >= count ? i - count : i
      const key = (c.seed + imul(y, 0x2c1b3c6d) + imul(col, 0x297a2d39)) >>> 0
      if (key === parent) continue
      const base = (y + 0.5 + 0.39 * jitter(key)) * arc
      const az = (i + 0.5 + 0.39 * jitter(key + 1)) * step
      const north = (base - lat) * R,
        east = (az - lng) * scale
      const r = north * north + east * east
      if (!polar && r > 27 ** 2) continue
      if (polar) {
        const p = [base - PI * 0.5, az - PI]
        if (nearSquared(unit, ...unitPoint(p, R)) < 5.65 ** 2) return true
        const yaw = PI * jitter(key + 28),
          d = 15.9 + 3.4 * jitter(key + 29)
        const q = offsetPoint(p, sin(yaw) * d, cos(yaw) * d, R)
        if (nearSquared(unit, ...unitPoint(q, R)) < 5.65 ** 2) return true
      } else {
        if (r < 5.65 ** 2) return true
        const yaw = PI * jitter(key + 28),
          d = 15.9 + 3.4 * jitter(key + 29)
        if ((north + cos(yaw) * d) ** 2 + (east + sin(yaw) * d) ** 2 < 5.65 ** 2) return true
      }
    }
  }
  return false
}
// A suppressed middle storey grows at the edges of established stands.
// Keep the 31 m parent cells and the 20 m query halo used by the pilot,
// the wildlife navigator and the survey worker.
function woodPatch(c, f, sapling, row, col, step, arc, rows, inside, visit) {
  if (f.kind !== 1 || f.h > 585 || min(row, rows - row - 1) < 8) return
  const k = f.salt,
    anchor = unitPoint(f.at, c.R)
  const cover = rockNoise(c.seed + 613, ...anchor, 219)
  const pocket = rockNoise(c.seed + 188, ...anchor, 87)
  const density = 0.855 + 0.542 * cover + 0.327 * pocket - 0.64 * smooth((f.h - 345) / 245)
  if (density < 0.097) return
  const other = sapling && unitPoint(sapling.at, c.R)
  const base = imul(k ^ 0xc2b2ae3d, 0x27d4eb2d)
  const core = (base + imul(4, 0x45d9f3b)) >>> 0
  const u = 0.115 * jitter(core + 67),
    v = 0.115 * jitter(core + 68)
  let middle = true
  for (let j = 0; j < 5; j++) {
    const salt = (base + imul(j, 0x45d9f3b)) >>> 0
    if (0.5 + 0.5 * jitter(salt + 64) > density) continue
    const x = (j === 4 ? 0 : j & 1 ? 0.25 : -0.25) + 0.115 * jitter(salt + 67)
    const y = (j === 4 ? 0 : j & 2 ? 0.25 : -0.25) + 0.115 * jitter(salt + 68)
    const at = [(row + 0.5 + y) * arc - PI * 0.5, (col + 0.5 + x) * step - PI]
    const p = unitPoint(at, c.R)
    if (j < 4 && (x - u) ** 2 + (y - v) ** 2 < 0.218 ** 2) middle = false
    if (j === 4 && !middle) continue
    const d = nearSquared(anchor, ...p)
    if (d < 8.95 ** 2 || d > 19.95 ** 2 || !inside(p)) continue
    if (other && nearSquared(other, ...p) < 7.1 ** 2) continue
    let open = true
    for (const u of c.pads) if (nearSquared(u, ...p) < 171 ** 2) open = false
    for (const u of c.cores) if (nearSquared(u, ...p) < 62 ** 2) open = false
    if (!open || crowded(c, at, arc, rows, k)) continue
    const hit = { water: 0 }
    const h = c.height(...p, 0, hit)
    if (h < hit.water + 10.5 || h > 596 || (h - f.h) ** 2 > d * 0.361) continue
    const i = 0.5 + 0.5 * jitter(salt + 69)
    const b = saturate(0.8 * i + 0.12 * cover + 0.12 * pocket + 0.087)
    const rise = 12.16 + 22.3 * b
    const width = 7.55 + 5.29 * b + 0.94 * jitter(salt + 72)
    visit({ kind: 1, at, h, rise, width, salt })
  }
}
// Keep the server's fallen slabs in the visible scatter, including a
// chute whose parent pillar lies just beyond the survey boundary.
function talus(c, f, inside, visit) {
  if (f.kind !== 3) return
  const k = f.salt
  const level = (e, n) => c.at(offsetPoint(f.at, e, n, c.R))
  const dx = level(f.width, 0) - f.h,
    dy = level(0, f.width) - f.h
  const phase = PI * jitter(k + 936)
  const base = Math.atan2(1.75 * Math.sin(phase) - dx, 1.75 * Math.cos(phase) - dy)
  for (let i = 0; i < 9; i++) {
    const salt = (imul(k ^ 0x482641ad, 0x4a5727c9) + imul(i, 0x9e3779b9)) >>> 0
    let a = base + jitter(salt + 1) * 0.79
    if (i >= 6) a += PI + 0.73 * jitter(salt + 4)
    const reach = 0.57 + (i % 3) * 0.405 + 0.153 * jitter(salt + 2)
    const distance = f.width * reach
    const at = offsetPoint(f.at, distance * Math.sin(a), distance * Math.cos(a), c.R)
    const v = unitPoint(at, c.R)
    if (
      !inside(v) ||
      c.pads.some((q) => nearSquared(q, ...v) < 129 * 129) ||
      c.cores.some((q) => nearSquared(q, ...v) < 56 * 56)
    )
      continue
    const h = c.height(...v)
    if (h - f.h > 1.33 || f.h - h > 0.55 * distance) continue
    const width = f.width * (0.144 + 0.066 * jitter(salt + 3)) * (2 - reach)
    const rise = width * (0.537 + 0.197 * jitter(salt + 5)) * (i % 3 === 0 ? 1.29 : 1)
    visit({ at, kind: 0, h, rise, width, salt })
  }
}
export function scatter(c, pos, r, visit) {
  const R = c.R,
    center = unitPoint(pos, R)
  const inside = (v) => nearSquared(center, ...v) <= r * r
  if (c.chart.buildings) c.chart.buildings.forEach((site,i)=>{
    if (inside(unitPoint(site.at,R)))
      visit({at:site.at,kind:5,h:site.h,rise:24,width:16,salt:1000+i})
  })
  const { sites, samples } = c.chart
  if (c.spring?.blocks?.length && nearSquared(center, ...c.spring.origin) <= (r + 180) ** 2)
    for (const rock of spillStones(c)) if (inside(rock.p)) visit(rock)
  for (const bed of c.channels ?? []) {
    if (!bed || nearSquared(center, ...c.pads[bed.route.site]) > (r + channelSearch) ** 2) continue
    for (const rock of riverBlocks(c, bed, jitter)) if (inside(rock.p)) visit(rock)
  }
  for (const [i, q] of c.cores.entries()) {
    if (inside(q)) visit({ ...samples[i], kind: 4, rise: 21, width: 13, salt: (c.seed + i) >>> 0 })
  }
  for (const [i, q] of c.pads.entries()) {
    if (!hasLanding(c.chart, i) || nearSquared(center, ...q) > (r + 128) ** 2) continue
    const spec = [
      [-76, 38, 55, 18],
      [74, 42, 26, 19],
      [83, -29, 18, 17],
      [-68, -47, 14, 17],
      [0, 91, 28, 19],
      concourse(c.terrain),
      ...waysides.map((q) => q.bounds),
      ...(c.chart.ports?.mills?.[i] ? [
        [-55.52, 67.70, 14.4, 10.4],
        [-42.5, 77, 16.8, 10.4],
        [-29.48, 86.30, 11.2, 10.4],
      ] : []),
    ]
    for (const [salt, [x, n, rise, width]] of spec.entries()) {
      const at = offsetPoint(sites[i].at, x, n, R)
      if (inside(unitPoint(at, R))) visit({ at, kind: 5, h: sites[i].h, rise, width, salt })
    }
  }
  const wooded = c.terrain === 7 || c.terrain === 0
  const query = c.terrain === 5 ? r + 22 : wooded ? r + 20 : r
  const rows = Math.ceil((PI * R) / stepMetres),
    h = PI / rows
  const near = floor((pos[0] + PI * 0.5) / h),
    half = 2 + Math.ceil(query / (R * h))
  for (let row = max(0, near - half); row <= min(rows - 1, near + half); row++) {
    const count = max(1, Math.round((tau * R * sin((row + 0.5) * h)) / stepMetres))
    const step = tau / count
    const k = min(count - 1, floor((pos[1] + PI) / step))
    let extra = half + 2
    if (abs(pos[0]) + (2 * query) / R > 1.45) extra = half * 4 + 3
    if (abs(pos[0]) + (2 * query) / R >= PI * 0.5) extra = count
    for (let j = 0; j < min(2 * extra + 1, count); j++) {
      const col = (((k + j - extra) % count) + count) % count
      const salt = (c.seed + imul(row, 0x2c1b3c6d) + imul(col, 0x297a2d39)) >>> 0
      const at = [
        (row + 0.5 + 0.39 * jitter(salt)) * h - PI * 0.5,
        (col + 0.5 + 0.39 * jitter(salt + 1)) * step - PI,
      ]
      const d = nearSquared(center, ...unitPoint(at, R))
      if (d > query * query) continue
      const f = feature(c, at, salt)
      if (!f) continue
      if (d <= r * r) visit(f)
      if (c.terrain === 5) talus(c, f, inside, visit)
      if (wooded) {
        const q = companion(c, f, salt)
        if (
          q &&
          inside(unitPoint(q.at, R)) &&
          (c.terrain !== 7 || q.kind !== 1 || !crowded(c, q.at, h, rows, salt))
        )
          visit(q)
        if (c.terrain === 7) woodPatch(c, f, q, row, col, step, h, rows, inside, visit)
      }
    }
  }
}
