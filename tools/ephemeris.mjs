// Starwake physical survey. No external database or runtime randomness.
// Heliocentric right-handed XYZ in km. Body centres and flight endpoints
// are different: a ship goes to the orbital installation, never the core.
import assert from 'node:assert/strict'
const { sin, cos, hypot, round, atan2, PI } = Math
const AU = 149597870.7
const tau = 2 * PI
const add = (v, w) => v.map((x, i) => round(x + w[i]))
const ray = (km, lon, lat) =>
  [km * cos(lon) * cos(lat), km * sin(lon) * cos(lat), km * sin(lat)].map(round)
const vector = (w) => [w[0], w[1], w[6]]
const gap = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / AU
const waypoint = ([x, y, z], p = 0, q = 0, g = 0, d = 0) => [x, y, p, q, g, d, z]
const radii = [6780, 65100, 4330, 5620, 4270, 5990, 39100, 8200]
const tilt = (s, lon) => 0.091 * sin(s.id * 0.287 + lon) + 0.037 * cos(s.id * 0.667 + lon)
const phase = (id, k) => 0.5 + 0.5 * cos(id * 1.803 + k * 0.237) * sin(k * 1.833 + id * 0.739)
export function planetsOf(s, station, homeType) {
  const { id, region, planets: n } = s
  const m = station
  const clock = id * 0.731 + region * 0.031
  const angle = clock * 0.78
  // Geometry follows an expanding planetary disc, with a wider spacing
  // outside the frost line. The lighthouse system has a hand-plotted orbit.
  const first =
    (0.196 + 0.506 * phase(id, 17) ** 1.65) * [1, 1.15, 1.36, 0.94, 1.09, 0.92, 1.13][s.star]
  const last = (10.8 + 4.57 * (n - 4)) * Math.exp(1.64 * (phase(id, 54) - 0.48))
  const worlds = [],
    moons = [],
    primaries = [],
    satellites = []
  const radiiAU = [0, 0.278, 0.544, 1.127, 2.334, 5.472, 10.661, 19.137, 36.884]
  for (let j = 1; j <= n; j++) {
    const t = (j - 1) / (n - 1)
    const au = id === 0 ? radiiAU[j] : first * (last / first) ** (t ** 1.13)
    const lon =
      id === 0
        ? [0, 1.3, 4.2, -0.48, 2.41, 0.46, 3.36, 5.2, 1.73][j]
        : angle + 2.399963 * (j - m) + 0.27 * sin(j * 3.9 + id)
    const type =
      j === m
        ? homeType
        : j === m + 1
          ? 1
          : j < m
            ? [2, 5, 4][(id + j) % 3]
            : [3, 6, 7, 1, 4][(id + region * 5 + j) % 5]
    const pos = ray(au * AU, lon, tilt(s, lon) + 0.023 * sin(j + id))
    const r = round(radii[type] * (0.71 + 0.54 * phase(id, j)))
    worlds.push([...pos, r])
    const site = add(pos, ray(r + 1800 + 8000 * phase(id, j + 31), lon - 0.43, -0.21))
    primaries.push(waypoint(site, j, 0, type))
    const total =
      j === m ? 2 : type === 1 ? 3 : (region * 7 + id * 9 + Math.floor(id / 7) + j * 7) % 4
    for (let k = 1; k <= total; k++) {
      const a = angle + (tau * k) / total + 0.516 * j + 0.23
      const moonType = [4, 3, 4, 5, 2][(j * 7 + k + id) % 5]
      const km = (102000 + 4.5 * r + 58000 * phase(id, j + 25)) * 1.89 ** (k - 1)
      const sub = add(pos, ray(km, a, 0.27 * sin(k + lon)))
      const radius = round(420 + 2540 * phase(id, j * 11 + k))
      moons.push([...sub, radius])
      satellites.push(
        waypoint(
          add(sub, ray(radius + 610 + 1470 * phase(id, k + 12), a - 0.36, 0.15)),
          j,
          k,
          moonType,
        ),
      )
    }
  }
  s.bodies = worlds.concat(moons)
  const shift = (j, r, a, lat = 0, office = 0) => {
    const [x, y, z, rad] = worlds[j - 1]
    return waypoint(add([x, y, z], ray(r + rad, a, lat)), j, 0, primaries[j - 1][4], office)
  }
  const special = [
    shift(m, 32100, clock, 0.22, 1),
    shift(m, 2600, clock + 0.71, -0.06),
    shift(m + 1, 122000, angle + 1.2, -0.1),
    waypoint(ray(AU * (4.29 + (id % 23) * 0.168), angle + 2.64, 0.23), 0, 0, homeType),
    waypoint(ray(AU * (s.star === 5 ? 0.0162 : 0.0498), clock + 0.87, 0.17), 0, 0, homeType),
  ]
  s.ways = [...special, ...primaries, ...satellites]
  return [primaries, satellites]
}

// Each gate owns a single approach volume. Its counterpart is located
// independently in the destination system. Never share a grid or a flight
// endpoint with a station, a body, a survey target or another gate.
export function gatesOf(s, stars) {
  const { id, ways, links, planets: n, bodies } = s
  const ports = ways.filter((w) => w[5])
  const avoid = ports.map(vector)
  const occupied = new Set(ports.map((w) => w[2]))
  const outer = hypot(...bodies[n - 1].slice(0, 3))
  const longitudes = []
  const phaseAngle = (i) => atan2(bodies[i - 1][1], bodies[i - 1][0])
  const arc = (a, b) => Math.abs(atan2(sin(a - b), cos(a - b)))
  s.gates = []
  // Inter-region links prefer deep space. Local feeders use the outer
  // worlds that have no settlement. Other borders sit on the tidal rim.
  for (const [j, dest] of links.entries()) {
    const peer = stars[dest]
    const theta = atan2(peer.y - s.y, peer.x - s.x)
    const inclination = atan2(peer.z - s.z, hypot(peer.x - s.x, peer.y - s.y))
    const deep = peer.region !== s.region || (peer.group !== s.group && (dest + id) % 3 === 0)
    let parent = 0,
      fix
    if (!deep) {
      let best = -Infinity
      for (let i = n; i >= Math.max(2, n - 3); i--) {
        if (occupied.has(i)) continue
        const body = bodies[i - 1],
          [x, y, z, r] = body
        const pos = add(
          [x, y, z],
          ray(r * (3.4 + 2.45 * phase(id, dest)), theta, inclination * 0.81),
        )
        if (hypot(...pos) < 0.17 * outer || avoid.some((v) => gap(pos, v) < 0.5)) continue
        const score = i - 0.19 * arc(theta, phaseAngle(i))
        if (score > best) {
          parent = i
          fix = pos
          best = score
        }
      }
    }
    if (!fix) {
      // Favour the destination's bearing, while keeping nearby rim lanes
      // apart. Search symmetric offsets on both sides of a crowded arc.
      let best = -Infinity
      for (let k = 0; k < 48; k++) {
        const delta = (Math.ceil(k / 2) * (k % 2 ? 1 : -1) * tau) / 48
        const a = theta + delta
        const pos = ray(
          outer * (1.035 + 0.128 * phase(id, dest) + 0.024 * (j % 3)),
          a,
          0.54 * inclination + 0.078 * sin(a + id),
        )
        if (avoid.some((v) => gap(pos, v) < 0.5)) continue
        const spread = Math.min(1.2, ...longitudes.map((b) => arc(a, b)))
        const clearance = Math.min(
          1.15,
          ...bodies.slice(n - 3, n).map((b) => arc(a, atan2(b[1], b[0]))),
        )
        const score = spread * 2.6 + clearance * 0.86 - Math.abs(delta) * 0.72
        if (score > best) {
          best = score
          fix = pos
        }
      }
    }
    assert(fix && avoid.every((v) => gap(fix, v) >= 0.5))
    assert(ways.every((w) => gap(fix, vector(w)) * AU > 1500))
    if (parent) occupied.add(parent)
    avoid.push(fix)
    longitudes.push(atan2(fix[1], fix[0]))
    s.gates.push(ways.length)
    ways.push(waypoint(fix, parent, 0, parent ? s.ways[4 + parent][4] : 0))
  }
  assert(s.gates.length === links.length && new Set(s.gates).size === links.length)
}

// Second survey. Keep the first pass as a deterministic reconstruction of
// the historical chart. Only stargates can change their heliocentric fix.
// There is no external map, PRNG or frame-rate input to this calculation.
const kmBetween = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const norm3 = (a) => hypot(a[0], a[1], a[2])
const change = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scalar = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
const clampAngle = (a) => atan2(sin(a), cos(a))
// Short transfers within one family skim the host world. Reject pairs whose
// connecting segment would pass through it, even if both ends are well clear.
function chordDistance(x, y, center) {
  const d = change(y, x)
  const t = Math.max(0, Math.min(1, scalar(change(center, x), d) / scalar(d, d)))
  return kmBetween([x[0] + t * d[0], x[1] + t * d[1], x[2] + t * d[2]], center)
}
export function laneSurvey(stars, heritage) {
  for (const s of stars) {
    if (heritage.has(s.id)) continue
    const { id, ways, gates, links, bodies, planets: n } = s
    const ports = ways.filter((w) => w[5])
    const settled = new Set(ports.map((w) => w[2]))
    const outer = norm3(bodies[n - 1])
    const worlds = bodies
      .slice(0, n)
      .map((body, i) => ({ p: i + 1, body, au: norm3(body) / AU, adjacent: [] }))
      .filter(
        ({ p, body, au }) =>
          !settled.has(p) &&
          au >= 0.32 &&
          ports.every((w) => kmBetween(body, vector(w)) >= 1.3 * AU),
      )
    const controls = ways.slice(0, gates[0]).map(vector)
    const others = []
    const boundary = []
    const replace = (i, point, host) => {
      if (kmBetween(point, vector(ways[i])) > 0) {
        // Historical survey plates are replayed at the recorded location.
        s.originGates ??= {}
        s.originGates[i] = ways[i]
        ways[i] = waypoint(point, host, 0, host ? ways[4 + host][4] : 0)
      }
      others.push({ point, host })
    }
    for (const [j, i] of gates.entries()) {
      const target = stars[links[j]]
      const dx = target.x - s.x,
        dy = target.y - s.y,
        dz = target.z - s.z
      const heading = atan2(dy, dx),
        lat = atan2(dz, hypot(dx, dy))
      if (target.group !== s.group) {
        boundary.push({ i, j, heading, lat })
        continue
      }
      let best = null
      for (const world of worlds) {
        const { body, adjacent, p } = world
        const r = body[3]
        if (adjacent.length >= 2) continue
        // Outer free planets host the main conduits. Favour a separate
        // planet until the remaining candidates are in the inner system.
        const radial = norm3(body) / outer
        // Preserve the long radial leg of a deep-space feeder if shifting
        // inward would remove more than 70% of its range from the port.
        if (
          !ways[i][2] &&
          kmBetween(body, vector(ways[0])) < 0.3 * kmBetween(vector(ways[i]), vector(ways[0]))
        )
          continue
        const hostScore =
          Math.log(radial) +
          (p === ways[i][2] ? 0.18 : 0) -
          adjacent.length -
          0.12 * Math.abs(clampAngle(heading - atan2(body[1], body[0])))
        if (best && hostScore < best.score) continue
        const radius = r * (3.02 + 0.425 * phase(id, target.id + 47 * p))
        for (let k = 0; k < 21; k++) {
          const turn = (Math.ceil(k / 2) * (k % 2 ? 1 : -1) * tau) / 36
          const point = add(body, ray(radius, heading + turn, lat * 0.77))
          if (controls.some((v) => kmBetween(point, v) < 2400)) continue
          if (bodies.some((b) => kmBetween(point, b) < b[3] + 2400)) continue
          if (others.some((o) => o.host !== p && kmBetween(o.point, point) < 0.5 * AU)) continue
          let cost = 0,
            clear = true
          for (const v of adjacent) {
            const step = kmBetween(v, point)
            if (step < Math.max(12000, 0.95 * radius) || chordDistance(v, point, body) < 1.2 * r) {
              clear = false
              break
            }
            cost += Math.abs(step / radius - 1.38) * 0.23
          }
          if (!clear) continue
          const score = hostScore - 0.34 * Math.abs(turn) - cost
          if (!best || score > best.score) best = { score, point, world }
          if (!adjacent.length) break
        }
      }
      if (!best) boundary.push({ i, j, heading, lat })
      else {
        best.world.adjacent.push(best.point)
        replace(i, best.point, best.world.p)
      }
    }
    // Borders have their own approaches outside the planetary disc.
    // Preserve any existing outer installation wherever possible.
    const occupied = ports.map(vector).concat(others.map((o) => o.point))
    for (const { i } of boundary) {
      if (ways[i][2]) continue
      const point = vector(ways[i])
      assert(occupied.every((p) => kmBetween(point, p) >= 0.5 * AU))
      occupied.push(point)
    }
    for (const { i, j, heading, lat } of boundary) {
      if (!ways[i][2]) continue
      let selected
      for (let k = 0; k < 72; k++) {
        const a = heading + (Math.ceil(k / 2) * (k % 2 ? 1 : -1) * tau) / 72
        const point = ray(
          outer * (1.068 + 0.101 * phase(id, links[j])),
          a,
          0.61 * lat + 0.034 * sin(a),
        )
        if (occupied.some((v) => kmBetween(point, v) < 0.5 * AU)) continue
        if (ports.some((v) => kmBetween(point, vector(v)) < 1.3 * AU)) continue
        if (controls.some((v) => kmBetween(point, v) < 2400)) continue
        if (bodies.some((b) => kmBetween(point, b) < 0.05 * AU)) continue
        selected = point
        break
      }
      assert(selected)
      occupied.push(selected)
      replace(i, selected, 0)
    }
  }
}
