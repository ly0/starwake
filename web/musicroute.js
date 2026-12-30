import { pilotingPod } from './capspec.js'

// The scene comes from the same received state as the instruments.
// Time is monotonic seconds. No pilot identifiers, zones or saves leave the game.
const worlds = ['sea', 'cloud', 'ash', 'frost', 'stone', 'dune', 'haze', 'canopy']

function siteNearby(flight, chart) {
  if (!flight.at || !chart?.radius || !chart.monuments?.length || flight.height > 21000) return
  const [lat, lon] = flight.at
  let closest = Infinity,
    stage
  for (const site of chart.monuments) {
    if (!site?.at) continue
    const [a, b] = site.at
    const h = Math.sin((a - lat) / 2) ** 2 + Math.cos(a) * Math.cos(lat) * Math.sin((b - lon) / 2) ** 2
    const distance = 2 * chart.radius * Math.asin(Math.min(1, Math.sqrt(h)))
    if (distance < closest && distance < 11000) {
      closest = distance
      stage = site.stage
    }
  }
  return stage
}

// Keep short burns, survey ticks and target cycling from restarting a track.
// Fighting and a visit to a different world can preempt normal cruise.
export function passage() {
  let key,
    pending,
    since = 0,
    changed = -Infinity,
    lastHit = 0,
    wasPod
  let fighting = 0,
    mining = 0,
    survey = 0,
    danger = 0,
    travelling = 0,
    memorial = 0
  let air = false,
    lastPlanet,
    hull,
    shield,
    vessel,
    lastSignal
  function decide(s, time) {
    const p = s?.self
    if (!p) return 'sail'
    const q = s.scene?.armada
    const flight = p.descent
    const hit = p.combat?.at || 0
    const pod = pilotingPod(s)
    const hurt =
      (hit && hit !== lastHit && wasPod != null) ||
      (vessel === p.class && !p.docked && p.hull + p.shield < hull + shield)
    hull = p.hull
    shield = p.shield
    vessel = p.class
    lastHit = hit
    if (wasPod != null && !wasPod && pod) memorial = time + 32
    wasPod = pod
    if (q) return q.result ? 'wake' : 'corona'
    if (p.shuttle) return 'thread'
    const industry = s.productionOpen?.()
    if (p.docked) {
      fighting = mining = survey = danger = travelling = memorial = 0
      return industry ? 'forge' : 'lights'
    }
    if (pod && time < memorial) return 'wake'
    if (p.fire || p.sensors?.fire || p.action === 'attack' || flight?.alert || hurt) fighting = time + 10
    if (time < fighting) return 'war'
    if (!flight && s.descent?.active?.()) return 'entry'
    if (flight) {
      const chart = s.descent?.scoreChart?.()
      if (!chart) return key || 'entry'
      if (chart.way !== lastPlanet) {
        lastPlanet = chart.way
        air = false
      }
      if (chart.broken) return 'ruin'
      // Orbital survey worlds have no surface landing below the cloud layer.
      if (chart.terrain === 1 || chart.terrain === 6) return worlds[chart.terrain]
      air = flight.height > (air ? 19500 : 25400)
      if (air) return 'entry'
      const site = siteNearby(flight, chart)
      if (site === 0) return 'ruin'
      if (flight.phase === 'ground' && site >= 1) return 'forge'
      return worlds[chart.terrain] || 'stone'
    }
    air = false
    lastPlanet = undefined
    if (industry || p.action === 'mine' || (p.mining?.target && !p.mining.result) || p.sensors?.extracting)
      mining = time + 6
    if (p.sectorScan || (p.signal && p.signal !== lastSignal)) survey = time + 13
    lastSignal = p.signal
    if (p.action === 'slip' || p.action === 'cross' || p.inbound || p.action === 'jump') travelling = time + 6
    if (s.scene?.sector?.security < 0.5 || p.combat?.jam || p.interdiction) danger = time + 4
    if (time < travelling) return 'thread'
    if (time < mining) return 'forge'
    if (time < survey) return 'signal'
    if (s.scene?.rift?.objective && !s.scene.rift.objective.outcome) return 'ruin'
    return time < danger ? 'night' : 'drift'
  }
  return (s, time, opening = false) => {
    const next = decide(s, time)
    if (next !== pending) {
      pending = next
      since = time
    }
    if (next === key) return key
    const immediate = opening || !key || next === 'corona' || next === 'wake' || next === 'war'
    const wait =
      next === 'lights'
        ? 0.9
        : next === 'thread'
          ? 2.2
          : next === 'signal'
            ? 1.25
            : next === 'drift'
              ? 3.8
              : 1.55
    if (
      immediate ||
      (time - since >= wait && (time - changed > 5.5 || key === 'sail' || next === 'lights'))
    ) {
      key = next
      changed = time
    }
    return key
  }
}
