import { starterPorts, transferPorts } from './transferports.js'

// Pier coordinates are in slip units. Everything on the transfer rail,
// including the service doors, is specified in metres. X runs along the
// keel and positive Z points towards the station store.
export const palletCapacity = 120
export const track = 32
export const cellar = 8.6
const roof = 5.8
// Centre of a clear belly patch, underside ray height in metres relative
// to the model origin, berth-to-rail drop and unobstructed camera flank.
// The survey is checked against each calibrated mesh by tests/liftfit.mjs.
export function liftSite(id, slip) {
  const m = slip.metres
  const [along, across, keel, drop, side] =
    starterPorts[id] ?? transferPorts[id - starterPorts.length] ?? starterPorts[0]
  return {
    id,
    metres: m,
    x: 0.18 + along / m,
    z: -0.1 + across / m,
    y: 0.31 + (keel - drop) / m,
    keel,
    drop,
    side,
    rise: drop - roof,
  }
}
export function packPallets(lines) {
  const result = []
  for (const loading of [false, true]) {
    let pallet
    for (const { item, move } of lines) {
      if (loading !== move > 0) continue
      let left = Math.abs(move)
      while (left > 0) {
        if (!pallet || pallet.units === palletCapacity) {
          pallet = { loading, index: result.length, units: 0, items: [] }
          result.push(pallet)
        }
        const units = Math.min(left, palletCapacity - pallet.units)
        pallet.units += units
        pallet.items.push({ item, units })
        left -= units
      }
    }
  }
  return result
}
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n))
function ease(t, a, b) {
  const u = clamp((t - a) / (b - a))
  return u * u * u * (10 + u * (-15 + u * 6))
}

// The scalar path goes from the keel to the warehouse. Reverse motion uses
// the exact same stops. Lifts, latches and shutters complete each handoff
// before the next axis starts. Zero velocity and acceleration at all joins.
export function liftRun(site, lines) {
  // For quintic easing the peaks are 1.875 L/T and 5.774 L/T².
  const stopShip = 0.6 + Math.max((1.875 * site.rise) / 10, Math.sqrt((5.774 * site.rise) / 6.2))
  const railStart = stopShip + 0.83
  const railEnd = railStart + Math.sqrt((5.774 * track) / 6.8)
  const startVault = railEnd + 0.83
  const vaultEnd = startVault + Math.sqrt((5.774 * cellar) / 5.8)
  const duration = vaultEnd + 0.6
  const pallets = packPallets(lines)
  let total = 0
  const trips = []
  function add(pallet, loading) {
    const seconds = pallet ? duration : duration * 0.82
    trips.push({ pallet, loading, start: total, seconds })
    total += seconds
  }
  for (const p of pallets) {
    if (trips.at(-1)?.loading === p.loading) add(null, !p.loading)
    add(p, p.loading)
  }
  return { site, stopShip, railStart, railEnd, startVault, vaultEnd, duration, total, trips, pallets }
}

export function liftPose(run, elapsed, out = {}) {
  const { site, stopShip, railStart, railEnd, startVault, vaultEnd, duration, total, trips } = run
  const time = clamp(elapsed, 0, total)
  const index = trips.findIndex((g) => g.start + g.seconds >= time)
  const leg = trips[index]
  const loading = !!leg?.loading
  const u = leg ? clamp((time - leg.start) / leg.seconds) : 0
  const t = leg ? duration * (loading ? 1 - u : u) : railStart
  const ship = site.rise * (1 - ease(t, 0.6, stopShip))
  const vault = -cellar * ease(t, startVault, vaultEnd)
  out.time = time
  out.index = index
  out.progress = u
  out.pallet = leg?.pallet
  out.loading = loading
  out.ship = ship
  out.vault = vault
  out.z = track * ease(t, railStart, railEnd)
  out.y = ship + vault
  out.clamp =
    ease(t, stopShip + 0.07, railStart - 0.11) * (1 - ease(t, railEnd + 0.11, startVault - 0.07))
  // Raised rams occupy the ship aperture. The upper gate can shut only
  // after the entire carriage has withdrawn into the lower well.
  out.shipDoor = 1 - ease(t, stopShip - 0.91, stopShip)
  out.vaultDoor = ease(t, startVault, startVault + 0.68) * (1 - ease(t, vaultEnd + 0.09, duration))
  out.phase = !leg
    ? 'idle'
    : time >= total
      ? 'done'
      : !leg.pallet
        ? 'return'
        : t < stopShip
          ? 'ship'
          : t < railStart
            ? 'grab'
            : t < railEnd
              ? 'rail'
              : t < startVault
                ? 'release'
                : 'vault'
  return out
}

// The camera follows the car, with a deliberate view of the empty track
// ahead. A fixed wide angle keeps both hoists in frame for comparison.
export function liftCamera(site, pose, aspect, wide, yaw, pitch, zoom, out = {}) {
  const close = !wide
  const parcel = pose.y
  const side = site.side
  const aimY = close ? clamp(parcel + 2, 1, site.rise - 2.3) : site.drop * 0.43
  const aimZ = close ? 3 + pose.z * 0.83 : 14
  const broad = Math.max(65, site.drop * 1.67)
  const arm = site.id === 5 || site.id === 6 ? 47 : broad
  const radius = (close ? 26 : arm) * zoom
  const portrait = aspect < 1
  const a = (site.id === 5 && wide ? 1.52 : (close ? 0.74 : 1.18) * side) + yaw
  const tilt = (close ? 0.33 : 0.21) + pitch
  const low = close ? 4.7 : 7
  const high = site.id === 6 ? 10 : site.id === 5 ? 13 : site.id === 7 ? 16 : site.drop - 6.7
  out.x = Math.sin(a) * radius
  out.z = aimZ + Math.cos(a) * radius
  out.y = clamp(aimY + Math.sin(tilt) * radius, low, high)
  out.aimY = aimY
  out.aimZ = aimZ
  const field = close ? Math.tan(portrait ? 0.323 : 0.358) : (Math.tan(0.422) * broad) / arm
  out.fov = (2 * Math.atan(field / clamp(aspect, 0.36, 1)) * 180) / Math.PI
  return out
}
